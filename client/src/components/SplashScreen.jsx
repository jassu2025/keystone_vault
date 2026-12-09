import { useCallback, useEffect, useRef, useState } from 'react';
import ElectricLogo from './ElectricLogo';

const PHASE_KEY_MS = 1200;
const PHASE_VAULT_SEALED_MS = 2400;
const PHASE_VAULT_GREEN_MS = 3400;
const FLASH_DURATION_MS = 250;
const FADE_OUT_MS = 500;
const SKIP_SHOW_MS = 600;
const FALLBACK_DURATION_MS = 800;
const MAX_SPLASH_MS = 6000;

function hasWebGL2() {
  if (typeof document === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    return Boolean(canvas.getContext('webgl2'));
  } catch {
    return false;
  }
}

export default function SplashScreen({ authSettled, onDone }) {
  const [src, setSrc] = useState('/logos/key.svg');
  const [glowColor, setGlowColor] = useState('#00E5A0');
  const [intensity, setIntensity] = useState(1.2);
  const [progress, setProgress] = useState(0);
  const [showSkip, setShowSkip] = useState(false);
  const [fadingOut, setFadingOut] = useState(false);
  const [timelineDone, setTimelineDone] = useState(false);
  const [isMobile, setIsMobile] = useState(false);

  const doneCalledRef = useRef(false);
  const reducedMotion =
    typeof window !== 'undefined' &&
    (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false);
  const webglOk = useRef(hasWebGL2()).current;
  const useFallback = reducedMotion || !webglOk;

  const finish = useCallback(() => {
    if (doneCalledRef.current) return;
    doneCalledRef.current = true;
    setFadingOut(true);
    setTimeout(() => {
      onDone?.();
    }, FADE_OUT_MS);
  }, [onDone]);

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 639px)');
    const sync = () => setIsMobile(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  useEffect(() => {
    if (useFallback) {
      setProgress(100);
      const t = setTimeout(() => setTimelineDone(true), FALLBACK_DURATION_MS);
      return () => clearTimeout(t);
    }

    const tSkip = setTimeout(() => setShowSkip(true), SKIP_SHOW_MS);
    const tVault = setTimeout(() => {
      setSrc('/logos/vault.svg');
      setGlowColor('#DC143C');
    }, PHASE_KEY_MS);
    const tGreen = setTimeout(() => {
      setGlowColor('#00E5A0');
      setIntensity(1.8);
    }, PHASE_VAULT_SEALED_MS);
    const tFlashEnd = setTimeout(() => {
      setIntensity(1.2);
    }, PHASE_VAULT_SEALED_MS + FLASH_DURATION_MS);
    const tDone = setTimeout(() => {
      setTimelineDone(true);
    }, PHASE_VAULT_GREEN_MS);
    const tMax = setTimeout(() => {
      finish();
    }, MAX_SPLASH_MS);

    const start = performance.now();
    let raf = 0;
    const tick = (now) => {
      const pct = Math.min(100, Math.round(((now - start) / PHASE_VAULT_GREEN_MS) * 100));
      setProgress(pct);
      if (pct < 100) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);

    return () => {
      clearTimeout(tSkip);
      clearTimeout(tVault);
      clearTimeout(tGreen);
      clearTimeout(tFlashEnd);
      clearTimeout(tDone);
      clearTimeout(tMax);
      cancelAnimationFrame(raf);
    };
  }, [useFallback, finish]);

  useEffect(() => {
    if (timelineDone && authSettled) {
      finish();
    }
  }, [timelineDone, authSettled, finish]);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape' || e.key === 'Enter') {
        e.preventDefault();
        finish();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [finish]);

  return (
    <div
      role="status"
      aria-label="Loading Keystone Vault"
      className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-[#14171A] px-4"
      style={{
        opacity: fadingOut ? 0 : 1,
        transition: `opacity ${FADE_OUT_MS}ms ease`,
      }}
    >
      <span className="sr-only">Loading Keystone Vault</span>

      <div
        className="relative flex items-center justify-center"
        style={{
          width: 'min(90vw, 440px)',
          height: 'min(44vh, 340px)',
        }}
      >
        {useFallback ? (
          <svg
            width="96"
            height="96"
            viewBox="0 0 24 24"
            fill="none"
            stroke="#00E5A0"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <circle cx="7.5" cy="15.5" r="5.5" />
            <path d="m21 2-9.6 9.6" />
            <path d="m15.5 7.5 3 3L22 7l-3-3" />
          </svg>
        ) : (
          <ElectricLogo
            src={src}
            color="#D9FFF1"
            glowColor={glowColor}
            scale={isMobile ? 0.5 : 0.6}
            intensity={intensity}
            glow={1.2}
            thickness={1.6}
            strands={4}
            bend={0.6}
            crackle={1.5}
            arcs={1.2}
            flicker={0.5}
            fill={0.12}
            speed={2.2}
            interactive={false}
            theme="dark"
          />
        )}
      </div>

      <p className="mt-4 text-center text-lg font-bold tracking-[0.28em] text-[#D9FFF1] uppercase">
        KEYSTONE VAULT
      </p>

      <div className="mt-4 h-1 w-56 overflow-hidden rounded-full bg-[#262B31]">
        <div
          className="h-full bg-[#00E5A0] transition-[width] duration-75"
          style={{ width: `${progress}%` }}
        />
      </div>

      {showSkip && !fadingOut && (
        <button
          type="button"
          onClick={finish}
          className="mt-6 cursor-pointer rounded-lg border border-[#262B31] bg-[#1C2024] px-4 py-2 text-xs font-medium text-[#D9FFF1] transition-colors hover:border-[#00E5A0] focus-visible:outline-2 focus-visible:outline-[#00E5A0] focus-visible:outline-offset-[3px]"
        >
          Skip
        </button>
      )}
    </div>
  );
}
