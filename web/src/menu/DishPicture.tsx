import type { ReactNode } from 'react';

type Look = { back: string; art: ReactNode };

const Plate = ({ fill = '#fffdf9' }: { fill?: string }) => (
  <>
    <ellipse cx="50" cy="56" rx="40" ry="38" fill="#1b2a24" opacity="0.14" />
    <circle cx="50" cy="51" r="38" fill={fill} />
    <circle cx="50" cy="51" r="30" fill="none" stroke="#ddd5c5" strokeWidth="1.5" />
  </>
);

const Herbs = ({ at }: { at: [number, number][] }) =>
  at.map(([x, y]) => (
    <path
      key={`${x},${y}`}
      d={`M${x} ${y}q-6-1-5-6q4-1 5 2q1-5 6-3q0 5-6 7z`}
      fill="#4c9a43"
    />
  ));

function curry(gravy: string, swirl: string, pieces: 'cubes' | 'balls' | 'bits'): Look {
  return {
    back: '#fdeecb',
    art: (
      <>
        <ellipse cx="50" cy="57" rx="40" ry="37" fill="#1b2a24" opacity="0.16" />
        <circle cx="50" cy="50" r="39" fill="#8b9691" />
        <circle cx="50" cy="50" r="35.5" fill="#e4e9e6" />
        <circle cx="50" cy="51" r="32" fill={gravy} />
        <path
          d="M24 55c10-10 17 7 27-1s15-10 25-2"
          fill="none"
          stroke={swirl}
          strokeWidth="4"
          strokeLinecap="round"
        />
        {pieces === 'cubes' &&
          [
            [36, 38, -12],
            [58, 36, 16],
            [48, 55, 6],
            [32, 60, 22],
            [65, 60, -18],
          ].map(([x, y, turn]) => (
            <g key={x} transform={`rotate(${turn} ${x} ${y})`}>
              <rect x={x! - 7} y={y! - 6} width="15" height="14" rx="3" opacity="0.25" />
              <rect x={x! - 7} y={y! - 7} width="14" height="13" rx="3" fill="#fff4dc" />
            </g>
          ))}
        {pieces === 'balls' &&
          [
            [38, 42],
            [61, 44],
            [48, 63],
          ].map(([x, y]) => (
            <g key={x}>
              <circle cx={x} cy={y! + 1.5} r="10.5" opacity="0.25" />
              <circle cx={x} cy={y} r="10" fill="#a8662c" />
              <circle cx={x! - 3} cy={y! - 3} r="3" fill="#e0a565" />
            </g>
          ))}
        {pieces === 'bits' && (
          <g fill={swirl}>
            <ellipse cx="36" cy="38" rx="4.5" ry="3" />
            <ellipse cx="60" cy="36" rx="4.5" ry="3" transform="rotate(30 60 36)" />
            <ellipse cx="48" cy="46" rx="4.5" ry="3" transform="rotate(-20 48 46)" />
            <ellipse cx="38" cy="68" rx="4.5" ry="3" transform="rotate(20 38 68)" />
            <ellipse cx="62" cy="66" rx="4.5" ry="3" />
          </g>
        )}
        <Herbs
          at={[
            [50, 34],
            [70, 50],
          ]}
        />
      </>
    ),
  };
}

function glass(drink: string, top: string): Look {
  return {
    back: '#dcebe2',
    art: (
      <>
        <ellipse cx="51" cy="87" rx="24" ry="5" fill="#1b2a24" opacity="0.16" />
        <path d="M29 18h42l-6 67q0 3-4 3H39q-4 0-4-3z" fill="#fff" opacity="0.75" />
        <path d="M31.5 32h37L64 83q0 2-3 2H39q-3 0-3-2z" fill={drink} />
        <ellipse cx="50" cy="32" rx="18.5" ry="4.5" fill={top} />
        <path
          d="M38 42l3 34"
          stroke="#fff"
          strokeWidth="3.5"
          strokeLinecap="round"
          opacity="0.5"
        />
      </>
    ),
  };
}

function bread(dough: string, toast: string): Look {
  return {
    back: '#fae0d9',
    art: (
      <>
        <path
          d="M13 60C7 38 28 14 55 11c25-1 37 14 33 35-4 24-26 45-48 44C26 89 17 74 13 60z"
          fill="#1b2a24"
          opacity="0.15"
          transform="translate(2 4)"
        />
        <path
          d="M13 60C7 38 28 14 55 11c25-1 37 14 33 35-4 24-26 45-48 44C26 89 17 74 13 60z"
          fill={dough}
        />
        <g fill={toast} opacity="0.75">
          <ellipse cx="37" cy="39" rx="9" ry="6" transform="rotate(-30 37 39)" />
          <ellipse cx="65" cy="30" rx="7" ry="5" />
          <ellipse cx="62" cy="57" rx="10" ry="6" transform="rotate(-40 62 57)" />
          <ellipse cx="34" cy="67" rx="7" ry="5" />
        </g>
        <path
          d="M29 54q13-16 29-20"
          fill="none"
          stroke="#fff6df"
          strokeWidth="4.5"
          strokeLinecap="round"
          opacity="0.8"
        />
      </>
    ),
  };
}

