import { useRef, useState } from 'react';
import { api } from '../../api';
import FillButton from '../FillButton';
import { FILL_ANIM_MS, RELEASE_MS } from '../../config/buttonTiming';

function UploadIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
      <polyline points="17 8 12 3 7 8" />
      <line x1="12" y1="3" x2="12" y2="15" />
    </svg>
  );
}

export default function UploadButton({
  title,
  file,
  onUploaded,
  onBusyChange,
  onProgress,
  onError,
}) {
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);

  const ready = Boolean(file && title.trim().length > 0);

  async function handlePress() {
    if (busyRef.current || !ready) return;
    busyRef.current = true;
    setBusy(true);
    onBusyChange?.(true);
    onProgress?.(0);
    onError?.('');

    try {
      const formData = new FormData();
      formData.append('title', title.trim());
      formData.append('file', file);

      const res = await api.post('/documents', formData, {
        onUploadProgress: (evt) => {
          if (evt.total) {
            const pct = Math.min(100, Math.round((evt.loaded * 100) / evt.total));
            onProgress?.(pct);
          }
        },
      });

      onUploaded?.(res.data.document);
    } catch (err) {
      const msg = err.response?.data?.error || err.message || 'Upload failed';
      onError?.(msg);
      throw err;
    } finally {
      busyRef.current = false;
      setBusy(false);
      onBusyChange?.(false);
    }
  }

  return (
    <FillButton
      doneLabel="Uploaded"
      icon={<UploadIcon />}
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
      disabled={busy || !ready}
      aria-label="Upload document"
      onPress={handlePress}
    >
      Upload
    </FillButton>
  );
}
