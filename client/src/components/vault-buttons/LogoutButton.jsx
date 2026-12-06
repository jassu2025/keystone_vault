import { useState } from 'react';
import HoldButton from '../HoldButton';
import { HOLD_LOGOUT_MS, RELEASE_MS } from '../../config/buttonTiming';

function LogOutIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
      <polyline points="16 17 21 12 16 7" />
      <line x1="21" y1="12" x2="9" y2="12" />
    </svg>
  );
}

export default function LogoutButton({ onLoggedOut }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function handleHold() {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const res = await fetch('/api/auth/logout', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'X-Requested-With': 'keystone',
        },
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || 'Logout failed');
      }
      onLoggedOut?.();
    } catch (err) {
      setError(err.message || 'Logout failed');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="inline-flex flex-col items-end gap-1.5">
      <HoldButton
        doneLabel="Signed out"
        icon={<LogOutIcon />}
        backgroundColor="#1C2024"
        textColor="#D9FFF1"
        fillColor="#DC143C"
        fillTextColor="#D9FFF1"
        size="sm"
        radius={12}
        holdTime={HOLD_LOGOUT_MS}
        resetAfter={0}
        releaseTime={RELEASE_MS}
        pressScale={0.97}
        wave
        glow
        disabled={busy}
        onHold={handleHold}
      >
        Hold to log out
      </HoldButton>
      {error && (
        <div className="rounded px-2.5 py-1 text-xs font-medium" style={{ color: '#DC143C', backgroundColor: '#DC143C1F' }}>
          {error}
        </div>
      )}
    </div>
  );
}
