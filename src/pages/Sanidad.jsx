import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useData } from '../context/DataContext';
import { TIPOS_TRATAMIENTO, DIAS_AVISO } from '../constants';
import { calcularPendientes, formatoFecha, nombreAnimal } from '../utils';
import { BadgeTratamiento } from '../components/Badges';

export default function Sanidad() {
  const { animales, tratamientos, porId, cargando } = useData();
  const [tab, setTab] = useState('pendientes');
  const [tipo, setTipo] = useState('');
  const [q, setQ] = useState('');
  const [mes, setMes] = useState('');

  const { vencidos, proximos } = useMemo(
    () => calcularPendientes(animales, tratamientos),
    [animales, tratamientos]
  );

  // Animales activos que nunca han sido desparasitados / vitaminados
  const sinRegistro = useMemo(() => {
    const con = { desparasitacion: new Set(), vitaminacion: new Set() };
    for (const t of tratamientos) if (con[t.tipo]) con[t.tipo].add(t.animalId);
    const activos = animales.filter((a) => a.estatus === 'activo');
    return {
      desparasitacion: activos.filter((a) => !con.desparasitacion.has(a.id)),
      vitaminacion: activos.filter((a) => !con.vitaminacion.has(a.id)),
    };
  }, [animales, tratamientos]);

  const historial = useMemo(() => {
    const texto = q.trim().toLowerCase();
    return tratamientos
      .filter((t) => {
        if (tipo && t.tipo !== tipo) return false;
        if (mes && !t.fecha.startsWith(mes)) return false;
        if (texto) {
          const a = porId.get(t.animalId);
          const s = `${t.producto} ${a?.arete || ''} ${a?.apodo || ''} ${t.aplicadoPor || ''}`.toLowerCase();
          if (!s.includes(texto)) return false;
        }
        return true;
      })
      .sort((a, b) => b.fecha.localeCompare(a.fecha) || (a.loteId || '').localeCompare(b.loteId || ''));
  }, [tratamientos, tipo, mes, q, porId]);

  if (cargando) return <p className="muted">Cargando…</p>;

  return (
    <div className="pagina">
      <div className="pagina-head">
        <h1>Sanidad</h1>
        <Link to="/sanidad/nuevo" className="btn btn-pri">
          + Aplicar
        </Link>
      </div>

      <div className="tabs">
        <button className={tab === 'pendientes' ? 'activo' : ''} onClick={() => setTab('pendientes')}>
          Pendientes {vencidos.length + proximos.length > 0 && <span className="contador">{vencidos.length + proximos.length}</span>}
        </button>
        <button className={tab === 'historial' ? 'activo' : ''} onClick={() => setTab('historial')}>
          Historial
        </button>
      </div>

      {tab === 'pendientes' ? (
        <>
          <section className="tarjeta">
            <h2>⚠️ Vencidos ({vencidos.length})</h2>
            {vencidos.length === 0 ? (
              <p className="muted">Ninguno.</p>
            ) : (
              <ListaPendientes items={vencidos} vencido />
            )}
          </section>
          <section className="tarjeta">
            <h2>📅 Próximos {DIAS_AVISO} días ({proximos.length})</h2>
            {proximos.length === 0 ? <p className="muted">Ninguno.</p> : <ListaPendientes items={proximos} />}
          </section>
          <section className="tarjeta">
            <h2>Animales activos sin registro</h2>
            <div className="grid-2">
              {['desparasitacion', 'vitaminacion'].map((k) => (
                <div key={k}>
                  <h3 className="small">
                    {TIPOS_TRATAMIENTO[k].icon} Sin {TIPOS_TRATAMIENTO[k].label.toLowerCase()} ({sinRegistro[k].length})
                  </h3>
                  {sinRegistro[k].length === 0 ? (
                    <p className="muted small">Todos tienen al menos un registro.</p>
                  ) : (
                    <>
                      <div className="chips">
                        {sinRegistro[k].slice(0, 30).map((a) => (
                          <Link key={a.id} to={`/animales/${a.id}`} className="chip chip-neutro">
                            #{a.arete}
                          </Link>
                        ))}
                        {sinRegistro[k].length > 30 && <span className="muted small">+{sinRegistro[k].length - 30} más</span>}
                      </div>
                      <Link to={`/sanidad/nuevo?tipo=${k}&sin=${k}`} className="link small">
                        Aplicar a estos animales →
                      </Link>
                    </>
                  )}
                </div>
              ))}
            </div>
          </section>
        </>
      ) : (
        <>
          <div className="filtros">
            <input
              type="search"
              className="buscador"
              placeholder="Buscar producto, arete, apodo…"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
            <div className="filtros-grid">
              <select value={tipo} onChange={(e) => setTipo(e.target.value)}>
                <option value="">Todos los tipos</option>
                {Object.entries(TIPOS_TRATAMIENTO).map(([k, v]) => (
                  <option key={k} value={k}>{v.label}</option>
                ))}
              </select>
              <input type="month" value={mes} onChange={(e) => setMes(e.target.value)} aria-label="Mes" />
            </div>
            <div className="filtros-pie">
              <span className="muted">{historial.length} registro(s)</span>
              {(tipo || mes || q) && (
                <button className="link" onClick={() => { setTipo(''); setMes(''); setQ(''); }}>
                  Limpiar filtros
                </button>
              )}
            </div>
          </div>
          {historial.length === 0 ? (
            <div className="vacio"><p>No hay registros.</p></div>
          ) : (
            <ul className="lista tarjeta">
              {historial.map((t) => (
                <li key={t.id} className="fila">
                  <Link to={`/sanidad/${t.id}/editar`} className="fila-main">
                    <strong>{nombreAnimal(porId.get(t.animalId))}</strong>
                    <small>
                      {formatoFecha(t.fecha)} · {t.producto}
                      {t.dosis && ` · ${t.dosis}`}
                      {t.proximaFecha && ` · próx. ${formatoFecha(t.proximaFecha)}`}
                    </small>
                  </Link>
                  <BadgeTratamiento valor={t.tipo} />
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
}

function ListaPendientes({ items, vencido }) {
  return (
    <ul className="lista">
      {items.map((t) => (
        <li key={t.id} className={`fila ${vencido ? 'fila-alerta' : 'fila-proximo'}`}>
          <Link to={`/animales/${t.animalId}`} className="fila-main">
            <strong>{nombreAnimal(t.animal)}</strong>
            <small>
              {t.producto} · {formatoFecha(t.proximaFecha)} ·{' '}
              {vencido
                ? `hace ${Math.abs(t.dias)} día(s)`
                : t.dias === 0
                  ? 'hoy'
                  : `en ${t.dias} día(s)`}
              {t.animal?.ubicacion && ` · 📍 ${t.animal.ubicacion}`}
            </small>
          </Link>
          <div className="fila-acciones">
            <BadgeTratamiento valor={t.tipo} />
            <Link
              to={`/sanidad/nuevo?animalId=${t.animalId}&tipo=${t.tipo}&producto=${encodeURIComponent(t.producto)}`}
              className="btn btn-pri btn-sm"
            >
              Aplicar
            </Link>
          </div>
        </li>
      ))}
    </ul>
  );
}
