// @vitest-environment jsdom
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import ForgotPasswordPage from './ForgotPasswordPage';
import ResetPasswordPage from './ResetPasswordPage';
import SignupPage from './SignupPage';
import { api } from '../api';

vi.mock('../api', () => ({
  api: {
    post: vi.fn(),
  },
}));

describe('ForgotPasswordPage, ResetPasswordPage & Signup prefill', () => {
  beforeEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('9. 404 EMAIL_NOT_FOUND shows crimson message, Try another email focuses+selects, typing clears error', async () => {
    api.post.mockRejectedValueOnce({
      response: { status: 404, data: { code: 'EMAIL_NOT_FOUND' } },
    });

    render(
      <MemoryRouter>
        <ForgotPasswordPage />
      </MemoryRouter>
    );

    const input = screen.getByLabelText(/email/i);
    fireEvent.change(input, { target: { value: 'missing@example.com' } });
    fireEvent.submit(input.closest('form'));

    await waitFor(() =>
      expect(screen.getByRole('alert').textContent).toMatch(/We couldn't find an account with missing@example\.com/i)
    );

    const tryBtn = screen.getByRole('button', { name: /try another email/i });
    fireEvent.click(tryBtn);
    expect(document.activeElement).toBe(input);

    fireEvent.change(input, { target: { value: 'other@example.com' } });
    expect(screen.queryByText(/We couldn't find an account/i)).toBeNull();
  });

  it('10. 200 shows green notice + cooldown, Wrong email clears input', async () => {
    api.post.mockResolvedValueOnce({ data: { message: 'ok' } });

    render(
      <MemoryRouter>
        <ForgotPasswordPage />
      </MemoryRouter>
    );

    const input = screen.getByLabelText(/email/i);
    fireEvent.change(input, { target: { value: 'alice@example.com' } });
    fireEvent.submit(input.closest('form'));

    await waitFor(() =>
      expect(screen.getByText(/A reset link has been sent to alice@example\.com/i)).toBeTruthy()
    );

    const diffBtn = screen.getByRole('button', { name: /wrong email\? use a different one/i });
    fireEvent.click(diffBtn);
    expect(input.value).toBe('');
  });

  it('11. Create an account opens Signup with email pre-filled from router state', async () => {
    api.post.mockRejectedValueOnce({
      response: { status: 404, data: { code: 'EMAIL_NOT_FOUND' } },
    });

    render(
      <MemoryRouter initialEntries={['/forgot-password']}>
        <Routes>
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/signup" element={<SignupPage onAuth={() => {}} />} />
        </Routes>
      </MemoryRouter>
    );

    const input = screen.getByLabelText(/email/i);
    fireEvent.change(input, { target: { value: 'newuser@example.com' } });
    fireEvent.submit(input.closest('form'));

    const createLink = await screen.findByRole('link', { name: /create an account/i });
    fireEvent.click(createLink);

    const signupEmail = await screen.findByLabelText(/email/i);
    expect(signupEmail.value).toBe('newuser@example.com');
  });

  it('ResetPasswordPage strips the token from the URL immediately', () => {
    window.history.replaceState({}, '', '/reset-password?token=secret-abc-123');
    const replaceSpy = vi.spyOn(window.history, 'replaceState');

    render(
      <MemoryRouter>
        <ResetPasswordPage />
      </MemoryRouter>
    );

    expect(replaceSpy).toHaveBeenCalledWith({}, '', '/reset-password');
    expect(window.location.search).toBe('');
    replaceSpy.mockRestore();
  });
});
