import React, { useEffect, useState } from 'react';
import {
  LOGO_COLOR_LIGHT,
  LOGO_MONO_BLACK,
  LOGO_MONO_MINT,
  LOGO_MONO_WHITE,
  LOGO_PRIMARY_DARK,
} from '../assets/brand';

export interface JuntoLogoProps {
  variant?: 'color' | 'mono-white' | 'mono-black' | 'mono-mint' | 'light';
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl' | 'hero'; // 24, 32, 40, 56, 80, 112px
  animation?: 'none' | 'spin' | 'spin-slow' | 'gyro' | 'float' | 'orbit';
  interactive?: boolean; // padrão true: giro 360° spring no hover/tap
  showWordmark?: boolean;
  forceColor?: boolean;
  className?: string;
}

const SIZE_MAP: Record<NonNullable<JuntoLogoProps['size']>, { px: number; wordmarkClass: string }> = {
  xs: { px: 24, wordmarkClass: 'text-base' },
  sm: { px: 32, wordmarkClass: 'text-xl' },
  md: { px: 40, wordmarkClass: 'text-2xl' },
  lg: { px: 56, wordmarkClass: 'text-3xl' },
  xl: { px: 80, wordmarkClass: 'text-4xl' },
  hero: { px: 112, wordmarkClass: 'text-5xl' },
};

const ANIMATION_CLASS: Record<NonNullable<JuntoLogoProps['animation']>, string> = {
  none: '',
  spin: 'animate-logo-spin',
  'spin-slow': 'animate-logo-spin-slow',
  gyro: 'animate-logo-gyro',
  float: 'animate-logo-float',
  orbit: 'animate-logo-float',
};

function readIsStealthPreset(): boolean {
  if (typeof document === 'undefined') return false;
  return document.documentElement.dataset.themePreset === 'neo-gothic-stealth';
}

export const JuntoLogo: React.FC<JuntoLogoProps> = ({
  variant = 'color',
  size = 'md',
  animation = 'none',
  interactive = true,
  showWordmark = false,
  forceColor = false,
  className = '',
}) => {
  const [isStealthPreset, setIsStealthPreset] = useState<boolean>(readIsStealthPreset);

  useEffect(() => {
    if (typeof document === 'undefined' || typeof MutationObserver === 'undefined') return;
    setIsStealthPreset(readIsStealthPreset());
    const observer = new MutationObserver(() => {
      setIsStealthPreset(readIsStealthPreset());
    });
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme-preset'],
    });
    return () => observer.disconnect();
  }, []);

  const resolvedVariant: NonNullable<JuntoLogoProps['variant']> =
    variant === 'color' && !forceColor && isStealthPreset ? 'mono-white' : variant;

  const srcMap: Record<NonNullable<JuntoLogoProps['variant']>, string> = {
    color: LOGO_PRIMARY_DARK,
    'mono-white': LOGO_MONO_WHITE,
    'mono-black': LOGO_MONO_BLACK,
    'mono-mint': LOGO_MONO_MINT,
    light: LOGO_COLOR_LIGHT,
  };

  const { px, wordmarkClass } = SIZE_MAP[size] || SIZE_MAP.md;
  const animClass = ANIMATION_CLASS[animation] || '';
  const interactiveClass = interactive
    ? 'transition-transform duration-700 ease-[cubic-bezier(0.34,1.56,0.64,1)] hover:rotate-[360deg] hover:scale-105 active:scale-95'
    : '';

  const medallion = (
    <div
      className={`rounded-full overflow-hidden bg-[#1E2024] border border-[#383D47] flex items-center justify-center shrink-0 ${animClass} ${interactiveClass}`}
      style={{ width: px, height: px }}
    >
      <img
        src={srcMap[resolvedVariant]}
        alt={showWordmark ? '' : 'Junto'}
        aria-hidden={showWordmark ? true : undefined}
        className="w-full h-full object-cover scale-[1.06] select-none pointer-events-none"
        draggable={false}
        referrerPolicy="no-referrer"
      />
    </div>
  );

  return (
    <div
      className={`inline-flex items-center ${animation === 'orbit' ? 'gap-4' : 'gap-2.5'} select-none ${className}`}
    >
      {animation === 'orbit' ? (
        <div
          className="relative inline-flex items-center justify-center shrink-0"
          style={{ width: px, height: px }}
        >
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-[-6px] rounded-full border-[1.5px] border-[var(--accent-primary)] animate-orbit-cw"
          >
            <span className="absolute -top-[3px] left-1/2 -translate-x-1/2 h-1.5 w-1.5 rounded-full bg-[var(--accent-primary)]" />
          </span>
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-[-12px] rounded-full border border-dashed border-[var(--accent-secondary)] animate-orbit-ccw"
          />
          {medallion}
        </div>
      ) : (
        medallion
      )}

      {showWordmark && (
        <span className={`font-bold tracking-tight text-[#F4F5F7] leading-none font-display ${wordmarkClass}`}>
          Junto<span className="text-[var(--accent-primary)]">.</span>
        </span>
      )}
    </div>
  );
};
