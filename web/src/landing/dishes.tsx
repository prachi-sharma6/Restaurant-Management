import type { ReactNode } from 'react';

export interface ThaliDish {
  name: string;
  pricePaise: number;
  /** The middle of the dish, in percent of the plate. */
  x: number;
  y: number;
  picture: ReactNode;
}

/** A small steel bowl, seen from above. */
function Bowl({
  id,
  gravy,
  children,
}: {
  id: string;
  gravy: string;
  children: ReactNode;
}) {
  return (
    <>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="0.5" stopColor="#aab3af" />
          <stop offset="1" stopColor="#eef1ef" />
        </linearGradient>
      </defs>
      <circle cx="52" cy="55" r="46" fill="#1b2a24" opacity="0.18" />
      <circle cx="50" cy="50" r="46" fill={`url(#${id})`} />
      <circle cx="50" cy="50" r="40" fill="#7d8783" />
      <circle cx="50" cy="51" r="38" fill={gravy} />
      {children}
    </>
  );
}

const Coriander = ({ at }: { at: [number, number][] }) =>
  at.map(([x, y]) => (
    <path
      key={`${x},${y}`}
      d={`M${x} ${y}q-6-1-5-6q4-1 5 2q1-5 6-3q0 5-6 7z`}
      fill="#3f8f3a"
    />
  ));

/** Dishes and prices from the sample menu of Saffron Court. */
export const DISHES: ThaliDish[] = [
  {
    name: 'Palak Paneer',
    pricePaise: 27900,
    x: 24,
    y: 32,
    picture: (
      <Bowl id="bowl-palak" gravy="#47742c">
        <path
          d="M20 56c12-12 20 8 32-2s18-12 28-2"
          fill="none"
          stroke="#7ba052"
          strokeWidth="4"
          strokeLinecap="round"
        />
        {[
          [34, 36, -14],
          [60, 34, 18],
          [47, 53, 6],
          [28, 62, 24],
          [66, 64, -20],
        ].map(([x, y, turn]) => (
          <g key={x} transform={`rotate(${turn} ${x} ${y})`}>
            <rect x={x! - 8} y={y! - 7} width="17" height="16" rx="3" fill="#2f5220" />
            <rect x={x! - 8} y={y! - 8} width="16" height="15" rx="3" fill="#fff4dc" />
            <path
              d={`M${x! - 4} ${y! - 3}h7`}
              stroke="#e0b878"
              strokeWidth="2.5"
              strokeLinecap="round"
            />
          </g>
        ))}
      </Bowl>
    ),
  },
  {
    name: 'Dal Makhani',
    pricePaise: 24900,
    x: 53,
    y: 18,
    picture: (
      <Bowl id="bowl-dal" gravy="#6b2f17">
        <path
          d="M50 51m-3 0a3 3 0 1 1 6 1a9 9 0 1 1-13-7a15 15 0 1 1 22 20"
          fill="none"
          stroke="#fff1d6"
          strokeWidth="3.5"
          strokeLinecap="round"
        />
        <g fill="#3f190b">
          <ellipse cx="28" cy="40" rx="4" ry="2.6" />
          <ellipse cx="72" cy="38" rx="4" ry="2.6" />
          <ellipse cx="34" cy="74" rx="4" ry="2.6" />
          <ellipse cx="50" cy="24" rx="4" ry="2.6" />
          <ellipse cx="22" cy="58" rx="4" ry="2.6" />
        </g>
        <Coriander
          at={[
            [70, 72],
            [32, 30],
          ]}
        />
      </Bowl>
    ),
  },
  {
    name: 'Paneer Tikka',
    pricePaise: 26900,
    x: 80,
    y: 37,
    picture: (
      <g transform="translate(0 9) rotate(-30 50 50) translate(-6 -6) scale(1.12)">
        <path d="M2 53h98" stroke="#1b2a24" strokeWidth="3" opacity="0.18" />
        <path d="M0 50h100" stroke="#8a6a3c" strokeWidth="3" strokeLinecap="round" />
        {[8, 38, 68].map((x) => (
          <g key={x}>
            <rect x={x} y="37" width="22" height="27" rx="4" fill="#e8892b" />
            <path
              d={`M${x + 3} 43l16 5M${x + 3} 53l16 5`}
              stroke="#8c3a12"
              strokeWidth="3"
              strokeLinecap="round"
            />
          </g>
        ))}
        <rect x="31" y="35" width="6" height="31" rx="3" fill="#4f9a45" />
        <rect x="61" y="35" width="6" height="31" rx="3" fill="#b8324a" />
      </g>
    ),
  },
  {
    name: 'Gulab Jamun',
    pricePaise: 9900,
    x: 67,
    y: 71,
    picture: (
      <Bowl id="bowl-jamun" gravy="#e6a53a">
        {[
          [38, 42],
          [63, 45],
          [48, 66],
        ].map(([x, y]) => (
          <g key={x}>
            <circle cx={x} cy={y} r="13.5" fill="#7a3012" />
            <circle cx={x! - 4} cy={y! - 5} r="3.6" fill="#d98a55" opacity="0.8" />
          </g>
        ))}
        <path
          d="M36 40l5 2M61 43l5 3M46 64l5 2"
          stroke="#8fbf4d"
          strokeWidth="3"
          strokeLinecap="round"
        />
      </Bowl>
    ),
  },
  {
    name: 'Butter Naan',
    pricePaise: 5900,
    x: 33,
    y: 69,
    picture: (
      <>
        <path
          d="M10 62C2 38 26 10 56 7c26-2 40 14 36 36-4 26-28 51-52 51C24 94 14 78 10 62z"
          fill="#1b2a24"
          opacity="0.18"
          transform="translate(3 4)"
        />
        <path
          d="M10 62C2 38 26 10 56 7c26-2 40 14 36 36-4 26-28 51-52 51C24 94 14 78 10 62z"
          fill="#f0cf94"
          stroke="#d3a35c"
          strokeWidth="3"
        />
        <g fill="#b8793a" opacity="0.75">
          <ellipse cx="36" cy="38" rx="9" ry="6" transform="rotate(-30 36 38)" />
          <ellipse cx="66" cy="28" rx="7" ry="5" />
          <ellipse cx="60" cy="56" rx="10" ry="6" transform="rotate(-40 60 56)" />
          <ellipse cx="32" cy="68" rx="7" ry="5" />
        </g>
        <path
          d="M28 54q14-16 30-20"
          fill="none"
          stroke="#fff6df"
          strokeWidth="5"
          strokeLinecap="round"
          opacity="0.8"
        />
        <Coriander
          at={[
            [48, 74],
            [76, 42],
            [48, 26],
          ]}
        />
      </>
    ),
  },
];
