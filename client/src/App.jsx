import { useEffect, useState } from 'react';
import { BrowserRouter, Link, Navigate, Route, Routes } from 'react-router-dom';
import { api } from './api';
import LoginPage from './pages/LoginPage';
import SignupPage from './pages/SignupPage';
import MyDocumentsPage from './pages/MyDocumentsPage';
import SharedWithMePage from './pages/SharedWithMePage';
import UploadPage from './pages/UploadPage';
import DocumentDetailPage from './pages/DocumentDetailPage';
import AdminPage from './pages/AdminPage';

export default function App() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .get('/auth/me')
      .then((res) => setUser(res.data.user))
      .catch(() => setUser(null))
      .finally(() => setLoading(false));
  }, []);

  async function handleLogout() {
    await api.post('/auth/logout');
    setUser(null);
  }

  if (loading) {
    return <p style={{ padding: '2rem' }}>Loading...</p>;
  }

  return (
    <BrowserRouter>
      <div className="app-shell">
        {user && (
          <header className="topbar">
            <Link to="/" className="brand">
              Keystone Vault
            </Link>
            <nav className="nav-links">
              <Link to="/">My Documents</Link>
              <Link to="/shared">Shared With Me</Link>
              <Link to="/upload">Upload</Link>
              {user.role === 'admin' && <Link to="/admin">Admin</Link>}
              <span className="meta">{user.email}</span>
              <button onClick={handleLogout} className="btn btn-ghost">
                Log out
              </button>
            </nav>
          </header>
        )}
        <main className="main-container">
          <Routes>
            <Route path="/" element={user ? <MyDocumentsPage /> : <Navigate to="/login" replace />} />
            <Route path="/shared" element={user ? <SharedWithMePage /> : <Navigate to="/login" replace />} />
            <Route path="/upload" element={user ? <UploadPage /> : <Navigate to="/login" replace />} />
            <Route
              path="/documents/:id"
              element={user ? <DocumentDetailPage /> : <Navigate to="/login" replace />}
            />
            <Route
              path="/admin"
              element={user && user.role === 'admin' ? <AdminPage /> : <Navigate to="/" replace />}
            />
            <Route path="/login" element={user ? <Navigate to="/" replace /> : <LoginPage onAuth={setUser} />} />
            <Route path="/signup" element={user ? <Navigate to="/" replace /> : <SignupPage onAuth={setUser} />} />
          </Routes>
        </main>
      </div>
    </BrowserRouter>
  );
}
