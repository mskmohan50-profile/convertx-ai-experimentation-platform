import { render, screen } from '@testing-library/react';
import { PagePreview } from '@/components/pages/PagePreview';
import { DEFAULT_LANDING_PAGE_THEME } from '@/types';

const variant = {
  headline: 'Themed headline',
  description: 'Themed description',
  cta_text: 'Join now',
};

describe('PagePreview saved theme', () => {
  it('applies colors, centered layout, and the saved CTA accent', () => {
    const { container } = render(
      <PagePreview
        variant={variant}
        theme={{
          accent_color: '#ff5722',
          accent_secondary_color: '#00ffaa',
          background_color: '#123456',
          text_color: '#ffffff',
          layout: 'centered',
          image_position: 'right',
          font_family: 'geist',
        }}
      />,
    );

    expect(container.querySelector('section')).toHaveStyle({ backgroundColor: '#123456', color: '#ffffff' });
    expect(screen.getByRole('heading', { name: 'Themed headline' })).toHaveStyle({ color: '#ffffff' });
    expect(screen.getByRole('button', { name: 'Join now' }).style.backgroundImage).toContain('#ff5722');
    expect(screen.getByTestId('hero-visual').className).toContain('mx-auto');
  });

  it('moves the visual first in split layout when image_position is left', () => {
    render(
      <PagePreview
        variant={variant}
        theme={{ ...DEFAULT_LANDING_PAGE_THEME, layout: 'split', image_position: 'left' }}
      />,
    );

    expect(screen.getByTestId('hero-visual').className).toContain('lg:order-first');
  });
});
