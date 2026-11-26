import React from 'react';

interface BrandLogoProps {
  size?: number;
  showWordmark?: boolean;
  inverse?: boolean;
  className?: string;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({
  size = 40,
  showWordmark = false,
  inverse = false,
  className = '',
}) => (
  <div className={`brand-logo ${className}`} aria-label="DocuMind AI">
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      role="img"
      aria-label="DocuMind AI logo"
    >
      <rect x="2" y="2" width="44" height="44" rx="14" fill={inverse ? '#ffffff' : '#4F46E5'} />
      <path
        d="M14 12.5C14 10.567 15.567 9 17.5 9H29l5 5v21.5c0 1.933-1.567 3.5-3.5 3.5h-13A3.5 3.5 0 0 1 14 35.5v-23Z"
        fill={inverse ? '#4F46E5' : '#ffffff'}
      />
      <path d="M29 9v6h6" stroke={inverse ? '#A5B4FC' : '#C7D2FE'} strokeWidth="2" strokeLinejoin="round" />
      <path d="M19 21h10M19 26h7M19 31h5" stroke={inverse ? '#4F46E5' : '#4F46E5'} strokeWidth="2" strokeLinecap="round" />
      <circle cx="34.5" cy="30.5" r="7" fill="#22D3EE" stroke={inverse ? '#ffffff' : '#4F46E5'} strokeWidth="2" />
      <circle cx="34.5" cy="30.5" r="2.5" fill="#ffffff" />
      <path d="M39.5 35.5l3.5 3.5" stroke="#22D3EE" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
    {showWordmark && (
      <span className={`brand-wordmark ${inverse ? 'brand-wordmark-inverse' : ''}`}>
        DocuMind <strong>AI</strong>
      </span>
    )}
  </div>
);
