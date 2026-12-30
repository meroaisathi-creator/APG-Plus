import React from 'react';
import emblemNepal from '../assets/emblem-nepal.png';
import type { AppSettingsInfo } from '../types/guarantee';
import { adToBsString, formatBsDanda, formatPatraSankhyaNe } from '../utils/bsDate';
import { MunicipalCrest } from './MunicipalCrest';

interface Props {
  settings: AppSettingsInfo;
  patraSankhya?: string;
  chalaniNo?: string;
  dateAd: string;
  compact?: boolean;
}

/**
 * Official Birendranagar Municipality Letterhead matching the municipal standard:
 * - Left: Emblem of Nepal (नेपालको निशान छाप)
 * - Center: 4-line Nepali header in official crimson red
 * - Right: Birendranagar Municipality Logo
 * - Metadata row above the red horizontal divider: प. सं.:- / च. नं.:- on left, मिति: YYYY।MM।DD on right
 */
export const OfficialLetterhead: React.FC<Props> = ({
  settings,
  patraSankhya,
  chalaniNo,
  dateAd,
  compact = false,
}) => {
  const formattedPatra = formatPatraSankhyaNe(
    patraSankhya || settings.patraSankhyaPrefix || '२०८३/८४'
  );
  const dateBs = adToBsString(dateAd);
  const dateBsDanda = formatBsDanda(dateBs);

  return (
    <div className={`official-lh-wrap${compact ? ' compact' : ''}`}>
      <div className="official-lh-top">
        <div className="official-lh-side official-lh-side-left">
          <img
            src={emblemNepal}
            alt="नेपालको निशान छाप"
            className="official-lh-nepal-img"
          />
        </div>

        <div className="official-lh-center">
          <div className="official-lh-l1">
            {settings.municipalityNameNe || 'वीरेन्द्रनगर नगरपालिका'}
          </div>
          <div className="official-lh-l2">नगर कार्यपालिकाको कार्यालय</div>
          <div className="official-lh-l3">वीरेन्द्रनगर, सुर्खेत</div>
          <div className="official-lh-l4">कर्णाली प्रदेश, नेपाल</div>
        </div>

        <div className="official-lh-side official-lh-side-right">
          <MunicipalCrest
            logoDataUrl={settings.municipalityLogoDataUrl}
            size={compact ? 70 : 78}
            flat
          />
        </div>
      </div>

      <div className="official-lh-meta">
        <div className="official-lh-meta-left">
          <div>प. सं.:-{formattedPatra}</div>
          <div>च. नं.:-{chalaniNo?.trim() ? ` ${chalaniNo.trim()}` : ''}</div>
        </div>
        <div className="official-lh-meta-right">मिति: {dateBsDanda}</div>
      </div>

      <div className="official-lh-rule" />
    </div>
  );
};
