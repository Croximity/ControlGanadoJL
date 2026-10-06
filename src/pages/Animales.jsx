import { Link, useSearchParams } from 'react-router-dom';
import { useMemo } from 'react';
import { useData } from '../context/DataContext';
import { PROPOSITOS, ESTATUS, SEXOS } from '../constants';
import { edad } from '../utils';
import { BadgeEstatus, BadgeProposito } from '../components/Badges';

function quitarAcentos(s) {
  return String(s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

export default function Animales() {
  const { animales, razas, ubicaciones, cargando } = useData();
  const [params, setParams] = useSearchParams();

  const f = {
    q: params.get('q') || '',
    estatus: params.get('estatus') ?? 'activo',
    sexo: params.get('sexo') || '',
    proposito: params.get('proposito') || '',
    raza: params.get('raza') || '',
    ubicacion: params.get('ubicacion'),
    proveniencia: params.get('proveniencia') || '',
  };

  const set = (k, v) => {
    const p = new URLSearchParams(params);
    if (v === null) p.delete(k);
    else p.set(k, v);
    setParams(p, { replace: true });
  };

  const filtrados = useMemo(() => {
    const q = quitarAcentos(f.q);
    return animales.filter((a) => {
      if (f.estatus && a.estatus !== f.estatus) return false;
      if (f.sexo && a.sexo !== f.sexo) return false;
      if (f.proposito && a.proposito !== f.proposito) return false;
      if (f.raza && a.raza !== f.raza) return false;
      if (f.proveniencia && a.proveniencia !== f.proveniencia) return false;
      if (f.ubicacion !== null && (a.ubicacion || '') !== f.ubicacion) return false;
      if (q) {
        const texto = quitarAcentos(`${a.arete} ${a.apodo} ${a.raza} ${a.color} ${a.ubicacion}`);
        if (!texto.includes(q)) return false;
      }
      return true;
    });
  }, [animales, f.q, f.estatus, f.sexo, f.proposito, f.raza, f.ubicacion, f.proveniencia]);

  const hayFiltros =
    f.q || f.sexo || f.proposito || f.raza || f.proveniencia || f.ubicacion !== null || f.estatus !== 'activo';

  return (
    <div className="pagina">
      <div className="pagina-head">
        <h1>Ganado</h1>
        <Link to="/animales/nuevo" className="btn btn-pri">
          + Nuevo
        </Link>
      </div>

      <div className="filtros">
        <input
          type="search"
          className="buscador"
          placeholder="Buscar por arete, apodo, raza, color…"
          value={f.q}
          onChange={(e) => set('q', e.target.value || null)}
        />
        <div className="filtros-grid">
          <select value={f.estatus} onChange={(e) => set('estatus', e.target.value)}>
            <option value="">Todos los estatus</option>
            {Object.entries(ESTATUS).map(([k, v]) => (
              <option key={k} value={k}>{v.label}</option>
            ))}
          </select>
          <select value={f.sexo} onChange={(e) => set('sexo', e.target.value || null)}>
            <option value="">Ambos sexos</option>
            {Object.entries(SEXOS).map(([k, v]) => (
              <option key={k} value={k}>{v.label}</option>
            ))}
          </select>
          <select value={f.proposito} onChange={(e) => set('proposito', e.target.value || null)}>
            <option value="">Todo propósito</option>
            {Object.entries(PROPOSITOS).map(([k, v]) => (
              <option key={k} value={k}>{v.label}</option>
            ))}
          </select>
          <select value={f.raza} onChange={(e) => set('raza', e.target.value || null)}>
            <option value="">Todas las razas</option>
            {razas.map((r) => (
              <option key={r} value={r}>{r}</option>
            ))}
          </select>
          <select
            value={f.ubicacion === null ? '__todas' : f.ubicacion}
            onChange={(e) => set('ubicacion', e.target.value === '__todas' ? null : e.target.value)}
          >
            <option value="__todas">Todas las ubicaciones</option>
            <option value="">Sin ubicación</option>
            {ubicaciones.map((u) => (
              <option key={u} value={u}>{u}</option>
            ))}
          </select>
          <select value={f.proveniencia} onChange={(e) => set('proveniencia', e.target.value || null)}>
            <option value="">Criollo y comprado</option>
            <option value="criollo">Criollo</option>
            <option value="comprado">Comprado</option>
          </select>
        </div>
        <div className="filtros-pie">
          <span className="muted">
            {filtrados.length} animal{filtrados.length === 1 ? '' : 'es'}
          </span>
          {hayFiltros && (
            <button className="link" onClick={() => setParams({}, { replace: true })}>
              Limpiar filtros
            </button>
          )}
        </div>
      </div>

      {cargando ? (
        <p className="muted">Cargando…</p>
      ) : filtrados.length === 0 ? (
        <div className="vacio">
          <p>No hay animales con esos filtros.</p>
        </div>
      ) : (
        <ul className="grid-animales">
          {filtrados.map((a) => (
            <li key={a.id}>
              <Link to={`/animales/${a.id}`} className="animal-card">
                {a.foto ? (
                  <div className="animal-thumb">
                    <img src={a.foto} alt={`Foto de #${a.arete}`} loading="lazy" />
                  </div>
                ) : (
                  <div className={`animal-sexo ${a.sexo}`} aria-label={SEXOS[a.sexo]?.label}>
                    {SEXOS[a.sexo]?.icon}
                  </div>
                )}
                <div className="animal-info">
                  <div className="animal-titulo">
                    <strong>#{a.arete}</strong>
                    {a.apodo && <span> · {a.apodo}</span>}
                  </div>
                  <small className="muted">
                    {[a.raza, edad(a.fechaNacimiento), a.ubicacion && `📍 ${a.ubicacion}`]
                      .filter((x) => x && x !== '—')
                      .join(' · ')}
                  </small>
                  <div className="animal-badges">
                    <BadgeProposito valor={a.proposito} />
                    {a.estatus !== 'activo' && <BadgeEstatus valor={a.estatus} />}
                    {a.sexo === 'hembra' && a.numeroPartos != null && (
                      <span className="badge" style={{ background: '#fdf2f8', color: '#be185d' }}>
                        🍼 {a.numeroPartos} {Number(a.numeroPartos) === 1 ? 'parto' : 'partos'}
                      </span>
                    )}
                    {a.proveniencia === 'comprado' && <span className="badge badge-neutro">Comprado</span>}
                  </div>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
