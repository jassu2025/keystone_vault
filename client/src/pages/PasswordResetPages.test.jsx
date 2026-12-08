// @vitest-environment jsdom
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import ForgotPasswordPage from './ForgotPasswordPage';
import ResetPasswordPage from './ResetPasswordPage';
import { api } from '../api';

vi.mock('../api', () => ({
  api: {
    post: vi.fn(),
  },
}));

describe('ForgotPasswordPage & ResetPasswordPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('ForgotPasswordPage shows the same generic message for any email', async () => {
    api.post.mockResolvedValue({ data: { message: 'ok' } });

    render(
      <MemoryRouter>
        <ForgotPasswordPage />
      </MemoryRouter>
    );

    const input = screen.getByLabelText(/email/i);
    fireEvent.change(input, { target: { value: 'unknown@example.com' } });
    fireEvent.submit(input.closest('form'));

    await waitFor(() =>
      expect(
        screen.getByText(/If an account exists for that email, a reset link has been sent/i)
      ).toBeTruthy()
    );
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
