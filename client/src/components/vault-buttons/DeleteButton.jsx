import { useState } from 'react';
import HoldButton from '../HoldButton';
import { HOLD_DELETE_MS, RELEASE_MS } from '../../config/buttonTiming';

function TrashIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <polyline points="3 6 5 6 21 6" />
      <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
      <path d="M10 11v6" />
      <path d="M14 11v6" />
      <path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" />
    </svg>
  );
}

export default function DeleteButton({ documentId, onDeleted }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function handleHold() {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const res = await fetch(`/api/documents/${documentId}`, {
        method: 'DELETE',
        credentials: 'include',
        headers: {
          'X-Requested-With': 'keystone',
        },
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || 'Failed to delete document');
      }
      onDeleted?.();
    } catch (err) {
      setError(err.message || 'Failed to delete document');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="inline-flex flex-col items-start gap-1.5">
      <HoldButton
        doneLabel="Deleted"
        icon={<TrashIcon />}
        backgroundColor="#1C2024"
        textColor="#D9FFF1"
        fillColor="#DC143C"
        fillTextColor="#D9FFF1"
        size="md"
        radius={12}
        holdTime={HOLD_DELETE_MS}
        resetAfter={0}
        releaseTime={RELEASE_MS}
        pressScale={0.97}
        wave
        glow
        disabled={busy}
        onHold={handleHold}
      >
        Hold to delete
      </HoldButton>
      {error && (
        <div className="rounded px-2.5 py-1 text-xs font-medium" style={{ color: '#DC143C', backgroundColor: '#DC143C1F' }}>
          {error}
        </div>
      )}
    </div>
  );
}
