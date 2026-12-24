import { useId } from 'react';

interface SwitchProps {
  /** Says what being on means, for screen readers. */
  label: string;
  on: boolean;
  onText: string;
  offText: string;
  busy: boolean;
  onChange: () => void;
  className?: string;
}

export function Switch({
  label,
  on,
  onText,
  offText,
  busy,
  onChange,
  className = '',
}: SwitchProps) {
  // The text changes with the state, so it stays outside the button's fixed name. Clicking it
  // works too, because it is a label.
  const id = useId();
  return (
    <span
      className={`flex min-h-11 items-center gap-2.5 font-semibold sm:w-36 ${className}`}
    >
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={on}
        aria-label={label}
        disabled={busy}
        onClick={onChange}
        className="group -my-2 py-2 disabled:cursor-wait disabled:opacity-60"
      >
        <span className="flex h-7 w-12 rounded-full bg-muted/50 p-1 group-aria-checked:justify-end group-aria-checked:bg-leaf">
          <span className="size-5 rounded-full bg-white" />
        </span>
      </button>
      <label htmlFor={id} className="cursor-pointer">
        {on ? onText : offText}
      </label>
    </span>
  );
}
