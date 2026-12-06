import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';

export default function MyDocumentsPage() {
  const [docs, setDocs] = useState([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .get('/documents')
      .then((res) => setDocs(res.data.documents))
      .catch((err) => setError(err.response?.data?.error || 'Failed to load documents'))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="card">
      <div className="actions-row" style={{ justifyContent: 'space-between', marginBottom: '1rem' }}>
        <h1 style={{ margin: 0 }}>My Documents</h1>
        <Link to="/upload" className="btn btn-primary">
          Upload Document
        </Link>
      </div>
      {loading && <p>Loading...</p>}
      {error && <p className="error-text">{error}</p>}
      {!loading && docs.length === 0 && <p className="meta">You have not uploaded any documents yet.</p>}
      <div className="doc-list">
        {docs.map((doc) => (
          <div key={doc.id} className="doc-row">
            <div>
              <strong>{doc.title}</strong>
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
