import { useState } from 'react';
import FillButton from '../FillButton';
import { FILL_ANIM_MS, RELEASE_MS } from '../../config/buttonTiming';

function ShieldCheckIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
      <polyline points="9 12 11 14 15 10" />
    </svg>
  );
}

export default function VerifyAuditButton({ onResult }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function handlePress() {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const res = await fetch('/api/admin/audit/verify', {
        method: 'GET',
        credentials: 'include',
        headers: {
          'X-Requested-With': 'keystone',
        },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Verification failed');
      }
      onResult?.(data);
    } catch (err) {
      setError(err.message || 'Verification failed');
      throw err;
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="inline-flex flex-col items-start gap-1.5">
      <FillButton
        doneLabel="Verified"
        icon={<ShieldCheckIcon />}
        backgroundColor="#1C2024"
        textColor="#D9FFF1"
        fillColor="#00E5A0"
        fillTextColor="#14171A"
        size="md"
        radius={12}
        animationTime={FILL_ANIM_MS}
        resetAfter={1200}
        releaseTime={RELEASE_MS}
        pressScale={0.97}
        wave
        glow
        disabled={busy}
        aria-label="Verify audit chain"
        onPress={handlePress}
      >
        Verify audit chain
      </FillButton>
      {error && (
        <div className="rounded px-2.5 py-1 text-xs font-medium" style={{ color: '#DC143C', backgroundColor: '#DC143C1F' }}>
          {error}
        </div>
      )}
    </div>
  );
}
