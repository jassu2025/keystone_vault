import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api';
import { useUploads } from '../uploads/useUploads';
import KeyButton from '../components/KeyButton';
import VaultList from '../components/VaultList';
import ShareAfterUploadDialog from '../components/ShareAfterUploadDialog';
import { DIALOG_DELAY_MS, SUCCESS_BANNER_MS } from '../config/uploadFlowTiming';
import { fileIcon } from '../utils/fileIcon';

const stopRowEvent = (e) => e.stopPropagation();

function TrashIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <polyline points="3 6 5 6 21 6" />
      <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
      <path d="M10 11v6" />
      <path d="M14 11v6" />
    </svg>
  );
}

export default function MyDocumentsPage({ user }) {
  const [docs, setDocs] = useState([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [doneBanner, setDoneBanner] = useState('');
  const [dialogReady, setDialogReady] = useState(false);
  const {
    jobs,
    refreshVersion,
    pendingShareBatch,
    setSharePlan,
    dismissShareDialog,
    retry,
    retryShare,
    remove,
    clearFinished,
  } = useUploads();
  const navigate = useNavigate();
  const debounceRef = useRef(0);

  const fetchDocs = useCallback(() => {
    api
      .get('/documents')
      .then((res) => setDocs(res.data.documents))
      .catch((err) => setError(err.response?.data?.error || 'Failed to load documents'))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    fetchDocs();
  }, [fetchDocs]);

  useEffect(() => {
    if (refreshVersion === 0) return undefined;
    clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(fetchDocs, 350);
    return () => clearTimeout(debounceRef.current);
  }, [refreshVersion, fetchDocs]);

  const visibleJobs = jobs.filter(
    (j) => j.status !== 'done' || j.shareResults.some((sr) => sr.state === 'failed')
  );
  const doneCount = jobs.filter((j) => j.status === 'done').length;

  useEffect(() => {
    if (!pendingShareBatch) {
      setDialogReady(false);
      return undefined;
    }
    const timer = setTimeout(() => setDialogReady(true), DIALOG_DELAY_MS);
    return () => clearTimeout(timer);
  }, [pendingShareBatch]);

  useEffect(() => {
    if (!pendingShareBatch && jobs.length > 0 && visibleJobs.length === 0 && doneCount === jobs.length) {
      const sharedCount = jobs[0]?.shareResults?.filter((sr) => sr.state === 'shared').length || 0;
      const summary =
        sharedCount > 0
          ? `${doneCount} file${doneCount > 1 ? 's' : ''} uploaded and shared with ${sharedCount} ${sharedCount === 1 ? 'person' : 'people'}`
          : `${doneCount} file${doneCount > 1 ? 's' : ''} uploaded`;
      setDoneBanner(summary);
      clearFinished();
      const timer = setTimeout(() => setDoneBanner(''), SUCCESS_BANNER_MS);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [pendingShareBatch, jobs, visibleJobs.length, doneCount, clearFinished]);

  return (
    <div className="flex flex-col gap-4">
      <ShareAfterUploadDialog
        batch={dialogReady ? pendingShareBatch : null}
        currentUserEmail={user?.email || ''}
        onConfirm={setSharePlan}
        onSkip={dismissShareDialog}
      />

      {visibleJobs.length > 0 && (
        <div className="card">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="m-0 text-lg font-bold text-[#D9FFF1]">
                Uploading {Math.min(doneCount + 1, jobs.length)} of {jobs.length}
              </h2>
              <p className="meta m-0">Keep this tab open until uploads finish.</p>
            </div>
          </div>

          <ul className="m-0 flex list-none flex-col gap-2 p-0">
            {visibleJobs.map((job, idx) => {
              const failedShares = job.shareResults.filter((sr) => sr.state === 'failed');
              const sharedCount = job.shareResults.filter((sr) => sr.state === 'shared').length;
              const pendingShare = job.shareResults.find((sr) => sr.state === 'pending');

              return (
                <li
                  key={job.id}
                  style={{ animationDelay: `${Math.min(idx * 80, 400)}ms` }}
                  className="flex flex-col gap-2 rounded-[10px] border border-[#262B31] bg-[#14171A] px-3 py-2"
                >
                  <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className="grid h-8 w-8 flex-none place-items-center rounded-full bg-[#00E5A01F]">
                        {fileIcon(job.file.type)}
                      </span>
                      <div className="min-w-0">
                        <div className="truncate text-sm font-semibold text-[#D9FFF1]">{job.title}</div>
                        <div className="meta truncate">
                          {job.status === 'queued' && 'Waiting'}
                          {job.status === 'uploading' && `Uploading ${job.progress}%`}
                          {job.status === 'sharing' &&
                            (pendingShare ? `Sharing with ${pendingShare.email}...` : 'Sharing...')}
                          {job.status === 'done' && sharedCount > 0 && (
                            <span className="text-[#00E5A0]">
                              Shared with {sharedCount} {sharedCount === 1 ? 'person' : 'people'}
                            </span>
                          )}
                          {job.status === 'failed' && (
                            <span className="text-[#DC143C]">Failed: {job.error}</span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div
                      className="flex flex-none items-center gap-2"
                      onClick={stopRowEvent}
                      onPointerDown={stopRowEvent}
                      onKeyDown={stopRowEvent}
                    >
                      {job.status === 'uploading' && (
                        <div
                          role="progressbar"
                          aria-valuenow={job.progress}
                          aria-valuemin={0}
                          aria-valuemax={100}
                          className="h-1.5 w-24 overflow-hidden rounded-full bg-[#262B31]"
                        >
                          <div className="h-full bg-[#00E5A0]" style={{ width: `${job.progress}%` }} />
                        </div>
                      )}
                      {job.status === 'failed' && (
                        <KeyButton onClick={() => retry(job.id)} className="min-h-[34px] px-3 text-xs">
                          Retry
                        </KeyButton>
                      )}
                      {job.status !== 'uploading' && job.status !== 'sharing' && (
                        <button
                          type="button"
                          onClick={() => remove(job.id)}
                          aria-label={`Remove ${job.title}`}
                          className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-md border-0 bg-transparent text-[#D9FFF199] transition-colors hover:text-[#DC143C]"
                        >
                          <TrashIcon />
                        </button>
                      )}
                    </div>
                  </div>

                  {failedShares.length > 0 && (
                    <div className="flex flex-col gap-1 border-t border-[#262B31] pt-1.5">
                      {failedShares.map((sr) => (
                        <div key={sr.email} className="flex items-center justify-between gap-2 text-xs">
                          <span className="text-[#DC143C]">Could not share with {sr.email}</span>
                          <KeyButton
                            onClick={() => retryShare(job.id, sr.email)}
                            className="min-h-[30px] px-2.5 text-xs"
                          >
                            Retry
                          </KeyButton>
                        </div>
                      ))}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {doneBanner && (
        <div
          role="status"
          aria-live="polite"
          className="rounded-xl border border-[#00E5A0] bg-[#00E5A01F] px-4 py-2.5 text-sm font-semibold text-[#00E5A0]"
        >
          {doneBanner}
        </div>
      )}

      <div className="card">
        <div className="actions-row" style={{ justifyContent: 'space-between', marginBottom: '1rem' }}>
          <h1 style={{ margin: 0 }}>My Documents</h1>
          <KeyButton to="/upload">Upload Document</KeyButton>
        </div>
        {loading && (
          <div className="flex flex-col gap-2.5">
            <div className="h-14 w-full animate-pulse rounded-xl bg-[#262B31]" />
            <div className="h-14 w-full animate-pulse rounded-xl bg-[#262B31]" />
          </div>
        )}
        {error && <p className="error-text">{error}</p>}
        {!loading && docs.length === 0 && <p className="meta">You have not uploaded any documents yet.</p>}
        {!loading && docs.length > 0 && (
          <VaultList
            items={docs}
            maxHeight="60vh"
            onItemSelect={(doc) => navigate(`/documents/${doc.id}`)}
            renderItem={(doc) => (
              <div className="flex w-full flex-col justify-between gap-3 sm:flex-row sm:items-center">
                <div className="flex min-w-0 items-center gap-3">
                  <span className="grid h-9 w-9 flex-none place-items-center rounded-lg bg-[#00E5A01F]">
                    {fileIcon(doc.mimeType)}
                  </span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <strong className="truncate text-[#D9FFF1]">{doc.title}</strong>
                      <span className="badge">Owner</span>
                    </div>
                    <div className="meta truncate">
                      {doc.originalName} • {doc.mimeType} • {(doc.size / 1024).toFixed(1)} KB
                    </div>
                  </div>
                </div>
                <span
                  className="flex flex-none items-center gap-2"
                  onClick={stopRowEvent}
                  onPointerDown={stopRowEvent}
                  onKeyDown={stopRowEvent}
                >
                  <KeyButton to={`/documents/${doc.id}`} ariaLabel={`Open ${doc.title}`}>
                    Open
                  </KeyButton>
                </span>
              </div>
            )}
          />
        )}
      </div>
    </div>
  );
}
