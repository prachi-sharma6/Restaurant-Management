import { type Diet, DIETS } from '../menu/menu';

const COLOURS: Record<Diet, string> = {
  VEG: 'text-[#1c7c3c]',
  EGG: 'text-[#b27a00]',
  NON_VEG: 'text-chili',
};

/** The square-and-dot mark used on food in India, always with its name for screen readers. */
export function DietMark({ diet }: { diet: Diet }) {
  return (
    <span
      role="img"
      aria-label={DIETS[diet]}
      title={DIETS[diet]}
      className={`inline-grid size-4.5 shrink-0 place-items-center border-2 border-current ${COLOURS[diet]}`}
    >
      <span className="size-2 rounded-full bg-current" />
    </span>
  );
}
