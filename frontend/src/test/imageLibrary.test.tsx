import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ImageLibraryModal } from '@/components/images/ImageLibraryModal';

const mocks = vi.hoisted(() => ({
  apiGet: vi.fn(),
  apiUpload: vi.fn(),
  resolveImageUrl: (url: string | undefined | null) => url ?? '',
}));

vi.mock('@/lib/api', () => ({
  apiGet: mocks.apiGet,
  apiUpload: mocks.apiUpload,
  resolveImageUrl: mocks.resolveImageUrl,
}));

const categories = [
  { id: 'coffee-shop', label: 'Coffee Shop' },
  { id: 'restaurant-food', label: 'Restaurant & Food' },
];

const libraryResponse = {
  provider: 'fallback',
  category: 'coffee-shop',
  query: 'coffee',
  page: 1,
  per_page: 12,
  has_more: false,
  images: Array.from({ length: 10 }, (_, i) => ({
    id: `img-${i}`,
    category: 'coffee-shop',
    thumb_url: `https://images.example.com/${i}-thumb.jpg`,
    full_url: `https://images.example.com/${i}-full.jpg`,
    alt: `Coffee ${i}`,
    attribution: { photographer: `Photographer ${i}`, source: 'Unsplash', source_url: `https://unsplash.com/photos/${i}` },
  })),
};

describe('ImageLibraryModal', () => {
  beforeEach(() => {
    mocks.apiGet.mockReset();
    mocks.apiUpload.mockReset();
    mocks.apiGet.mockImplementation((url: string) => {
      if (url === '/images/categories') return Promise.resolve(categories);
      if (url.startsWith('/images/library')) return Promise.resolve(libraryResponse);
      return Promise.reject(new Error(`unexpected ${url}`));
    });
  });

  it('loads categories and real photos, then selects an image', async () => {
    const onSelect = vi.fn();
    render(<ImageLibraryModal open onClose={() => undefined} onSelect={onSelect} />);

    expect(await screen.findByRole('button', { name: 'Coffee Shop' })).toBeInTheDocument();
    await waitFor(() => expect(screen.getAllByRole('img').length).toBeGreaterThanOrEqual(10));

    fireEvent.click(screen.getByRole('button', { name: /Coffee 0/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Select image' }));

    expect(onSelect).toHaveBeenCalledWith('https://images.example.com/0-full.jpg');
  });

  it('uploads a valid image and selects the returned URL', async () => {
    const onSelect = vi.fn();
    mocks.apiUpload.mockResolvedValue({ url: '/api/v1/images/uploads/test.png', filename: 'test.png', content_type: 'image/png', size: 10 });
    render(<ImageLibraryModal open onClose={() => undefined} onSelect={onSelect} />);

    await screen.findByRole('button', { name: 'Coffee Shop' });
    const file = new File(['png'], 'photo.png', { type: 'image/png' });
    const input = document.querySelector('input[type="file"]') as HTMLInputElement;
    fireEvent.change(input, { target: { files: [file] } });

    await waitFor(() => expect(mocks.apiUpload).toHaveBeenCalled());
    await waitFor(() => expect(onSelect).toHaveBeenCalledWith('/api/v1/images/uploads/test.png'));
  });
});
