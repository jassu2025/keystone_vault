import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api';
import KeyButton from '../components/KeyButton';
import VaultList from '../components/VaultList';
import ViewButton from '../components/vault-buttons/ViewButton';
import DownloadButton from '../components/vault-buttons/DownloadButton';
import { fileIcon } from '../utils/fileIcon';

const stopRowEvent = (e) => e.stopPropagation();

export default function SharedWithMePage() {
  const [docs, setDocs] = useState([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();

  useEffect(() => {
    api
      .get('/documents/shared')
      .then((res) => setDocs(res.data.documents))
      .catch((err) => setError(err.response?.data?.error || 'Failed to load shared documents'))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="card">
      <h1 className="mb-3">Shared With Me</h1>
      {loading && (
        <div className="flex flex-col gap-2.5">
          <div className="h-14 w-full animate-pulse rounded-xl bg-[#262B31]" />
          <div className="h-14 w-full animate-pulse rounded-xl bg-[#262B31]" />
        </div>
      )}
      {error && <p className="error-text">{error}</p>}
      {!loading && docs.length === 0 && <p className="meta">No documents have been shared with you.</p>}
      {!loading && docs.length > 0 && (
        <VaultList
          items={docs}
          maxHeight="60vh"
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
                    <span
                      className="badge"
                      style={
                        doc.permission === 'download'
                          ? { borderColor: '#00E5A0', color: '#00E5A0', backgroundColor: 'transparent' }
                          : { borderColor: '#00E5A0', color: '#14171A', backgroundColor: '#00E5A0' }
                      }
                    >
                      {doc.permission}
                    </span>
                  </div>
                  <div className="meta truncate">
                    {doc.originalName} • {doc.mimeType} • {(doc.size / 1024).toFixed(1)} KB • Role: {doc.permission}
                  </div>
                </div>
              </div>
              <span
                className="flex flex-none flex-wrap items-center gap-2"
                onClick={stopRowEvent}
                onPointerDown={stopRowEvent}
                onKeyDown={stopRowEvent}
              >
                <ViewButton documentId={doc.id} mimeType={doc.mimeType} title={doc.title} />
                {doc.permission === 'download' && (
                  <DownloadButton documentId={doc.id} originalName={doc.originalName} />
                )}
                <KeyButton to={`/documents/${doc.id}`} ariaLabel={`Details for ${doc.title}`}>
                  Details
                </KeyButton>
              </span>
            </div>
          )}
        />
      )}
    </div>
  );
}
