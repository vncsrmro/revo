import type { ReactNode } from 'react';

const badges = new Map<string, ReactNode>([
  [
    'CS2',
    <>
      <rect width="48" height="48" rx="11" fill="#ffac32" />
      <path fill="#201d23" d="M0 38 31 0H11Q0 0 0 11Z" />
      <circle cx="14" cy="11" r="5" fill="#fff" />
      <path
        fill="#fff"
        d="M8 16h10l4 4 5-4 3 3-8 7-5-3 1 5 6 11-5 3-6-10-5 11-5-2 6-15z"
      />
      <path fill="#fff" d="M15 14h15v-2h4v2h10v3H30l-4 4-3-1 1-3h-9z" />
      <path fill="#211e24" d="M29 23h12l3 3v6l-10 6h9v4H26l1-6 12-7v-2H28z" />
    </>
  ],
  [
    'GTA IV',
    <>
      <rect width="48" height="48" rx="10" fill="#101217" />
      <rect
        x="1"
        y="1"
        width="46"
        height="46"
        rx="9"
        fill="none"
        stroke="#c9ced5"
        strokeWidth="2"
      />
      <path
        fill="#fff"
        d="M5 9h14v5h-4v20h4v5H5v-5h4V14H5zm15 0h11v5h-2l4 15 4-15h-3V9h10v5h-2l-6 25h-7l-7-25h-2z"
      />
      <path
        fill="#a7b1ba"
        d="M9 26h6v8h4v5H5v-5h4zm16-2 7 2 1 3 1-4 6-3-4 17h-7z"
      />
    </>
  ],
  [
    'ROBRUN',
    <>
      <rect width="48" height="48" rx="11" fill="#5624c9" />
      <path d="M3 18h12l-2 4H5zm-1 8h10l-1 4H4z" fill="#58ffdb" />
      <path
        fill="#fff"
        fillRule="evenodd"
        d="M17 9h20l6 6-3 10-8 4 7 10H28l-7-12-4 12H8zm6 7-2 7h9l3-2 1-5z"
      />
      <path fill="#59ffcd" d="M28 39h11l-5-7H24z" />
    </>
  ],
  [
    'VOIP DOS CRIA',
    <>
      <rect width="48" height="48" rx="13" fill="#63e8c8" />
      <path
        fill="#151322"
        d="M2 48q2-11 14-12L8 17Q10 3 25 3q16 0 17 18l-8 16q10 2 12 11z"
      />
      <path
        fill="#b96a42"
        d="M10 23q-7-5-4 5l6 5 5 6 8 4 8-3 6-10 1-15-29 1z"
      />
      <path fill="#ec9957" d="m16 20 21-4-2 17-8 7-8-5z" />
      <path fill="#272037" d="M8 20 9 8Q19-1 34 6l6 8-22 8z" />
      <path fill="#ffcf40" d="M6 16Q17 10 43 11l-1 4-28 5z" />
      <path fill="#171423" d="M9 21q8-4 18-2l15-3-2 11q-8 6-12-3-4 11-14 6z" />
      <path fill="#36dafe" d="m14 23 11-1q-3 11-11 1m16-2 9-2q-1 12-9 2" />
      <path
        fill="#fff"
        d="m16 23 5-1-3 4zm15-2 5-1-3 4zM23 34l10-2q-4 7-10 2"
      />
      <circle cx="10" cy="32" r="2" fill="#fff" />
    </>
  ]
]);

const VoiceRoomIcon = ({
  name,
  children
}: {
  name?: string;
  children: ReactNode;
}) => {
  const key = name?.trim().toUpperCase();
  const badge = badges.get(
    key === 'VOIP DOS CRIAS' ? 'VOIP DOS CRIA' : (key ?? '')
  );
  if (!badge) return children;
  return (
    <svg aria-hidden="true" viewBox="0 0 48 48" className="size-5 shrink-0">
      {badge}
    </svg>
  );
};
export { VoiceRoomIcon };
