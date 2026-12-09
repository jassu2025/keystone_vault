import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { api } from '../api';
import VaultList from '../components/VaultList';
import KeyButton from '../components/KeyButton';
import ViewButton from '../components/vault-buttons/ViewButton';
import DownloadButton from '../components/vault-buttons/DownloadButton';
import RevokeButton from '../components/vault-buttons/RevokeButton';
import ShareButton from '../components/vault-buttons/ShareButton';
import DeleteButton from '../components/vault-buttons/DeleteButton';

const stopRowEvent = (e) => e.stopPropagation();

export default function DocumentDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [audit, setAudit] = useState([]);
  const [auditPage, setAuditPage] = useState(1);
  const [auditPagination, setAuditPagination] = useState({ total: 0, page: 1, limit: 10, totalPages: 0 });
  const [auditLoading, setAuditLoading] = useState(false);
  const [auditError, setAuditError] = useState('');
  const [shareEmail, setShareEmail] = useState('');
  const [sharePerm, setSharePerm] = useState('view');
  const [shareBusy, setShareBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(true);

  const loadAudit = useCallback(
    async (page) => {
      setAuditLoading(true);
      setAuditError('');
      try {
        const auditRes = await api.get(`/documents/${id}/audit?page=${page}&limit=10`);
        setAudit(auditRes.data.audit);
        if (auditRes.data.pagination) {
          setAuditPagination(auditRes.data.pagination);
        }
      } catch (err) {
        setAuditError(err.response?.data?.error || 'Failed to load audit trail');
      } finally {
        setAuditLoading(false);
      }
    },
    [id]
  );

  const loadDocument = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get(`/documents/${id}`);
      setData(res.data);
      if (res.data.access.canReadAudit) {
        await loadAudit(auditPage);
      }
    } catch (err) {
      setError(err.response?.data?.error || 'Document not found');
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [id, auditPage, loadAudit]);

  useEffect(() => {
    loadDocument();
  }, [loadDocument]);

  async function handleShared(alreadyShared) {
    setShareEmail('');
    setSharePerm('view');
    setMessage(alreadyShared ? 'Permission updated.' : 'Shared.');
    await loadDocument();
  }

  function handleRevoked(userId) {
    setData((prev) =>
      prev ? { ...prev, shares: prev.shares.filter((s) => s.userId !== userId) } : prev
    );
    setMessage('Access revoked.');
  }

  function handleDeleted() {
    navigate('/');
  }

  if (loading) {
    return (
      <div className="card flex flex-col gap-3">
        <div className="h-7 w-1/3 animate-pulse rounded bg-[#262B31]" />
        <div className="h-14 w-full animate-pulse rounded-xl bg-[#262B31]" />
        <div className="h-14 w-full animate-pulse rounded-xl bg-[#262B31]" />
      </div>
    );
  }
  if (!data) return <div className="card error-text">{error || 'Document not found'}</div>;

  const { document: doc, access, shares } = data;
  const canDownload = access.role === 'owner' || access.role === 'download' || access.canDownload;

  const shareItems = shares.map((s) => ({ ...s, id: s.userId }));
  const auditItems = audit.map((e) => ({ ...e, id: e.id }));

  return (
    <div>
      <div className="card">
        <div className="actions-row" style={{ justifyContent: 'space-between' }}>
          <div>
            <h1 style={{ marginBottom: '0.25rem' }}>{doc.title}</h1>
            <div className="meta">
              {doc.originalName} • {doc.mimeType} • {(doc.size / 1024).toFixed(1)} KB • Role:{' '}
              <span className="badge">{access.role}</span>
            </div>
          </div>
          <div className="actions-row">
            {access.canView && (
              <ViewButton documentId={doc.id} mimeType={doc.mimeType} title={doc.title} />
            )}
            {canDownload && (
              <DownloadButton documentId={doc.id} originalName={doc.originalName} />
            )}
            {access.canDelete && (
              <DeleteButton documentId={doc.id} onDeleted={handleDeleted} />
            )}
          </div>
        </div>
        {error && <p className="error-text">{error}</p>}
        {message && <p className="success-text">{message}</p>}
      </div>

      {access.canShare && (
        <div className="card">
          <h2>Share Document</h2>
          <form onSubmit={(e) => e.preventDefault()} className="actions-row" style={{ marginBottom: '1rem', alignItems: 'flex-start' }}>
            <input
              type="email"
              placeholder="Recipient email"
              value={shareEmail}
              onChange={(e) => setShareEmail(e.target.value)}
              disabled={shareBusy}
              required
              style={{ flex: 1, minWidth: 200 }}
            />
            <select
              value={sharePerm}
              onChange={(e) => setSharePerm(e.target.value)}
              disabled={shareBusy}
            >
              <option value="view">view</option>
              <option value="download">download</option>
            </select>
            <ShareButton
              documentId={doc.id}
              email={shareEmail}
              permission={sharePerm}
              existingShares={shares}
              onShared={handleShared}
              onBusyChange={setShareBusy}
            />
          </form>

          <h3>Current Shares</h3>
          {shareItems.length === 0 ? (
            <p className="meta">Not shared with anyone.</p>
          ) : (
            <VaultList
              items={shareItems}
              maxHeight={320}
              renderItem={(s) => (
                <div className="flex w-full flex-col justify-between gap-3 sm:flex-row sm:items-center">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <strong className="text-[#D9FFF1]">{s.name}</strong>
                      <span
                        className="badge"
                        style={
                          s.permission === 'download'
                            ? { borderColor: '#DC143C', color: '#DC143C' }
                            : { borderColor: '#00E5A0', color: '#00E5A0' }
                        }
                      >
                        {s.permission}
                      </span>
                    </div>
                    <div className="meta truncate">{s.email}</div>
                  </div>
                  <span
                    className="flex-none"
                    onClick={stopRowEvent}
                    onPointerDown={stopRowEvent}
                    onKeyDown={stopRowEvent}
                  >
                    <RevokeButton documentId={doc.id} userId={s.userId} onRevoked={handleRevoked} />
                  </span>
                </div>
              )}
            />
          )}
        </div>
      )}

      {access.canReadAudit && (
        <div className="card">
          <h2>Audit Trail</h2>
          {auditError && <p className="error-text">{auditError}</p>}
          {auditLoading && (
            <div className="flex flex-col gap-2">
              <div className="h-12 w-full animate-pulse rounded-xl bg-[#262B31]" />
              <div className="h-12 w-full animate-pulse rounded-xl bg-[#262B31]" />
            </div>
          )}
          {!auditLoading && auditItems.length === 0 ? (
            <p className="meta">No activity yet.</p>
          ) : !auditLoading ? (
            <>
              <VaultList
                items={auditItems}
                maxHeight={440}
                renderItem={(entry) => {
                  const isDangerAction = entry.action === 'revoke' || entry.action === 'delete';
                  return (
                    <div className="flex w-full flex-col justify-between gap-2 sm:flex-row sm:items-center">
                      <div className="flex min-w-0 items-center gap-3">
                        <span
                          className="badge flex-none"
                          style={
                            isDangerAction
                              ? { borderColor: '#DC143C', color: '#DC143C' }
                              : { borderColor: '#00E5A0', color: '#00E5A0' }
                          }
                        >
                          {entry.action}
                        </span>
                        <div className="min-w-0">
                          <div className="truncate font-semibold text-[#D9FFF1]">
                            {entry.actor ? entry.actor.name : '—'}
                          </div>
                          <div className="meta truncate">{entry.actor ? entry.actor.email : '—'}</div>
                        </div>
                      </div>
                      <div className="sm:text-right">
                        <div className="truncate text-sm text-[#D9FFF1]">
                          {entry.targetUser ? `${entry.targetUser.name} (${entry.targetUser.email})` : '—'}
                        </div>
                        <div className="meta tabular-nums">
                          {new Date(entry.timestamp).toLocaleString()}
                        </div>
                      </div>
                    </div>
                  );
                }}
              />
              {auditPagination.totalPages > 1 && (
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                  <KeyButton
                    onClick={() => setAuditPage((p) => Math.max(1, p - 1))}
                    disabled={auditLoading || auditPagination.page <= 1}
                  >
                    Previous
                  </KeyButton>
                  <span className="meta tabular-nums">
                    Page {auditPagination.page} of {auditPagination.totalPages}
                  </span>
                  <KeyButton
                    onClick={() =>
                      setAuditPage((p) => Math.min(auditPagination.totalPages, p + 1))
                    }
                    disabled={auditLoading || auditPagination.page >= auditPagination.totalPages}
                  >
                    Next
                  </KeyButton>
                </div>
              )}
            </>
          ) : null}
        </div>
      )}
    </div>
  );
}
