import { useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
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

export default function SignupPage({ onAuth }) {
  const location = useLocation();
  const [name, setName] = useState('');
  const [email, setEmail] = useState(() => location.state?.email || '');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [serverError, setServerError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const nameRef = useRef(null);
  const emailRef = useRef(null);
  const passwordRef = useRef(null);
  const confirmRef = useRef(null);
  const navigate = useNavigate();

  async function handleSubmit(e) {
    e.preventDefault();
    if (submitting) return;
    setServerError('');

    const nextErrors = {};
    if (!name.trim()) nextErrors.name = 'Name is required';
    if (!email.trim()) nextErrors.email = 'Email is required';
    if (password.length < 10) nextErrors.password = 'Password must be at least 10 characters';
    if (confirmPassword !== password) nextErrors.confirmPassword = 'Passwords do not match';

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      if (nextErrors.name) nameRef.current?.focus();
      else if (nextErrors.email) emailRef.current?.focus();
      else if (nextErrors.password) passwordRef.current?.focus();
      else if (nextErrors.confirmPassword) confirmRef.current?.focus();
      return;
    }

    setFieldErrors({});
    setSubmitting(true);
    try {
      const res = await api.post('/auth/signup', {
        name: name.trim(),
        email: email.trim(),
        password,
      });
      onAuth(res.data.user);
      navigate('/documents');
    } catch (err) {
      const status = err.response?.status;
      if (status === 429) {
        setServerError('Too many attempts, try again later');
      } else {
        setServerError(err.response?.data?.error || 'Could not create account');
      }
      setPassword('');
      setConfirmPassword('');
      passwordRef.current?.focus();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthCard
      title="Create your account"
      footer={
        <>
          Already have an account?{' '}
          <Link to="/login" className="font-medium text-[#00E5A0] hover:underline">
            Sign in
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
          <label htmlFor="signup-name" className="mb-1 block text-[0.875rem] text-[#D9FFF199]">
            Name
          </label>
          <input
            ref={nameRef}
            id="signup-name"
            type="text"
            autoComplete="name"
            placeholder="Your name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            aria-invalid={Boolean(fieldErrors.name)}
            aria-describedby={fieldErrors.name ? 'signup-name-error' : undefined}
            className={`${INPUT_BASE} ${
              fieldErrors.name
                ? 'border-[#DC143C] ring-[3px] ring-[#DC143C1F]'
                : 'border-[#262B31] focus:border-[#00E5A0] focus:ring-[3px] focus:ring-[#00E5A01F]'
            }`}
          />
          {fieldErrors.name && (
            <p id="signup-name-error" className="mt-1 text-xs text-[#DC143C]">
              {fieldErrors.name}
            </p>
          )}
        </div>

        <div>
          <label htmlFor="signup-email" className="mb-1 block text-[0.875rem] text-[#D9FFF199]">
            Email
          </label>
          <input
            ref={emailRef}
            id="signup-email"
            type="email"
            autoComplete="email"
            placeholder="you@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            aria-invalid={Boolean(fieldErrors.email)}
            aria-describedby={fieldErrors.email ? 'signup-email-error' : undefined}
            className={`${INPUT_BASE} ${
              fieldErrors.email
                ? 'border-[#DC143C] ring-[3px] ring-[#DC143C1F]'
                : 'border-[#262B31] focus:border-[#00E5A0] focus:ring-[3px] focus:ring-[#00E5A01F]'
            }`}
          />
          {fieldErrors.email && (
            <p id="signup-email-error" className="mt-1 text-xs text-[#DC143C]">
              {fieldErrors.email}
            </p>
          )}
        </div>

        <div>
          <label htmlFor="signup-password" className="mb-1 block text-[0.875rem] text-[#D9FFF199]">
            Password
          </label>
          <div className="relative">
            <input
              ref={passwordRef}
              id="signup-password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              placeholder="At least 10 characters"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              aria-invalid={Boolean(fieldErrors.password)}
              aria-describedby={fieldErrors.password ? 'signup-password-error' : 'signup-password-hint'}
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
          <p id="signup-password-hint" className="mt-1 text-xs text-[#D9FFF199]">
            At least 10 characters
          </p>
          {fieldErrors.password && (
            <p id="signup-password-error" className="mt-1 text-xs text-[#DC143C]">
              {fieldErrors.password}
            </p>
          )}
        </div>

        <div>
          <label htmlFor="signup-confirm" className="mb-1 block text-[0.875rem] text-[#D9FFF199]">
            Confirm password
          </label>
          <input
            ref={confirmRef}
            id="signup-confirm"
            type={showPassword ? 'text' : 'password'}
            autoComplete="new-password"
            placeholder="Re-enter your password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            aria-invalid={Boolean(fieldErrors.confirmPassword)}
            aria-describedby={fieldErrors.confirmPassword ? 'signup-confirm-error' : undefined}
            className={`${INPUT_BASE} ${
              fieldErrors.confirmPassword
                ? 'border-[#DC143C] ring-[3px] ring-[#DC143C1F]'
                : 'border-[#262B31] focus:border-[#00E5A0] focus:ring-[3px] focus:ring-[#00E5A01F]'
            }`}
          />
          {fieldErrors.confirmPassword && (
            <p id="signup-confirm-error" className="mt-1 text-xs text-[#DC143C]">
              {fieldErrors.confirmPassword}
            </p>
          )}
        </div>

        <KeyButton type="submit" variant="primary" loading={submitting} className="mt-2 w-full">
          Create account
        </KeyButton>
      </form>
    </AuthCard>
  );
}
