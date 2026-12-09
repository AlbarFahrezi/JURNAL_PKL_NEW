import Icon from '../../Icons';

export default function ConfirmModal({ state, onClose }) {
  if (!state) return null;

  return (
    <div
      className="modal-backdrop"
      onMouseDown={() => onClose(false)}
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-modal-title"
    >
      <div
        className="modal confirm-modal"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <h3 id="confirm-modal-title">{state.title}</h3>
          <button
            type="button"
            className="icon-button"
            onClick={() => onClose(false)}
            aria-label="Tutup"
          >
            <Icon name="close" size={16} />
          </button>
        </div>

        <p className="confirm-message">{state.message}</p>

        <div className="form-actions">
          <button type="button" onClick={() => onClose(false)}>
            {state.cancelText || 'Batal'}
          </button>
          <button
            type="button"
            className={state.variant === 'danger' ? 'danger-btn' : 'primary'}
            onClick={() => onClose(true)}
            autoFocus
          >
            {state.confirmText || 'Ya, Lanjutkan'}
          </button>
        </div>
      </div>
    </div>
  );
}