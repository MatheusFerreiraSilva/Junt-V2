import React from 'react';

export interface PartnerMonogramProps {
  name: string;
  role?: 'primary' | 'partner';
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<PartnerMonogramProps['size']>, string> = {
  xs: 'w-5 h-5 text-[10px]',
  sm: 'w-7 h-7 text-xs',
  md: 'w-9 h-9 text-sm',
  lg: 'w-12 h-12 text-base',
};

export function getPartnerInitial(name: string, fallback = 'J'): string {
  const cleaned = (name || '').trim();
  if (!cleaned) return fallback;
  const firstWord = cleaned.replace(/^(Dr\.|Dra\.|Sr\.|Sra\.)\s+/i, '').trim() || cleaned;
  const firstChar = firstWord[0];
  return firstChar ? firstChar.toUpperCase() : fallback;
}

export const PartnerMonogram: React.FC<PartnerMonogramProps> = ({
  name,
  role = 'primary',
  size = 'md',
  className = '',
}) => {
  const initial = getPartnerInitial(name, role === 'primary' ? 'A' : 'B');
  const accentVar = role === 'primary' ? 'var(--partner-a-color, #56F09A)' : 'var(--partner-b-color, #7182E3)';
  const softBgVar =
    role === 'primary'
      ? 'var(--accent-primary-soft, rgba(86, 240, 154, 0.14))'
      : 'var(--accent-secondary-soft, rgba(113, 130, 227, 0.16))';

  return (
    <span
      role="img"
      aria-label={name ? `Monograma de ${name}` : 'Monograma'}
      className={`inline-flex shrink-0 items-center justify-center rounded-full font-semibold tracking-tight select-none border ${SIZE_CLASSES[size]} ${className}`}
      style={{
        backgroundColor: softBgVar,
        borderColor: accentVar,
        color: accentVar,
      }}
    >
      {initial}
    </span>
  );
};

export interface CoupleMonogramPairProps {
  primaryName: string;
  partnerName: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}

export const CoupleMonogramPair: React.FC<CoupleMonogramPairProps> = ({
  primaryName,
  partnerName,
  size = 'sm',
  className = '',
}) => {
  const hasPartner = Boolean(partnerName && partnerName !== 'Aguardando Par...');

  return (
    <span className={`inline-flex items-center -space-x-1.5 ${className}`}>
      <PartnerMonogram name={primaryName} role="primary" size={size} className="ring-2 ring-[#1E2024]" />
      {hasPartner && (
        <PartnerMonogram name={partnerName} role="partner" size={size} className="ring-2 ring-[#1E2024]" />
      )}
    </span>
  );
};
