import { PROPOSITOS, ESTATUS, TIPOS_TRATAMIENTO } from '../constants';

export function BadgeProposito({ valor }) {
  const p = PROPOSITOS[valor] || PROPOSITOS.otro;
  return (
    <span className="badge" style={{ color: p.color, background: p.bg }}>
      {p.label}
    </span>
  );
}

export function BadgeEstatus({ valor }) {
  const e = ESTATUS[valor] || ESTATUS.activo;
  return (
    <span className="badge" style={{ color: e.color, background: e.bg }}>
      {e.label}
    </span>
  );
}

export function BadgeTratamiento({ valor }) {
  const t = TIPOS_TRATAMIENTO[valor] || TIPOS_TRATAMIENTO.otro;
  return (
    <span className="badge" style={{ color: t.color, background: t.bg }}>
      {t.icon} {t.label}
    </span>
  );
}
