import { type ReactNode, useId, useLayoutEffect, useRef } from 'react';

interface DialogProps {
  title: string;
  /** Keeps the dialog open while a change is being saved. */
  busy: boolean;
  onClose: () => void;
  children: ReactNode;
}

/** The browser's own dialog, which handles the keyboard, focus and the page behind it. */
export function Dialog({ title, busy, onClose, children }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  // Closing it before it is removed returns the focus to the button that opened it.
  useLayoutEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) onClose();
      }}
      className="m-auto max-h-[92dvh] w-[calc(100%-1.5rem)] max-w-xl rounded-2xl bg-paper p-5 text-ink backdrop:bg-ink/60 sm:p-8"
    >
      <h2 id={titleId} className="font-display text-3xl font-bold tracking-tight">
        {title}
      </h2>
      {children}
    </dialog>
  );
}
