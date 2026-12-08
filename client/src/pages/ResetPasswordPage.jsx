import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../api';
import AuthCard from '../components/AuthCard';
import KeyButton from '../components/KeyButton';

function EyeToggleIcon({ visible }) {
  return visible ? (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#00E5A0" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" />
      <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" />
      <line x1="1" y1="1" x2="23" y2="23" />
    </svg>
  ) : (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#00E5A0" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

const INPUT_BASE =
  'min-h-[44px] w-full rounded-[0.375rem] border bg-[#14171A] px-4 py-3 text-[#D9FFF1] placeholder-[#D9FFF166] outline-none transition-colors duration-150';

export default function ResetPasswordPage() {
  const [token] = useState(() => {
    if (typeof window === 'undefined') return '';
    return new URLSearchParams(window.location.search).get('token') || '';
  });
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [serverError, setServerError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [success, setSuccess] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const passwordRef = useRef(null);
  const confirmRef = useRef(null);
  const navigate = useNavigate();

  useEffect(() => {
    if (typeof window !== 'undefined' && window.location.search) {
      window.history.replaceState({}, '', '/reset-password');
    }
  }, []);

  async function handleSubmit(e) {
    e.preventDefault();
    if (submitting || !token) return;
    setServerError('');

    const nextErrors = {};
    if (password.length < 10) nextErrors.password = 'Password must be at least 10 characters';
    if (confirmPassword !== password) nextErrors.confirmPassword = 'Passwords do not match';
    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      if (nextErrors.password) passwordRef.current?.focus();
      else if (nextErrors.confirmPassword) confirmRef.current?.focus();
      return;
    }

    setFieldErrors({});
    setSubmitting(true);
    try {
      await api.post('/auth/reset-password', { token, password });
      setSuccess('Password updated. Please sign in.');
      setPassword('');
      setConfirmPassword('');
      setTimeout(() => navigate('/login'), 2000);
    } catch (err) {
      const status = err.response?.status;
      setServerError(
        status === 429
          ? 'Too many attempts, try again later'
          : err.response?.data?.error || 'This reset link is invalid or has expired.'
      );
      setPassword('');
      setConfirmPassword('');
      passwordRef.current?.focus();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthCard
      title="Reset password"
      footer={
        <Link to="/login" className="font-medium text-[#00E5A0] hover:underline">
          Back to sign in
        </Link>
      }
    >
      {!token ? (
        <div
          role="alert"
          className="rounded-md border border-[#DC143C66] bg-[#DC143C1F] px-3 py-3 text-sm text-[#DC143C]"
        >
          This reset link is invalid or has expired.{' '}
          <Link to="/forgot-password" className="font-medium text-[#00E5A0] underline">
            Request a new link
          </Link>
        </div>
      ) : (
        <>
          {serverError && (
            <div
              role="alert"
              className="mb-4 rounded-md border border-[#DC143C66] bg-[#DC143C1F] px-3 py-2 text-sm text-[#DC143C]"
            >
              {serverError}{' '}
              <Link to="/forgot-password" className="font-medium text-[#00E5A0] underline">
                Request a new link
              </Link>
            </div>
          )}

          {success && (
            <div
              role="status"
              className="mb-4 rounded-md border border-[#00E5A0] bg-[#00E5A01F] px-3 py-2 text-sm text-[#00E5A0]"
            >
              {success}
            </div>
          )}

          <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
            <div>
              <label htmlFor="reset-password" className="mb-1 block text-[0.875rem] text-[#D9FFF199]">
                New password
              </label>
              <div className="relative">
                <input
                  ref={passwordRef}
                  id="reset-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  placeholder="At least 10 characters"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  aria-invalid={Boolean(fieldErrors.password)}
                  aria-describedby={fieldErrors.password ? 'reset-password-error' : 'reset-password-hint'}
                  className={`${INPUT_BASE} pr-11 ${
                    fieldErrors.password
                      ? 'border-[#DC143C] ring-[3px] ring-[#DC143C1F]'
                      : 'border-[#262B31] focus:border-[#00E5A0] focus:ring-[3px] focus:ring-[#00E5A01F]'
                  }`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute inset-y-0 right-0 flex min-w-[44px] cursor-pointer items-center justify-center border-0 bg-transparent"
                >
                  <EyeToggleIcon visible={showPassword} />
                </button>
              </div>
              <p id="reset-password-hint" className="mt-1 text-xs text-[#D9FFF199]">
                At least 10 characters
              </p>
              {fieldErrors.password && (
                <p id="reset-password-error" className="mt-1 text-xs text-[#DC143C]">
                  {fieldErrors.password}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="reset-confirm" className="mb-1 block text-[0.875rem] text-[#D9FFF199]">
                Confirm password
              </label>
              <input
                ref={confirmRef}
                id="reset-confirm"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                placeholder="Re-enter your password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                aria-invalid={Boolean(fieldErrors.confirmPassword)}
                aria-describedby={fieldErrors.confirmPassword ? 'reset-confirm-error' : undefined}
                className={`${INPUT_BASE} ${
                  fieldErrors.confirmPassword
                    ? 'border-[#DC143C] ring-[3px] ring-[#DC143C1F]'
                    : 'border-[#262B31] focus:border-[#00E5A0] focus:ring-[3px] focus:ring-[#00E5A01F]'
                }`}
              />
              {fieldErrors.confirmPassword && (
                <p id="reset-confirm-error" className="mt-1 text-xs text-[#DC143C]">
                  {fieldErrors.confirmPassword}
                </p>
              )}
            </div>

            <KeyButton type="submit" variant="primary" loading={submitting} className="mt-2 w-full">
              Update password
            </KeyButton>
          </form>
        </>
      )}
    </AuthCard>
  );
}
