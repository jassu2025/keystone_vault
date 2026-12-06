import { useState } from 'react';
import { api } from '../../api';
import FillButton from '../FillButton';
import { FILL_ANIM_MS, RELEASE_MS } from '../../config/buttonTiming';

function DownloadIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
      <polyline points="7 10 12 15 17 10" />
      <line x1="12" y1="15" x2="12" y2="3" />
    </svg>
  );
}

export default function DownloadButton({ documentId, originalName }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function handlePress() {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const res = await api.get(`/documents/${documentId}/download`, {
        responseType: 'blob',
      });
      const blob = new Blob([res.data], {
        type: res.headers['content-type'] || 'application/octet-stream',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = originalName || 'document';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      const msg = err.response?.data?.error || err.message || 'Failed to download document';
      setError(msg);
      throw err;
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="inline-flex flex-col items-start gap-1.5">
      <FillButton
        doneLabel="Downloaded"
        icon={<DownloadIcon />}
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
        aria-label={originalName ? `Download ${originalName}` : 'Download document'}
        onPress={handlePress}
      >
        Download
      </FillButton>
      {error && (
        <div className="rounded px-2.5 py-1 text-xs font-medium" style={{ color: '#DC143C', backgroundColor: '#DC143C1F' }}>
          {error}
        </div>
      )}
    </div>
  );
}
