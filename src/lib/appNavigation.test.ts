import { describe, expect, it } from 'vitest';
import {
  isSafeReturnPath,
  pageFromPath,
  pageUsesCoreAppData,
  pathForPage,
  profileUsernameFromPath,
} from './appNavigation';

describe('app navigation helpers', () => {
  it('maps supported paths to platform pages', () => {
    expect(pageFromPath('/')).toBe('dashboard');
    expect(pageFromPath('/dashboard')).toBe('dashboard');
    expect(pageFromPath('/winter')).toBe('winter');
    expect(pageFromPath('/shop')).toBe('dashboard');
    expect(pageFromPath('/guild')).toBe('dashboard');
    expect(pageFromPath('/duels')).toBe('dashboard');
    expect(pageFromPath('/player/Heaki')).toBe('player');
    expect(pageFromPath('/unknown')).toBe('dashboard');
  });

  it('builds the same route paths used by App navigation', () => {
    expect(pathForPage('dashboard')).toBe('/dashboard');
    expect(pathForPage('vote')).toBe('/vote');
  });

  it('parses encoded player profile paths', () => {
    expect(profileUsernameFromPath('/player/Some%20Player')).toBe('Some Player');
    expect(profileUsernameFromPath('/player')).toBeNull();
  });

  it('accepts local return paths and rejects protocol-relative paths', () => {
    expect(isSafeReturnPath('/guild')).toBe(true);
    expect(isSafeReturnPath('/player/Heaki')).toBe(true);
    expect(isSafeReturnPath('//example.com')).toBe(false);
    expect(isSafeReturnPath('https://example.com')).toBe(false);
    expect(isSafeReturnPath(null)).toBe(false);
  });

  it('loads core app data only for routes that consume it', () => {
    expect(pageUsesCoreAppData('dashboard')).toBe(true);
    expect(pageUsesCoreAppData('vote')).toBe(true);
    expect(pageUsesCoreAppData('submit')).toBe(true);
    expect(pageUsesCoreAppData('search')).toBe(true);
    expect(pageUsesCoreAppData('admin')).toBe(true);

    expect(pageUsesCoreAppData('rankings')).toBe(false);
    expect(pageUsesCoreAppData('player')).toBe(false);
    expect(pageUsesCoreAppData('winter')).toBe(false);
  });
});
