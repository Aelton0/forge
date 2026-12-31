interface IconProps {
  className?: string;
}

export function ForgeLogoMark({ className = 'h-6 w-6' }: IconProps) {
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      className={className}
      style={{ color: '#F5F7F5' }}
    >
      <rect x="29.5" y="10" width="5" height="44" fill="currentColor" />
      <path d="M10 14H20L26 32L20 50H10L17 32L10 14Z" fill="currentColor" />
      <path d="M54 14H44L38 32L44 50H54L47 32L54 14Z" fill="currentColor" />
    </svg>
  );
}

/* --- metricFilled (solid filled with clean negative-space cutouts) --- */

export function FlameFillIcon({ className = 'h-8 w-8' }: IconProps) {
  return (
    <svg
      viewBox="4 1.5 16 17.5"
      fill="rgba(228, 235, 229, 0.64)"
      aria-hidden="true"
      className={className}
    >
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M12.6 2.3c.4 3.1 3.7 5.2 4.6 8.4.4 1.4.3 3-.4 4.3-1 2-3.1 3.3-5.3 3.3-3.2 0-5.8-2.6-5.8-5.8 0-2.5 1.3-4.7 3.2-6.1.3 1.7 1.2 2.8 2.2 3.1-.3-2.5.3-5.1 1.5-7.2zm-1.1 14.2c1.4 0 2.5-1.1 2.5-2.5 0-1.1-.6-2-1.5-2.8-.2.9-.7 1.5-1.4 1.8.2-1-.1-1.9-.6-2.7-.9.8-1.5 2-1.5 3.3 0 1.6 1.1 2.9 2.5 2.9z"
      />
    </svg>
  );
}

export function SetsFillIcon({ className = 'h-[26px] w-[26px]' }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="rgba(228, 235, 229, 0.64)"
      aria-hidden="true"
      className={className}
    >
      <rect x="2" y="9" width="2.6" height="6" rx="1.2" />
      <rect x="5.4" y="6" width="3.2" height="12" rx="1.4" />
      <rect x="9.2" y="10.6" width="5.6" height="2.8" rx="1" />
      <rect x="15.4" y="6" width="3.2" height="12" rx="1.4" />
      <rect x="19.4" y="9" width="2.6" height="6" rx="1.2" />
    </svg>
  );
}

export function AdherenceFillIcon({ className = 'h-[26px] w-[26px]' }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="rgba(228, 235, 229, 0.64)"
      aria-hidden="true"
      className={className}
    >
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M12 2.5a9.5 9.5 0 1 0 0 19 9.5 9.5 0 0 0 0-19zm4.3 7.6a1 1 0 0 0-1.4-1.4l-4.1 4.1-1.7-1.7a1 1 0 1 0-1.4 1.4l2.4 2.4a1 1 0 0 0 1.4 0l4.8-4.8z"
      />
    </svg>
  );
}

export function TrophyFillIcon({ className = 'h-[26px] w-[26px]' }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="rgba(228, 235, 229, 0.64)"
      aria-hidden="true"
      className={className}
    >
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M6.5 4h11a.5.5 0 0 1 .5.5v1.3h2.1A1.9 1.9 0 0 1 22 7.7v1.1a3.6 3.6 0 0 1-3.2 3.6 5.8 5.8 0 0 1-5.8 4.4V19h3.2a1 1 0 1 1 0 2H7.8a1 1 0 1 1 0-2H11v-2.2a5.8 5.8 0 0 1-5.8-4.4A3.6 3.6 0 0 1 2 8.8V7.7a1.9 1.9 0 0 1 1.9-1.9H6V4.5a.5.5 0 0 1 .5-.5zM4 7.8v1c0 .9.6 1.6 1.4 1.8V7.8H4zm14.6 2.8c.8-.2 1.4-.9 1.4-1.8v-1h-1.4v2.8z"
      />
    </svg>
  );
}

export function MiniDumbbellIcon({ className = 'h-[13px] w-[13px]' }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="rgba(228, 235, 229, 0.56)"
      aria-hidden="true"
      className={className}
    >
      <rect x="2" y="9" width="2.6" height="6" rx="1.2" />
      <rect x="5.4" y="6" width="3.2" height="12" rx="1.4" />
      <rect x="9.2" y="10.6" width="5.6" height="2.8" rx="1" />
      <rect x="15.4" y="6" width="3.2" height="12" rx="1.4" />
      <rect x="19.4" y="9" width="2.6" height="6" rx="1.2" />
    </svg>
  );
}

export function MiniLayersIcon({ className = 'h-[13px] w-[13px]' }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="rgba(228, 235, 229, 0.56)"
      aria-hidden="true"
      className={className}
    >
      <rect x="4" y="5" width="16" height="3.2" rx="1.5" />
      <rect x="4" y="10.4" width="16" height="3.2" rx="1.5" />
      <rect x="4" y="15.8" width="16" height="3.2" rx="1.5" />
    </svg>
  );
}

export function MiniClockIcon({ className = 'h-[13px] w-[13px]' }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="rgba(228, 235, 229, 0.56)"
      aria-hidden="true"
      className={className}
    >
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M12 2.5a9.5 9.5 0 1 0 0 19 9.5 9.5 0 0 0 0-19zm.9 4.5a.9.9 0 1 0-1.8 0v5.3c0 .3.15.6.4.77l3.4 2.2a.9.9 0 1 0 .98-1.5L12.9 11.8V7z"
      />
    </svg>
  );
}

