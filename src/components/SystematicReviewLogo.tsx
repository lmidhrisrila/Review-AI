import React from 'react';

interface SystematicReviewLogoProps {
  size?: number;
  className?: string;
}

/**
 * Custom geometric SVG emblem representing Systematic Review methodology:
 * layered evidence records funneling through PRISMA screening filters
 * into a verified synthesis node.
 */
export const SystematicReviewLogo: React.FC<SystematicReviewLogoProps> = ({
  size = 40,
  className = '',
}) => {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      role="img"
      aria-label="SysEvidence AI Systematic Review Logo"
    >
      <defs>
        <linearGradient id="sysRevBg" x1="8" y1="6" x2="56" y2="58" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#0f766e" />
          <stop offset="100%" stopColor="#0f172a" />
        </linearGradient>
        <linearGradient id="sysRevPrism" x1="16" y1="16" x2="48" y2="48" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#99f6e4" />
          <stop offset="100%" stopColor="#2dd4bf" />
        </linearGradient>
      </defs>

      {/* Outer precision container */}
      <rect x="4" y="4" width="56" height="56" rx="15" fill="url(#sysRevBg)" />
      <rect
        x="4.75"
        y="4.75"
        width="54.5"
        height="54.5"
        rx="14.25"
        stroke="#2dd4bf"
        strokeOpacity="0.32"
        strokeWidth="1.5"
      />

      {/* Top cohort / database manuscript cards funneling down */}
      <rect x="15" y="14" width="34" height="5.5" rx="2.75" fill="#ccfbf1" fillOpacity="0.92" />
      <rect x="20" y="23" width="24" height="5.5" rx="2.75" fill="#5eead4" fillOpacity="0.95" />

      {/* Screening funnel connector lines */}
      <path
        d="M22 31.5L29 38.5H35L42 31.5"
        stroke="url(#sysRevPrism)"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Verified synthesis node + checkmark */}
      <circle cx="32" cy="46.5" r="7.5" fill="#ffffff" />
      <path
        d="M28.6 46.6L30.9 48.9L35.6 44.1"
        stroke="#0f766e"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
};
