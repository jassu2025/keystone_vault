import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';

export default function SharedWithMePage() {
  const [docs, setDocs] = useState([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .get('/documents/shared')
      .then((res) => setDocs(res.data.documents))
      .catch((err) => setError(err.response?.data?.error || 'Failed to load shared documents'))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="card">
      <h1>Shared With Me</h1>
      {loading && <p>Loading...</p>}
      {error && <p className="error-text">{error}</p>}
      {!loading && docs.length === 0 && <p className="meta">No documents have been shared with you.</p>}
      <div className="doc-list">
        {docs.map((doc) => (
          <div key={doc.id} className="doc-row">
            <div>
              <strong>{doc.title}</strong> <span className="badge">{doc.permission}</span>
              <div className="meta">
                {doc.originalName} • {doc.mimeType} • {(doc.size / 1024).toFixed(1)} KB
              </div>
            </div>
            <Link to={`/documents/${doc.id}`} className="btn btn-ghost">
              Open
            </Link>
          </div>
        ))}
      </div>
    </div>
  );
}