function rice(grain: string, bits: string): Look {
  return {
    back: '#fdeecb',
    art: (
      <>
        <Plate />
        <path
          d="M24 58c0-20 12-31 26-31s26 11 26 31c0 9-12 14-26 14s-26-5-26-14z"
          fill={grain}
        />
        <path
          d="M36 44l5 2M48 36l5 1M60 45l5-3M42 56l5-2M55 55l5 2M33 60l5 1M64 62l4-2M50 64l4 1"
          stroke="#fffdf6"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
        <g fill={bits}>
          <circle cx="44" cy="47" r="2.8" />
          <circle cx="59" cy="52" r="2.8" />
          <circle cx="50" cy="59" r="2.8" />
          <circle cx="35" cy="54" r="2.8" />
        </g>
        <Herbs at={[[52, 32]]} />
      </>
    ),
  };
}

function snacks(crust: string, dip: string): Look {
  return {
    back: '#fae0d9',
    art: (
      <>
        <Plate />
        {[
          [36, 42, -14],
          [58, 38, 20],
          [38, 63, 12],
        ].map(([x, y, turn]) => (
          <g key={`${x},${y}`} transform={`rotate(${turn} ${x} ${y})`}>
            <rect x={x! - 11} y={y! - 7} width="23" height="17" rx="8" opacity="0.18" />
            <rect x={x! - 11} y={y! - 9} width="22" height="17" rx="8" fill={crust} />
            <path
              d={`M${x! - 5} ${y! - 4}l4 7M${x! + 2} ${y! - 4}l4 7`}
              stroke="#7c3f16"
              strokeWidth="2.2"
              strokeLinecap="round"
              opacity="0.6"
            />
          </g>
        ))}
        <circle cx="64" cy="62" r="11" fill="#e4e9e6" />
        <circle cx="64" cy="62" r="8" fill={dip} />
      </>
    ),
  };
}

const SAMOSA: Look = {
  back: '#fae0d9',
  art: (
    <>
      <Plate />
      <path d="M43 25L66 60q-23 9-42 1z" fill="#d9983f" />
      <path d="M43 25L66 60l-12 3z" fill="#b9762a" />
      <path d="M60 42l17 27q-16 7-32 2z" fill="#e3a850" />
      <path d="M60 42l17 27-9 3z" fill="#b9762a" />
      <circle cx="33" cy="71" r="7" fill="#4f7d35" />
    </>
  ),
};

const DOSA: Look = {
  back: '#fdeecb',
  art: (
    <>
      <Plate fill="#4f9a55" />
      <g transform="rotate(-24 50 50)">
        <rect x="8" y="42" width="84" height="24" rx="12" opacity="0.2" />
        <rect x="8" y="38" width="84" height="24" rx="12" fill="#dd9b45" />
        <path
          d="M14 45h70M20 54h60"
          stroke="#b87127"
          strokeWidth="2.5"
          strokeLinecap="round"
          opacity="0.7"
        />
        <ellipse cx="90" cy="50" rx="4" ry="11" fill="#f3d08c" />
      </g>
      <circle cx="35" cy="31" r="9" fill="#fffdf6" />
      <circle cx="66" cy="72" r="9" fill="#d9691f" />
    </>
  ),
};

const IDLI: Look = {
  back: '#dcebe2',
  art: (
    <>
      <Plate fill="#4f9a55" />
      {[
        [38, 39],
        [61, 44],
        [42, 64],
      ].map(([x, y]) => (
        <g key={x}>
          <ellipse cx={x} cy={y! + 3} rx="14" ry="11" opacity="0.2" />
          <ellipse cx={x} cy={y} rx="14" ry="11" fill="#fffdf6" />
          <ellipse cx={x! - 3} cy={y! - 3} rx="7" ry="4" fill="#fff" />
        </g>
      ))}
      <circle cx="67" cy="69" r="9" fill="#d9691f" />
    </>
  ),
};

