import { useState } from 'react';
import VerifyAuditButton from '../components/vault-buttons/VerifyAuditButton';

export default function AdminPage() {
  const [result, setResult] = useState(null);

  return (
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
  );
}
