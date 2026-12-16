import React from 'react';

interface BrandLogoProps {
  size?: 'sm' | 'md' | 'lg';
  showTagline?: boolean;
  inverted?: boolean;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({
  size = 'md',
  showTagline = false,
  inverted = false,
}) => {
  const iconDim = size === 'sm' ? 24 : size === 'lg' ? 36 : 28;
  const textSize =
    size === 'sm' ? 'text-lg' : size === 'lg' ? 'text-3xl' : 'text-xl';

  return (
    <div className="inline-flex items-center gap-2.5 shrink-0">
      <svg
        width={iconDim}
        height={iconDim}
        viewBox="0 0 36 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect
          width="36"
          height="36"
          rx="9"
          fill={inverted ? '#FFFFFF' : '#FC4C02'}
        />
        <path
          d="M6.5 20.5H12.2L15.2 12L19.4 24.5L22.8 16.5L25.1 20.5H29.5"
          stroke={inverted ? '#FC4C02' : '#FFFFFF'}
          strokeWidth="2.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      <div className="flex flex-col leading-none">
        <span
          className={`font-display font-extrabold tracking-tight whitespace-nowrap ${textSize} ${
            inverted ? 'text-white' : 'text-zinc-950 dark:text-white'
          }`}
        >
          PULSERA
        </span>
        {showTagline && (
          <span
            className={`text-[10px] font-semibold tracking-[0.18em] mt-0.5 whitespace-nowrap ${
              inverted ? 'text-zinc-300' : 'text-zinc-500 dark:text-zinc-400'
            }`}
          >
            MOVE. TRACK. CONNECT.
          </span>
        )}
      </div>
    </div>
  );
};
