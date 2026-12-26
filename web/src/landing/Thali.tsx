import { DISHES } from './dishes';

/** A steel plate on a banana leaf. Every dish is a button, unless nobody listens. */
export function Thali({
  chosen = [],
  onToggle,
}: {
  chosen?: string[];
  onToggle?: (dish: string) => void;
}) {
  return (
    <div className="relative mx-auto aspect-square w-full max-w-[40rem]">
      <svg
        viewBox="0 0 400 400"
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 size-full scale-[1.22] overflow-visible"
      >
        <clipPath id="leaf-shape">
          <path d="M-30 205C40 70 330 60 450 190 330 340 40 345-30 205z" />
        </clipPath>
        <g transform="rotate(-24 200 200)">
          <path d="M-30 205C40 70 330 60 450 190 330 340 40 345-30 205z" fill="#2c7a4b" />
          <path
            d="M-60 206C120 196 300 192 450 190"
            fill="none"
            stroke="#8cc084"
            strokeWidth="5"
            strokeLinecap="round"
          />
          <path
            clipPath="url(#leaf-shape)"
            d="M30 201q14-44 46-72M30 203q18 46 50 74M90 199q14-56 48-84M90 201q18 60 54 92M320 194q22-40 42-60M320 195q26 46 44 70M260 195q18-60 46-88M260 197q24 62 50 92"
            fill="none"
            stroke="#1f623a"
            strokeWidth="2.5"
          />
        </g>
      </svg>

      <svg
        viewBox="0 0 100 100"
        aria-hidden="true"
        className="absolute inset-0 size-full"
      >
        <defs>
          <linearGradient id="steel" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#ffffff" />
            <stop offset="0.45" stopColor="#bcc5c1" />
            <stop offset="0.6" stopColor="#dfe4e1" />
            <stop offset="1" stopColor="#a5afab" />
          </linearGradient>
          <linearGradient id="steel-inside" x1="1" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#e9edeb" />
            <stop offset="0.5" stopColor="#d3dad6" />
            <stop offset="1" stopColor="#f3f5f4" />
          </linearGradient>
        </defs>
        <circle cx="51" cy="52.5" r="47.5" fill="#1b2a24" opacity="0.25" />
        <circle cx="50" cy="50" r="48" fill="url(#steel)" />
        <circle cx="50" cy="50" r="44" fill="url(#steel-inside)" />
        <circle cx="50" cy="50" r="44" fill="none" stroke="#9aa5a0" strokeWidth="0.5" />
        {/* Rice, a lemon and a chilli: only for the eye. */}
        <path d="M41 50c0-7 5-11 10-11s10 4 10 10-5 9-10 9-10-3-10-8z" fill="#fffdf6" />
        <path
          d="M45 47l2 1M50 43l2 1M55 48l2-1M48 53l2-1M54 53l1 1"
          stroke="#d9d2bd"
          strokeWidth="0.7"
          strokeLinecap="round"
        />
        <path
          d="M47 82a5 5 0 0 1 9 0z"
          fill="#f4d43c"
          stroke="#c9a51c"
          strokeWidth="0.6"
        />
        <path
          d="M84 58q5 6 0 12"
          fill="none"
          stroke="#3f8f3a"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
      </svg>

      {DISHES.map(({ name, x, y, picture }) => {
        const isChosen = chosen.includes(name);
        if (!onToggle) {
          return (
            <svg
              key={name}
              viewBox="0 0 100 100"
              aria-hidden="true"
              style={{ left: `${x}%`, top: `${y}%` }}
              className="absolute w-[29%] -translate-x-1/2 -translate-y-1/2 overflow-visible"
            >
              {picture}
            </svg>
          );
        }
        return (
          <button
            key={name}
            type="button"
            aria-pressed={isChosen}
            onClick={() => onToggle(name)}
            style={{ left: `${x}%`, top: `${y}%` }}
            className="group absolute w-[29%] -translate-x-1/2 -translate-y-1/2 rounded-3xl text-center"
          >
            <span
              className={`relative block transition-transform duration-200 group-hover:scale-105 group-active:scale-95 motion-reduce:transition-none ${isChosen ? 'scale-105' : ''}`}
            >
              <svg
                viewBox="0 0 100 100"
                aria-hidden="true"
                className="block w-full overflow-visible"
              >
                {picture}
              </svg>
              {isChosen && (
                <svg
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                  className="dish-tick absolute top-[2%] right-[4%] size-7 sm:size-9"
                >
                  <circle
                    cx="12"
                    cy="12"
                    r="11"
                    fill="#123f31"
                    stroke="#fff"
                    strokeWidth="2"
                  />
                  <path
                    d="M7 12.5l3.5 3.5L17 9"
                    fill="none"
                    stroke="#fff"
                    strokeWidth="2.6"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              )}
            </span>
            <span className="mt-0.5 block text-[0.8rem] leading-tight font-bold whitespace-nowrap sm:text-base">
              {name}
            </span>
          </button>
        );
      })}
    </div>
  );
}
