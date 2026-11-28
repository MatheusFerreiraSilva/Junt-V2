import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { JuntoLogo } from '../JuntoLogo';
import {
  LOGO_COLOR_LIGHT,
  LOGO_MONO_BLACK,
  LOGO_MONO_MINT,
  LOGO_MONO_WHITE,
  LOGO_PRIMARY_DARK,
} from '../../assets/brand';

afterEach(() => {
  cleanup();
  delete document.documentElement.dataset.themePreset;
});

describe('JuntoLogo', () => {
  it('renders primary dark PNG inside circular medallion with 360 spring interactivity by default', () => {
    const { container } = render(<JuntoLogo />);
    const img = screen.getByRole('img', { name: 'Junto' });
    expect(img).toHaveAttribute('src', LOGO_PRIMARY_DARK);
    expect(img.className).toContain('scale-[1.06]');
    const medallion = img.parentElement!;
    expect(medallion.className).toContain('rounded-full');
    expect(medallion.className).toContain('hover:rotate-[360deg]');
    expect(container.querySelector('.animate-orbit-cw')).toBeNull();
  });

  it('switches automatically to mono-white in neo-gothic-stealth preset unless forceColor is true', () => {
    document.documentElement.dataset.themePreset = 'neo-gothic-stealth';
    const { rerender } = render(<JuntoLogo variant="color" />);
    expect(screen.getByRole('img', { name: 'Junto' })).toHaveAttribute('src', LOGO_MONO_WHITE);

    rerender(<JuntoLogo variant="color" forceColor />);
    expect(screen.getByRole('img', { name: 'Junto' })).toHaveAttribute('src', LOGO_PRIMARY_DARK);
  });

  it('renders requested variants and size dimensions accurately', () => {
    const { rerender } = render(<JuntoLogo variant="mono-mint" size="hero" />);
    let img = screen.getByRole('img', { name: 'Junto' });
    expect(img).toHaveAttribute('src', LOGO_MONO_MINT);
    expect(img.parentElement).toHaveStyle({ width: '112px', height: '112px' });

    rerender(<JuntoLogo variant="mono-black" size="xs" />);
    img = screen.getByRole('img', { name: 'Junto' });
    expect(img).toHaveAttribute('src', LOGO_MONO_BLACK);
    expect(img.parentElement).toHaveStyle({ width: '24px', height: '24px' });

    rerender(<JuntoLogo variant="light" size="lg" />);
    img = screen.getByRole('img', { name: 'Junto' });
    expect(img).toHaveAttribute('src', LOGO_COLOR_LIGHT);
    expect(img.parentElement).toHaveStyle({ width: '56px', height: '56px' });
  });

  it('renders orbit rings, float animation, and wordmark when enabled', () => {
    const { container } = render(
      <JuntoLogo animation="orbit" showWordmark interactive={false} />
    );
    expect(container.querySelector('.animate-logo-float')).not.toBeNull();
    expect(container.querySelector('.animate-orbit-cw')).not.toBeNull();
    expect(container.querySelector('.animate-orbit-ccw')).not.toBeNull();
    expect(container.textContent).toContain('Junto.');
    const medallion = container.querySelector('.rounded-full.overflow-hidden')!;
    expect(medallion.className).not.toContain('hover:rotate-[360deg]');
  });
});
