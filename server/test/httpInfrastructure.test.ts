import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import http from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import express from 'express';
import { afterEach, describe, expect, it } from 'vitest';
import { configureRenderTrustProxy, configureSecurityHeaders, mountPublicUploads } from '../src/httpInfrastructure.js';
import { requestJson } from './http.js';

const tempRoots: string[] = [];

afterEach(async () => {
  await Promise.all(tempRoots.splice(0).map((root) => rm(root, { recursive: true, force: true })));
});

describe('HTTP infrastructure', () => {
  it('serves public profile banner uploads', async () => {
    const root = await mkdtemp(path.join(tmpdir(), 'osudz-public-upload-test-'));
    tempRoots.push(root);
    const bannerDir = path.join(root, 'profile-banners');
    await mkdir(bannerDir, { recursive: true });
    await writeFile(path.join(bannerDir, 'banner.json'), '{"public":true}');

    const app = express();
    mountPublicUploads(app, bannerDir);
    app.use((_req, res) => res.status(404).json({ error: 'not found' }));

    const banner = await requestJson(app, 'GET', '/uploads/profile-banners/banner.json');

    expect(banner.status).toBe(200);
    expect(banner.json).toEqual({ public: true });
  });

  it('trusts exactly one proxy hop in production so req.ip uses the forwarded client', async () => {
    const app = express();
    configureRenderTrustProxy(app, true);
    app.get('/ip', (req, res) => res.json({ ip: req.ip }));

    const response = await requestJson(
      app,
      'GET',
      '/ip',
      undefined,
      { 'x-forwarded-for': '198.51.100.24' },
    );

    expect(response.status).toBe(200);
    expect(response.json).toEqual({ ip: '198.51.100.24' });
  });

  it('sets production security policies and HSTS for HTTPS requests', async () => {
    const app = express();
    configureRenderTrustProxy(app, true);
    configureSecurityHeaders(app, true);
    app.get('/security', (_req, res) => res.json({ ok: true }));
    const server = http.createServer(app);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    try {
      const address = server.address();
      if (!address || typeof address === 'string') throw new Error('Server did not bind');
      const response = await fetch(`http://127.0.0.1:${address.port}/security`, {
        headers: { 'x-forwarded-proto': 'https' },
      });
      expect(response.headers.get('content-security-policy')).toContain("object-src 'none'");
      expect(response.headers.get('content-security-policy')).toContain("frame-src 'self'");
      expect(response.headers.get('strict-transport-security')).toContain('max-age=31536000');
      expect(response.headers.get('x-content-type-options')).toBe('nosniff');
      expect(response.headers.get('x-frame-options')).toBe('SAMEORIGIN');
      expect(response.headers.get('cross-origin-opener-policy')).toBe('same-origin-allow-popups');
      expect(response.headers.get('cross-origin-resource-policy')).toBe('same-site');
      expect(response.headers.get('x-permitted-cross-domain-policies')).toBe('none');
    } finally {
      await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    }
  });
});
