import Icon from '../../Icons';

export default function Modal({ title, onClose, children }) {
  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <div className="modal" onMouseDown={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3>{title}</h3>

          <button className="icon-button" onClick={onClose} aria-label="Tutup">
            <Icon name="close" size={16} />
          </button>
        </div>

        {children}
      </div>
    </div>
  );
}