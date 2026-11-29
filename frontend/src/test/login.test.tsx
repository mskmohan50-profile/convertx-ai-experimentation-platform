import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LoginPage } from '@/pages/LoginPage';
import { useAuth, type AuthContextValue } from '@/lib/auth';

vi.mock('@/lib/auth', () => ({ useAuth: vi.fn() }));

const mockedUseAuth = vi.mocked(useAuth);

function authValue(login: AuthContextValue['login']): AuthContextValue {
  return {
    user: null,
    workspace: null,
    status: 'unauthenticated',
    login,
    register: vi.fn(),
    logout: vi.fn(),
    refresh: vi.fn(),
  };
}

function renderLogin() {
  return render(
    <MemoryRouter initialEntries={['/login']}>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/dashboard" element={<div>Dashboard reached</div>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('LoginPage', () => {
  beforeEach(() => {
    mockedUseAuth.mockReset();
  });

  it('submits credentials and navigates to the dashboard', async () => {
    const login = vi.fn().mockResolvedValue(undefined);
    mockedUseAuth.mockReturnValue(authValue(login));
    const user = userEvent.setup();

    renderLogin();
    await user.type(screen.getByLabelText('Work email'), 'growth@example.com');
    await user.type(screen.getByLabelText('Password'), 'correct-horse');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    await waitFor(() => expect(login).toHaveBeenCalledWith({ email: 'growth@example.com', password: 'correct-horse' }));
    expect(await screen.findByText('Dashboard reached')).toBeInTheDocument();
  });

  it('shows an auth failure message without navigating', async () => {
    const login = vi.fn().mockRejectedValue(new Error('Invalid email or password'));
    mockedUseAuth.mockReturnValue(authValue(login));
    const user = userEvent.setup();

    renderLogin();
    await user.type(screen.getByLabelText('Work email'), 'growth@example.com');
    await user.type(screen.getByLabelText('Password'), 'wrong-password');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByText('Invalid email or password')).toBeInTheDocument();
    expect(screen.queryByText('Dashboard reached')).not.toBeInTheDocument();
  });
});
