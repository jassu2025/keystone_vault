import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { api } from '../api';

export default function DocumentDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [audit, setAudit] = useState([]);
  const [shareEmail, setShareEmail] = useState('');
  const [sharePerm, setSharePerm] = useState('view');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(true);

  const loadDocument = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get(`/documents/${id}`);
      setData(res.data);
      if (res.data.access.canReadAudit) {
        const auditRes = await api.get(`/documents/${id}/audit`);
        setAudit(auditRes.data.audit);
      }
    } catch (err) {
      setError(err.response?.data?.error || 'Document not found');
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadDocument();
  }, [loadDocument]);

  async function handleShare(e) {
    e.preventDefault();
    setError('');
    setMessage('');
    try {
      await api.post(`/documents/${id}/share`, { email: shareEmail, permission: sharePerm });
      setShareEmail('');
      setMessage('Access granted.');
      await loadDocument();
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to share');
    }
  }

  async function handleRevoke(userId) {
    setError('');
    setMessage('');
    try {
      await api.delete(`/documents/${id}/share/${userId}`);
      setMessage('Access revoked.');
      await loadDocument();
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to revoke');
    }
  }

  async function handleDelete() {
    setError('');
    try {
      await api.delete(`/documents/${id}`);
      navigate('/');
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to delete');
    }
  }

  if (loading) return <div className="card">Loading...</div>;
  if (!data) return <div className="card error-text">{error || 'Document not found'}</div>;

  const { document: doc, access, shares } = data;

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
              <a href={`/api/documents/${doc.id}/view`} target="_blank" rel="noreferrer" className="btn btn-primary">
                View
              </a>
            )}
            {access.canDownload && (
              <a href={`/api/documents/${doc.id}/download`} className="btn btn-ghost">
                Download
              </a>
            )}
            {access.canDelete && (
              <button onClick={handleDelete} className="btn btn-danger">
                Delete
              </button>
            )}
          </div>
        </div>
        {error && <p className="error-text">{error}</p>}
        {message && <p className="success-text">{message}</p>}
      </div>

      {access.canShare && (
        <div className="card">
          <h2>Share Document</h2>
          <form onSubmit={handleShare} className="actions-row" style={{ marginBottom: '1rem' }}>
            <input
              type="email"
              placeholder="Recipient email"
              value={shareEmail}
              onChange={(e) => setShareEmail(e.target.value)}
              required
              style={{ flex: 1, minWidth: 200 }}
            />
            <select value={sharePerm} onChange={(e) => setSharePerm(e.target.value)}>
              <option value="view">view</option>
              <option value="download">download</option>
            </select>
            <button type="submit" className="btn btn-primary">
              Share
            </button>
          </form>

          <h3>Current Shares</h3>
          {shares.length === 0 ? (
            <p className="meta">Not shared with anyone.</p>
          ) : (
            <div className="doc-list">
              {shares.map((s) => (
                <div key={s.userId} className="doc-row">
                  <div>
                    <strong>{s.name}</strong> ({s.email}) <span className="badge">{s.permission}</span>
                  </div>
                  <button onClick={() => handleRevoke(s.userId)} className="btn btn-danger">
                    Revoke
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {access.canReadAudit && (
        <div className="card">
          <h2>Audit Trail</h2>
          {audit.length === 0 ? (
            <p className="meta">No audit entries.</p>
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>When</th>
                    <th>Actor</th>
                    <th>Action</th>
                    <th>Target</th>
                  </tr>
                </thead>
                <tbody>
                  {audit.map((entry) => (
                    <tr key={entry.id}>
                      <td>{new Date(entry.timestamp).toLocaleString()}</td>
                      <td>{entry.actor ? `${entry.actor.name} (${entry.actor.email})` : '—'}</td>
                      <td>
                        <span className="badge">{entry.action}</span>
                      </td>
                      <td>{entry.targetUser ? `${entry.targetUser.name} (${entry.targetUser.email})` : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
