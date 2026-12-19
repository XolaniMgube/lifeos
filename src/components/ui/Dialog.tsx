'use client';

import { useEffect, useRef } from 'react';

// Full class names, so Tailwind can find them.
const VARIANT = { modal: 'dialog-modal', right: 'dialog-right', left: 'dialog-left' } as const;

/**
 * A native modal <dialog>. The browser provides the focus trap, Escape, an
 * inert background, and returns focus to the opener on close.
 * Render it only while open.
 */
export function Dialog({
  label,
  variant = 'modal',
  onClose,
  children,
}: {
  label: string;
  variant?: keyof typeof VARIANT;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-label={label}
      className={VARIANT[variant]}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onMouseDown={(event) => {
        // Only the backdrop itself targets the <dialog>; content has a wrapper.
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="h-full">{children}</div>
    </dialog>
  );
}
