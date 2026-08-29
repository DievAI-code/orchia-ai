import React from 'react';

interface OrchiaLogoProps {
  variant?: 'full' | 'icon' | 'monochrome' | 'gradient';
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

export const OrchiaLogo: React.FC<OrchiaLogoProps> = ({
  variant = 'full',
  size = 'md',
  className = '',
}) => {
  const sizeMap = {
    sm: { icon: 24, text: 'text-lg', sub: 'text-[9px]' },
    md: { icon: 34, text: 'text-xl', sub: 'text-[10px]' },
    lg: { icon: 44, text: 'text-2xl', sub: 'text-xs' },
    xl: { icon: 56, text: 'text-3xl', sub: 'text-sm' },
  };

  const { icon: iconSize, text: textSize, sub: subSize } = sizeMap[size];

  return (
    <div className={`flex items-center gap-2.5 select-none ${className}`}>
      {/* Orchid Flower & Neural Spark SVG */}
      <div className="relative flex items-center justify-center flex-shrink-0 orch-logo-breathe">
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
              <stop offset="0%" stopColor="#21D4C4" />
              <stop offset="50%" stopColor="#F59BC8" />
              <stop offset="100%" stopColor="#8B7CF6" />
            </linearGradient>
            <linearGradient id="orchiaPetalSoft" x1="0%" y1="100%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#8CEFE4" stopOpacity="0.8" />
              <stop offset="100%" stopColor="#B9A7F7" stopOpacity="0.8" />
            </linearGradient>
          </defs>

          {/* Upper Dorsal Sepal */}
          <path
            d="M24 5C27 11 29 17 24 23C19 17 21 11 24 5Z"
            fill="url(#orchiaGrad)"
            opacity="0.95"
          />

          {/* Left Lateral Petal */}
          <path
            d="M10 16C16 16 22 20 22 25C17 26 11 24 10 16Z"
            fill="url(#orchiaPetalSoft)"
          />

          {/* Right Lateral Petal */}
          <path
            d="M38 16C32 16 26 20 26 25C31 26 37 24 38 16Z"
            fill="url(#orchiaPetalSoft)"
          />

          {/* Lower Left Sepal */}
          <path
            d="M13 27C17 29 20 35 22 39C17 38 14 34 13 27Z"
            fill="url(#orchiaGrad)"
            opacity="0.85"
          />

          {/* Lower Right Sepal */}
          <path
            d="M35 27C31 29 28 35 26 39C31 38 34 34 35 27Z"
            fill="url(#orchiaGrad)"
            opacity="0.85"
          />

          {/* Center Lip (Labellum) with elegant curves */}
          <path
            d="M20 25C20 29 22 34 24 36C26 34 28 29 28 25C26 27 22 27 20 25Z"
            fill="#F59BC8"
          />

          {/* AI Neural Spark Core */}
          <circle cx="24" cy="24" r="2.8" fill="#FFFFFF" />
          <circle cx="24" cy="24" r="1.5" fill="#21D4C4" />
          
          {/* Subtle sparkles */}
          <path
            d="M36 8L37 10L39 11L37 12L36 14L35 12L33 11L35 10L36 8Z"
            fill="#21D4C4"
          />
        </svg>
      </div>

      {/* Wordmark */}
      {variant !== 'icon' && (
        <div className="flex flex-col leading-tight">
          <div className="flex items-center gap-1.5 font-bold tracking-wider">
            <span className={`font-semibold tracking-[0.18em] text-orchia-violet dark:text-white ${textSize}`}>
              ORCHIA
            </span>
            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-orchia-soft text-orchia-purple border border-orchia-lilac/30">
              AI
            </span>
          </div>
          <span className={`tracking-widest uppercase font-medium text-slate-400 dark:text-slate-500 ${subSize}`}>
            Botanical Intelligence
          </span>
        </div>
      )}
    </div>
  );
};