export function WheatFillIcon({ className = 'h-[26px] w-[26px]' }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="rgba(228, 235, 229, 0.64)"
      aria-hidden="true"
      className={className}
    >
      <path
        fillOpacity="0.55"
        d="M4.2 18.5 15.6 7.1l1.3 1.3L5.5 19.8z"
      />
      <path
        transform="translate(17.4 6.6) rotate(45)"
        d="M0-2.8C1.7-1.6 1.7 1.5 0 2.7-1.7 1.5-1.7-1.6 0-2.8z"
      />
      <path
        transform="translate(12.3 7.3) rotate(5)"
        d="M0-2.8C1.7-1.6 1.7 1.5 0 2.7-1.7 1.5-1.7-1.6 0-2.8z"
      />
      <path
        transform="translate(9.2 10.4) rotate(5)"
        d="M0-2.8C1.7-1.6 1.7 1.5 0 2.7-1.7 1.5-1.7-1.6 0-2.8z"
      />
      <path
        transform="translate(6.1 13.5) rotate(5)"
        d="M0-2.8C1.7-1.6 1.7 1.5 0 2.7-1.7 1.5-1.7-1.6 0-2.8z"
      />
      <path
        transform="translate(16.7 11.7) rotate(85)"
        d="M0-2.8C1.7-1.6 1.7 1.5 0 2.7-1.7 1.5-1.7-1.6 0-2.8z"
      />
      <path
        transform="translate(13.6 14.8) rotate(85)"
        d="M0-2.8C1.7-1.6 1.7 1.5 0 2.7-1.7 1.5-1.7-1.6 0-2.8z"
      />
      <path
        transform="translate(10.5 17.9) rotate(85)"
        d="M0-2.8C1.7-1.6 1.7 1.5 0 2.7-1.7 1.5-1.7-1.6 0-2.8z"
      />
    </svg>
  );
}

export function DropFillIcon({ className = 'h-[26px] w-[26px]' }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="rgba(228, 235, 229, 0.64)"
      aria-hidden="true"
      className={className}
    >
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M12 2.4c.5 0 .95.25 1.22.67C15.5 6.6 18.5 10.7 18.5 14.2a6.5 6.5 0 1 1-13 0c0-3.5 3-7.6 5.28-11.13.27-.42.72-.67 1.22-.67zm-2.4 11.9a.9.9 0 0 0-1.76.36 4.2 4.2 0 0 0 3.3 3.25.9.9 0 1 0 .35-1.77 2.4 2.4 0 0 1-1.89-1.84z"
      />
    </svg>
  );
}

export function FatFillIcon({ className = 'h-[26px] w-[26px]' }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="rgba(228, 235, 229, 0.64)"
      aria-hidden="true"
      className={className}
    >
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M12 2.2c.5 0 .98.26 1.28.72C16.1 7.2 18.8 11.1 18.8 14.5a6.8 6.8 0 1 1-13.6 0c0-3.4 2.7-7.3 5.52-11.58.3-.46.78-.72 1.28-.72zm-1.9 8.55-1.55.9v1.8l1.55.9 1.55-.9v-1.8l-1.55-.9zm3.8 0-1.55.9v1.8l1.55.9 1.55-.9v-1.8l-1.55-.9zm-1.9 3.2-1.55.9v1.8l1.55.9 1.55-.9v-1.8l-1.55-.9z"
      />
    </svg>
  );
}

export function ProteinFillIcon({ className = 'h-[26px] w-[26px]' }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="rgba(228, 235, 229, 0.64)"
      aria-hidden="true"
      className={className}
    >
      <path
        fillOpacity="0.42"
        d="M8.4 6.2c-1 .6-1 2.2 0 2.8l7.2 2.8c1-.6 1-2.2 0-2.8L8.4 6.2zm0 6.2c-1 .6-1 2.2 0 2.8l7.2 2.8c1-.6 1-2.2 0-2.8l-7.2-2.8z"
      />
      <path d="M14.8 3.2 8.4 6c-.9.4-.9 2.2 0 2.6l6.4-2.8V3.2zm.8 6-7.2 3c-.9.4-.9 2.2 0 2.6l7.2-3V9.2zm0 6.2-7.2 3 .8 2.4 6.4-2.8c.9-.4.9-2.2 0-2.6z" />
    </svg>
  );
}

export function MiniWheatIcon({ className = 'h-[13px] w-[13px]' }: IconProps) {
  return <WheatFillIcon className={className} />;
}

export function MiniFatIcon({ className = 'h-[13px] w-[13px]' }: IconProps) {
  return <FatFillIcon className={className} />;
}

export function MiniDropIcon({ className = 'h-[13px] w-[13px]' }: IconProps) {
  return <DropFillIcon className={className} />;
}

export function MiniProteinIcon({ className = 'h-[13px] w-[13px]' }: IconProps) {
  return <ProteinFillIcon className={className} />;
}

/* --- chromeOutline (1.7-2.0px crisp outline icons for nav & interactive controls) --- */

export function NavHomeIcon({ className = 'h-5 w-5' }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <path d="M3 10.5L12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1v-9.5z" />
    </svg>
  );
}

export function NavDumbbellIcon({ className = 'h-5 w-5' }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <path d="M6.5 6.5v11M17.5 6.5v11M3 9v6M21 9v6M6.5 12h11" />
    </svg>
  );
}

export function NavChartIcon({ className = 'h-5 w-5' }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <path d="M4 20V10M10 20V4M16 20v-7M22 20v-4" />
    </svg>
  );
}

export function NavDietIcon({ className = 'h-5 w-5' }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <path d="M4 3v7a3 3 0 0 0 6 0V3M7 3v18M15 3v7c0 1.65 1.35 3 3 3h1v8M19 3v10" />
    </svg>
  );
}

export function NavSettingsIcon({ className = 'h-5 w-5' }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.77 1.02 1.42 1.1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
    </svg>
  );
}
