// @vitest-environment jsdom
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { hasSeenSplash, markSplashSeen, shouldPlaySplash, SPLASH_STORAGE_KEY } from './splashStorage';

describe('splashStorage', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.history.replaceState({}, '', '/');
  });

  it('no flag -> shouldPlaySplash returns play: true, mark: true, and markSplashSeen sets flag', () => {
    expect(hasSeenSplash()).toBe(false);
    expect(shouldPlaySplash()).toEqual({ play: true, mark: true });
    markSplashSeen();
    expect(window.localStorage.getItem(SPLASH_STORAGE_KEY)).toBe('1');
    expect(hasSeenSplash()).toBe(true);
  });

  it('flag set -> shouldPlaySplash returns play: false', () => {
    markSplashSeen();
    expect(shouldPlaySplash()).toEqual({ play: false, mark: false });
  });

  it('storage throws -> treated as seen (skipped)', () => {
    const getSpy = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('QuotaExceededError');
    });
    expect(hasSeenSplash()).toBe(true);
    expect(shouldPlaySplash()).toEqual({ play: false, mark: false });
    getSpy.mockRestore();
  });

  it('?splash=1 -> plays once without marking and strips query param', () => {
    markSplashSeen();
    window.history.replaceState({}, '', '/login?splash=1');
    const res = shouldPlaySplash();
    expect(res).toEqual({ play: true, mark: false });
    expect(window.location.search).toBe('');
  });
});
