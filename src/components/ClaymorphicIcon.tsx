import React from 'react';

export type ClayIconType =
  | 'housing'
  | 'food'
  | 'transport'
  | 'leisure'
  | 'protection'
  | 'career'
  | 'investments'
  | 'travel'
  | 'tv'
  | 'furniture'
  | 'car'
  | 'wedding'
  | 'baby'
  | 'heart'
  | 'sparkle'
  | 'shield';

interface ClaymorphicIconProps {
  type: ClayIconType;
  size?: number;
  className?: string;
  tone?: 'lavender' | 'ochre' | 'skyblue' | 'pink' | 'sage' | 'charcoal';
}

const TONE_COLORS = {
  lavender: {
    bg: '#2F333A',
    glow: 'rgba(113, 130, 227, 0.28)',
    border: '#383D47',
    highlight: 'rgba(113, 130, 227, 0.35)',
    inner: 'var(--accent-secondary, #7182E3)',
    cutout: '#1E2024',
  },
  ochre: {
    bg: '#2F333A',
    glow: 'rgba(245, 185, 94, 0.25)',
    border: '#383D47',
    highlight: 'rgba(245, 185, 94, 0.35)',
    inner: '#F5B95E',
    cutout: '#1E2024',
  },
  skyblue: {
    bg: '#2F333A',
    glow: 'rgba(113, 130, 227, 0.24)',
    border: '#383D47',
    highlight: 'rgba(96, 181, 255, 0.32)',
    inner: '#60B5FF',
    cutout: '#1E2024',
  },
  pink: {
    bg: '#2F333A',
    glow: 'rgba(242, 133, 185, 0.24)',
    border: '#383D47',
    highlight: 'rgba(242, 133, 185, 0.32)',
    inner: '#F285B9',
    cutout: '#1E2024',
  },
  sage: {
    bg: '#2F333A',
    glow: 'rgba(86, 240, 154, 0.28)',
    border: '#383D47',
    highlight: 'rgba(86, 240, 154, 0.35)',
    inner: 'var(--accent-primary, #56F09A)',
    cutout: '#1E2024',
  },
  charcoal: {
    bg: '#2F333A',
    glow: 'rgba(86, 240, 154, 0.18)',
    border: '#383D47',
    highlight: 'rgba(244, 245, 247, 0.2)',
    inner: '#F4F5F7',
    cutout: '#1E2024',
  },
};

