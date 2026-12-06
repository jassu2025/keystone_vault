import { useState } from 'react';
import HoldButton from '../HoldButton';
import { HOLD_REVOKE_MS, RELEASE_MS } from '../../config/buttonTiming';

function ShieldOffIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M19.69 14a6.9 6.9 0 0 0 .31-2V5l-8-3-3.16 1.18" />
      <path d="M4.73 4.73L4 5v7c0 6 8 10 8 10a20.29 20.29 0 0 0 5.62-4.38" />
      <line x1="1" y1="1" x2="23" y2="23" />
    </svg>
  );
}

export default function RevokeButton({ documentId, userId, onRevoked }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function handleHold() {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const res = await fetch(`/api/documents/${documentId}/share/${userId}`, {
        method: 'DELETE',
        credentials: 'include',
        headers: {
          'X-Requested-With': 'keystone',
        },
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || 'Failed to revoke access');
      }
      onRevoked?.(userId);
    } catch (err) {
      setError(err.message || 'Failed to revoke access');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="inline-flex flex-col items-end gap-1.5">
      <HoldButton
        doneLabel="Revoked"
        icon={<ShieldOffIcon />}
        backgroundColor="#1C2024"
        textColor="#D9FFF1"
        fillColor="#DC143C"
        fillTextColor="#D9FFF1"
        size="md"
        radius={12}
        holdTime={HOLD_REVOKE_MS}
        resetAfter={0}
        releaseTime={RELEASE_MS}
        pressScale={0.97}
        wave
        glow
        disabled={busy}
        onHold={handleHold}
      >
        Hold to revoke
      </HoldButton>
      {error && (
        <div className="rounded px-2.5 py-1 text-xs font-medium" style={{ color: '#DC143C', backgroundColor: '#DC143C1F' }}>
          {error}
        </div>
      )}
    </div>
  );
}
