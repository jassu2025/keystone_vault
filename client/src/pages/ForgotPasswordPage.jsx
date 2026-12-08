import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import AuthCard from '../components/AuthCard';
import KeyButton from '../components/KeyButton';

const GENERIC_NOTICE =
  'If an account exists for that email, a reset link has been sent. Check your inbox and spam folder.';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const emailRef = useRef(null);

  useEffect(() => {
    if (cooldown <= 0) return undefined;
    const timer = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  async function handleSubmit(e) {
    e.preventDefault();
    if (submitting || cooldown > 0) return;
    setError('');
    setNotice('');

    const trimmed = email.trim();
    if (!trimmed) {
      setError('Email is required');
      emailRef.current?.focus();
      return;
    }

    setSubmitting(true);
    try {
      await api.post('/auth/forgot-password', { email: trimmed });
      setNotice(GENERIC_NOTICE);
      setCooldown(60);
    } catch (err) {
      if (err.response?.status === 429) {
        setError('Too many attempts, try again later');
      } else {
        setNotice(GENERIC_NOTICE);
        setCooldown(60);
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthCard
      title="Forgot password"
      footer={
        <Link to="/login" className="font-medium text-[#00E5A0] hover:underline">
          Back to sign in
        </Link>
      }
    >
      {error && (
        <div
          role="alert"
          className="mb-4 rounded-md border border-[#DC143C66] bg-[#DC143C1F] px-3 py-2 text-sm text-[#DC143C]"
        >
          {error}
        </div>
      )}

      {notice && (
        <div
          role="status"
          className="mb-4 rounded-md border border-[#00E5A0] bg-[#00E5A01F] px-3 py-2 text-sm text-[#00E5A0]"
        >
          {notice}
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
            onChange={(e) => setEmail(e.target.value)}
            className="min-h-[44px] w-full rounded-[0.375rem] border border-[#262B31] bg-[#14171A] px-4 py-3 text-[#D9FFF1] placeholder-[#D9FFF166] outline-none transition-colors duration-150 focus:border-[#00E5A0] focus:ring-[3px] focus:ring-[#00E5A01F]"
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
      </form>
    </AuthCard>
  );
}
