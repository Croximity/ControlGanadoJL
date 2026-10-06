import { DIAS_AVISO } from './constants';

/** Fecha local de hoy en formato YYYY-MM-DD */
export function hoy() {
  const d = new Date();
  return toISODate(d);
}

export function toISODate(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function sumarDias(iso, dias) {
  const [y, m, d] = iso.split('-').map(Number);
  const f = new Date(y, m - 1, d);
  f.setDate(f.getDate() + Number(dias));
  return toISODate(f);
}

export function diasEntre(desdeIso, hastaIso) {
  const [y1, m1, d1] = desdeIso.split('-').map(Number);
  const [y2, m2, d2] = hastaIso.split('-').map(Number);
  const a = Date.UTC(y1, m1 - 1, d1);
  const b = Date.UTC(y2, m2 - 1, d2);
  return Math.round((b - a) / 86400000);
}

const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

export function formatoFecha(iso) {
  if (!iso) return '—';
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d) return iso;
  return `${d} ${MESES[m - 1]} ${y}`;
}

/** Edad legible a partir de fecha de nacimiento YYYY-MM-DD */
export function edad(iso) {
  if (!iso) return '—';
  const [y, m, d] = iso.split('-').map(Number);
  const nac = new Date(y, m - 1, d);
  const ahora = new Date();
  let meses = (ahora.getFullYear() - nac.getFullYear()) * 12 + (ahora.getMonth() - nac.getMonth());
  if (ahora.getDate() < nac.getDate()) meses -= 1;
  if (meses < 0) return '—';
  if (meses < 1) {
    const dias = diasEntre(iso, hoy());
    return `${dias} día${dias === 1 ? '' : 's'}`;
  }
  const anios = Math.floor(meses / 12);
  const resto = meses % 12;
  if (anios === 0) return `${resto} mes${resto === 1 ? '' : 'es'}`;
  return `${anios} año${anios === 1 ? '' : 's'}${resto ? ` ${resto} m` : ''}`;
}

export function nombreAnimal(a) {
  if (!a) return '—';
  return a.apodo ? `${a.apodo} (#${a.arete})` : `#${a.arete}`;
}

export function moneda(n) {
  if (n === null || n === undefined || n === '') return '—';
  const val = Number(n);
  return 'L ' + val.toLocaleString('es-HN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

// 1 kg = 2.20462 libras
export const FACTOR_KG_A_LBS = 2.20462262;

export function kgToLbs(kg) {
  if (kg === null || kg === undefined || kg === '') return '';
  const n = Number(kg);
  if (!Number.isFinite(n)) return '';
  return Math.round(n * FACTOR_KG_A_LBS * 10) / 10;
}

export function lbsToKg(lbs) {
  if (lbs === null || lbs === undefined || lbs === '') return null;
  const n = Number(lbs);
  if (!Number.isFinite(n)) return null;
  return Math.round((n / FACTOR_KG_A_LBS) * 10) / 10;
}

/** Formatea peso mostrando unidad primaria y secundaria entre paréntesis */
export function formatoPeso(pesoKg, unidadPrincipal = 'kg') {
  if (pesoKg === null || pesoKg === undefined || pesoKg === '') return '—';
  const kg = Number(pesoKg);
  if (!Number.isFinite(kg)) return '—';
  const lbs = Math.round(kg * FACTOR_KG_A_LBS * 10) / 10;
  if (unidadPrincipal === 'lbs') {
    return `${lbs.toLocaleString('es-HN')} lbs (${kg.toLocaleString('es-HN')} kg)`;
  }
  return `${kg.toLocaleString('es-HN')} kg (${lbs.toLocaleString('es-HN')} lbs)`;
}

/**
 * Ejecuta una escritura de Firestore sin bloquear la UI cuando no hay señal.
 * Si el servidor confirma en < 2.5 s, perfecto; si no, la escritura queda en
 * cola local y se sincroniza sola al regresar la conexión.
 */
export async function escribir(promesa) {
  let timeoutId;
  const timeout = new Promise((resolve) => {
    timeoutId = setTimeout(() => resolve('pendiente'), 2500);
  });
  try {
    const r = await Promise.race([promesa.then(() => 'ok'), timeout]);
    return r;
  } finally {
    clearTimeout(timeoutId);
  }
}

/**
 * Calcula el estado sanitario: para cada animal activo y cada tipo de tratamiento,
 * toma la aplicación más reciente y revisa su próxima fecha.
 */
export function calcularPendientes(animales, tratamientos) {
  const activos = new Map(animales.filter((a) => a.estatus === 'activo').map((a) => [a.id, a]));
  const ultimos = new Map();
  for (const t of tratamientos) {
    if (!activos.has(t.animalId)) continue;
    const key = `${t.animalId}|${t.tipo}`;
    const prev = ultimos.get(key);
    if (!prev || t.fecha > prev.fecha) ultimos.set(key, t);
  }
  const h = hoy();
  const limite = sumarDias(h, DIAS_AVISO);
  const vencidos = [];
  const proximos = [];
  for (const t of ultimos.values()) {
    if (!t.proximaFecha) continue;
    const item = { ...t, animal: activos.get(t.animalId), dias: diasEntre(h, t.proximaFecha) };
    if (t.proximaFecha < h) vencidos.push(item);
    else if (t.proximaFecha <= limite) proximos.push(item);
  }
  vencidos.sort((a, b) => a.proximaFecha.localeCompare(b.proximaFecha));
  proximos.sort((a, b) => a.proximaFecha.localeCompare(b.proximaFecha));
  return { vencidos, proximos };
}

/** Última aplicación de un tipo para un animal */
export function ultimoTratamiento(tratamientos, animalId, tipo) {
  let u = null;
  for (const t of tratamientos) {
    if (t.animalId === animalId && t.tipo === tipo && (!u || t.fecha > u.fecha)) u = t;
  }
  return u;
}
