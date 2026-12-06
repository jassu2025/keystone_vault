import { useState } from 'react';
import FillButton from '../FillButton';
import { FILL_ANIM_MS, RELEASE_MS } from '../../config/buttonTiming';

function UserPlusIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
      <circle cx="8.5" cy="7" r="4" />
      <line x1="20" y1="8" x2="20" y2="14" />
      <line x1="23" y1="11" x2="17" y2="11" />
    </svg>
  );
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function ShareButton({
  documentId,
  email,
  permission,
  existingShares = [],
  onShared,
  onBusyChange,
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [doneLabel, setDoneLabel] = useState('Shared');

  const normalizedEmail = email.trim().toLowerCase();
  const isValidEmail = EMAIL_RE.test(normalizedEmail);

  async function handlePress() {
    if (busy || !isValidEmail) return;
    const alreadyShared = existingShares.some((s) => s.email.toLowerCase() === normalizedEmail);
    setDoneLabel(alreadyShared ? 'Permission updated' : 'Shared');
    setBusy(true);
    onBusyChange?.(true);
    setError('');
    try {
      const res = await fetch(`/api/documents/${documentId}/share`, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'keystone',
        },
        body: JSON.stringify({ email: normalizedEmail, permission }),
      });
      if (!res.ok) {
        if (res.status === 404) {
          throw new Error('Could not share with that user');
        }
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || 'Could not share with that user');
      }
      await onShared?.(alreadyShared);
    } catch (err) {
      setError(err.message || 'Could not share with that user');
      throw err;
    } finally {
      setBusy(false);
      onBusyChange?.(false);
    }
  }

  return (
    <div className="inline-flex flex-col items-start gap-1.5">
      <FillButton
        doneLabel={doneLabel}
        icon={<UserPlusIcon />}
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
        disabled={busy || !isValidEmail}
        aria-label="Share document"
        onPress={handlePress}
      >
        Share
      </FillButton>
      {error && (
        <div className="rounded px-2.5 py-1 text-xs font-medium" style={{ color: '#DC143C', backgroundColor: '#DC143C1F' }}>
          {error}
        </div>
      )}
    </div>
  );
}
