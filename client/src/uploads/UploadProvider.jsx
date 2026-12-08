import { createContext, useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../api';

export const UploadContext = createContext(null);

const UPLOAD_CONCURRENCY = 3;
const SHARE_CONCURRENCY = 2;
const PROGRESS_THROTTLE_MS = 200;

function makeId() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function parseUploadResponse(data) {
  const id = data?.document?.id ?? data?.document?._id ?? data?._id ?? data?.id ?? null;
  if (!id || typeof id !== 'string') {
    throw new Error('Upload succeeded but server did not return a document id');
  }
  return id;
}

export function UploadProvider({ children }) {
  const [jobs, setJobs] = useState([]);
  const [refreshVersion, setRefreshVersion] = useState(0);
  const [pendingShareBatch, setPendingShareBatch] = useState(null);

  const jobsRef = useRef([]);
  const batchesRef = useRef(new Map());
  const activeUploadsRef = useRef(0);
  const activeSharesRef = useRef(0);
  const startedUploadsRef = useRef(new Set());
  const sentSharesRef = useRef(new Set());
  const sessionGenRef = useRef(0);
  const lastProgressAtRef = useRef(new Map());

  const setJobsSync = useCallback((updater) => {
    const next = typeof updater === 'function' ? updater(jobsRef.current) : updater;
    jobsRef.current = next;
    setJobs(next);
  }, []);

  const updateJob = useCallback(
    (id, patch) => {
      setJobsSync((prev) => prev.map((j) => (j.id === id ? { ...j, ...patch } : j)));
    },
    [setJobsSync]
  );

  const runSharesForJob = useCallback(
    async (jobId, documentId, recipients) => {
      const gen = sessionGenRef.current;
      if (!documentId || !recipients || recipients.length === 0) return;

      while (activeSharesRef.current >= SHARE_CONCURRENCY) {
        if (gen !== sessionGenRef.current) return;
        await new Promise((r) => setTimeout(r, 100));
      }
      if (gen !== sessionGenRef.current) return;

      activeSharesRef.current += 1;
      updateJob(jobId, { status: 'sharing' });

      try {
        for (const recipient of recipients) {
          if (gen !== sessionGenRef.current) return;
          const email = recipient.email.trim().toLowerCase();
          const permission = recipient.permission;
          const shareKey = `${documentId}|${email}`;
          if (sentSharesRef.current.has(shareKey)) continue;
          sentSharesRef.current.add(shareKey);

          const sendShare = async (retried429 = false) => {
            try {
              await api.post(`/documents/${documentId}/share`, { email, permission });
              if (gen !== sessionGenRef.current) return;
              setJobsSync((prev) =>
                prev.map((j) =>
                  j.id === jobId
                    ? {
                        ...j,
                        shareResults: j.shareResults.map((sr) =>
                          sr.email === email ? { ...sr, state: 'shared', error: '' } : sr
                        ),
                      }
                    : j
                )
              );
            } catch (err) {
              if (gen !== sessionGenRef.current) return;
              if (err.response?.status === 429 && !retried429) {
                await new Promise((r) => setTimeout(r, 3000));
                if (gen !== sessionGenRef.current) return;
                return sendShare(true);
              }
              const status = err.response?.status;
              const errorMsg =
                status === 404 || status === 400
                  ? `Could not share with ${email}`
                  : err.response?.data?.error || err.message || `Could not share with ${email}`;
              setJobsSync((prev) =>
                prev.map((j) =>
                  j.id === jobId
                    ? {
                        ...j,
                        shareResults: j.shareResults.map((sr) =>
                          sr.email === email ? { ...sr, state: 'failed', error: errorMsg } : sr
                        ),
                      }
                    : j
                )
              );
            }
          };

          await sendShare(false);
        }
      } finally {
        activeSharesRef.current = Math.max(0, activeSharesRef.current - 1);
        if (gen === sessionGenRef.current) {
          updateJob(jobId, { status: 'done' });
          setRefreshVersion((v) => v + 1);
        }
      }
    },
    [setJobsSync, updateJob]
  );

  const reconcileShares = useCallback(() => {
    for (const job of jobsRef.current) {
      if (job.status !== 'done-uploading' || !job.documentId) continue;
      const batch = batchesRef.current.get(job.batchId);
      if (!batch || batch.sharePlan === null) continue;

      if (batch.sharePlan.length === 0) {
        updateJob(job.id, { status: 'done' });
        continue;
      }

      const plan = batch.sharePlan;
      const existingEmails = new Set(job.shareResults.map((sr) => sr.email));
      const missing = plan.filter((r) => !existingEmails.has(r.email));
      if (missing.length > 0) {
        setJobsSync((prev) =>
          prev.map((j) =>
            j.id === job.id
              ? {
                  ...j,
                  status: 'sharing',
                  shareResults: [
                    ...j.shareResults,
                    ...missing.map((r) => ({
                      email: r.email,
                      permission: r.permission,
                      state: 'pending',
                      error: '',
                    })),
                  ],
                }
              : j
          )
        );
      }
      runSharesForJob(job.id, job.documentId, plan);
    }
  }, [runSharesForJob, setJobsSync, updateJob]);

  const pumpQueue = useCallback(() => {
    const gen = sessionGenRef.current;

    const startNext = () => {
      if (gen !== sessionGenRef.current) return;
      while (activeUploadsRef.current < UPLOAD_CONCURRENCY) {
        const nextJob = jobsRef.current.find(
          (j) => j.status === 'queued' && !startedUploadsRef.current.has(j.id)
        );
        if (!nextJob) break;

        startedUploadsRef.current.add(nextJob.id);
        activeUploadsRef.current += 1;
        updateJob(nextJob.id, { status: 'uploading', progress: 0, error: '' });

        const runJob = async (retried429 = false) => {
          try {
            const formData = new FormData();
            formData.append('title', nextJob.title.trim());
            formData.append('file', nextJob.file);

            const res = await api.post('/documents', formData, {
              onUploadProgress: (evt) => {
                if (gen !== sessionGenRef.current || !evt.total) return;
                const now = Date.now();
                const last = lastProgressAtRef.current.get(nextJob.id) || 0;
                const pct = Math.min(100, Math.round((evt.loaded * 100) / evt.total));
                if (pct === 100 || now - last >= PROGRESS_THROTTLE_MS) {
                  lastProgressAtRef.current.set(nextJob.id, now);
                  updateJob(nextJob.id, { progress: pct });
                }
              },
            });

            if (gen !== sessionGenRef.current) return;
            const docId = parseUploadResponse(res.data);
            updateJob(nextJob.id, {
              status: 'done-uploading',
              progress: 100,
              documentId: docId,
            });
            setRefreshVersion((v) => v + 1);
            reconcileShares();
          } catch (err) {
            if (gen !== sessionGenRef.current) return;
            if (err.response?.status === 429 && !retried429) {
              await new Promise((r) => setTimeout(r, 3000));
              if (gen !== sessionGenRef.current) return;
              return runJob(true);
            }
            const msg = err.response?.data?.error || err.message || 'Upload failed';
            updateJob(nextJob.id, { status: 'failed', error: msg });
          } finally {
            activeUploadsRef.current = Math.max(0, activeUploadsRef.current - 1);
            lastProgressAtRef.current.delete(nextJob.id);
            startNext();
          }
        };

        runJob(false);
      }
    };

    startNext();
  }, [reconcileShares, updateJob]);

  const addFiles = useCallback(
    (filesWithTitles) => {
      if (!filesWithTitles || filesWithTitles.length === 0) return null;
      const batchId = makeId();
      const newJobs = filesWithTitles.map(({ file, title }) => ({
        id: makeId(),
        batchId,
        file,
        title: title.trim(),
        status: 'queued',
        progress: 0,
        error: '',
        documentId: null,
        shareResults: [],
      }));
      batchesRef.current.set(batchId, {
        batchId,
        jobIds: newJobs.map((j) => j.id),
        sharePlan: null,
      });
      setJobsSync((prev) => [...prev, ...newJobs]);
      setPendingShareBatch({ batchId, count: newJobs.length });
      setTimeout(pumpQueue, 0);
      return batchId;
    },
    [pumpQueue, setJobsSync]
  );

  const setSharePlan = useCallback(
    (batchId, recipients) => {
      setPendingShareBatch(null);
      const batch = batchesRef.current.get(batchId);
      if (!batch) return;
      const normalized = (recipients || []).map((r) => ({
        email: r.email.trim().toLowerCase(),
        permission: r.permission,
      }));
      batch.sharePlan = normalized;
      reconcileShares();
    },
    [reconcileShares]
  );

  const dismissShareDialog = useCallback(() => {
    setPendingShareBatch((prev) => {
      if (prev?.batchId) {
        const batch = batchesRef.current.get(prev.batchId);
        if (batch && batch.sharePlan === null) {
          batch.sharePlan = [];
        }
      }
      return null;
    });
    setTimeout(reconcileShares, 0);
  }, [reconcileShares]);

  const retry = useCallback(
    (id) => {
      startedUploadsRef.current.delete(id);
      updateJob(id, { status: 'queued', progress: 0, error: '' });
      setTimeout(pumpQueue, 0);
    },
    [pumpQueue, updateJob]
  );

  const retryShare = useCallback(
    async (jobId, email) => {
      const job = jobsRef.current.find((j) => j.id === jobId);
      if (!job || !job.documentId) return;
      const sr = job.shareResults.find((s) => s.email === email);
      if (!sr) return;
      sentSharesRef.current.delete(`${job.documentId}|${email}`);
      await runSharesForJob(jobId, job.documentId, [{ email: sr.email, permission: sr.permission }]);
    },
    [runSharesForJob]
  );

  const remove = useCallback(
    (id) => {
      startedUploadsRef.current.delete(id);
      setJobsSync((prev) =>
        prev.filter((j) => j.id !== id || j.status === 'uploading' || j.status === 'sharing')
      );
    },
    [setJobsSync]
  );

  const clearFinished = useCallback(() => {
    setJobsSync((prev) =>
      prev.filter((j) => j.status !== 'done' || j.shareResults.some((sr) => sr.state === 'failed'))
    );
  }, [setJobsSync]);

  const clearAll = useCallback(() => {
    sessionGenRef.current += 1;
    activeUploadsRef.current = 0;
    activeSharesRef.current = 0;
    startedUploadsRef.current.clear();
    sentSharesRef.current.clear();
    batchesRef.current.clear();
    lastProgressAtRef.current.clear();
    setPendingShareBatch(null);
    setJobsSync([]);
  }, [setJobsSync]);

  const hasActive = jobs.some(
    (j) => j.status === 'queued' || j.status === 'uploading' || j.status === 'sharing'
  );

  useEffect(() => {
    if (!hasActive) return undefined;
    const onBeforeUnload = (e) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [hasActive]);

  return (
    <UploadContext.Provider
      value={{
        jobs,
        refreshVersion,
        pendingShareBatch,
        addFiles,
        setSharePlan,
        dismissShareDialog,
        retry,
        retryShare,
        remove,
        clearFinished,
        clearAll,
      }}
    >
      {children}
    </UploadContext.Provider>
  );
}
