import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import KeyButton from './KeyButton';

export default function FileViewerModal({ viewer, title, onClose }) {
  const panelRef = useRef(null);
  const previousFocusRef = useRef(null);

  useEffect(() => {
    if (!viewer) return undefined;
    previousFocusRef.current = document.activeElement;

    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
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
    const closeBtn = panelRef.current?.querySelector('button');
    closeBtn?.focus();

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      if (previousFocusRef.current && typeof previousFocusRef.current.focus === 'function') {
        previousFocusRef.current.focus();
      }
    };
  }, [viewer, onClose]);

  if (!viewer) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#14171ACC] p-4 backdrop-blur-[4px]"
      role="dialog"
      aria-modal="true"
      aria-label={title || 'Document viewer'}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={panelRef}
        className="flex max-h-[85vh] w-[min(900px,94vw)] flex-col overflow-hidden rounded-[14px] border border-[#262B31] bg-[#1C2024]"
      >
        <div className="flex items-center justify-between border-b border-[#262B31] px-4 py-3">
          <strong className="truncate pr-4 text-[#D9FFF1]">{title || 'Document'}</strong>
          <KeyButton onClick={onClose} ariaLabel="Close viewer">
            Close
          </KeyButton>
        </div>
        <div className="flex-1 overflow-auto p-4" style={{ minHeight: '55vh' }}>
          {viewer.mimeType === 'text/plain' ? (
            <pre className="overflow-auto whitespace-pre-wrap break-words rounded-lg bg-[#14171A] p-4 font-mono text-sm text-[#D9FFF1]">
              {viewer.text}
            </pre>
          ) : viewer.mimeType?.startsWith('image/') ? (
            <img
              src={viewer.url}
              alt={title || 'Document'}
              className="mx-auto max-h-[70vh] max-w-full object-contain"
            />
          ) : (
            <div className="flex flex-col gap-3">
              <iframe
                src={viewer.url}
                title={title || 'Document'}
                referrerPolicy="no-referrer"
                className="h-[68vh] w-full border-0"
              />
              <p className="text-center text-xs text-[#D9FFF199]">
                Your browser can&apos;t preview this PDF?{' '}
                <a
                  href={viewer.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-medium text-[#00E5A0] hover:underline"
                >
                  Open in new tab
                </a>
              </p>
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
