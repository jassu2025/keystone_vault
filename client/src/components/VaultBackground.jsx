import { useEffect, useState } from 'react';
import WebThreads from './WebThreads';

// Split threads into aurora green and crimson groups without muddy mid-blend
const THREAD_COLORS = ['#00E5A0', '#00E5A0', '#DC143C', '#DC143C'];
const CORE_COLOR = '#D9FFF1';
const BG_COLOR = '#14171A';

// Auth pages (Login / Signup): full power
const AUTH_PRESET = {
  opacity: 1,
  brightness: 1.0,
  spread: 0.2,
  glow: 0.035,
  pulses: 0.4,
  pulseOnClick: true,
  mouseStrength: 0.6,
};

// Signed-in pages: calm and readable behind #1C2024F2 cards
const APP_PRESET = {
  opacity: 0.5,
  brightness: 0.6,
  spread: 0.3,
  glow: 0.025,
  pulses: 0,
  pulseOnClick: false,
  mouseStrength: 0.3,
};

export default function VaultBackground({ isAuthPage = false }) {
  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    try {
      const probe = document.createElement('canvas');
      if (!probe.getContext('webgl2')) {
        console.warn('Keystone Vault: WebGL2 is not available; falling back to plain charcoal background.');
      }
    } catch {
      console.warn('Keystone Vault: WebGL2 check failed; falling back to plain charcoal background.');
    }

    const mq = window.matchMedia('(max-width: 639px)');
    const sync = () => setIsMobile(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  const preset = isAuthPage ? AUTH_PRESET : APP_PRESET;

  return (
    <div
      className="fixed inset-0 z-0 pointer-events-none"
      style={{ backgroundColor: BG_COLOR }}
      aria-hidden="true"
    >
      <div
        className="h-full w-full transition-opacity duration-700 ease-in-out motion-reduce:transition-none"
        style={{ opacity: preset.opacity, width: '100%', height: '100%' }}
      >
        <WebThreads
          colors={THREAD_COLORS}
          coreColor={CORE_COLOR}
          backgroundColor={BG_COLOR}
          lightMode={false}
          threadCount={isMobile ? 4 : 6}
          speed={0.28}
          frequency={5}
          spread={preset.spread}
          taper={1}
          position={0.5}
          pinch={0.5}
          nodes={1}
          angle={0}
          glow={preset.glow}
          falloff={0.6}
          thickness={1.2}
          brightness={preset.brightness}
          opacity={1}
          depth={0.3}
          pulses={preset.pulses}
          mirror
          shimmer={false}
          fade={0.15}
          grain={0}
          intro
          mouseInteraction
          mouseStrength={preset.mouseStrength}
          pulseOnClick={preset.pulseOnClick}
          dpr={1}
        />
      </div>
    </div>
  );
}
