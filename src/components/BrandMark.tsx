import React from 'react';

interface BrandMarkProps {
  className?: string;
  variant?: 'forest' | 'ivory';
}

/** Shared open-page brand mark in Ocean Blue, Ice Sky, and Crisp White. */
export function MemoirBotanicalMark({
  className = 'w-8 h-8',
  variant = 'forest',
}: BrandMarkProps) {
  const isIvory = variant === 'ivory';
  return (
    <svg
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <rect width="36" height="36" rx="11" fill={isIvory ? '#EDF3FF' : '#1D5CE5'} />
      <rect
        x="0.75"
        y="0.75"
        width="34.5"
        height="34.5"
        rx="10.25"
        stroke={isIvory ? '#C7DBFF' : '#93C5FD'}
        strokeOpacity={isIvory ? '0.9' : '0.45'}
        strokeWidth="1.5"
      />
      <path
        d="M10.5 13C10.5 11.62 11.62 10.5 13 10.5H17.25V25.5H13C11.62 25.5 10.5 24.38 10.5 23V13Z"
        stroke={isIvory ? '#163E96' : '#FFFFFF'}
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <path
        d="M25.5 13C25.5 11.62 24.38 10.5 23 10.5H18.75V25.5H23C24.38 25.5 25.5 24.38 25.5 23V13Z"
        stroke={isIvory ? '#1D5CE5' : '#BFDBFE'}
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <circle cx="18" cy="14.5" r="2.3" fill={isIvory ? '#0F766E' : '#FFFFFF'} />
    </svg>
  );
}