export const ClaymorphicIcon: React.FC<ClaymorphicIconProps> = ({
  type,
  size = 48,
  className = '',
  tone = 'sage',
}) => {
  const colors = TONE_COLORS[tone] || TONE_COLORS.sage;
  const radius = size * 0.32;

  const renderPath = () => {
    switch (type) {
      case 'housing':
        return (
          <g fill={colors.inner}>
            <path
              d="M14 26 L24 16 L34 26 L31 26 L31 32 C31 33.1 30.1 34 29 34 L19 34 C17.9 34 17 33.1 17 32 L17 26 Z"
              strokeWidth="0"
            />
            <rect x="22" y="27" width="4" height="7" rx="1.5" fill={colors.cutout} opacity="0.85" />
          </g>
        );
      case 'food':
        return (
          <g fill={colors.inner}>
            <circle cx="24" cy="25" r="9" opacity="0.22" />
            <circle cx="24" cy="25" r="6" />
            <rect x="23" y="20" width="2" height="10" rx="1" fill={colors.cutout} opacity="0.85" />
          </g>
        );
      case 'transport':
      case 'car':
        return (
          <g fill={colors.inner}>
            <path d="M16 26 L19 20 C19.5 19 20.5 18 22 18 L26 18 C27.5 18 28.5 19 29 20 L32 26 L33 27 C33.5 27.5 33.5 28.5 33 29 L32 30 L16 30 L15 29 C14.5 28.5 14.5 27.5 15 27 Z" />
            <circle cx="19" cy="30" r="2.5" fill={colors.cutout} />
            <circle cx="29" cy="30" r="2.5" fill={colors.cutout} />
          </g>
        );
      case 'leisure':
        return (
          <g fill={colors.inner}>
            <path d="M19 18 L29 18 L26 25 C25.5 26.5 24 27.5 22.5 27.5 L22.5 31 L26 31 C26.5 31 27 31.5 27 32 C27 32.5 26.5 33 26 33 L21 33 C20.5 33 20 32.5 20 32 C20 31.5 20.5 31 21 31 L24.5 31 L24.5 27.5 C23 27.5 21.5 26.5 21 25 Z" />
            <circle cx="28" cy="18" r="1.5" opacity="0.65" />
            <circle cx="18" cy="20" r="1.5" opacity="0.65" />
          </g>
        );
      case 'protection':
      case 'shield':
        return (
          <g fill={colors.inner}>
            <path d="M24 16 L32 19 C32 25 28 30 24 33 C20 30 16 25 16 19 Z" />
            <circle cx="24" cy="24" r="3" fill={colors.cutout} opacity="0.9" />
          </g>
        );
      case 'career':
        return (
          <g fill={colors.inner}>
            <rect x="16" y="21" width="16" height="12" rx="3" />
            <path d="M21 21 L21 18 C21 17.5 21.5 17 22 17 L26 17 C26.5 17 27 17.5 27 18 L27 21" stroke={colors.inner} strokeWidth="2" fill="none" />
            <rect x="22.5" y="23" width="3" height="3" rx="1" fill={colors.cutout} />
          </g>
        );
      case 'investments':
        return (
          <g fill={colors.inner}>
            <path d="M21 28 L27 22 L25 21 L31 20 L30 26 L28 24 L22 30 Z" />
            <circle cx="18" cy="30" r="2" />
          </g>
        );
      case 'travel':
        return (
          <g fill={colors.inner}>
            <path d="M24 16 L26 21 L32 23 L32 25 L26 24 L25 29 L27 31 L27 32 L24 31 L21 32 L21 31 L23 29 L22 24 L16 25 L16 23 L22 21 Z" />
          </g>
        );
      case 'tv':
        return (
          <g fill={colors.inner}>
            <rect x="15" y="18" width="18" height="12" rx="2" />
            <rect x="17" y="20" width="14" height="8" rx="1" fill={colors.cutout} opacity="0.85" />
            <rect x="22" y="30" width="4" height="2" />
            <rect x="20" y="32" width="8" height="1.5" rx="0.75" />
          </g>
        );
      case 'furniture':
        return (
          <g fill={colors.inner}>
            <path d="M18 20 C18 19 19 18 20 18 L28 18 C29 18 30 19 30 20 L30 27 L18 27 Z" />
            <rect x="15" y="23" width="4" height="7" rx="2" />
            <rect x="29" y="23" width="4" height="7" rx="2" />
            <rect x="17" y="26" width="14" height="4" rx="2" fill={colors.cutout} opacity="0.55" />
            <rect x="18" y="30" width="2" height="3" rx="1" />
            <rect x="28" y="30" width="2" height="3" rx="1" />
          </g>
        );
      case 'heart':
      case 'wedding':
        return (
          <g fill={colors.inner}>
            <path d="M24 32 C23.5 32 16 26.5 16 21.5 C16 18.5 18.5 16 21.5 16 C23 16 24.5 17 25 18 C25.5 17 27 16 28.5 16 C31.5 16 34 18.5 34 21.5 C34 26.5 24.5 32 24 32 Z" />
          </g>
        );
      default:
        return (
          <g fill={colors.inner}>
            <path d="M24 16 L25.5 22.5 L32 24 L25.5 25.5 L24 32 L22.5 25.5 L16 24 L22.5 22.5 Z" />
          </g>
        );
    }
  };

  return (
    <div
      className={`inline-flex items-center justify-center relative select-none shrink-0 ${className}`}
      style={{ width: size, height: size }}
    >
      <svg
        width={size}
        height={size}
        viewBox="0 0 48 48"
        className="overflow-visible"
      >
        <defs>
          <filter id={`clay-shadow-${type}-${tone}`} x="-20%" y="-20%" width="150%" height="150%">
            <feDropShadow dx="0" dy="3" stdDeviation="3.5" floodColor={colors.glow} />
          </filter>

          <linearGradient id={`clay-grad-${tone}`} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#353A42" />
            <stop offset="100%" stopColor={colors.bg} />
          </linearGradient>
        </defs>

        <rect
          x="4"
          y="4"
          width="40"
          height="40"
          rx={radius}
          fill={`url(#clay-grad-${tone})`}
          filter={`url(#clay-shadow-${type}-${tone})`}
          stroke={colors.border}
          strokeWidth="1"
        />

        <path
          d="M 12 7 Q 24 5.5 36 7"
          stroke={colors.highlight}
          strokeWidth="1.5"
          strokeLinecap="round"
          opacity="0.8"
          fill="none"
        />

        {renderPath()}
      </svg>
    </div>
  );
};
