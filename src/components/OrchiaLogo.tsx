import React from 'react';

interface OrchiaLogoProps {
  variant?: 'full' | 'icon' | 'monochrome' | 'gradient';
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
  /** Living Herbarium animation state (optional; defaults to 'rest'). */
  animate?: 'rest' | 'bloom' | 'ai' | 'success' | 'loading' | 'static';
}

export const OrchiaLogo: React.FC<OrchiaLogoProps> = ({
  variant = 'full',
  size = 'md',
  className = '',
  animate = 'rest',
}) => {
  const sizeMap = {
    sm: { icon: 24, text: 'text-lg', sub: 'text-[9px]' },
    md: { icon: 34, text: 'text-xl', sub: 'text-[10px]' },
    lg: { icon: 44, text: 'text-2xl', sub: 'text-xs' },
    xl: { icon: 56, text: 'text-3xl', sub: 'text-sm' },
  };

  const { icon: iconSize, text: textSize, sub: subSize } = sizeMap[size];

  // Living Herbarium emblem state -> CSS class (all in globals.css, reduced-motion safe).
  const stateClass =
    animate === 'rest' ? 'orchia-breathe'
    : animate === 'bloom' ? 'orchia-bloom'
    : animate === 'ai' ? 'orchia-ai-state'
    : animate === 'success' ? 'orchia-success-pulse'
    : animate === 'loading' ? 'orchia-loading-form' : '';

  return (
    <div className={`flex items-center gap-2.5 select-none ${className}`}>
      {/* Orchid Flower emblem */}
      <div className={`relative flex items-center justify-center flex-shrink-0 ${stateClass || 'orchia-breathe'}`}>
        <svg
          width={iconSize}
          height={iconSize}
          viewBox="0 0 48 48"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className="orch-logo-mark transition-transform duration-300"
        >
          <defs>
            <linearGradient id="orchiaGrad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="var(--orchia-orchid)" />
              <stop offset="100%" stopColor="var(--orchia-bone)" />
            </linearGradient>
            <linearGradient id="orchiaPetalSoft" x1="0%" y1="100%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="var(--orchia-orchid)" stopOpacity="0.55" />
              <stop offset="100%" stopColor="var(--orchia-bone)" stopOpacity="0.6" />
            </linearGradient>
          </defs>

          <path d="M24 5C27 11 29 17 24 23C19 17 21 11 24 5Z" fill="url(#orchiaGrad)" opacity="0.95" />
          <path d="M10 16C16 16 22 20 22 25C17 26 11 24 10 16Z" fill="url(#orchiaPetalSoft)" />
          <path d="M38 16C32 16 26 20 26 25C31 26 37 24 38 16Z" fill="url(#orchiaPetalSoft)" />
          <path d="M13 27C17 29 20 35 22 39C17 38 14 34 13 27Z" fill="url(#orchiaGrad)" opacity="0.85" />
          <path d="M35 27C31 29 28 35 26 39C31 38 34 34 35 27Z" fill="url(#orchiaGrad)" opacity="0.85" />
          <path d="M20 25C20 29 22 34 24 36C26 34 28 29 28 25C26 27 22 27 20 25Z" fill="var(--orchia-bone)" />
          <circle cx="24" cy="24" r="2.8" fill="var(--orchia-bone)" />
          <circle cx="24" cy="24" r="1.5" fill="var(--orchia-orchid)" />
          <path d="M36 8L37 10L39 11L37 12L36 14L35 12L33 11L35 10L36 8Z" fill="var(--orchia-copper)" />
          {animate === 'ai' && <circle cx="24" cy="24" r="16" stroke="var(--orchia-ai-violet)" strokeWidth="1" strokeDasharray="3 5" fill="none" className="animate-[spin_4s_linear_infinite]" />}
        </svg>
      </div>

      {/* Wordmark */}
      {variant !== 'icon' && (
        <div className="flex flex-col leading-tight">
          <div className="flex items-center gap-1.5 font-bold tracking-wider">
            <span className={`orch-title tracking-[0.14em] ${textSize}`}>
              ORCHIA
            </span>
            <span className="herb-specimen-meta px-1.5 py-0.5 rounded-full border border-white/15 text-[9px]">
              AI
            </span>
          </div>
          <span className={`herb-specimen-meta tracking-widest ${subSize}`}>
            Living Herbarium
          </span>
        </div>
      )}
    </div>
  );
};