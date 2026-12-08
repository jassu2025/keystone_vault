import { useRef, useState } from 'react';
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

export default function LoginPage({ onAuth }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [serverError, setServerError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const emailRef = useRef(null);
  const passwordRef = useRef(null);
  const navigate = useNavigate();

  async function handleSubmit(e) {
    e.preventDefault();
    if (submitting) return;
    setServerError('');

    const nextErrors = {};
    if (!email.trim()) nextErrors.email = 'Email is required';
    if (!password) nextErrors.password = 'Password is required';
    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      if (nextErrors.email) emailRef.current?.focus();
      else if (nextErrors.password) passwordRef.current?.focus();
      return;
    }

    setFieldErrors({});
    setSubmitting(true);
    try {
      const res = await api.post('/auth/login', { email: email.trim(), password });
      onAuth(res.data.user);
      navigate('/documents');
    } catch (err) {
      const status = err.response?.status;
      if (status === 429) {
        setServerError('Too many attempts, try again later');
      } else {
        setServerError('Invalid email or password');
      }
      setPassword('');
      passwordRef.current?.focus();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthCard
      title="Sign in to Keystone Vault"
      footer={
        <>
          Don&apos;t have an account?{' '}
          <Link to="/signup" className="font-medium text-[#00E5A0] hover:underline">
            Sign up
          </Link>
        </>
      }
    >
      {serverError && (
        <div
          role="alert"
          className="mb-4 rounded-md border border-[#DC143C66] bg-[#DC143C1F] px-3 py-2 text-sm text-[#DC143C]"
        >
          {serverError}
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
        <div>
          <label htmlFor="login-email" className="mb-1 block text-[0.875rem] text-[#D9FFF199]">
            Email
          </label>
          <input
            ref={emailRef}
            id="login-email"
            type="email"
            autoComplete="email"
            placeholder="you@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            aria-invalid={Boolean(fieldErrors.email)}
            aria-describedby={fieldErrors.email ? 'login-email-error' : undefined}
            className={`${INPUT_BASE} ${
              fieldErrors.email
                ? 'border-[#DC143C] ring-[3px] ring-[#DC143C1F]'
                : 'border-[#262B31] focus:border-[#00E5A0] focus:ring-[3px] focus:ring-[#00E5A01F]'
            }`}
          />
          {fieldErrors.email && (
            <p id="login-email-error" className="mt-1 text-xs text-[#DC143C]">
              {fieldErrors.email}
            </p>
          )}
        </div>

        <div>
          <label htmlFor="login-password" className="mb-1 block text-[0.875rem] text-[#D9FFF199]">
            Password
          </label>
          <div className="relative">
            <input
              ref={passwordRef}
              id="login-password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              placeholder="Enter your password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              aria-invalid={Boolean(fieldErrors.password)}
              aria-describedby={fieldErrors.password ? 'login-password-error' : undefined}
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
              className="absolute inset-y-0 right-0 flex min-w-[44px] items-center justify-center bg-transparent border-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#00E5A0] focus-visible:outline-offset-[-2px]"
            >
              <EyeToggleIcon visible={showPassword} />
            </button>
          </div>
          {fieldErrors.password && (
            <p id="login-password-error" className="mt-1 text-xs text-[#DC143C]">
              {fieldErrors.password}
            </p>
          )}
          <div className="mt-1.5 text-right">
            <Link to="/forgot-password" className="text-xs font-medium text-[#00E5A0] hover:underline">
              Forgot password?
            </Link>
          </div>
        </div>

        <KeyButton type="submit" variant="primary" loading={submitting} className="mt-2 w-full">
          Sign in
        </KeyButton>
      </form>
    </AuthCard>
  );
}
