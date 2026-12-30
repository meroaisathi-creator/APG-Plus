import React from 'react';

interface Props {
  logoDataUrl?: string | null;
  size?: number;
}

/**
 * Renders either the custom uploaded Birendranagar Municipality seal/logo
 * or a crisp built-in vector SVG Nepal Municipal Emblem for offline printing & UI.
 */
export const MunicipalCrest: React.FC<Props> = ({ logoDataUrl, size = 64 }) => {
  if (logoDataUrl) {
    return (
      <img
        src={logoDataUrl}
        alt="Birendranagar Municipality Emblem"
        style={{
          width: size,
          height: size,
          objectFit: 'contain',
          display: 'block',
          flexShrink: 0,
        }}
      />
    );
  }

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 120 120"
      width={size}
      height={size}
      aria-label="Birendranagar Municipality Emblem"
      style={{ display: 'block', flexShrink: 0 }}
    >
      <defs>
        <linearGradient id="crestCrimson" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#DC2626" />
          <stop offset="100%" stopColor="#991B1B" />
        </linearGradient>
        <linearGradient id="crestNavy" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#1E3A5F" />
          <stop offset="100%" stopColor="#0F2540" />
        </linearGradient>
      </defs>

      {/* Outer ceremonial wreath ring */}
      <circle cx="60" cy="60" r="56" fill="#FFFFFF" stroke="#991B1B" strokeWidth="3.5" />
      <circle cx="60" cy="60" r="50" fill="none" stroke="#1E3A5F" strokeWidth="1.5" strokeDasharray="3 2" />

      {/* Himalayan peaks & rising sun inside emblem */}
      <clipPath id="innerDisc">
        <circle cx="60" cy="60" r="45" />
      </clipPath>
      <g clipPath="url(#innerDisc)">
        <rect x="15" y="15" width="90" height="50" fill="#EFF6FF" />
        <circle cx="60" cy="37" r="9" fill="#F59E0B" />
        {/* Mountains */}
        <polygon points="14,68 38,38 56,56 76,34 106,68" fill="url(#crestNavy)" />
        <polygon points="38,38 45,45 38,44 33,47" fill="#FFFFFF" opacity="0.88" />
        <polygon points="76,34 83,42 75,41 69,44" fill="#FFFFFF" opacity="0.92" />
        {/* Valley / Surkhet plains */}
        <rect x="15" y="64" width="90" height="42" fill="#15803D" opacity="0.14" />
        {/* Municipal Shield */}
        <path
          d="M44 54 L76 54 L76 74 C76 85 68 92 60 96 C52 92 44 85 44 74 Z"
          fill="url(#crestCrimson)"
          stroke="#FFFFFF"
          strokeWidth="2.2"
        />
        <text
          x="60"
          y="76"
          textAnchor="middle"
          fill="#FFFFFF"
          fontSize="10.5"
          fontWeight="800"
          fontFamily="Noto Sans Devanagari, sans-serif"
        >
          वी.न.पा.
        </text>
      </g>

      {/* Bottom crimson ribbon */}
      <path d="M22 92 Q60 106 98 92 L94 104 Q60 116 26 104 Z" fill="url(#crestCrimson)" />
      <text
        x="60"
        y="104"
        textAnchor="middle"
        fill="#FEF9C3"
        fontSize="8.2"
        fontWeight="700"
        fontFamily="Noto Sans Devanagari, sans-serif"
      >
        सुर्खेत • नेपाल
      </text>
    </svg>
  );
};
