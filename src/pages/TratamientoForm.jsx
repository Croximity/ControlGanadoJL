import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { collection, deleteDoc, doc, serverTimestamp, updateDoc, writeBatch } from 'firebase/firestore';
import { db } from '../firebase';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import { PROPOSITOS, TIPOS_TRATAMIENTO, VIAS, PRODUCTOS_SUGERIDOS_POR_TIPO } from '../constants';
import { escribir, hoy, nombreAnimal, sumarDias } from '../utils';

export default function TratamientoForm() {
  const { tratId } = useParams();
  const { cargando } = useData();
  if (cargando) return <p className="muted">Cargando…</p>;
  return <Formulario key={tratId || 'nuevo'} />;
}

function Formulario() {
  const { tratId } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { usuario } = useAuth();
  const { animales, porId, tratamientos, ubicaciones, productos, aplicadores } = useData();
  const existente = tratId ? tratamientos.find((t) => t.id === tratId) : null;

  // En creación permitimos seleccionar múltiples tratamientos a la vez (ej. desparasitar + vitaminar de un solo)
  const [tiposSeleccionados, setTiposSeleccionados] = useState(() => {
    if (existente) return [existente.tipo];
    const tParam = params.get('tipo');
    return tParam ? [tParam] : ['desparasitacion'];
  });

  // Datos específicos por cada tipo
  const [datosPorTipo, setDatosPorTipo] = useState(() => {
    const obj = {};
    for (const key of Object.keys(TIPOS_TRATAMIENTO)) {
      if (existente && existente.tipo === key) {
        obj[key] = {
          producto: existente.producto || '',
          dosis: existente.dosis || '',
          via: existente.via || '',
          proximaFecha: existente.proximaFecha || '',
        };
      } else {
        const sugeridos = PRODUCTOS_SUGERIDOS_POR_TIPO[key] || [];
        obj[key] = {
          producto: sugeridos.length > 0 ? sugeridos[0] : '',
          dosis: '',
          via: '',
          proximaFecha: '',
        };
      }
    }
    return obj;
  });

  const [datosGenerales, setDatosGenerales] = useState(() => ({
    fecha: existente?.fecha || hoy(),
    aplicadoPor: existente?.aplicadoPor || '',
    notas: existente?.notas || '',
  }));

  const [seleccion, setSeleccion] = useState(() => {
    if (existente) return new Set([existente.animalId]);
    if (params.get('animalId')) return new Set([params.get('animalId')]);
    const sin = params.get('sin');
    if (sin) {
      const con = new Set(tratamientos.filter((t) => t.tipo === sin).map((t) => t.animalId));
      return new Set(animales.filter((a) => a.estatus === 'activo' && !con.has(a.id)).map((a) => a.id));
    }
    return new Set();
  });

  const [filtro, setFiltro] = useState({ q: '', ubicacion: '', proposito: '' });
  const [guardando, setGuardando] = useState(false);
  const [mensaje, setMensaje] = useState('');

  const visibles = useMemo(() => {
    const q = filtro.q.trim().toLowerCase();
    return animales.filter((a) => {
      if (a.estatus !== 'activo' && !seleccion.has(a.id)) return false;
      if (filtro.ubicacion && a.ubicacion !== filtro.ubicacion) return false;
      if (filtro.proposito && a.proposito !== filtro.proposito) return false;
      if (q && !`${a.arete} ${a.apodo}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [animales, filtro, seleccion]);

  // Lista de aplicadores aprendida de los registros previos (sin datos predeterminados fijos)
  const sugerenciasAplicador = useMemo(
    () => [...new Set(aplicadores || [])].filter(Boolean).sort(),
    [aplicadores]
  );

  // Lista de productos por tipo que une los sugeridos predeterminados y los que el usuario ha guardado
  const obtenerSugerenciasProducto = (tipoKey) => {
    const predeterminados = PRODUCTOS_SUGERIDOS_POR_TIPO[tipoKey] || [];
    // Productos guardados en base de datos para este tipo
    const guardados = tratamientos
      .filter((t) => t.tipo === tipoKey && t.producto)
      .map((t) => t.producto);
    return [...new Set([...predeterminados, ...guardados, ...productos])].filter(Boolean).sort();
  };

  if (tratId && !existente) {
    return (
      <div className="pagina">
        <p>No se encontró el registro.</p>
        <Link to="/sanidad" className="btn btn-sec">Volver</Link>
      </div>
    );
  }

  const toggleTipo = (tipoKey) => {
    if (existente) return; // En edición sólo se modifica ese registro
    setTiposSeleccionados((prev) => {
      if (prev.includes(tipoKey)) {
        if (prev.length === 1) return prev; // Mantener al menos uno seleccionado
        return prev.filter((t) => t !== tipoKey);
      } else {
        return [...prev, tipoKey];
      }
    });
  };

  const updateDatoTipo = (tipoKey, field, val) => {
    setDatosPorTipo((prev) => ({
      ...prev,
      [tipoKey]: {
        ...prev[tipoKey],
        [field]: val,
      },
    }));
  };

  const toggleAnimal = (id) =>
    setSeleccion((s) => {
      const n = new Set(s);
      n.has(id) ? n.delete(id) : n.add(id);
      return n;
    });

  const todosVisibles = visibles.length > 0 && visibles.every((a) => seleccion.has(a.id));
  const toggleVisibles = () =>
    setSeleccion((s) => {
      const n = new Set(s);
      if (todosVisibles) visibles.forEach((a) => n.delete(a.id));
      else visibles.forEach((a) => n.add(a.id));
      return n;
    });

  const onSubmit = async (e) => {
    e.preventDefault();
    setMensaje('');

    if (!datosGenerales.fecha) return setMensaje('Indica la fecha de aplicación.');
    if (!existente && seleccion.size === 0) return setMensaje('Selecciona al menos un animal.');
    if (tiposSeleccionados.length === 0) return setMensaje('Selecciona al menos un tipo de tratamiento.');

    for (const tKey of tiposSeleccionados) {
      const d = datosPorTipo[tKey];
      if (!d.producto.trim()) {
        return setMensaje(`Indica el producto para: ${TIPOS_TRATAMIENTO[tKey]?.label}`);
      }
      if (d.proximaFecha && d.proximaFecha <= datosGenerales.fecha) {
        return setMensaje(`La próxima aplicación para ${TIPOS_TRATAMIENTO[tKey]?.label} debe ser posterior a la fecha.`);
      }
    }

    setGuardando(true);
    try {
      if (existente) {
        const tKey = existente.tipo;
        const d = datosPorTipo[tKey];
        await escribir(
          updateDoc(doc(db, 'tratamientos', existente.id), {
            tipo: tKey,
            producto: d.producto.trim(),
            dosis: d.dosis.trim(),
            via: d.via,
            fecha: datosGenerales.fecha,
            proximaFecha: d.proximaFecha,
            aplicadoPor: datosGenerales.aplicadoPor.trim(),
            notas: datosGenerales.notas.trim(),
          })
        );
      } else {
        const ids = [...seleccion];
        const loteId = ids.length > 1 || tiposSeleccionados.length > 1 ? doc(collection(db, 'tratamientos')).id : null;

        // Construir todos los registros (animales x tipos seleccionados)
        const registros = [];
        for (const animalId of ids) {
          for (const tKey of tiposSeleccionados) {
            const d = datosPorTipo[tKey];
            registros.push({
              usuarioId: usuario.uid,
              animalId,
              loteId,
              tipo: tKey,
              producto: d.producto.trim(),
              dosis: d.dosis.trim(),
              via: d.via,
              fecha: datosGenerales.fecha,
              proximaFecha: d.proximaFecha,
              aplicadoPor: datosGenerales.aplicadoPor.trim(),
              notas: datosGenerales.notas.trim(),
              creadoEn: serverTimestamp(),
            });
          }
        }

        // Lotes de 450 para Firestore
        for (let i = 0; i < registros.length; i += 450) {
          const batch = writeBatch(db);
          for (const reg of registros.slice(i, i + 450)) {
            batch.set(doc(collection(db, 'tratamientos')), reg);
          }
          await escribir(batch.commit());
        }
      }

      if (!existente && seleccion.size === 1) {
        navigate(`/animales/${[...seleccion][0]}`, { replace: true });
      } else {
        navigate('/sanidad', { replace: true });
      }
    } catch (err) {
      console.error(err);
      setMensaje('No se pudo guardar: ' + err.message);
      setGuardando(false);
    }
  };

  const eliminar = async () => {
    if (!window.confirm('¿Eliminar este registro sanitario?')) return;
    await escribir(deleteDoc(doc(db, 'tratamientos', existente.id)));
    navigate('/sanidad', { replace: true });
  };

  const animalUnico = existente ? porId.get(existente.animalId) : null;

  return (
    <div className="pagina">
      <h1>{existente ? 'Editar aplicación' : 'Registrar aplicación sanitaria'}</h1>

      <form className="formulario" onSubmit={onSubmit} noValidate>
        {/* Sección 1: Selección de Tipos de Tratamiento */}
        <section className="tarjeta">
          <h2>
            {existente
              ? 'Tratamiento'
              : 'Selecciona tratamientos a aplicar simultáneamente'}
          </h2>
          {!existente && (
            <p className="muted small">
              Puedes marcar varias opciones a la vez (ejemplo: <strong>Desparasitación + Vitaminación</strong>) para registrarlas de un solo paso.
            </p>
          )}

          <div className="opciones-proposito">
            {Object.entries(TIPOS_TRATAMIENTO).map(([k, t]) => {
              const seleccionado = tiposSeleccionados.includes(k);
              return (
                <button
                  type="button"
                  key={k}
                  className={`opcion${seleccionado ? ' activo' : ''}`}
                  style={
                    seleccionado
                      ? { background: t.bg, color: t.color, borderColor: t.color }
                      : undefined
                  }
                  onClick={() => toggleTipo(k)}
                  disabled={existente && existente.tipo !== k}
                >
                  <span style={{ fontSize: '1.2rem', marginRight: '6px' }}>{t.icon}</span>
                  {t.label}
                  {seleccionado && !existente && (
                    <span style={{ marginLeft: '4px', fontSize: '0.8rem' }}>✓</span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="form-grid mt">
            <label className="campo">
              <span>Fecha de aplicación *</span>
              <input
                type="date"
                value={datosGenerales.fecha}
                onChange={(e) => setDatosGenerales((g) => ({ ...g, fecha: e.target.value }))}
                max={hoy()}
                required
              />
            </label>
            <label className="campo">
              <span>Aplicado por (empleado / veterinario)</span>
              <input
                value={datosGenerales.aplicadoPor}
                onChange={(e) => setDatosGenerales((g) => ({ ...g, aplicadoPor: e.target.value }))}
                list="lista-aplicadores"
                maxLength={80}
                placeholder="Selecciona o escribe el nombre..."
              />
              <datalist id="lista-aplicadores">
                {sugerenciasAplicador.map((ap) => (
                  <option key={ap} value={ap} />
                ))}
              </datalist>
            </label>
          </div>
        </section>

        {/* Sección 2: Detalle de productos por cada tipo seleccionado */}
        {tiposSeleccionados.map((tKey) => {
          const tInfo = TIPOS_TRATAMIENTO[tKey];
          const d = datosPorTipo[tKey];
          return (
            <section
              key={tKey}
              className="tarjeta"
              style={{ borderLeft: `6px solid ${tInfo.color}` }}
            >
              <h2>
                {tInfo.icon} Datos de: {tInfo.label}
              </h2>
              <div className="form-grid">
                <label className="campo">
                  <span>Producto *</span>
                  <input
                    value={d.producto}
                    onChange={(e) => updateDatoTipo(tKey, 'producto', e.target.value)}
                    list={`lista-productos-${tKey}`}
                    maxLength={120}
                    placeholder={`Selecciona o escribe el producto...`}
                    required
                  />
                  <datalist id={`lista-productos-${tKey}`}>
                    {obtenerSugerenciasProducto(tKey).map((p) => (
                      <option key={p} value={p} />
                    ))}
                  </datalist>
                </label>
                <label className="campo">
                  <span>Dosis</span>
                  <input
                    value={d.dosis}
                    onChange={(e) => updateDatoTipo(tKey, 'dosis', e.target.value)}
                    maxLength={80}
                    placeholder="Ej. 5 ml, 10 ml..."
                  />
                </label>
                <label className="campo">
                  <span>Vía</span>
                  <select
                    value={d.via}
                    onChange={(e) => updateDatoTipo(tKey, 'via', e.target.value)}
                  >
                    <option value="">— Vía de administración —</option>
                    {VIAS.map((v) => (
                      <option key={v} value={v}>{v}</option>
                    ))}
                  </select>
                </label>
                <label className="campo">
                  <span>Próxima aplicación (recordatorio)</span>
                  <input
                    type="date"
                    value={d.proximaFecha}
                    onChange={(e) => updateDatoTipo(tKey, 'proximaFecha', e.target.value)}
                    min={datosGenerales.fecha}
                  />
                  <div className="atajos">
                    {[30, 60, 90, 120, 180].map((dias) => (
                      <button
                        type="button"
                        key={dias}
                        className="chip chip-neutro"
                        onClick={() =>
                          updateDatoTipo(
                            tKey,
                            'proximaFecha',
                            sumarDias(datosGenerales.fecha || hoy(), dias)
                          )
                        }
                      >
                        +{dias} d
                      </button>
                    ))}
                    {d.proximaFecha && (
                      <button
                        type="button"
                        className="chip chip-neutro"
                        onClick={() => updateDatoTipo(tKey, 'proximaFecha', '')}
                      >
                        Sin fecha
                      </button>
                    )}
                  </div>
                </label>
              </div>
            </section>
          );
        })}

        <section className="tarjeta">
          <h2>Notas generales</h2>
          <textarea
            value={datosGenerales.notas}
            onChange={(e) => setDatosGenerales((g) => ({ ...g, notas: e.target.value }))}
            rows={2}
            maxLength={1000}
            placeholder="Observaciones de la aplicación…"
          />
        </section>

        {/* Sección 3: Animales a los que se aplica */}
        <section className="tarjeta">
          {existente ? (
            <>
              <h2>Animal</h2>
              {animalUnico ? (
                <Link to={`/animales/${animalUnico.id}`} className="link">
                  {nombreAnimal(animalUnico)}
                </Link>
              ) : (
                <p className="muted">Animal no encontrado o eliminado</p>
              )}
            </>
          ) : (
            <>
              <div className="tarjeta-head">
                <h2>Animales ({seleccion.size} seleccionados)</h2>
                {seleccion.size > 0 && (
                  <button
                    type="button"
                    className="link"
                    onClick={() => setSeleccion(new Set())}
                  >
                    Quitar todos
                  </button>
                )}
              </div>
              <div className="filtros-grid">
                <input
                  type="search"
                  placeholder="Buscar arete o apodo"
                  value={filtro.q}
                  onChange={(e) => setFiltro((f) => ({ ...f, q: e.target.value }))}
                />
                <select
                  value={filtro.ubicacion}
                  onChange={(e) => setFiltro((f) => ({ ...f, ubicacion: e.target.value }))}
                >
                  <option value="">Todas las ubicaciones</option>
                  {ubicaciones.map((u) => (
                    <option key={u} value={u}>{u}</option>
                  ))}
                </select>
                <select
                  value={filtro.proposito}
                  onChange={(e) => setFiltro((f) => ({ ...f, proposito: e.target.value }))}
                >
                  <option value="">Todo propósito</option>
                  {Object.entries(PROPOSITOS).map(([k, v]) => (
                    <option key={k} value={k}>{v.label}</option>
                  ))}
                </select>
              </div>
              <label className="check-todos">
                <input
                  type="checkbox"
                  checked={todosVisibles}
                  onChange={toggleVisibles}
                />
                Seleccionar los {visibles.length} mostrados
              </label>
              <ul className="lista-check">
                {visibles.map((a) => (
                  <li key={a.id}>
                    <label className={seleccion.has(a.id) ? 'marcado' : ''}>
                      <input
                        type="checkbox"
                        checked={seleccion.has(a.id)}
                        onChange={() => toggleAnimal(a.id)}
                      />
                      <span>
                        <strong>#{a.arete}</strong> {a.apodo}
                        <small className="muted">
                          {' '}
                          {a.ubicacion && `· ${a.ubicacion}`}
                        </small>
                      </span>
                    </label>
                  </li>
                ))}
                {visibles.length === 0 && (
                  <li className="muted small">Sin animales activos con ese filtro.</li>
                )}
              </ul>
            </>
          )}
        </section>

        {mensaje && <div className="aviso aviso-error">{mensaje}</div>}

        <div className="acciones-form">
          {existente && (
            <button type="button" className="btn btn-peligro" onClick={eliminar}>
              Eliminar
            </button>
          )}
          <button type="button" className="btn btn-sec" onClick={() => navigate(-1)}>
            Cancelar
          </button>
          <button className="btn btn-pri" disabled={guardando}>
            {guardando
              ? 'Guardando…'
              : existente
              ? 'Guardar cambios'
              : `Guardar (${seleccion.size} cabezas × ${tiposSeleccionados.length} tratamientos)`}
          </button>
        </div>
      </form>
    </div>
  );
}
