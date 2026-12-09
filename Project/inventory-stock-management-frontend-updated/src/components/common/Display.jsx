export function Stat({ title, value }) {
  const displayValue =
    typeof value === 'string'
      ? value
      : Number(value ?? 0).toLocaleString('id-ID');

  return (
    <div className="stat-card">
      <span>{title}</span>
      <strong>{displayValue}</strong>
    </div>
  );
}

export function PageTitle({ title, subtitle, action }) {
  return (
    <div className="page-title">
      <div>
        <h2>{title}</h2>
        <p>{subtitle}</p>
      </div>

      {action}
    </div>
  );
}

export function Alert({ children, type = 'error' }) {
  return <div className={`alert ${type}`}>{children}</div>;
}