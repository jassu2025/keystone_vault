import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import AuthCard from '../components/AuthCard';
import KeyButton from '../components/KeyButton';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [sentEmail, setSentEmail] = useState('');
  const [notFoundEmail, setNotFoundEmail] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const emailRef = useRef(null);

  useEffect(() => {
    if (cooldown <= 0) return undefined;
    const timer = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  function handleTryAnother() {
    setNotFoundEmail('');
    setError('');
    emailRef.current?.focus();
    emailRef.current?.select();
  }

  function handleUseDifferent() {
    setSentEmail('');
    setEmail('');
    emailRef.current?.focus();
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (submitting || cooldown > 0) return;
    setError('');
    setNotFoundEmail('');
    setSentEmail('');

    const trimmed = email.trim();
    if (!trimmed) {
      setError('Email is required');
      emailRef.current?.focus();
      return;
    }

    setSubmitting(true);
    try {
      await api.post('/auth/forgot-password', { email: trimmed });
      setSentEmail(trimmed);
      setCooldown(60);
    } catch (err) {
      const status = err.response?.status;
      const code = err.response?.data?.code;
      if (status === 404 && code === 'EMAIL_NOT_FOUND') {
        setNotFoundEmail(trimmed);
      } else if (status === 429) {
        setError('Too many attempts. Please try again later.');
        setCooldown(60);
      } else {
        setError(err.response?.data?.error || 'Could not send reset link. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  const hasFieldError = Boolean(notFoundEmail || error);

  return (
    <AuthCard
      title="Forgot password"
      footer={
        <Link to="/login" className="font-medium text-[#00E5A0] hover:underline">
          Back to sign in
        </Link>
      }
    >
      {notFoundEmail && (
        <div
          id="forgot-error"
          role="alert"
          className="mb-4 flex flex-col gap-2 rounded-md border border-[#DC143C66] bg-[#DC143C1F] px-3 py-2.5 text-sm text-[#DC143C]"
        >
          <span>We couldn&apos;t find an account with {notFoundEmail}.</span>
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <button
              type="button"
              onClick={handleTryAnother}
              className="cursor-pointer border-0 bg-transparent p-0 font-medium text-[#D9FFF1] underline"
            >
              Try another email
            </button>
            <Link
              to="/signup"
              state={{ email: notFoundEmail }}
              className="font-medium text-[#00E5A0] hover:underline"
            >
              Create an account
            </Link>
          </div>
        </div>
      )}

      {error && (
        <div
          id="forgot-error"
          role="alert"
          className="mb-4 rounded-md border border-[#DC143C66] bg-[#DC143C1F] px-3 py-2 text-sm text-[#DC143C]"
        >
          {error}
        </div>
      )}

      {sentEmail && (
        <div
          role="status"
          className="mb-4 flex flex-col gap-2 rounded-md border border-[#00E5A0] bg-[#00E5A01F] px-3 py-2.5 text-sm text-[#00E5A0]"
        >
          <span>A reset link has been sent to {sentEmail}. Check your inbox and spam folder.</span>
          <button
            type="button"
            onClick={handleUseDifferent}
            className="self-start cursor-pointer border-0 bg-transparent p-0 text-xs font-medium text-[#D9FFF1] underline"
          >
            Wrong email? Use a different one
          </button>
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
        <div>
          <label htmlFor="forgot-email" className="mb-1 block text-[0.875rem] text-[#D9FFF199]">
            Email
          </label>
          <input
            ref={emailRef}
            id="forgot-email"
            type="email"
            autoComplete="email"
            placeholder="you@example.com"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              if (notFoundEmail) setNotFoundEmail('');
              if (error) setError('');
            }}
            aria-invalid={hasFieldError ? 'true' : undefined}
            aria-describedby={hasFieldError ? 'forgot-error' : undefined}
            className={`min-h-[44px] w-full rounded-[0.375rem] border bg-[#14171A] px-4 py-3 text-[#D9FFF1] placeholder-[#D9FFF166] outline-none transition-colors duration-150 ${
              hasFieldError
                ? 'border-[#DC143C] ring-[3px] ring-[#DC143C1F]'
                : 'border-[#262B31] focus:border-[#00E5A0] focus:ring-[3px] focus:ring-[#00E5A01F]'
            }`}
          />
        </div>

        <KeyButton
          type="submit"
          variant="primary"
          loading={submitting}
          disabled={cooldown > 0}
          className="mt-1 w-full"
        >
          {cooldown > 0 ? `Send again in ${cooldown}s` : 'Send reset link'}
        </KeyButton>

        {cooldown > 0 && sentEmail && (
          <p className="m-0 text-center text-xs text-[#D9FFF199]">Didn&apos;t get it? Check spam.</p>
        )}
      </form>

      <span className="sr-only" aria-live="polite">
        {notFoundEmail ? `We couldn't find an account with ${notFoundEmail}.` : error}
      </span>
    </AuthCard>
  );
}