const NOODLES: Look = {
  back: '#fdeecb',
  art: (
    <>
      <Plate />
      <g fill="none" stroke="#e2a94e" strokeWidth="4" strokeLinecap="round">
        <path d="M27 50c8-16 18 14 26-2s14 8 20 0" />
        <path d="M29 60c10-14 15 10 24-2s13 8 18-1" />
        <path d="M33 40c8-12 14 10 21-1s9 6 13 1" />
        <path d="M37 69c8-9 14 6 26-3" />
      </g>
      <path
        d="M39 44l8 4M58 55l8-4M45 62l7 3"
        stroke="#d9591f"
        strokeWidth="3.5"
        strokeLinecap="round"
      />
      <path
        d="M55 40l6 5M36 56l6 4"
        stroke="#4c9a43"
        strokeWidth="3.5"
        strokeLinecap="round"
      />
    </>
  ),
};

function sweet(syrup: string, piece: string): Look {
  return {
    back: '#fae0d9',
    art: (
      <>
        <ellipse cx="50" cy="57" rx="38" ry="34" fill="#1b2a24" opacity="0.15" />
        <circle cx="50" cy="50" r="36" fill="#fffdf9" />
        <circle cx="50" cy="51" r="29" fill={syrup} />
        {[
          [39, 43],
          [62, 46],
          [48, 64],
        ].map(([x, y]) => (
          <g key={x}>
            <circle cx={x} cy={y} r="10.5" fill={piece} />
            <circle cx={x! - 3} cy={y! - 4} r="3" fill="#fff" opacity="0.45" />
          </g>
        ))}
        <path
          d="M37 41l5 2M60 44l5 2M46 62l5 2"
          stroke="#7fb243"
          strokeWidth="2.8"
          strokeLinecap="round"
        />
      </>
    ),
  };
}

/** The first line that fits a name decides, so "Paneer Biryani" is rice and not a curry. */
const LOOKS: [RegExp, Look][] = [
  [/chai|coffee/, glass('#a8693a', '#d9ab7c')],
  [/lassi|chaas|sambharam|milk|shake/, glass('#fbf3df', '#fffdf6')],
  [/soda|juice|coconut$|lemonade/, glass('#cfe3a4', '#eef6d6')],
  [/dosa|uttapam/, DOSA],
  [/idli/, IDLI],
  [/lemon rice|biryani|pulao|bath|fried rice/, rice('#eebf56', '#c4561f')],
  [/rice|chawal/, rice('#f3ead3', '#c9b98d')],
  [/naan|roti|paratha|parotta|bhature|kulcha/, bread('#f0cf94', '#b8793a')],
  [/appam/, bread('#fffaf0', '#e9d3a5')],
  [/noodles|upma|bhel/, NOODLES],
  [/gulab jamun/, sweet('#e6a53a', '#7a3012')],
  [/halwa|\bpak\b|jalebi/, sweet('#f3c98f', '#e0762a')],
  [/rasmalai|kheer|payasam|kulfi|ice cream/, sweet('#fbe7b2', '#fff8e6')],
  [/samosa/, SAMOSA],
  [/hara bhara/, snacks('#6f9a3f', '#a4301d')],
  [/tikka|tandoori/, snacks('#e2812b', '#5f8f3c')],
  [/pakora|kebab|rolls|vada|chaat|cutlet|fries/, snacks('#d9983f', '#5f8f3c')],
  [/soup/, curry('#d2491d', '#f6c9a0', 'bits')],
  [/palak|spinach|saag/, curry('#47742c', '#7ba052', 'cubes')],
  [/kofta|manchurian|gatte/, curry('#c9702a', '#f7dcb0', 'balls')],
  [/dal makhani|rajma|kadala/, curry('#6b2f17', '#a8653f', 'bits')],
  [/stew|avial|raita|curd/, curry('#f1e6c4', '#d98b3a', 'bits')],
  [/shahi paneer|malai/, curry('#e9b872', '#fbe7c6', 'cubes')],
  [/paneer/, curry('#cf5720', '#f3b27a', 'cubes')],
  [/dal|sambar|kadhi/, curry('#e0a02c', '#f8d98a', 'bits')],
  [/gobi|aloo|bhindi/, curry('#d99a34', '#5d8b3b', 'bits')],
];
const OTHER = curry('#c25a24', '#f0ab74', 'bits');

/** A drawing that fits the dish's name, so the menu looks good before it has photos. */
export function DishPicture({
  name,
  className = '',
}: {
  name: string;
  className?: string;
}) {
  const { back, art } =
    LOOKS.find(([words]) => words.test(name.toLowerCase()))?.[1] ?? OTHER;
  return (
    <svg
      viewBox="0 0 100 100"
      aria-hidden="true"
      className={`block shrink-0 rounded-xl ${className}`}
      style={{ backgroundColor: back }}
    >
      {art}
    </svg>
  );
}
