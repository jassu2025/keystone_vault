import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { fileIcon } from '../utils/fileIcon';
import KeyButton from './KeyButton';

export const MAX_FILES = 10;
const ALLOWED_TYPES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'text/plain',
]);
const MAX_BYTES = 10 * 1024 * 1024;

function stripExtension(filename) {
  const idx = filename.lastIndexOf('.');
  return idx > 0 ? filename.slice(0, idx) : filename;
}

function CloudUploadIcon() {
  return (
    <svg
      width="64"
      height="64"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="text-[#00E5A0]"
      aria-hidden="true"
    >
      <path d="M4 14.899A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 2.5 8.242" />
      <path d="M12 12v9" />
      <path d="m16 16-4-4-4 4" />
    </svg>
  );
}

function TrashIcon() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <polyline points="3 6 5 6 21 6" />
      <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
      <path d="M10 11v6" />
      <path d="M14 11v6" />
    </svg>
  );
}

export default function UploadCard({
  entries,
  onAddEntries,
  onUpdateTitle,
  onRemoveEntry,
  onRetryEntry,
  uploading = false,
  announcement = '',
  inputRef: externalInputRef,
}) {
  const [dragOver, setDragOver] = useState(false);
  const [batchNotice, setBatchNotice] = useState('');
  const [rejectedList, setRejectedList] = useState([]);
  const internalRef = useRef(null);
  const inputRef = externalInputRef || internalRef;

  function processFiles(fileList) {
    setBatchNotice('');
    setRejectedList([]);
    if (!fileList || fileList.length === 0) return;

    const incoming = Array.from(fileList);
    const existingKeys = new Set(
      entries.map((e) => `${e.file.name}|${e.file.size}|${e.file.lastModified}`)
    );

    const accepted = [];
    const rejected = [];
    let skippedOverflow = 0;
    let skippedDup = 0;

    for (const file of incoming) {
      const key = `${file.name}|${file.size}|${file.lastModified}`;
      if (existingKeys.has(key)) {
        skippedDup += 1;
        continue;
      }
      if (!ALLOWED_TYPES.has(file.type)) {
        rejected.push(`${file.name}: Only PDF, PNG, JPG or TXT files are allowed`);
        continue;
      }
      if (file.size === 0) {
        rejected.push(`${file.name}: The file is empty`);
        continue;
      }
      if (file.size > MAX_BYTES) {
        rejected.push(`${file.name}: File is larger than 10 MB`);
        continue;
      }
      if (entries.length + accepted.length >= MAX_FILES) {
        skippedOverflow += 1;
        continue;
      }
      existingKeys.add(key);
      accepted.push({
        id: `${key}|${Math.random().toString(36).slice(2, 8)}`,
        file,
        title: stripExtension(file.name).slice(0, 120),
        status: 'pending', // pending | uploading | uploaded | error
        progress: 0,
        error: '',
        documentId: null,
      });
    }

    const notices = [];
    if (skippedOverflow > 0) {
      notices.push(`You can upload up to ${MAX_FILES} files at a time (${skippedOverflow} were skipped)`);
    }
    if (skippedDup > 0) {
      notices.push(`${skippedDup} duplicate file${skippedDup > 1 ? 's' : ''} skipped`);
    }
    if (notices.length > 0) setBatchNotice(notices.join('. '));
    if (rejected.length > 0) setRejectedList(rejected);

    if (accepted.length > 0) {
      onAddEntries?.(accepted);
    }
  }

  function handleDrop(e) {
    e.preventDefault();
    setDragOver(false);
    if (uploading) return;
    processFiles(e.dataTransfer?.files);
  }

  return (
    <div className="mx-auto flex w-full max-w-[min(560px,94vw)] flex-col gap-2.5 rounded-[12px] border border-[#262B31] bg-[#1C2024F2] p-3 shadow-[0_0_40px_#00E5A01F] focus-within:outline-2 focus-within:outline-[#00E5A0] focus-within:outline-offset-[3px] motion-reduce:shadow-none">
      <input
        ref={inputRef}
        id="file"
        type="file"
        multiple
        accept=".pdf,.png,.jpg,.jpeg,.txt,application/pdf,image/png,image/jpeg,text/plain"
        disabled={uploading}
        onChange={(e) => processFiles(e.target.files)}
        className="sr-only"
      />

      <label
        htmlFor="file"
        onDragEnter={(e) => {
          e.preventDefault();
          if (!uploading) setDragOver(true);
        }}
        onDragOver={(e) => {
          e.preventDefault();
          if (!uploading) setDragOver(true);
        }}
        onDragLeave={(e) => {
          e.preventDefault();
          setDragOver(false);
        }}
        onDrop={handleDrop}
        className={`relative flex min-h-[168px] cursor-pointer flex-col items-center justify-center rounded-[10px] border-2 px-4 py-4 text-center transition-colors duration-150 motion-reduce:transition-none ${
          dragOver
            ? 'border-solid border-[#00E5A0] bg-[#00E5A01F]'
            : 'border-dashed border-[#00E5A099] bg-[#00E5A00D]'
        } ${uploading ? 'pointer-events-none opacity-60' : ''}`}
      >
        <span className="absolute top-2.5 right-2.5 rounded-full border border-[#00E5A0] bg-[#14171A] px-2.5 py-0.5 text-xs font-semibold tabular-nums text-[#00E5A0]">
          {entries.length} / {MAX_FILES}
        </span>
        <CloudUploadIcon />
        <span className="mt-2 text-sm font-medium text-[#D9FFF1]">
          {dragOver ? 'Drop to select' : 'Browse or drop up to 10 files'}
        </span>
        <span className="mt-1 text-xs text-[#D9FFF199]">
          PDF, PNG, JPG or TXT, up to 10 MB each
        </span>
      </label>

      {(batchNotice || rejectedList.length > 0) && (
        <div
          role="alert"
          className="flex flex-col gap-1 rounded-md border border-[#DC143C66] bg-[#DC143C1F] px-3 py-2 text-xs text-[#DC143C]"
        >
          {batchNotice && <div>{batchNotice}</div>}
          {rejectedList.map((msg) => (
            <div key={msg}>{msg}</div>
          ))}
        </div>
      )}

      {entries.length > 0 && (
        <ul className="m-0 flex max-h-[240px] list-none flex-col gap-2 overflow-y-auto p-0 pr-1">
          {entries.map((entry) => {
            const isRowUploading = entry.status === 'uploading';
            const isUploaded = entry.status === 'uploaded';
            const isError = entry.status === 'error';
            return (
              <li
                key={entry.id}
                className="flex flex-col gap-1.5 rounded-[10px] border border-[#262B31] bg-[#14171A] px-2.5 py-2 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex min-w-0 flex-1 items-center gap-2.5">
                  <span className="grid h-8 w-8 flex-none place-items-center rounded-full bg-[#00E5A01F]">
                    {fileIcon(entry.file.type)}
                  </span>
                  <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <input
                      type="text"
                      value={entry.title}
                      onChange={(e) => onUpdateTitle?.(entry.id, e.target.value)}
                      maxLength={120}
                      disabled={isRowUploading || isUploaded}
                      aria-label={`Title for ${entry.file.name}`}
                      placeholder="Document title"
                      className="w-full rounded border border-[#262B31] bg-[#1C2024] px-2 py-1 text-xs font-medium text-[#D9FFF1] outline-none focus:border-[#00E5A0] disabled:opacity-60"
                    />
                    <span className="truncate text-[11px] tabular-nums text-[#D9FFF199]">
                      {entry.file.name} • {(entry.file.size / 1024).toFixed(1)} KB
                    </span>
                  </div>
                </div>

                <div className="flex flex-none flex-wrap items-center gap-2 sm:justify-end">
                  {isRowUploading && (
                    <div className="flex items-center gap-2">
                      <div
                        role="progressbar"
                        aria-valuenow={entry.progress}
                        aria-valuemin={0}
                        aria-valuemax={100}
                        className="h-1.5 w-20 overflow-hidden rounded-full bg-[#262B31]"
                      >
                        <div
                          className="h-full bg-[#00E5A0]"
                          style={{ width: `${entry.progress}%` }}
                        />
                      </div>
                      <span className="text-xs tabular-nums text-[#00E5A0]">
                        {entry.progress}%
                      </span>
                    </div>
                  )}

                  {isUploaded && (
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-[#00E5A0]">✓ Uploaded</span>
                      {entry.documentId && (
                        <Link
                          to={`/documents/${entry.documentId}`}
                          className="text-xs font-medium text-[#00E5A0] hover:underline"
                        >
                          Details
                        </Link>
                      )}
                    </div>
                  )}

                  {isError && (
                    <div className="flex items-center gap-2">
                      <span className="max-w-[140px] truncate text-xs text-[#DC143C]" title={entry.error}>
                        {entry.error}
                      </span>
                      <KeyButton
                        onClick={() => onRetryEntry?.(entry.id)}
                        disabled={uploading}
                        className="min-h-[32px] px-2.5 text-xs"
                      >
                        Retry
                      </KeyButton>
                    </div>
                  )}

                  {!isUploaded && (
                    <button
                      type="button"
                      onClick={() => onRemoveEntry?.(entry.id)}
                      disabled={isRowUploading || uploading}
                      aria-label={`Remove ${entry.file.name}`}
                      className="flex h-7 w-7 flex-none cursor-pointer items-center justify-center rounded-md border-0 bg-transparent text-[#D9FFF199] transition-colors hover:text-[#DC143C] focus-visible:outline-2 focus-visible:outline-[#00E5A0] disabled:pointer-events-none disabled:opacity-40"
                    >
                      <TrashIcon />
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <span className="sr-only" aria-live="polite">
        {announcement}
      </span>
    </div>
  );
}
