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
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      disabled={busy}
      onClick={onChange}
      className={`group flex min-h-11 items-center gap-2.5 font-semibold disabled:cursor-wait disabled:opacity-60 sm:w-36 ${className}`}
    >
      <span className="flex h-7 w-12 shrink-0 rounded-full bg-muted/50 p-1 group-aria-checked:justify-end group-aria-checked:bg-leaf">
        <span className="size-5 rounded-full bg-white" />
      </span>
      {on ? onText : offText}
    </button>
  );
}
