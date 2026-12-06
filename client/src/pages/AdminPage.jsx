import { useState } from 'react';
import { api } from '../api';

export default function AdminPage() {
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleVerify() {
    setLoading(true);
    setError('');
    try {
      const res = await api.get('/admin/audit/verify');
      setResult(res.data);
    } catch (err) {
      setError(err.response?.data?.error || 'Verification failed');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="card">
      <h1>Admin — Audit Chain Verification</h1>
      <p className="meta">Verify the SHA-256 hash chain across all append-only audit log entries.</p>
      <button onClick={handleVerify} disabled={loading} className="btn btn-primary">
        {loading ? 'Verifying...' : 'Verify Audit Chain'}
      </button>
      {error && <p className="error-text">{error}</p>}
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
  );
}
