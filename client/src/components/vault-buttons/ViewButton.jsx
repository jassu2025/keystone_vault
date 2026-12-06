import { useCallback, useEffect, useState } from 'react';
import { api } from '../../api';
import FillButton from '../FillButton';
import FileViewerModal from '../FileViewerModal';
import { FILL_ANIM_MS, RELEASE_MS } from '../../config/buttonTiming';

function EyeIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

export default function ViewButton({ documentId, mimeType, title }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [viewer, setViewer] = useState(null);

  useEffect(() => {
    return () => {
      if (viewer?.url) {
        URL.revokeObjectURL(viewer.url);
      }
    };
  }, [viewer]);

  const closeViewer = useCallback(() => {
    setViewer((prev) => {
      if (prev?.url) URL.revokeObjectURL(prev.url);
      return null;
    });
  }, []);

  async function handlePress() {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const res = await api.get(`/documents/${documentId}/view`, {
        responseType: 'blob',
      });
      const resolvedMime = res.headers['content-type'] || mimeType || res.data.type;
      const blob = new Blob([res.data], { type: resolvedMime });
      if (resolvedMime === 'text/plain') {
        const text = await blob.text();
        setViewer({ text, mimeType: resolvedMime });
      } else {
        const url = URL.createObjectURL(blob);
        setViewer({ url, mimeType: resolvedMime });
      }
    } catch (err) {
      const msg = err.response?.data?.error || err.message || 'Failed to open document';
      setError(msg);
      throw err;
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="inline-flex flex-col items-start gap-1.5">
        <FillButton
          doneLabel="Opening"
          icon={<EyeIcon />}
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
          aria-label={title ? `View ${title}` : 'View document'}
          onPress={handlePress}
        >
          View
        </FillButton>
        {error && (
          <div className="rounded px-2.5 py-1 text-xs font-medium" style={{ color: '#DC143C', backgroundColor: '#DC143C1F' }}>
            {error}
          </div>
        )}
      </div>

      <FileViewerModal viewer={viewer} title={title} onClose={closeViewer} />
    </>
  );
}
