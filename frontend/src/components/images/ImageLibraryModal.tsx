import { useEffect, useMemo, useState } from 'react';
import { Alert, Button, Input, LoadingState, Modal } from '@/components/ui';
import { apiGet, apiUpload, resolveImageUrl } from '@/lib/api';
import { cx } from '@/lib/format';

export interface ImageCategory {
  id: string;
  label: string;
}

interface ImageAttribution {
  photographer?: string | null;
  source: string;
  source_url?: string | null;
}

export interface LibraryImage {
  id: string;
  category?: string | null;
  thumb_url: string;
  full_url: string;
  alt: string;
  attribution: ImageAttribution;
}

interface ImageLibraryResponse {
  provider: string;
  category?: string | null;
  query?: string | null;
  page: number;
  per_page: number;
  has_more: boolean;
  images: LibraryImage[];
}

interface ImageUploadResponse {
  url: string;
  filename: string;
  content_type: string;
  size: number;
}

const ACCEPTED = ['image/jpeg', 'image/png', 'image/webp'];

export function ImageLibraryModal({
  open,
  onClose,
  onSelect,
  title = 'Image library',
}: {
  open: boolean;
  onClose: () => void;
  onSelect: (url: string) => void;
  title?: string;
}) {
  const [categories, setCategories] = useState<ImageCategory[]>([]);
  const [category, setCategory] = useState<string>('coffee-shop');
  const [query, setQuery] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [images, setImages] = useState<LibraryImage[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [provider, setProvider] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<LibraryImage | null>(null);
  const [uploadBusy, setUploadBusy] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadPreview, setUploadPreview] = useState<string | null>(null);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    apiGet<ImageCategory[]>('/images/categories')
      .then((cats) => {
        if (cancelled) return;
        setCategories(cats);
        if (cats.length > 0 && !cats.some((c) => c.id === category)) setCategory(cats[0].id);
      })
      .catch((e) => !cancelled && setError(e instanceof Error ? e.message : 'Could not load categories'));
    return () => {
      cancelled = true;
    };
  }, [open, category]);

  useEffect(() => {
    if (!open || !category) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    const params = new URLSearchParams({ category, page: String(page), per_page: '12' });
    if (search.trim()) params.set('q', search.trim());
    apiGet<ImageLibraryResponse>(`/images/library?${params.toString()}`)
      .then((res) => {
        if (cancelled) return;
        setProvider(res.provider);
        setHasMore(res.has_more);
        setImages((prev) => (page === 1 ? res.images : [...prev, ...res.images]));
      })
      .catch((e) => !cancelled && setError(e instanceof Error ? e.message : 'Could not load images'))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [open, category, search, page]);

  useEffect(() => {
    if (!open) {
      setSelected(null);
      setUploadError(null);
      setUploadProgress(null);
      setUploadPreview((prev) => {
        if (prev && typeof URL.revokeObjectURL === 'function') URL.revokeObjectURL(prev);
        return null;
      });
    }
  }, [open]);

  const selectedUrl = selected?.full_url ?? null;
  const canLoadMore = hasMore && !loading;

  const categoryLabel = useMemo(() => categories.find((c) => c.id === category)?.label ?? 'Images', [categories, category]);

  function pickCategory(next: string) {
    setCategory(next);
    setPage(1);
    setImages([]);
    setSelected(null);
  }

  function submitSearch() {
    setPage(1);
    setImages([]);
    setSelected(null);
    setSearch(query);
  }

  async function handleUpload(file: File | undefined) {
    if (!file) return;
    setUploadError(null);
    if (!ACCEPTED.includes(file.type)) {
      setUploadError('Only JPG, PNG, and WebP images are allowed.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setUploadError('Image must be 5MB or smaller.');
      return;
    }
    const localPreview = typeof URL.createObjectURL === 'function' ? URL.createObjectURL(file) : null;
    setUploadPreview((prev) => {
      if (prev && typeof URL.revokeObjectURL === 'function') URL.revokeObjectURL(prev);
      return localPreview;
    });
    setUploadBusy(true);
    setUploadProgress(0);
    try {
      const form = new FormData();
      form.append('file', file);
      const uploaded = await apiUpload<ImageUploadResponse>('/images/upload', form, setUploadProgress);
      onSelect(uploaded.url);
      onClose();
    } catch (e) {
      setUploadError(e instanceof Error ? e.message : 'Upload failed.');
    } finally {
      setUploadBusy(false);
      setUploadProgress(null);
    }
  }

  return (
    <Modal open={open} onClose={onClose} title={title} className="max-w-6xl">
      <div className="space-y-4">
        <div className="flex flex-wrap gap-2">
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => pickCategory(cat.id)}
              className={cx(
                'rounded-full border px-3 py-1.5 text-xs font-medium transition',
                category === cat.id
                  ? 'border-violet-400/60 bg-violet-500/20 text-white'
                  : 'border-white/10 bg-white/[0.03] text-slate-300 hover:border-white/25 hover:text-white',
              )}
            >
              {cat.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-end gap-3">
          <div className="min-w-[220px] flex-1">
            <Input
              label="Search images"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={`Search ${categoryLabel.toLowerCase()}...`}
              onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), submitSearch())}
            />
          </div>
          <Button variant="secondary" onClick={submitSearch}>Search</Button>
          <label className="inline-flex cursor-pointer items-center">
            <input
              type="file"
              accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
              className="sr-only"
              onChange={(e) => void handleUpload(e.target.files?.[0])}
            />
            <span className={cx('inline-flex h-11 items-center rounded-xl border border-white/15 bg-white/[0.06] px-4 text-sm font-semibold text-white hover:bg-white/10', uploadBusy && 'opacity-50')}>
              {uploadBusy ? 'Uploading…' : 'Upload your own'}
            </span>
          </label>
        </div>

        {provider === 'fallback' && (
          <Alert tone="amber" title="Using curated fallback photos">
            No Unsplash/Pexels API key is configured on the backend. Showing curated real Unsplash photographs; configure `UNSPLASH_ACCESS_KEY` or `PEXELS_API_KEY` for live search.
          </Alert>
        )}
        {error && <Alert tone="red" title="Image library error">{error}</Alert>}
        {uploadError && <Alert tone="red" title="Upload failed">{uploadError}</Alert>}
        {uploadPreview && (
          <div className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/[0.03] p-3">
            <img src={uploadPreview} alt="Upload preview" className="h-16 w-24 rounded-lg object-cover" />
            <div className="text-sm text-slate-300">
              {uploadBusy ? `Uploading image… ${uploadProgress ?? 0}%` : 'Upload preview'}
              <p className="text-xs text-slate-500">JPG, PNG, or WebP up to 5MB.</p>
              {uploadBusy && (
                <div className="mt-2 h-1.5 w-40 overflow-hidden rounded-full bg-white/10">
                  <div className="h-full bg-violet-400 transition-all" style={{ width: `${uploadProgress ?? 0}%` }} />
                </div>
              )}
            </div>
          </div>
        )}

        {loading && images.length === 0 ? (
          <LoadingState label="Loading real photographs…" />
        ) : images.length === 0 ? (
          <p className="text-sm text-slate-400">No images found. Try a different search.</p>
        ) : (
          <div className="grid max-h-[55vh] gap-3 overflow-auto pr-1 sm:grid-cols-2 lg:grid-cols-4">
            {images.map((img) => {
              const active = selected?.id === img.id;
              return (
                <button
                  key={img.id}
                  type="button"
                  onClick={() => setSelected(img)}
                  className={cx(
                    'group overflow-hidden rounded-xl border text-left transition',
                    active ? 'border-violet-400 ring-2 ring-violet-400/40' : 'border-white/10 hover:border-white/25',
                  )}
                >
                  <img
                    src={resolveImageUrl(img.thumb_url)}
                    alt={img.alt}
                    loading="lazy"
                    className="h-36 w-full object-cover"
                    onError={(e) => { e.currentTarget.src = 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" width="600" height="360"><rect width="100%" height="100%" fill="%23131b2e"/><text x="50%" y="50%" fill="%2394a3b8" dominant-baseline="middle" text-anchor="middle" font-size="20">Image unavailable</text></svg>'; }}
                  />
                  <div className="bg-navy-900/80 px-2 py-1.5">
                    <p className="truncate text-[11px] text-slate-400">
                      {img.attribution.photographer ? `${img.attribution.photographer} · ` : ''}
                      {img.attribution.source_url ? (
                        <a href={img.attribution.source_url} target="_blank" rel="noreferrer" className="underline hover:text-slate-200" onClick={(e) => e.stopPropagation()}>
                          {img.attribution.source}
                        </a>
                      ) : img.attribution.source}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-4">
          <div className="text-xs text-slate-400">
            {selected ? `Selected: ${selected.alt}` : 'Select a photograph to use it in your landing page.'}
          </div>
          <div className="flex gap-2">
            {canLoadMore && <Button variant="secondary" onClick={() => setPage((p) => p + 1)}>Load more</Button>}
            <Button variant="ghost" onClick={onClose}>Cancel</Button>
            <Button
              disabled={!selectedUrl}
              onClick={() => {
                if (selectedUrl) {
                  onSelect(selectedUrl);
                  onClose();
                }
              }}
            >
              Select image
            </Button>
          </div>
        </div>
      </div>
    </Modal>
  );
}
