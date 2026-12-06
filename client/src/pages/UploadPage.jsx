import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api';

export default function UploadPage() {
  const [title, setTitle] = useState('');
  const [file, setFile] = useState(null);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const navigate = useNavigate();

  async function handleSubmit(e) {
    e.preventDefault();
    if (!file) {
      setError('Please select a file');
      return;
    }
    setError('');
    setSubmitting(true);
    try {
      const formData = new FormData();
      formData.append('title', title);
      formData.append('file', file);
      const res = await api.post('/documents', formData);
      navigate(`/documents/${res.data.document.id}`);
    } catch (err) {
      setError(err.response?.data?.error || 'Upload failed');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="card" style={{ maxWidth: 520, margin: '0 auto' }}>
      <h1>Upload Document</h1>
      <p className="meta">Allowed: PDF, PNG, JPG, TXT (max 10 MB). Private by default.</p>
      {error && <p className="error-text">{error}</p>}
      <form onSubmit={handleSubmit} className="form-stack">
        <label className="field-label">
          Title
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Q4 Financial Report"
            maxLength={200}
          />
        </label>
        <label className="field-label">
          File
          <input
            type="file"
            accept=".pdf,.png,.jpg,.jpeg,.txt,application/pdf,image/png,image/jpeg,text/plain"
            onChange={(e) => setFile(e.target.files?.[0] || null)}
            required
          />
        </label>
        <button type="submit" disabled={submitting} className="btn btn-primary">
          {submitting ? 'Uploading...' : 'Upload to Vault'}
        </button>
      </form>
    </div>
  );
}
