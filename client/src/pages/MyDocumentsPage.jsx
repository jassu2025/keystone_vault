import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api';
import KeyButton from '../components/KeyButton';
import VaultList from '../components/VaultList';
import { fileIcon } from '../utils/fileIcon';

const stopRowEvent = (e) => e.stopPropagation();

export default function MyDocumentsPage() {
  const [docs, setDocs] = useState([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();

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
          maxHeight={520}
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
  );
}
