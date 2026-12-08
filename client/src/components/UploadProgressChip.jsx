import { useLocation, useNavigate } from 'react-router-dom';
import { useUploads } from '../uploads/useUploads';

export default function UploadProgressChip() {
  const { jobs } = useUploads();
  const location = useLocation();
  const navigate = useNavigate();

  const isMyDocs = location.pathname === '/documents' || location.pathname === '/';
  const activeUploads = jobs.filter((j) => j.status === 'queued' || j.status === 'uploading');
  const sharingJobs = jobs.filter((j) => j.status === 'sharing');
  const failedUploads = jobs.filter((j) => j.status === 'failed');
  const failedSharesCount = jobs.reduce(
    (sum, j) => sum + j.shareResults.filter((sr) => sr.state === 'failed').length,
    0
  );
  const doneJobs = jobs.filter((j) => j.status === 'done');

  if (
    isMyDocs ||
    (activeUploads.length === 0 &&
      sharingJobs.length === 0 &&
      failedUploads.length === 0 &&
      failedSharesCount === 0)
  ) {
    return null;
  }

  const total = jobs.length;
  const avgProgress =
    total > 0 ? Math.round(jobs.reduce((sum, j) => sum + j.progress, 0) / total) : 0;
  const totalFailures = failedUploads.length + failedSharesCount;
  const hasFailures = totalFailures > 0 && activeUploads.length === 0 && sharingJobs.length === 0;

  let label = `Uploading ${Math.min(doneJobs.length + 1, total)} of ${total}`;
  if (sharingJobs.length > 0 && activeUploads.length === 0) {
    label = 'Sharing...';
  } else if (hasFailures) {
    label = `${totalFailures} failed`;
  }

  return (
    <button
      type="button"
      onClick={() => navigate('/documents')}
      className={`fixed right-4 bottom-4 z-40 flex min-w-[210px] cursor-pointer flex-col gap-1.5 rounded-xl border bg-[#1C2024F2] px-3.5 py-2.5 text-left text-[#D9FFF1] shadow-lg transition-colors ${
        hasFailures ? 'border-[#DC143C]' : 'border-[#262B31] hover:border-[#00E5A0]'
      }`}
    >
      <div className="flex items-center justify-between gap-3 text-xs font-semibold">
        <span>{label}</span>
        <span className="tabular-nums text-[#00E5A0]">{avgProgress}%</span>
      </div>
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#262B31]">
        <div className="h-full bg-[#00E5A0]" style={{ width: `${avgProgress}%` }} />
      </div>
      <span className="sr-only" aria-live="polite">
        {hasFailures ? `${totalFailures} uploads failed` : ''}
      </span>
    </button>
  );
}
