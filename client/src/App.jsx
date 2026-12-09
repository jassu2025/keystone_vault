import { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { api } from './api';
import { UploadProvider } from './uploads/UploadProvider';
import { useUploads } from './uploads/useUploads';
import { markSplashSeen, shouldPlaySplash } from './utils/splashStorage';
import NavBar from './components/NavBar';
import VaultBackground from './components/VaultBackground';
import UploadProgressChip from './components/UploadProgressChip';
import LoginPage from './pages/LoginPage';
import SignupPage from './pages/SignupPage';
import ForgotPasswordPage from './pages/ForgotPasswordPage';
import ResetPasswordPage from './pages/ResetPasswordPage';
import MyDocumentsPage from './pages/MyDocumentsPage';
import SharedWithMePage from './pages/SharedWithMePage';
import UploadPage from './pages/UploadPage';
import DocumentDetailPage from './pages/DocumentDetailPage';
import AdminPage from './pages/AdminPage';

const SplashScreen = lazy(() => import('./components/SplashScreen'));

function AppRoutes() {
  const [splashConfig] = useState(() => shouldPlaySplash());
  const [showSplash, setShowSplash] = useState(splashConfig.play);
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const { clearAll } = useUploads();
  const shellRef = useRef(null);

  useEffect(() => {
    if (splashConfig.play && splashConfig.mark) {
      markSplashSeen();
    }
  }, [splashConfig]);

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
          clearAll();
          setUser(null);
        }
        return Promise.reject(err);
      }
    );
    return () => api.interceptors.response.eject(id);
  }, [clearAll]);

  function handleLoggedOut() {
    clearAll();
    setUser(null);
  }

  if (loading) {
    return <p style={{ padding: '2rem' }}>Loading...</p>;
  }

  return (
    <BrowserRouter>
      {showSplash && (
        <Suspense fallback={null}>
          <SplashScreen
            authSettled={!loading}
            onDone={() => {
              setShowSplash(false);
              shellRef.current?.focus();
            }}
          />
        </Suspense>
      )}
      <VaultBackground isAuthPage={!user} />
      <div
        ref={shellRef}
        tabIndex={-1}
        aria-hidden={showSplash || undefined}
        className="app-shell relative z-10 bg-transparent outline-none"
      >
        {user && <NavBar user={user} onLoggedOut={handleLoggedOut} />}
        <main className="main-container">
          <Routes>
            <Route path="/" element={user ? <Navigate to="/documents" replace /> : <Navigate to="/login" replace />} />
            <Route path="/documents" element={user ? <MyDocumentsPage user={user} /> : <Navigate to="/login" replace />} />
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
            <Route path="/forgot-password" element={user ? <Navigate to="/documents" replace /> : <ForgotPasswordPage />} />
            <Route path="/reset-password" element={user ? <Navigate to="/documents" replace /> : <ResetPasswordPage />} />
          </Routes>
        </main>
        {user && <UploadProgressChip />}
      </div>
    </BrowserRouter>
  );
}

export default function App() {
  return (
    <UploadProvider>
      <AppRoutes />
    </UploadProvider>
  );
}
