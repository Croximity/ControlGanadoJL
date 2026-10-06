import { Link } from 'react-router-dom';
import { useMemo } from 'react';
import { useData } from '../context/DataContext';
import { PROPOSITOS, DIAS_AVISO } from '../constants';
import { calcularPendientes, formatoFecha, nombreAnimal } from '../utils';
import { BadgeTratamiento } from '../components/Badges';

export default function Dashboard() {
  const { animales, tratamientos, porId, cargando } = useData();

  const stats = useMemo(() => {
    const activos = animales.filter((a) => a.estatus === 'activo');
    const porProposito = {};
    const porUbicacion = {};
    for (const a of activos) {
      porProposito[a.proposito] = (porProposito[a.proposito] || 0) + 1;
      const u = a.ubicacion || 'Sin ubicación';
      porUbicacion[u] = (porUbicacion[u] || 0) + 1;
    }
    return {
      activos: activos.length,
      hembras: activos.filter((a) => a.sexo === 'hembra').length,
      machos: activos.filter((a) => a.sexo === 'macho').length,
      vendidos: animales.filter((a) => a.estatus === 'vendido').length,
      muertos: animales.filter((a) => a.estatus === 'muerto').length,
      porProposito,
      porUbicacion: Object.entries(porUbicacion).sort((a, b) => b[1] - a[1]),
    };
  }, [animales]);

  const { vencidos, proximos } = useMemo(
    () => calcularPendientes(animales, tratamientos),
    [animales, tratamientos]
  );

  const recientes = useMemo(
    () => [...tratamientos].sort((a, b) => b.fecha.localeCompare(a.fecha)).slice(0, 6),
    [tratamientos]
  );

  if (cargando) return <p className="muted">Cargando datos…</p>;

  return (
    <div className="pagina">
      <h1>Resumen del hato</h1>

      <div className="grid-stats">
        <Link to="/animales?estatus=activo" className="stat stat-pri">
          <span className="stat-num">{stats.activos}</span>
          <span className="stat-lbl">Cabezas activas</span>
        </Link>
        <Link to="/animales?estatus=activo&sexo=hembra" className="stat">
          <span className="stat-num">♀ {stats.hembras}</span>
          <span className="stat-lbl">Hembras</span>
        </Link>
        <Link to="/animales?estatus=activo&sexo=macho" className="stat">
          <span className="stat-num">♂ {stats.machos}</span>
          <span className="stat-lbl">Machos</span>
        </Link>
        <Link to="/ventas" className="stat">
          <span className="stat-num">💰 {stats.vendidos}</span>
          <span className="stat-lbl">Vendidos (Ventas)</span>
        </Link>
        <Link to="/leche" className="stat">
          <span className="stat-num">🥛 Leche</span>
          <span className="stat-lbl">Entregas y Pagos</span>
        </Link>
      </div>

      <section className="tarjeta">
        <h2>Por propósito</h2>
        <div className="chips">
          {Object.entries(PROPOSITOS).map(([k, p]) => (
            <Link
              key={k}
              to={`/animales?estatus=activo&proposito=${k}`}
              className="chip"
              style={{ color: p.color, background: p.bg }}
            >
              {p.label} <strong>{stats.porProposito[k] || 0}</strong>
            </Link>
          ))}
        </div>
      </section>

      <section className="tarjeta">
        <div className="tarjeta-head">
          <h2>Sanidad pendiente</h2>
          <Link to="/sanidad/nuevo" className="btn btn-pri btn-sm">
            + Aplicar
          </Link>
        </div>
        {vencidos.length === 0 && proximos.length === 0 ? (
          <p className="muted">Todo al corriente en los próximos {DIAS_AVISO} días. ✅</p>
        ) : (
          <ul className="lista">
            {vencidos.map((t) => (
              <li key={t.id} className="fila fila-alerta">
                <Link to={`/animales/${t.animalId}`} className="fila-main">
                  <strong>{nombreAnimal(t.animal)}</strong>
                  <small>
                    {t.producto} · vencido hace {Math.abs(t.dias)} día{Math.abs(t.dias) === 1 ? '' : 's'}
                  </small>
                </Link>
                <BadgeTratamiento valor={t.tipo} />
              </li>
            ))}
            {proximos.map((t) => (
              <li key={t.id} className="fila fila-proximo">
                <Link to={`/animales/${t.animalId}`} className="fila-main">
                  <strong>{nombreAnimal(t.animal)}</strong>
                  <small>
                    {t.producto} · {t.dias === 0 ? 'hoy' : `en ${t.dias} día${t.dias === 1 ? '' : 's'}`} (
                    {formatoFecha(t.proximaFecha)})
                  </small>
                </Link>
                <BadgeTratamiento valor={t.tipo} />
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className="grid-2">
        <section className="tarjeta">
          <h2>Por ubicación</h2>
          {stats.porUbicacion.length === 0 ? (
            <p className="muted">Sin animales activos.</p>
          ) : (
            <ul className="lista">
              {stats.porUbicacion.map(([u, n]) => (
                <li key={u} className="fila">
                  <Link
                    to={`/animales?estatus=activo&ubicacion=${encodeURIComponent(u === 'Sin ubicación' ? '' : u)}`}
                    className="fila-main"
                  >
                    📍 {u}
                  </Link>
                  <strong>{n}</strong>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="tarjeta">
          <div className="tarjeta-head">
            <h2>Aplicaciones recientes</h2>
            <Link to="/sanidad" className="link">Ver todo</Link>
          </div>
          {recientes.length === 0 ? (
            <p className="muted">Aún no hay registros.</p>
          ) : (
            <ul className="lista">
              {recientes.map((t) => (
                <li key={t.id} className="fila">
                  <Link to={`/animales/${t.animalId}`} className="fila-main">
                    <strong>{nombreAnimal(porId.get(t.animalId))}</strong>
                    <small>
                      {t.producto} · {formatoFecha(t.fecha)}
                    </small>
                  </Link>
                  <BadgeTratamiento valor={t.tipo} />
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {animales.length === 0 && (
        <div className="vacio">
          <p>Aún no has registrado ganado.</p>
          <Link to="/animales/nuevo" className="btn btn-pri">
            Registrar primer animal
          </Link>
        </div>
      )}
    </div>
  );
}
