import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type { AuthMeResponse, AuthResponse, User, Workspace } from '@/types';
import { apiGet, apiPost, clearAccessToken, getAccessToken, onAuthFailure, setAccessToken } from './api';

export interface RegisterInput {
  email: string;
  password: string;
  full_name: string;
  workspace_name: string;
}

export interface LoginInput {
  email: string;
  password: string;
}

export interface AuthContextValue {
  user: User | null;
  workspace: Workspace | null;
  status: 'loading' | 'authenticated' | 'unauthenticated';
  login: (input: LoginInput) => Promise<void>;
  register: (input: RegisterInput) => Promise<void>;
  logout: () => void;
  refresh: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function applyAuth(response: AuthResponse, setter: (next: AuthContextValue['status'], auth: AuthResponse) => void) {
  setAccessToken(response.access_token);
  setter('authenticated', response);
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [workspace, setWorkspace] = useState<Workspace | null>(null);
  const [status, setStatus] = useState<AuthContextValue['status']>(() =>
    getAccessToken() ? 'loading' : 'unauthenticated',
  );

  const apply = useCallback((nextStatus: AuthContextValue['status'], response?: AuthResponse | AuthMeResponse) => {
    if (nextStatus === 'authenticated' && response) {
      setUser(response.user);
      setWorkspace(response.workspace);
    } else {
      setUser(null);
      setWorkspace(null);
    }
    setStatus(nextStatus);
  }, []);

  const refresh = useCallback(async () => {
    if (!getAccessToken()) {
      apply('unauthenticated');
      return;
    }
    try {
      const me = await apiGet<AuthMeResponse>('/auth/me');
      apply('authenticated', me);
    } catch {
      clearAccessToken();
      apply('unauthenticated');
    }
  }, [apply]);

  useEffect(() => {
    if (getAccessToken()) void refresh();
  }, [refresh]);

  useEffect(() => onAuthFailure(() => apply('unauthenticated')), [apply]);

  const login = useCallback(
    async (input: LoginInput) => {
      const response = await apiPost<AuthResponse>('/auth/login', input);
      applyAuth(response, (nextStatus) => apply(nextStatus, response));
    },
    [apply],
  );

  const register = useCallback(
    async (input: RegisterInput) => {
      const response = await apiPost<AuthResponse>('/auth/register', input);
      applyAuth(response, (nextStatus) => apply(nextStatus, response));
    },
    [apply],
  );

  const logout = useCallback(() => {
    clearAccessToken();
    apply('unauthenticated');
  }, [apply]);

  const value = useMemo<AuthContextValue>(
    () => ({ user, workspace, status, login, register, logout, refresh }),
    [user, workspace, status, login, register, logout, refresh],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within AuthProvider');
  return context;
}
