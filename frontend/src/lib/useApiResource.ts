import { useCallback, useEffect, useRef, useState, type DependencyList } from 'react';
import { ApiError, isRateLimitError, toApiError, withRetry } from './api';

export type DataStatus = 'loading' | 'success' | 'empty' | 'error' | 'rate-limited';

export interface ResourceState<T> {
  status: DataStatus;
  data: T | null;
  error: ApiError | null;
  retryAfter: number | null;
  reload: () => void;
}

interface Options<T> {
  enabled?: boolean;
  isEmpty?: (data: T) => boolean;
  retryOnRateLimit?: boolean;
}

export function useApiResource<T>(
  fetcher: () => Promise<T>,
  deps: DependencyList,
  options: Options<T> = {},
): ResourceState<T> {
  const [state, setState] = useState<Omit<ResourceState<T>, 'reload'>>({
    status: 'loading',
    data: null,
    error: null,
    retryAfter: null,
  });
  const [nonce, setNonce] = useState(0);
  const fetcherRef = useRef(fetcher);
  fetcherRef.current = fetcher;
  const optionsRef = useRef(options);
  optionsRef.current = options;

  const reload = useCallback(() => setNonce((value) => value + 1), []);

  useEffect(() => {
    if (options.enabled === false) {
      setState({ status: 'loading', data: null, error: null, retryAfter: null });
      return;
    }
    let cancelled = false;
    setState({ status: 'loading', data: null, error: null, retryAfter: null });

    const run = async () => {
      try {
        const currentOptions = optionsRef.current;
        const result = currentOptions.retryOnRateLimit
          ? await withRetry(() => fetcherRef.current())
          : await fetcherRef.current();
        if (cancelled) return;
        setState({
          status: currentOptions.isEmpty?.(result) ? 'empty' : 'success',
          data: result,
          error: null,
          retryAfter: null,
        });
      } catch (error) {
        if (cancelled) return;
        const apiError = toApiError(error);
        setState({
          status: isRateLimitError(apiError) ? 'rate-limited' : 'error',
          data: null,
          error: apiError,
          retryAfter: apiError.retryAfter ?? null,
        });
      }
    };

    void run();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, nonce, options.enabled]);

  return { ...state, reload };
}
