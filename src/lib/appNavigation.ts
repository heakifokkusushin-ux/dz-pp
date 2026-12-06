import type { PlatformPage } from '../types';
import { parseProfileUrl } from './profileUrl';

export function pageFromPath(pathname: string): PlatformPage {
  if (pathname.startsWith('/player/')) return 'player';

  switch (pathname) {
    case '/submit':
      return 'submit';
    case '/vote':
      return 'vote';
    case '/search':
      return 'search';
    case '/rankings':
      return 'rankings';
    case '/winter':
      return 'winter';
    case '/archive':
      return 'archive';
    case '/admin':
      return 'admin';
    case '/dashboard':
      return 'dashboard';
    case '/':
    default:
      return 'dashboard';
  }
}

export function profileUsernameFromPath(pathname: string): string | null {
  return parseProfileUrl(pathname);
}

export function pathForPage(page: PlatformPage): string {
  if (page === 'dashboard') return '/dashboard';
  return `/${page}`;
}

export function isSafeReturnPath(path: string | null): path is string {
  return Boolean(path && path.startsWith('/') && !path.startsWith('//'));
}

const coreAppDataPages = new Set<PlatformPage>([
  'dashboard',
  'vote',
  'submit',
  'search',
  'admin',
]);

export function pageUsesCoreAppData(page: PlatformPage): boolean {
  return coreAppDataPages.has(page);
}
