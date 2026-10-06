import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  writeBatch,
} from 'firebase/firestore';
import { db } from '../firebase';
import { useData } from '../context/DataContext';
import { PROPOSITOS, PROVENIENCIAS, SEXOS, TIPOS_TRATAMIENTO } from '../constants';
import { edad, escribir, formatoFecha, hoy, moneda, nombreAnimal, ultimoTratamiento, diasEntre, formatoPeso, kgToLbs } from '../utils';
import { BadgeEstatus, BadgeProposito, BadgeTratamiento } from '../components/Badges';

export default function AnimalDetalle() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { animales, porId, tratamientos, pesosPorAnimal, ventaPorAnimal, cargando } = useData();
  const animal = porId.get(id);

  const [historial, setHistorial] = useState([]);
  const [cambiando, setCambiando] = useState(false);
  const [fotoActivaIdx, setFotoActivaIdx] = useState(0);

  // Lista de fotos del animal
  const listaFotos = useMemo(() => {
    if (!animal) return [];
    if (Array.isArray(animal.fotos)) return animal.fotos;
    if (typeof animal.fotos === 'string' && animal.fotos) {
      try { return JSON.parse(animal.fotos); } catch { return [animal.fotos]; }
    }
    if (animal.foto) return [animal.foto];
    return [];
  }, [animal]);

  // Pesajes del animal
  const susPesos = useMemo(() => {
    const arr = pesosPorAnimal?.get(id) || [];
    return [...arr].sort((a, b) => b.fecha.localeCompare(a.fecha));
  }, [pesosPorAnimal, id]);

  // Datos de venta si ya fue vendido
  const suVenta = useMemo(() => {
    return ventaPorAnimal?.get(id) || null;
  }, [ventaPorAnimal, id]);

  useEffect(() => {
    const q = query(collection(db, 'animales', id, 'historial'), orderBy('fecha', 'desc'));
    return onSnapshot(
      q,
      (snap) => setHistorial(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
      (e) => console.error(e)
    );
  }, [id]);

  const crias = useMemo(
    () =>
      animales
        .filter((a) => a.madreId === id || a.padreId === id)
        .sort((a, b) => (b.fechaNacimiento || '').localeCompare(a.fechaNacimiento || '')),
    [animales, id]
  );

  const susTratamientos = useMemo(
    () => tratamientos.filter((t) => t.animalId === id).sort((a, b) => b.fecha.localeCompare(a.fecha)),
    [tratamientos, id]
  );

  if (cargando) return <p className="muted">Cargando…</p>;
  if (!animal) {
    return (
      <div className="pagina">
        <p>No se encontró el animal.</p>
        <Link to="/animales" className="btn btn-sec">Volver al ganado</Link>
      </div>
    );
  }

  const padre = animal.padreId ? porId.get(animal.padreId) : null;
  const madre = animal.madreId ? porId.get(animal.madreId) : null;

  const eliminar = async () => {
    const aviso = crias.length
      ? `\n\nTiene ${crias.length} cría(s) registradas; en ellas quedará como progenitor externo.`
      : '';
    if (
      !window.confirm(
        `¿Eliminar definitivamente a ${nombreAnimal(animal)} y todos sus registros sanitarios?${aviso}\n\nSugerencia: si se vendió o murió, mejor cambia su estatus para conservar el historial.`
      )
    )
      return;
    try {
      const batch = writeBatch(db);
      for (const c of crias) {
        const cambios = { actualizadoEn: serverTimestamp() };
        if (c.padreId === id) {
          cambios.padreId = null;
          cambios.padreExterno = nombreAnimal(animal);
        }
        if (c.madreId === id) {
          cambios.madreId = null;
          cambios.madreExterno = nombreAnimal(animal);
        }
        batch.update(doc(db, 'animales', c.id), cambios);
      }
      for (const t of susTratamientos) batch.delete(doc(db, 'tratamientos', t.id));
      for (const p of susPesos) batch.delete(doc(db, 'pesos', p.id));
      if (suVenta) batch.delete(doc(db, 'ventas', suVenta.id));
      for (const h of historial) batch.delete(doc(db, 'animales', id, 'historial', h.id));
      batch.delete(doc(db, 'animales', id));
      await escribir(batch.commit());
      navigate('/animales', { replace: true });
    } catch (e) {
      alert('No se pudo eliminar: ' + e.message);
    }
  };

  const borrarHistorial = async (h) => {
    if (!window.confirm('¿Borrar este registro del historial?')) return;
    await escribir(deleteDoc(doc(db, 'animales', id, 'historial', h.id)));
  };

  return (
    <div className="pagina">
      <div className="detalle-head">
        <Link to="/animales" className="link">← Ganado</Link>
        <div className="detalle-titulo">
          {listaFotos.length > 0 ? (
            <div className="animal-foto-detalle">
              <img src={listaFotos[fotoActivaIdx] || listaFotos[0]} alt={`Foto de #${animal.arete}`} />
            </div>
          ) : (
            <div className={`animal-sexo grande ${animal.sexo}`}>{SEXOS[animal.sexo]?.icon}</div>
          )}
          <div>
            <h1>
              #{animal.arete}
              {animal.apodo && <span className="apodo"> · {animal.apodo}</span>}
            </h1>
            <div className="animal-badges">
              <BadgeProposito valor={animal.proposito} />
              <BadgeEstatus valor={animal.estatus} />
              {animal.sexo === 'hembra' && animal.numeroPartos != null && (
                <span className="badge" style={{ background: '#fdf2f8', color: '#be185d', borderColor: '#fbcfe8' }}>
                  🍼 {animal.numeroPartos} {Number(animal.numeroPartos) === 1 ? 'parto' : 'partos'}
                </span>
              )}
              {listaFotos.length > 1 && (
                <span className="badge badge-neutro">📷 {listaFotos.length} fotos</span>
              )}
            </div>
          </div>
        </div>
        <div className="detalle-acciones">
          <button className="btn btn-pri" onClick={() => setCambiando(true)}>
            ↻ Cambiar propósito
          </button>
          <Link to={`/sanidad/nuevo?animalId=${id}`} className="btn btn-sec">
            💉 Aplicar tratamiento
          </Link>
          <Link to={`/animales/${id}/editar`} className="btn btn-sec">
            ✎ Editar
          </Link>
        </div>
      </div>

      {cambiando && <CambioProposito animal={animal} onCerrar={() => setCambiando(false)} />}

      {suVenta && (
        <section className="tarjeta" style={{ borderLeft: '6px solid #2f7d3a', background: '#f5fbf6' }}>
          <h2>💰 Animal Vendido</h2>
          <div className="grid-2">
            <div>
              <p style={{ margin: '0 0 0.35rem' }}>
                Vendido el <strong>{formatoFecha(suVenta.fecha)}</strong> a <strong>{suVenta.comprador || 'Comprador no especificado'}</strong>
              </p>
              <small className="muted">
                {suVenta.pesoVenta ? `Peso en venta: ${suVenta.pesoVenta} kg · ` : ''}
                {suVenta.notas ? `Notas: ${suVenta.notas}` : ''}
              </small>
            </div>
            <div style={{ textAlign: 'right' }}>
              <strong style={{ fontSize: '1.25rem', display: 'block' }}>
                {moneda(suVenta.precioVenta)}
              </strong>
              <span
                className="badge"
                style={{
                  background: (suVenta.gananciaNeta >= 0) ? '#dff0e1' : '#f3d9d9',
                  color: (suVenta.gananciaNeta >= 0) ? '#2f7d3a' : '#b03a2e',
                }}
              >
                {suVenta.gananciaNeta >= 0 ? `+ Utilidad: ${moneda(suVenta.gananciaNeta)}` : `Pérdida: ${moneda(suVenta.gananciaNeta)}`}
              </span>
            </div>
          </div>
        </section>
      )}

      {/* Galería de fotografías si tiene fotos registradas */}
      {listaFotos.length > 0 && (
        <section className="tarjeta">
          <div className="tarjeta-head">
            <h2>Fotografías ({listaFotos.length})</h2>
            <Link to={`/animales/${id}/editar`} className="link small">
              + Gestionar fotos
            </Link>
          </div>
          <div className="detalle-galeria-principal">
            <img src={listaFotos[fotoActivaIdx] || listaFotos[0]} alt={`Foto de #${animal.arete}`} />
          </div>
          {listaFotos.length > 1 && (
            <div className="detalle-galeria-tiras">
              {listaFotos.map((imgSrc, idx) => (
                <button
                  type="button"
                  key={idx}
                  className={`tira-foto-btn ${idx === fotoActivaIdx ? 'activo' : ''}`}
                  onClick={() => setFotoActivaIdx(idx)}
                >
                  <img src={imgSrc} alt={`Miniatura ${idx + 1}`} />
                </button>
              ))}
            </div>
          )}
        </section>
      )}

      <section className="tarjeta">
        <h2>Datos generales</h2>
        <dl className="datos">
          <Dato k="Sexo" v={SEXOS[animal.sexo]?.label} />
          {animal.sexo === 'hembra' && (
            <Dato
              k="Partos"
              v={
                animal.numeroPartos != null
                  ? `${animal.numeroPartos} ${Number(animal.numeroPartos) === 1 ? 'parto' : 'partos'}${crias.length > 0 && crias.length !== Number(animal.numeroPartos) ? ` (${crias.length} crías registradas)` : ''}`
                  : crias.length > 0
                    ? `${crias.length} (según crías registradas)`
                    : 'Sin registrar'
              }
            />
          )}
          <Dato k="Raza" v={animal.raza} />
          <Dato k="Nacimiento" v={formatoFecha(animal.fechaNacimiento)} />
          <Dato k="Edad" v={edad(animal.fechaNacimiento)} />
          <Dato k="Color / señas" v={animal.color} />
          <Dato k="Peso actual" v={animal.peso != null ? formatoPeso(animal.peso) : ''} />
          <Dato k="Localización" v={animal.ubicacion ? `📍 ${animal.ubicacion}` : ''} />
          <Dato k="Proveniencia" v={PROVENIENCIAS[animal.proveniencia]} />
          {animal.proveniencia === 'comprado' && (
            <>
              <Dato k="Fecha de compra" v={formatoFecha(animal.fechaCompra)} />
              <Dato k="Precio de compra" v={moneda(animal.precioCompra)} />
              <Dato k="Vendedor / origen" v={animal.vendedor} />
            </>
          )}
        </dl>
        {animal.notas && <p className="notas">{animal.notas}</p>}
      </section>

      {/* Control y Seguimiento de Pesos del Animal */}
      <section className="tarjeta">
        <div className="tarjeta-head">
          <h2>Seguimiento de Peso ({susPesos.length})</h2>
          <Link to={`/pesaje`} className="btn btn-sec btn-sm">
            + Pesar
          </Link>
        </div>
        {susPesos.length === 0 ? (
          <p className="muted">No hay registros de pesaje para este animal.</p>
        ) : (
          <ul className="lista">
            {susPesos.map((p, idx) => {
              // Comparar con el pesaje anterior en el tiempo (idx + 1 en array descendente)
              let diff = null;
              if (idx < susPesos.length - 1) {
                const prev = susPesos[idx + 1];
                const d = (p.peso - prev.peso).toFixed(1);
                diff = Number(d) >= 0 ? `+${d} kg` : `${d} kg`;
              }
              return (
                <li key={p.id} className="fila">
                  <div className="fila-main">
                    <strong>{formatoFecha(p.fecha)}</strong>
                    <small>{p.nota || 'Pesaje registrado'}</small>
                  </div>
                  <div className="fila-acciones">
                    <strong style={{ fontSize: '1.05rem', color: 'var(--verde)' }}>
                      {formatoPeso(p.peso)}
                    </strong>
                    {diff && (
                      <span
                        className="badge"
                        style={{
                          background: diff.startsWith('+') ? '#dff0e1' : '#f3d9d9',
                          color: diff.startsWith('+') ? '#2f7d3a' : '#b03a2e',
                        }}
                      >
                        {diff}
                      </span>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="tarjeta">
        <h2>Sanidad</h2>
        <div className="grid-sanidad">
          {['desparasitacion', 'vitaminacion'].map((tipo) => {
            const u = ultimoTratamiento(tratamientos, id, tipo);
            const t = TIPOS_TRATAMIENTO[tipo];
            const vencido = u?.proximaFecha && u.proximaFecha < hoy();
            return (
              <div key={tipo} className={`mini-card${vencido ? ' mini-alerta' : ''}`}>
                <small>{t.icon} Última {t.label.toLowerCase()}</small>
                {u ? (
                  <>
                    <strong>{formatoFecha(u.fecha)}</strong>
                    <small>
                      {u.producto} · hace {diasEntre(u.fecha, hoy())} días
                    </small>
                    {u.proximaFecha && (
                      <small className={vencido ? 'error-txt' : ''}>
                        Próxima: {formatoFecha(u.proximaFecha)}
                        {vencido ? ' (vencida)' : ''}
                      </small>
                    )}
                  </>
                ) : (
                  <strong className="muted">Sin registro</strong>
                )}
                <Link to={`/sanidad/nuevo?animalId=${id}&tipo=${tipo}`} className="link small">
                  + Registrar
                </Link>
              </div>
            );
          })}
        </div>

        {susTratamientos.length > 0 && (
          <ul className="lista mt">
            {susTratamientos.map((t) => (
              <li key={t.id} className="fila">
                <Link to={`/sanidad/${t.id}/editar`} className="fila-main">
                  <strong>{t.producto}</strong>
                  <small>
                    {formatoFecha(t.fecha)}
                    {t.dosis && ` · ${t.dosis}`}
                    {t.via && ` · ${t.via}`}
                    {t.proximaFecha && ` · próxima ${formatoFecha(t.proximaFecha)}`}
                  </small>
                </Link>
                <BadgeTratamiento valor={t.tipo} />
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="tarjeta">
        <h2>Genealogía</h2>
        <div className="arbol">
          <div className="arbol-col">
            <Progenitor titulo="Padre" animal={padre} externo={animal.padreExterno} id={animal.padreId} />
            <Progenitor titulo="Madre" animal={madre} externo={animal.madreExterno} id={animal.madreId} />
          </div>
          <div className="arbol-col arbol-abuelos">
            <Progenitor titulo="Abuelo paterno" animal={porId.get(padre?.padreId)} externo={padre?.padreExterno} id={padre?.padreId} chico />
            <Progenitor titulo="Abuela paterna" animal={porId.get(padre?.madreId)} externo={padre?.madreExterno} id={padre?.madreId} chico />
            <Progenitor titulo="Abuelo materno" animal={porId.get(madre?.padreId)} externo={madre?.padreExterno} id={madre?.padreId} chico />
            <Progenitor titulo="Abuela materna" animal={porId.get(madre?.madreId)} externo={madre?.madreExterno} id={madre?.madreId} chico />
          </div>
        </div>
      </section>

      <section className="tarjeta">
        <div className="tarjeta-head">
          <h2>Crías ({crias.length})</h2>
          <Link
            to={`/animales/nuevo?${animal.sexo === 'hembra' ? 'madreId' : 'padreId'}=${id}`}
            className="btn btn-sec btn-sm"
          >
            + Registrar cría
          </Link>
        </div>
        {crias.length === 0 ? (
          <p className="muted">Sin crías registradas.</p>
        ) : (
          <ul className="lista">
            {crias.map((c) => (
              <li key={c.id} className="fila">
                <Link to={`/animales/${c.id}`} className="fila-main">
                  <strong>
                    {SEXOS[c.sexo]?.icon} {nombreAnimal(c)}
                  </strong>
                  <small>
                    {formatoFecha(c.fechaNacimiento)} · {edad(c.fechaNacimiento)}
                  </small>
                </Link>
                <BadgeEstatus valor={c.estatus} />
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="tarjeta">
        <h2>Historial de propósito</h2>
        {historial.length === 0 ? (
          <p className="muted">Sin cambios registrados.</p>
        ) : (
          <ol className="timeline">
            {historial.map((h) => (
              <li key={h.id}>
                <div className="timeline-punto" style={{ background: PROPOSITOS[h.proposito]?.color }} />
                <div className="timeline-cuerpo">
                  <div>
                    <BadgeProposito valor={h.proposito} /> <small className="muted">{formatoFecha(h.fecha)}</small>
                  </div>
                  {h.nota && <small>{h.nota}</small>}
                </div>
                <button className="btn-icono small" onClick={() => borrarHistorial(h)} aria-label="Borrar registro">
                  ✕
                </button>
              </li>
            ))}
          </ol>
        )}
      </section>

      <div className="zona-peligro">
        <button className="btn btn-peligro" onClick={eliminar}>
          Eliminar animal
        </button>
      </div>
    </div>
  );
}

function Dato({ k, v }) {
  return (
    <div className="dato">
      <dt>{k}</dt>
      <dd>{v || '—'}</dd>
    </div>
  );
}

function Progenitor({ titulo, animal, externo, id, chico }) {
  const contenido = animal ? (
    <>
      <strong>{nombreAnimal(animal)}</strong>
      <small>{[animal.raza, animal.estatus !== 'activo' && animal.estatus].filter(Boolean).join(' · ')}</small>
    </>
  ) : (
    <strong className="muted">{externo || (id ? 'Eliminado' : 'Desconocido')}</strong>
  );
  return (
    <div className={`progenitor${chico ? ' chico' : ''}`}>
      <small className="progenitor-titulo">{titulo}</small>
      {animal ? (
        <Link to={`/animales/${animal.id}`} className="progenitor-link">
          {contenido}
        </Link>
      ) : (
        <div>{contenido}</div>
      )}
    </div>
  );
}

function CambioProposito({ animal, onCerrar }) {
  const [proposito, setProposito] = useState(animal.proposito === 'leche' ? 'horro' : 'leche');
  const [fecha, setFecha] = useState(hoy());
  const [nota, setNota] = useState('');
  const [guardando, setGuardando] = useState(false);

  const guardar = async (e) => {
    e.preventDefault();
    setGuardando(true);
    try {
      const ref = doc(db, 'animales', animal.id);
      const batch = writeBatch(db);
      batch.update(ref, { proposito, actualizadoEn: serverTimestamp() });
      batch.set(doc(collection(ref, 'historial')), {
        proposito,
        fecha,
        nota: nota.trim(),
        creadoEn: serverTimestamp(),
      });
      await escribir(batch.commit());
      onCerrar();
    } catch (err) {
      alert('No se pudo guardar: ' + err.message);
      setGuardando(false);
    }
  };

  return (
    <div className="modal-fondo" onClick={onCerrar}>
      <form className="modal" onClick={(e) => e.stopPropagation()} onSubmit={guardar}>
        <h2>Cambiar propósito</h2>
        <p className="muted small">
          Actual: <strong>{PROPOSITOS[animal.proposito]?.label}</strong>
        </p>
        <div className="opciones-proposito">
          {Object.entries(PROPOSITOS).map(([k, p]) => (
            <button
              type="button"
              key={k}
              className={`opcion${proposito === k ? ' activo' : ''}`}
              style={proposito === k ? { background: p.bg, color: p.color, borderColor: p.color } : undefined}
              onClick={() => setProposito(k)}
            >
              {p.label}
            </button>
          ))}
        </div>
        <label className="campo">
          <span>Fecha del cambio</span>
          <input type="date" value={fecha} max={hoy()} onChange={(e) => setFecha(e.target.value)} required />
        </label>
        <label className="campo">
          <span>Nota (opcional)</span>
          <input value={nota} onChange={(e) => setNota(e.target.value)} maxLength={500} placeholder="Ej. Se secó, pasa a horro" />
        </label>
        <div className="acciones-form">
          <button type="button" className="btn btn-sec" onClick={onCerrar}>
            Cancelar
          </button>
          <button className="btn btn-pri" disabled={guardando || proposito === animal.proposito}>
            Guardar
          </button>
        </div>
      </form>
    </div>
  );
}
