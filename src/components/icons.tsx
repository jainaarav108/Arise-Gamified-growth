import type { SVGProps } from 'react';

/** Arise icon set: 24px grid, 1.75 stroke, cut corners to match the panels. */
const P: Record<string, JSX.Element> = {
  // tabs
  quests: (
    <>
      <path d="M7 3h10l3 3v15H4V6z" />
      <path d="M8.5 11.5l2.2 2.2 4.8-4.8" />
      <path d="M8 17h8" />
    </>
  ),
  status: (
    <>
      <path d="M12 3l8 4.6v8.8L12 21l-8-4.6V7.6z" />
      <path d="M12 8l4 2.3v4.4L12 17l-4-2.3v-4.4z" />
    </>
  ),
  guild: (
    <>
      <path d="M5 21V4" />
      <path d="M5 4h12l-2.5 4L17 12H5" />
    </>
  ),
  shop: (
    <>
      <path d="M4 8l2-4h12l2 4" />
      <path d="M4 8h16v12H4z" />
      <path d="M9 12a3 3 0 006 0" />
    </>
  ),
  system: (
    <>
      <path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0" />
      <circle cx="16" cy="6" r="2" />
      <circle cx="10" cy="12" r="2" />
      <circle cx="18" cy="18" r="2" />
    </>
  ),
  track: (
    <>
      <path d="M4 20V4M4 20h16" />
      <path d="M7 15l4-4 3 3 5-6" />
      <circle cx="19" cy="8" r="1.2" />
    </>
  ),
  // stats
  STR: (
    <>
      <path d="M14.5 4H20v5.5L10 19.5 4.5 14z" />
      <path d="M4 20l3-3M7.5 13.5l3 3" />
    </>
  ),
  AGI: (
    <>
      <path d="M13 3L5 13h6l-1 8 8-10h-6z" />
    </>
  ),
  VIT: (
    <>
      <path d="M12 20s-8-4.6-8-10.5A4.5 4.5 0 0112 7a4.5 4.5 0 018 2.5C20 15.4 12 20 12 20z" />
      <path d="M8 12h2.5l1.5-2.5 2 4 1-1.5H16" />
    </>
  ),
  INT: (
    <>
      <path d="M12 3l2.2 6.8H21l-5.5 4 2.1 6.7L12 16.4l-5.6 4.1 2.1-6.7L3 9.8h6.8z" />
    </>
  ),
  PER: (
    <>
      <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" />
      <circle cx="12" cy="12" r="3" />
    </>
  ),
  // items
  shield: (
    <>
      <path d="M12 3l8 3v6c0 4.5-3.4 7.8-8 9-4.6-1.2-8-4.5-8-9V6z" />
      <path d="M12 8v8" />
    </>
  ),
  potion: (
    <>
      <path d="M9.5 3h5M10 3v5.5L5 18a2 2 0 001.8 3h10.4a2 2 0 001.8-3L14 8.5V3" />
      <path d="M7.5 15h9" />
    </>
  ),
  pass: (
    <>
      <path d="M3 7h18v3a2 2 0 000 4v3H3v-3a2 2 0 000-4z" />
      <path d="M9 7v10" strokeDasharray="2 2" />
    </>
  ),
  elixir: (
    <>
      <path d="M12 3v4M12 17v4M3 12h4M17 12h4" />
      <path d="M12 8l1.4 2.6L16 12l-2.6 1.4L12 16l-1.4-2.6L8 12l2.6-1.4z" />
    </>
  ),
  // misc
  flame: (
    <>
      <path d="M12 21c-4 0-7-2.8-7-6.6 0-3.4 2.4-5.4 3.6-8.4.4 2 1.6 3.2 2.9 3.6C11.4 6.8 13 4.4 15.5 3c-.3 3 1.3 4.9 2.4 6.6.7 1.2 1.1 2.6 1.1 4.1C19 18 16 21 12 21z" />
      <path d="M12 21c-1.7 0-3-1.2-3-2.9 0-1.8 1.6-2.6 2.3-4.1.8 1.5 3.7 2.3 3.7 4.1 0 1.7-1.3 2.9-3 2.9z" />
    </>
  ),
  coin: (
    <>
      <path d="M12 3l7.8 4.5v9L12 21l-7.8-4.5v-9z" />
      <path d="M12 8l3.5 2v4L12 16l-3.5-2v-4z" />
    </>
  ),
  bolt: <path d="M13 3L5 13h6l-1 8 8-10h-6z" />,
  lock: (
    <>
      <path d="M5 11h14v10H5z" />
      <path d="M8 11V7.5a4 4 0 018 0V11" />
      <path d="M12 15v2" />
    </>
  ),
  check: <path d="M5 12.5l4.5 4.5L19 7.5" />,
  warn: (
    <>
      <path d="M12 3l10 18H2z" />
      <path d="M12 10v5M12 18v.01" />
    </>
  ),
  arrow: <path d="M5 12h14M13 6l6 6-6 6" />,
  sync: (
    <>
      <path d="M20 12a8 8 0 01-14.3 4.9M4 12a8 8 0 0114.3-4.9" />
      <path d="M18.5 3v4.5H14M5.5 21v-4.5H10" />
    </>
  ),
  swipe: <path d="M4 12h13M13 7l5 5-5 5" />,
  trophy: (
    <>
      <path d="M7 4h10v5a5 5 0 01-10 0z" />
      <path d="M7 6H4v2a3 3 0 003 3M17 6h3v2a3 3 0 01-3 3M12 14v3M8 21h8l-1-4H9z" />
    </>
  ),
  scroll: (
    <>
      <path d="M6 4h12v14a2 2 0 01-2 2H6" />
      <path d="M6 4a2 2 0 00-2 2v1h2M6 20a2 2 0 01-2-2v-1h12M9 9h6M9 13h6" />
    </>
  ),
};

export type IconName = keyof typeof P;

export function Icon({ name, size = 20, className = '', ...rest }: { name: IconName | string; size?: number } & SVGProps<SVGSVGElement>) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
      {...rest}
    >
      {P[name] ?? null}
    </svg>
  );
}
