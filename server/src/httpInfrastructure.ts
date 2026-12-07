import path from 'node:path';
import express from 'express';
import type { Express } from 'express';

const DEFAULT_PROFILE_BANNER_DIR = path.resolve(process.cwd(), 'uploads', 'profile-banners');

/** Headers for the production SPA and API. */
export function configureSecurityHeaders(app: Express, isProduction = process.env.NODE_ENV === 'production'): void {
  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    // Keep cross-origin popups usable for external sign-in/integration flows while
    // isolating this browsing context from unrelated opener documents.
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
    // The SPA and its API are same-site. Do not enable COEP here: external osu!
    // assets and other third-party resources have not been audited for CORP/CORS.
    res.setHeader('Cross-Origin-Resource-Policy', 'same-site');
    res.setHeader('X-Permitted-Cross-Domain-Policies', 'none');
    if (isProduction) {
      // Vite development's HMR needs additional script/websocket origins. Apply
      // the production policy only to the compiled same-origin application.
      res.setHeader('Content-Security-Policy', [
        "default-src 'self'",
        "base-uri 'self'",
        "object-src 'none'",
        "frame-ancestors 'self'",
        "form-action 'self'",
        "script-src 'self' 'wasm-unsafe-eval'",
        "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
        "font-src 'self' data: https://fonts.gstatic.com",
        "img-src 'self' data: blob: https:",
        "media-src 'self' blob: https:",
        "connect-src 'self' https:",
        "worker-src 'self' blob:",
        "frame-src 'self'",
      ].join('; '));
      if (req.secure) {
        res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
      }
    }
    next();
  });
}

/**
 * Render terminates the public connection before forwarding it to this process.
 * Trust exactly that one hop so req.ip resolves to the client address supplied by
 * the platform without blindly trusting an arbitrary X-Forwarded-For chain.
 */
export function configureRenderTrustProxy(
  app: Express,
  isProduction = process.env.NODE_ENV === 'production',
): void {
  if (isProduction) app.set('trust proxy', 1);
}

/**
 * Profile banners are public presentation assets and are served from their upload directory.
 */
export function mountPublicUploads(
  app: Express,
  profileBannerDir = DEFAULT_PROFILE_BANNER_DIR,
): void {
  app.use('/uploads/profile-banners', express.static(profileBannerDir));
}
