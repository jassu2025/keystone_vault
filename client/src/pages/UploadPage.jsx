import { useRef, useState } from 'react';
import { api } from '../api';
import UploadCard from '../components/UploadCard';
import FillButton from '../components/FillButton';
import KeyButton from '../components/KeyButton';
import { FILL_ANIM_MS, RELEASE_MS } from '../config/buttonTiming';

function UploadIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
      <polyline points="17 8 12 3 7 8" />
      <line x1="12" y1="3" x2="12" y2="15" />
    </svg>
  );
}

const CONCURRENCY = 3;

export default function UploadPage() {
  const [entries, setEntries] = useState([]);
  const [uploading, setUploading] = useState(false);
  const [announcement, setAnnouncement] = useState('');
  const [batchDone, setBatchDone] = useState(false);
  const busyRef = useRef(false);
  const inputRef = useRef(null);

  function updateEntry(id, patch) {
    setEntries((prev) => prev.map((e) => (e.id === id ? { ...e, ...patch } : e)));
  }

  function handleAddEntries(newEntries) {
    setBatchDone(false);
    setEntries((prev) => [...prev, ...newEntries]);
    setAnnouncement(`${newEntries.length} file${newEntries.length > 1 ? 's' : ''} added`);
  }

  function handleUpdateTitle(id, title) {
    updateEntry(id, { title });
  }

  function handleRemoveEntry(id) {
    if (busyRef.current) return;
    setEntries((prev) => prev.filter((e) => e.id !== id));
    setAnnouncement('File removed');
  }

  function handleClearAll() {
    if (busyRef.current) return;
    setEntries([]);
    setBatchDone(false);
    if (inputRef.current) inputRef.current.value = '';
    setAnnouncement('All files cleared');
  }

  async function uploadSingle(entry, retried429 = false) {
    updateEntry(entry.id, { status: 'uploading', progress: 0, error: '' });
    try {
      const formData = new FormData();
      formData.append('title', entry.title.trim());
      formData.append('file', entry.file);

      const res = await api.post('/documents', formData, {
        onUploadProgress: (evt) => {
          if (evt.total) {
            const pct = Math.min(100, Math.round((evt.loaded * 100) / evt.total));
            updateEntry(entry.id, { progress: pct });
          }
        },
      });

      updateEntry(entry.id, {
        status: 'uploaded',
        progress: 100,
        documentId: res.data.document?.id || null,
      });
      return true;
    } catch (err) {
      if (err.response?.status === 429 && !retried429) {
        await new Promise((r) => setTimeout(r, 3000));
        return uploadSingle(entry, true);
      }
      const msg = err.response?.data?.error || err.message || 'Upload failed';
      updateEntry(entry.id, { status: 'error', error: msg });
      return false;
    }
  }

  async function runBatch(targets) {
    if (busyRef.current || targets.length === 0) return;
    busyRef.current = true;
    setUploading(true);
    setBatchDone(false);

    let nextIndex = 0;
    let completed = 0;

    async function worker() {
      while (nextIndex < targets.length) {
        const current = targets[nextIndex];
        nextIndex += 1;
        await uploadSingle(current);
        completed += 1;
        setAnnouncement(`${completed} of ${targets.length} uploaded`);
      }
    }

    const workers = Array.from({ length: Math.min(CONCURRENCY, targets.length) }, () => worker());
    await Promise.all(workers);

    busyRef.current = false;
    setUploading(false);
    setBatchDone(true);
  }

  const pendingOrFailed = entries.filter((e) => e.status === 'pending' || e.status === 'error');
  const uploadedCount = entries.filter((e) => e.status === 'uploaded').length;
  const failedCount = entries.filter((e) => e.status === 'error').length;
  const allTitlesValid = entries.length > 0 && entries.every((e) => e.title.trim().length > 0);
  const canUpload = !uploading && pendingOrFailed.length > 0 && allTitlesValid;
  const allSucceeded = batchDone && entries.length > 0 && failedCount === 0 && uploadedCount === entries.length;

  const uploadLabel =
    pendingOrFailed.length <= 1 ? 'Upload file' : `Upload ${pendingOrFailed.length} files`;

  return (
    <div className="mx-auto flex w-full max-w-[600px] flex-col items-center gap-4 py-4">
      <h1 className="text-center text-2xl font-bold text-[#D9FFF1]">Upload Documents</h1>

      <UploadCard
        entries={entries}
        onAddEntries={handleAddEntries}
        onUpdateTitle={handleUpdateTitle}
        onRemoveEntry={handleRemoveEntry}
        onRetryEntry={(id) => {
          const target = entries.find((e) => e.id === id);
          if (target) runBatch([target]);
        }}
        uploading={uploading}
        announcement={announcement}
        inputRef={inputRef}
      />

      {uploading && (
        <p className="text-sm font-medium tabular-nums text-[#00E5A0]">
          Uploading {uploadedCount + 1} of {entries.length}...
        </p>
      )}

      {batchDone && !uploading && (
        <div className="flex flex-col items-center gap-2 text-center">
          <p className={failedCount > 0 ? 'text-sm text-[#DC143C]' : 'text-sm text-[#00E5A0]'}>
            {uploadedCount} uploaded, {failedCount} failed
          </p>
          {allSucceeded && (
            <KeyButton to="/documents">Go to My Documents</KeyButton>
          )}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-center gap-3">
        {entries.length > 0 && (
          <KeyButton onClick={handleClearAll} disabled={uploading} variant="danger">
            Clear all
          </KeyButton>
        )}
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
          disabled={!canUpload}
          aria-label={uploadLabel}
          onPress={() => runBatch(pendingOrFailed)}
        >
          {uploadLabel}
        </FillButton>
      </div>
    </div>
  );
}
