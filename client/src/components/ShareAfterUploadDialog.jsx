import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import KeyButton from './KeyButton';
import { DIALOG_FADE_MS } from '../config/uploadFlowTiming';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_RECIPIENTS = 5;

function TrashIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <polyline points="3 6 5 6 21 6" />
      <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
      <path d="M10 11v6" />
      <path d="M14 11v6" />
    </svg>
  );
}

export default function ShareAfterUploadDialog({
  batch,
  currentUserEmail = '',
  onConfirm,
  onSkip,
}) {
  const [rows, setRows] = useState([{ id: 'r1', email: '', permission: 'view', error: '' }]);
  const [visible, setVisible] = useState(false);
  const panelRef = useRef(null);
  const firstInputRef = useRef(null);
  const closingRef = useRef(false);

  const reduced =
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const fadeMs = reduced ? 100 : DIALOG_FADE_MS;

  const closeWithFade = useCallback(
    (cb) => {
      if (closingRef.current) return;
      closingRef.current = true;
      setVisible(false);
      setTimeout(() => {
        closingRef.current = false;
        cb();
      }, fadeMs);
    },
    [fadeMs]
  );

  useEffect(() => {
    if (!batch) {
      setVisible(false);
      return undefined;
    }
    closingRef.current = false;
    setRows([{ id: 'r1', email: '', permission: 'view', error: '' }]);

    const raf = requestAnimationFrame(() => setVisible(true));
    const focusTimer = setTimeout(() => firstInputRef.current?.focus(), fadeMs);

    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeWithFade(onSkip);
        return;
      }
      if (e.key === 'Tab' && panelRef.current) {
        const focusables = panelRef.current.querySelectorAll(
          'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(focusTimer);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [batch, fadeMs, closeWithFade, onSkip]);

  if (!batch) return null;

  function addRow() {
    if (rows.length >= MAX_RECIPIENTS) return;
    setRows((prev) => [
      ...prev,
      { id: `r-${Date.now()}-${prev.length}`, email: '', permission: 'view', error: '' },
    ]);
  }

  function removeRow(id) {
    if (rows.length <= 1) return;
    setRows((prev) => prev.filter((r) => r.id !== id));
  }

  function updateRow(id, patch) {
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch, error: '' } : r)));
  }

  function handleSubmit(e) {
    e.preventDefault();
    const seen = new Set();
    const me = currentUserEmail.trim().toLowerCase();
    let hasError = false;

    const validated = rows.map((r) => {
      const email = r.email.trim().toLowerCase();
      if (!EMAIL_RE.test(email)) {
        hasError = true;
        return { ...r, error: 'Enter a valid email address' };
      }
      if (me && email === me) {
        hasError = true;
        return { ...r, error: 'You already own these files' };
      }
      if (seen.has(email)) {
        hasError = true;
        return { ...r, error: 'Duplicate email' };
      }
      seen.add(email);
      return { ...r, email, error: '' };
    });

    setRows(validated);
    if (hasError) return;

    const payload = validated.map((r) => ({ email: r.email, permission: r.permission }));
    closeWithFade(() => onConfirm(batch.batchId, payload));
  }

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{
        backgroundColor: visible ? '#14171ACC' : 'rgba(20, 23, 26, 0)',
        transition: `background-color ${fadeMs}ms ease`,
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="share-after-upload-title"
    >
      <div
        ref={panelRef}
        className="w-[min(520px,94vw)] rounded-[14px] border border-[#262B31] bg-[#1C2024] p-5"
        style={{
          opacity: visible ? 1 : 0,
          transform: reduced ? 'none' : visible ? 'translateY(0)' : 'translateY(8px)',
          transition: reduced
            ? `opacity ${fadeMs}ms ease`
            : `opacity ${fadeMs}ms ease, transform ${fadeMs}ms ease`,
        }}
      >
        <h2 id="share-after-upload-title" className="mb-1 text-xl font-bold text-[#D9FFF1]">
          Share your uploads?
        </h2>
        <p className="mb-4 text-sm text-[#D9FFF199]">
          {batch.count} file{batch.count > 1 ? 's are' : ' is'} uploading. Choose who can access{' '}
          {batch.count > 1 ? 'them' : 'it'}. They stay private unless you share.
        </p>

        <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-3">
          {rows.map((row, idx) => (
            <div key={row.id} className="flex flex-col gap-1">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <input
                  ref={idx === 0 ? firstInputRef : undefined}
                  type="email"
                  autoComplete="off"
                  placeholder="Recipient email"
                  value={row.email}
                  onChange={(e) => updateRow(row.id, { email: e.target.value })}
                  aria-label={`Recipient ${idx + 1} email`}
                  aria-invalid={Boolean(row.error)}
                  aria-describedby={row.error ? `${row.id}-err` : undefined}
                  className={`min-h-[44px] flex-1 rounded-[0.375rem] border bg-[#14171A] px-3 py-2 text-sm text-[#D9FFF1] placeholder-[#D9FFF166] outline-none ${
                    row.error
                      ? 'border-[#DC143C] ring-[3px] ring-[#DC143C1F]'
                      : 'border-[#262B31] focus:border-[#00E5A0] focus:ring-[3px] focus:ring-[#00E5A01F]'
                  }`}
                />
                <select
                  value={row.permission}
                  onChange={(e) => updateRow(row.id, { permission: e.target.value })}
                  aria-label={`Recipient ${idx + 1} permission`}
                  className="min-h-[44px] rounded-[0.375rem] border border-[#262B31] bg-[#14171A] px-3 py-2 text-sm text-[#D9FFF1] outline-none focus:border-[#00E5A0]"
                >
                  <option value="view">View only</option>
                  <option value="download">Can download</option>
                </select>
                {rows.length > 1 && (
                  <button
                    type="button"
                    onClick={() => removeRow(row.id)}
                    aria-label={`Remove recipient ${idx + 1}`}
                    className="flex h-10 w-10 flex-none cursor-pointer items-center justify-center rounded-md border-0 bg-transparent text-[#D9FFF199] transition-colors hover:text-[#DC143C]"
                  >
                    <TrashIcon />
                  </button>
                )}
              </div>
              {row.error && (
                <p id={`${row.id}-err`} className="m-0 text-xs text-[#DC143C]">
                  {row.error}
                </p>
              )}
            </div>
          ))}

          {rows.length < MAX_RECIPIENTS && (
            <div>
              <button
                type="button"
                onClick={addRow}
                className="cursor-pointer border-0 bg-transparent p-0 text-xs font-medium text-[#00E5A0] hover:underline"
              >
                + Add another person
              </button>
            </div>
          )}

          <div className="mt-2 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <KeyButton onClick={() => closeWithFade(onSkip)} variant="danger" className="w-full sm:w-auto">
              Skip, keep private
            </KeyButton>
            <KeyButton type="submit" variant="primary" className="w-full sm:w-auto">
              Share
            </KeyButton>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
}
