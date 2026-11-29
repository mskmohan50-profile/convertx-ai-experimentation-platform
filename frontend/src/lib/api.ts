import axios, { type AxiosError, type AxiosRequestConfig, type InternalAxiosRequestConfig } from 'axios';

export const API_PREFIX = '/api/v1';
const SESSION_TOKEN_KEY = 'convertx.access_token';
const AUTH_FAILURE_EVENT = 'convertx:auth-failure';

let memoryToken: string | null = null;

function apiBaseUrl(): string {
  const configured = import.meta.env.VITE_API_URL?.trim();
  return (configured || 'http://localhost:8000').replace(/\/+$/, '');
}

export function resolveImageUrl(url: string | undefined | null): string {
  if (!url) return '';
  if (/^(https?:\/\/|data:|blob:)/i.test(url)) return url;
  if (url.startsWith('/')) return `${apiBaseUrl()}${url}`;
  return url;
}

export const api = axios.create({
  baseURL: `${apiBaseUrl()}${API_PREFIX}`,
  timeout: 15000,
  headers: { 'Content-Type': 'application/json' },
});

export class ApiError extends Error {
  readonly status?: number;
  readonly retryAfter?: number;
  readonly details?: unknown;

  constructor(message: string, status?: number, retryAfter?: number, details?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.retryAfter = retryAfter;
    this.details = details;
  }
}

function parseRetryAfter(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) return Math.max(0, value);
  if (typeof value === 'string') {
    const numeric = Number(value);
    if (Number.isFinite(numeric)) return Math.max(0, numeric);
    const date = Date.parse(value);
    if (!Number.isNaN(date)) return Math.max(0, Math.ceil((date - Date.now()) / 1000));
  }
  return undefined;
}

export function toApiError(error: unknown): ApiError {
  if (axios.isAxiosError(error)) {
    const axiosError = error as AxiosError<{ detail?: string; message?: string; error?: string }>;
    const status = axiosError.response?.status;
    const data = axiosError.response?.data;
    const message =
      data?.detail ||
      data?.message ||
      data?.error ||
      axiosError.message ||
      'The request could not be completed.';
    const header = axiosError.response?.headers?.['retry-after'];
    return new ApiError(
      message,
      status,
      parseRetryAfter(header) ?? (status === 429 ? 5 : undefined),
      data,
    );
  }
  if (error instanceof ApiError) return error;
  if (error instanceof Error) return new ApiError(error.message);
  return new ApiError('Something went wrong. Please try again.');
}

export function isRateLimitError(error: unknown): boolean {
  const status = error instanceof ApiError ? error.status : (error as { response?: { status?: number } })?.response?.status;
  return status === 429;
}

export function setAccessToken(token: string): void {
  memoryToken = token;
  try {
    sessionStorage.setItem(SESSION_TOKEN_KEY, token);
  } catch {
    // Session storage may be unavailable (private mode); in-memory token still works.
  }
}

export function getAccessToken(): string | null {
  if (memoryToken) return memoryToken;
  try {
    return sessionStorage.getItem(SESSION_TOKEN_KEY);
  } catch {
    return null;
  }
}

export function clearAccessToken(): void {
  memoryToken = null;
  try {
    sessionStorage.removeItem(SESSION_TOKEN_KEY);
  } catch {
    // Ignore storage errors.
  }
}

export function dispatchAuthFailure(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new Event(AUTH_FAILURE_EVENT));
}

export function onAuthFailure(handler: () => void): () => void {
  if (typeof window === 'undefined') return () => undefined;
  window.addEventListener(AUTH_FAILURE_EVENT, handler);
  return () => window.removeEventListener(AUTH_FAILURE_EVENT, handler);
}

api.interceptors.request.use((config: InternalAxiosRequestConfig) => {
  const token = getAccessToken();
  if (token) config.headers.set('Authorization', `Bearer ${token}`);
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error: unknown) => {
    if (axios.isAxiosError(error) && error.response?.status === 401) {
      clearAccessToken();
      dispatchAuthFailure();
    }
    return Promise.reject(toApiError(error));
  },
);

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Retry only documented 429 responses, honouring Retry-After when supplied. */
export async function withRetry<T>(
  request: () => Promise<T>,
  options: { retries?: number; baseDelayMs?: number } = {},
): Promise<T> {
  const retries = options.retries ?? 2;
  const baseDelayMs = options.baseDelayMs ?? 500;
  let attempt = 0;
  for (;;) {
    try {
      return await request();
    } catch (error) {
      if (!isRateLimitError(error) || attempt >= retries) throw error;
      const retryAfterSeconds = error instanceof ApiError ? error.retryAfter : undefined;
      const waitMs = retryAfterSeconds ? retryAfterSeconds * 1000 : baseDelayMs * 2 ** attempt;
      attempt += 1;
      await delay(Math.min(waitMs, 15000));
    }
  }
}

export async function apiGet<T>(url: string, config?: AxiosRequestConfig): Promise<T> {
  const response = await api.get<T>(url, config);
  return response.data;
}

export async function apiPost<T>(url: string, body?: unknown, config?: AxiosRequestConfig): Promise<T> {
  const response = await api.post<T>(url, body, config);
  return response.data;
}

export async function apiPatch<T>(url: string, body?: unknown, config?: AxiosRequestConfig): Promise<T> {
  const response = await api.patch<T>(url, body, config);
  return response.data;
}

export async function apiDelete<T>(url: string, config?: AxiosRequestConfig): Promise<T> {
  const response = await api.delete<T>(url, config);
  return response.data;
}

export async function apiUpload<T>(
  url: string,
  formData: FormData,
  onProgress?: (percent: number) => void,
): Promise<T> {
  const response = await api.post<T>(url, formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
    onUploadProgress: (event) => {
      if (!onProgress) return;
      const total = event.total ?? 0;
      if (total > 0) onProgress(Math.round((event.loaded / total) * 100));
    },
  });
  return response.data;
}
