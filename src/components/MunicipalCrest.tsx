import React from 'react';
import officialBnmLogo from '../assets/logo-bnm.jpg';

interface Props {
  logoDataUrl?: string | null;
  size?: number;
  flat?: boolean;
}

/**
 * Renders the official Birendranagar Municipality Logo (Logo_BNM.jpg)
 * bundled 100% offline, or a custom override logo if configured in Settings.
 */
export const MunicipalCrest: React.FC<Props> = ({ logoDataUrl, size = 64, flat = false }) => {
  const src = logoDataUrl || officialBnmLogo;

  return (
    <img
      src={src}
      alt="वीरेन्द्रनगर नगरपालिका, सुर्खेत लोगो"
      style={{
        width: size,
        height: size,
        borderRadius: '50%',
        objectFit: 'cover',
        backgroundColor: '#ffffff',
        display: 'block',
        flexShrink: 0,
        boxShadow: flat ? 'none' : '0 1px 3px rgba(15, 23, 42, 0.14)',
      }}
    />
  );
};
