interface RoomPictureProps {
  name: string;
  sleeps: number;
  hasView?: boolean;
  hasBalcony?: boolean;
}

const LOOKS = [
  { wall: '#e9c9a4', floor: '#b5764a', cloth: '#a4301d', accent: '#f2a922' },
  { wall: '#bcd3c6', floor: '#8b6a4c', cloth: '#123f31', accent: '#f2a922' },
  { wall: '#f0d9b5', floor: '#94593a', cloth: '#1f5f74', accent: '#e07a4b' },
  { wall: '#d9c6dc', floor: '#7f5a48', cloth: '#5c2f55', accent: '#f2a922' },
];
const lookOf = (name: string) =>
  LOOKS[[...name].reduce((sum, letter) => sum + letter.charCodeAt(0), 0) % LOOKS.length]!;

function Bed({ x, width, cloth }: { x: number; width: number; cloth: string }) {
  const pillows = width > 100 ? 2 : 1;
  const pillow = (width - 16) / pillows - 6;
  return (
    <g transform={`translate(${x} 0)`}>
      <rect y="112" width={width} height="60" rx="8" fill="#6b4630" />
      <rect x="4" y="146" width={width - 8} height="52" rx="7" fill="#fffdf9" />
      {Array.from({ length: pillows }, (_, index) => (
        <rect
          key={index}
          x={11 + index * (pillow + 6)}
          y="134"
          width={pillow}
          height="22"
          rx="9"
          fill="#fff"
          stroke="#ddd5c5"
        />
      ))}
      <path
        d={`M4 166 Q${width / 2} 158 ${width - 4} 166 V200 Q${width / 2} 206 4 200Z`}
        fill={cloth}
      />
      <path
        d={`M4 178 Q${width / 2} 170 ${width - 4} 178`}
        stroke="#f2a922"
        strokeWidth="4"
        fill="none"
      />
    </g>
  );
}

/** A drawing of the room, so it needs no photo until the hotel has its own. */
export function RoomPicture({ name, sleeps, hasView, hasBalcony }: RoomPictureProps) {
  const { wall, floor, cloth, accent } = lookOf(name);
  const windowWidth = hasBalcony ? 108 : 74;
  return (
    <svg
      viewBox="0 0 360 230"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
      className="block size-full"
    >
      <rect width="360" height="230" fill={wall} />
      <rect y="176" width="360" height="54" fill={floor} />
      <path d="M0 176H360" stroke="#0000001f" strokeWidth="3" />
      <g transform="translate(42 26)">
        <rect width={windowWidth} height={hasBalcony ? 150 : 90} rx="36" fill="#6b4630" />
        <rect
          x="6"
          y="6"
          width={windowWidth - 12}
          height={hasBalcony ? 144 : 78}
          rx="31"
          fill={hasView ? '#f9d28b' : '#cfe3ea'}
        />
        {hasView && (
          <>
            <circle cx={windowWidth / 2} cy="52" r="15" fill="#e8743b" />
            <path
              d={`M6 78 Q${windowWidth * 0.3} 56 ${windowWidth * 0.5} 74 T${windowWidth - 6} 68 V84 H6Z`}
              fill="#5d8a74"
            />
          </>
        )}
        <path
          d={`M${windowWidth / 2} 6V${hasBalcony ? 150 : 84}`}
          stroke="#6b4630"
          strokeWidth="4"
        />
        {hasBalcony && (
          <path
            d={`M6 104H${windowWidth - 6}M22 104V150M38 104V150M${windowWidth - 38} 104V150M${windowWidth - 22} 104V150`}
            stroke="#6b4630"
            strokeWidth="4"
          />
        )}
      </g>
      <g transform="translate(206 34)">
        <rect
          width="66"
          height="46"
          rx="3"
          fill="#fffdf9"
          stroke="#6b4630"
          strokeWidth="4"
        />
        <path d="M8 40 26 18 38 32 46 24 58 40Z" fill={cloth} />
        <circle cx="48" cy="14" r="5" fill={accent} />
      </g>
      {sleeps >= 4 ? (
        <>
          <Bed x={130} width={104} cloth={cloth} />
          <Bed x={246} width={68} cloth={accent} />
        </>
      ) : (
        <Bed x={sleeps === 1 ? 194 : 160} width={sleeps === 1 ? 82 : 124} cloth={cloth} />
      )}
      {sleeps < 4 && (
        <g transform="translate(308 0)">
          <path d="M0 126V188" stroke="#6b4630" strokeWidth="5" />
          <path d="M-20 128 -11 98H11L20 128Z" fill={accent} />
          <rect x="-13" y="186" width="26" height="6" rx="3" fill="#6b4630" />
        </g>
      )}
      <ellipse cx="210" cy="215" rx="118" ry="9" fill={accent} opacity=".45" />
    </svg>
  );
}
