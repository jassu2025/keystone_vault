import { useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { api } from './api';
import NavBar from './components/NavBar';
import VaultBackground from './components/VaultBackground';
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

  useEffect(() => {
    const id = api.interceptors.response.use(
      (res) => res,
      (err) => {
        if (err.response?.status === 401) {
          setUser(null);
        }
        return Promise.reject(err);
      }
    );
    return () => api.interceptors.response.eject(id);
  }, []);

  function handleLoggedOut() {
    setUser(null);
  }

  if (loading) {
    return <p style={{ padding: '2rem' }}>Loading...</p>;
  }

  return (
    <BrowserRouter>
      <VaultBackground isAuthPage={!user} />
      <div className="app-shell relative z-10 bg-transparent">
        {user && <NavBar user={user} onLoggedOut={handleLoggedOut} />}
        <main className="main-container">
          <Routes>
            <Route path="/" element={user ? <Navigate to="/documents" replace /> : <Navigate to="/login" replace />} />
            <Route path="/documents" element={user ? <MyDocumentsPage /> : <Navigate to="/login" replace />} />
            <Route path="/shared" element={user ? <SharedWithMePage /> : <Navigate to="/login" replace />} />
            <Route path="/upload" element={user ? <UploadPage /> : <Navigate to="/login" replace />} />
            <Route
              path="/documents/:id"
              element={user ? <DocumentDetailPage /> : <Navigate to="/login" replace />}
            />
            <Route
              path="/admin"
              element={user && user.role === 'admin' ? <AdminPage /> : <Navigate to="/documents" replace />}
            />
            <Route path="/login" element={user ? <Navigate to="/documents" replace /> : <LoginPage onAuth={setUser} />} />
            <Route path="/signup" element={user ? <Navigate to="/documents" replace /> : <SignupPage onAuth={setUser} />} />
          </Routes>
        </main>
      </div>
    </BrowserRouter>
  );
}
