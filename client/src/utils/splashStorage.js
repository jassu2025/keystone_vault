export const SPLASH_STORAGE_KEY = 'kv_splash_seen_v1';

export function hasSeenSplash() {
  try {
    return window.localStorage.getItem(SPLASH_STORAGE_KEY) === '1';
  } catch {
    return true;
  }
}

export function markSplashSeen() {
  try {
    window.localStorage.setItem(SPLASH_STORAGE_KEY, '1');
  } catch {
    // Ignore storage errors
  }
}

export function shouldPlaySplash() {
  try {
    if (typeof window === 'undefined') return false;
    const allowReplay =
      import.meta.env.DEV || import.meta.env.VITE_ALLOW_SPLASH_REPLAY === 'true';
    const params = new URLSearchParams(window.location.search);
    if (allowReplay && params.get('splash') === '1') {
      params.delete('splash');
      const nextSearch = params.toString();
      const nextUrl = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ''}${window.location.hash}`;
      window.history.replaceState({}, '', nextUrl);
      return { play: true, mark: false };
    }
    if (hasSeenSplash()) {
      return { play: false, mark: false };
    }
    return { play: true, mark: true };
  } catch {
    return { play: false, mark: false };
  }
}
