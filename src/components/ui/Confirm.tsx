/** Asks before something that is hard to reverse, in place. */
export function Confirm({
  message,
  action,
  danger = false,
  onConfirm,
  onCancel,
}: {
  message: string;
  action: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <div role="alertdialog" aria-label={message} className="rounded-control bg-bg-inset p-4">
      <p className="text-sm text-ink-primary">{message}</p>
      <div className="mt-3 flex gap-2">
        <button autoFocus onClick={onCancel} className="btn btn-ghost">Cancel</button>
        <button onClick={onConfirm} className={`btn ${danger ? 'btn-danger' : 'btn-primary'}`}>{action}</button>
      </div>
    </div>
  );
}
