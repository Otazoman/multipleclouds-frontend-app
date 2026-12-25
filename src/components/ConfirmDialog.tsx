import { useId } from 'react';

type Props = {
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel: string;
  /** Runs when the user confirms; the dialog is closed by the parent. */
  onConfirm: () => void;
  onCancel: () => void;
  busy?: boolean;
};

/**
 * Modal confirmation (native dialog). Rendered only while open. The cancel
 * button has the focus, so a stray Enter does not confirm a deletion.
 */
export const ConfirmDialog = ({ title, message, confirmLabel, cancelLabel, onConfirm, onCancel, busy = false }: Props) => {
  const titleId = useId();
  const messageId = useId();
  return (
    <dialog
      className="confirm-dialog"
      aria-labelledby={titleId}
      aria-describedby={messageId}
      ref={(node) => {
        if (node && !node.open) {
          if (typeof node.showModal === 'function') {
            node.showModal();
          } else {
            node.setAttribute('open', '');
          }
        }
      }}
      onCancel={(event) => {
        event.preventDefault();
        onCancel();
      }}
    >
      <h2 id={titleId}>{title}</h2>
      <p id={messageId}>{message}</p>
      <div className="button-row">
        <button type="button" className="secondary" onClick={onCancel} autoFocus disabled={busy}>
          {cancelLabel}
        </button>
        <button type="button" className="danger" onClick={onConfirm} disabled={busy}>
          {confirmLabel}
        </button>
      </div>
    </dialog>
  );
};
