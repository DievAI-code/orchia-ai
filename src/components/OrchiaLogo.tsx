import React from 'react';
import { useTranslation } from '@/i18n';

interface OrchiaLogoProps {
  variant?: 'full' | 'icon' | 'monochrome' | 'gradient';
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
  /** Living Herbarium animation state (optional; defaults to 'rest'). */
  animate?: 'rest' | 'bloom' | 'ai' | 'success' | 'loading' | 'static';
}

export const OrchiaLogo: React.FC<OrchiaLogoProps> = ({ variant = 'full', size = 'md', className = '', animate = 'rest' }) => {
  const { t } = useTranslation();
  const sizeMap = {
    sm: { icon: 24, text: 'text-lg', sub: 'text-[9px]' },
    md: { icon: 34, text: 'text-xl', sub: 'text-[10px]' },
    lg: { icon: 44, text: 'text-2xl', sub: 'text-xs' },
    xl: { icon: 56, text: 'text-3xl', sub: 'text-sm' },
  } as const;
  const { icon: iconSize, text: textSize, sub: subSize } = sizeMap[size];
  const motionClass = animate === 'static' ? 'orchia-bloom-static' : `orchia-bloom-mark orchia-bloom-${animate}`;
  const toneClass = variant === 'monochrome' ? 'orchia-bloom-monochrome' : variant === 'gradient' ? 'orchia-bloom-gradient' : '';

  return (
    <div className={`orchia-wordmark flex items-center gap-3 select-none ${className}`}>
      <div className={`${motionClass} ${toneClass}`} aria-hidden="true">
        <svg width={iconSize} height={iconSize} viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg" className="orch-logo-mark" role="img">
          {/* Fine scientific registration geometry */}
          <circle cx="24" cy="24" r="20" className="orchia-bloom-register" />
          <circle cx="24" cy="24" r="14" className="orchia-bloom-orbit" />
          <path d="M24 5V43M5 24H43" className="orchia-bloom-axis" />
          {/* Botanical bud: five restrained, articulated petals */}
          <path d="M24 7C28.5 12 28.5 18.5 24 24C19.5 18.5 19.5 12 24 7Z" className="orchia-bloom-petal orchia-bloom-petal-top" />
          <path d="M10 15C16.5 14.5 21.5 18 23 24C16.5 25 11.5 21.5 10 15Z" className="orchia-bloom-petal orchia-bloom-petal-left" />
          <path d="M38 15C31.5 14.5 26.5 18 25 24C31.5 25 36.5 21.5 38 15Z" className="orchia-bloom-petal orchia-bloom-petal-right" />
          <path d="M13 29C18 28.5 22 32.5 24 40C17.5 38.5 13.5 34.5 13 29Z" className="orchia-bloom-petal orchia-bloom-petal-lower-left" />
          <path d="M35 29C30 28.5 26 32.5 24 40C30.5 38.5 34.5 34.5 35 29Z" className="orchia-bloom-petal orchia-bloom-petal-lower-right" />
          {/* Living core */}
          <circle cx="24" cy="24" r="4.25" className="orchia-bloom-core-ring" />
          <circle cx="24" cy="24" r="2" className="orchia-bloom-core" />
          {animate === 'ai' && <circle cx="24" cy="24" r="18" className="orchia-bloom-scan" />}
        </svg>
      </div>
      {variant !== 'icon' && (
        <div className="flex flex-col leading-none">
          <span className={`orch-title ${textSize}`}>{t('app.name')}</span>
          <span className={`orchia-wordmark-sub ${subSize}`}>{t('app.tagline')}</span>
        </div>
      )}
    </div>
  );
};
