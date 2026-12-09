import { useCallback, useEffect, useState } from 'react';
import { api } from '../api/client';
import KeyButton from '../components/KeyButton';
import VaultList from '../components/VaultList';
import VerifyAuditButton from '../components/vault-buttons/VerifyAuditButton';

const ACTION_OPTIONS = [
  { value: '', label: 'All actions' },
  { value: 'login', label: 'Login' },
  { value: 'upload', label: 'Upload' },
  { value: 'share', label: 'Share' },
  { value: 'revoke', label: 'Revoke' },
  { value: 'view', label: 'View' },
  { value: 'download', label: 'Download' },
  { value: 'delete', label: 'Delete' },
  { value: 'password_reset', label: 'Password Reset' },
];

export default function AdminPage() {
  const [result, setResult] = useState(null);
  const [audit, setAudit] = useState([]);
  const [pagination, setPagination] = useState({ total: 0, page: 1, limit: 10, totalPages: 1 });
  const [actionFilter, setActionFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadAudit = useCallback(async (page = 1, action = '') => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams({ page: String(page), limit: '10' });
      if (action) params.set('action', action);
      const data = await api.get(`/api/admin/audit?${params.toString()}`);
      setAudit(data.audit || []);
      setPagination(data.pagination || { total: 0, page: 1, limit: 10, totalPages: 1 });
    } catch (err) {
      setError(err.message || 'Failed to load system audit log');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAudit(1, actionFilter);
  }, [loadAudit, actionFilter]);

  const handleActionChange = (e) => {
    setActionFilter(e.target.value);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
      <div className="card">
        <h1>Admin — Audit Chain Verification</h1>
        <p className="meta">Verify the SHA-256 hash chain across all append-only audit log entries.</p>
        <VerifyAuditButton onResult={setResult} />
        {result && (
          <div style={{ marginTop: '1rem' }}>
            {result.valid ? (
              <p className="success-text">Audit chain valid ({result.count} entries verified).</p>
            ) : (
              <p className="error-text">
                Audit chain BROKEN at index {result.brokenIndex} (ID: {result.brokenId}) — {result.reason}
              </p>
            )}
          </div>
        )}
      </div>

      <div className="card">
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '0.75rem',
            marginBottom: '1rem',
          }}
        >
          <div>
            <h2>System-Wide Audit Log</h2>
            <p className="meta">
              {pagination.total} total {pagination.total === 1 ? 'entry' : 'entries'} across all users and documents.
            </p>
          </div>
          <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <span className="meta">Action:</span>
            <select
              aria-label="Filter by action"
              value={actionFilter}
              onChange={handleActionChange}
              style={{
                background: '#14171A',
                color: '#D9FFF1',
                border: '1px solid #262B31',
                borderRadius: '8px',
                padding: '0.4rem 0.6rem',
              }}
            >
              {ACTION_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>
        </div>

        {error && <p className="error-text">{error}</p>}

        {loading ? (
          <p className="meta">Loading audit entries...</p>
        ) : audit.length === 0 ? (
          <p className="meta">No audit entries found.</p>
        ) : (
          <VaultList
            items={audit}
            keyExtractor={(entry) => entry._id}
            enableArrowNavigation={false}
            renderItem={(entry) => {
              const actorLabel = entry.actorId?.email || String(entry.actorId || 'Unknown');
              const docLabel = entry.documentId ? `Doc: ${entry.documentId}` : 'System';
              const targetLabel = entry.targetUserId ? ` • Target: ${entry.targetUserId}` : '';
              return (
                <div className="vault-row">
                  <div className="vault-row-main">
                    <div className="vault-row-title">
                      <span className="badge">{entry.action}</span>
                      <span>{actorLabel}</span>
                    </div>
                    <div className="vault-row-meta">
                      <span>{new Date(entry.ts || entry.timestamp).toLocaleString()}</span>
                      <span> • {docLabel}</span>
                      {targetLabel && <span>{targetLabel}</span>}
                    </div>
                  </div>
                </div>
              );
            }}
          />
        )}

        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginTop: '1rem',
            gap: '0.75rem',
          }}
        >
          <KeyButton
            type="button"
            disabled={loading || pagination.page <= 1}
            onClick={() => loadAudit(pagination.page - 1, actionFilter)}
          >
            Previous
          </KeyButton>
          <span className="meta">
            Page {pagination.page} of {pagination.totalPages}
          </span>
          <KeyButton
            type="button"
            disabled={loading || pagination.page >= pagination.totalPages}
            onClick={() => loadAudit(pagination.page + 1, actionFilter)}
          >
            Next
          </KeyButton>
        </div>
      </div>
    </div>
  );
}
