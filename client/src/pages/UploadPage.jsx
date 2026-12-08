import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useUploads } from '../uploads/useUploads';
import UploadCard from '../components/UploadCard';
import FillButton from '../components/FillButton';
import KeyButton from '../components/KeyButton';
import { FILL_ANIM_MS, RELEASE_MS } from '../config/buttonTiming';
import { REDIRECT_DELAY_MS } from '../config/uploadFlowTiming';

function UploadIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
      <polyline points="17 8 12 3 7 8" />
      <line x1="12" y1="3" x2="12" y2="15" />
    </svg>
  );
}

export default function UploadPage() {
  const [entries, setEntries] = useState([]);
  const [announcement, setAnnouncement] = useState('');
  const [redirecting, setRedirecting] = useState(false);
  const { addFiles } = useUploads();
  const navigate = useNavigate();
  const inputRef = useRef(null);
  const submittedRef = useRef(false);
  const timerRef = useRef(0);

  useEffect(() => {
    return () => {
      clearTimeout(timerRef.current);
    };
  }, []);

  function handleAddEntries(newEntries) {
    setEntries((prev) => [...prev, ...newEntries]);
    setAnnouncement(`${newEntries.length} file${newEntries.length > 1 ? 's' : ''} added`);
  }

  function handleUpdateTitle(id, title) {
    setEntries((prev) => prev.map((e) => (e.id === id ? { ...e, title } : e)));
  }

  function handleRemoveEntry(id) {
    setEntries((prev) => prev.filter((e) => e.id !== id));
    setAnnouncement('File removed');
  }

  function handleClearAll() {
    setEntries([]);
    if (inputRef.current) inputRef.current.value = '';
    setAnnouncement('All files cleared');
  }

  const allTitlesValid = entries.length > 0 && entries.every((e) => e.title.trim().length > 0);
  const uploadLabel = entries.length <= 1 ? 'Upload file' : `Upload ${entries.length} files`;

  function handleUploadPress() {
    if (submittedRef.current || !allTitlesValid) return;
    submittedRef.current = true;
    setRedirecting(true);

    addFiles(entries.map((e) => ({ file: e.file, title: e.title })));
    setEntries([]);
    if (inputRef.current) inputRef.current.value = '';

    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const delay = reduced ? 300 : REDIRECT_DELAY_MS;

    timerRef.current = setTimeout(() => {
      navigate('/documents');
    }, delay);
  }

  return (
    <div className="mx-auto flex w-full max-w-[600px] flex-col items-center gap-4 py-4">
      <h1 className="text-center text-2xl font-bold text-[#D9FFF1]">Upload Documents</h1>

      <UploadCard
        entries={entries}
        onAddEntries={handleAddEntries}
        onUpdateTitle={handleUpdateTitle}
        onRemoveEntry={handleRemoveEntry}
        uploading={redirecting}
        announcement={announcement}
        inputRef={inputRef}
      />

      <div className="flex flex-col items-center gap-2">
        <div className="flex flex-wrap items-center justify-center gap-3">
          {entries.length > 0 && !redirecting && (
            <KeyButton onClick={handleClearAll} variant="danger">
              Clear all
            </KeyButton>
          )}
          <FillButton
            doneLabel="Queued"
            icon={<UploadIcon />}
            backgroundColor="#1C2024"
            textColor="#D9FFF1"
            fillColor="#00E5A0"
            fillTextColor="#14171A"
            size="md"
            radius={12}
            animationTime={FILL_ANIM_MS}
            resetAfter={0}
            releaseTime={RELEASE_MS}
            pressScale={0.97}
            wave
            glow
            disabled={redirecting || !allTitlesValid}
            aria-label={uploadLabel}
            onPress={handleUploadPress}
          >
            {uploadLabel}
          </FillButton>
        </div>
        {redirecting && (
          <p className="m-0 text-xs text-[#D9FFF199]">Starting your upload...</p>
        )}
      </div>
    </div>
  );
}
