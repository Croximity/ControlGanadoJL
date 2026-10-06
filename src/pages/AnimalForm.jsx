import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { collection, doc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { db } from '../firebase';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import { PROPOSITOS, ESTATUS, PROVENIENCIAS, RAZAS_SUGERIDAS, UBICACIONES_SUGERIDAS } from '../constants';
import { escribir, hoy, nombreAnimal, kgToLbs, lbsToKg } from '../utils';
import FotoUploader from '../components/FotoUploader';

const VACIO = {
  arete: '',
  apodo: '',
  foto: '',
  fotos: [],
  sexo: 'hembra',
  raza: '',
  fechaNacimiento: '',
  proveniencia: 'criollo',
  fechaCompra: '',
  precioCompra: '',
  vendedor: '',
  ubicacion: '',
  proposito: 'cria',
  estatus: 'activo',
  color: '',
  peso: '',
  numeroPartos: '',
  padreId: '',
  madreId: '',
  padreExterno: '',
  madreExterno: '',
  notas: '',
};

function aFormulario(a) {
  const f = { ...VACIO };
  for (const k of Object.keys(VACIO)) {
    if (a[k] !== undefined && a[k] !== null) {
      if (k === 'fotos') {
        if (Array.isArray(a.fotos)) f.fotos = a.fotos;
        else if (typeof a.fotos === 'string' && a.fotos) {
          try { f.fotos = JSON.parse(a.fotos); } catch { f.fotos = [a.fotos]; }
        } else if (a.foto) {
          f.fotos = [a.foto];
        } else {
          f.fotos = [];
        }
      } else {
        f[k] = typeof a[k] === 'number' ? String(a[k]) : a[k];
      }
    }
  }
  if ((!f.fotos || f.fotos.length === 0) && f.foto) {
    f.fotos = [f.foto];
  }
  return f;
}

function aNumero(v) {
  if (v === '' || v === null || v === undefined) return null;
  const n = Number(String(v).replace(',', '.'));
  return Number.isFinite(n) && n >= 0 ? n : null;
}

export default function AnimalForm() {
  const { id } = useParams();
  const { cargando } = useData();
  if (cargando) return <p className="muted">Cargando…</p>;
  return <FormularioAnimal key={id || 'nuevo'} />;
}

function FormularioAnimal() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { usuario } = useAuth();
  const { animales, porId, razas, ubicaciones } = useData();
  const existente = id ? porId.get(id) : null;

  const [form, setForm] = useState(() => {
    if (existente) return aFormulario(existente);
    const madre = params.get('madreId') ? porId.get(params.get('madreId')) : null;
    const padre = params.get('padreId') ? porId.get(params.get('padreId')) : null;
    if (madre || padre) {
      return {
        ...VACIO,
        madreId: madre?.id || '',
        padreId: padre?.id || '',
        fechaNacimiento: hoy(),
        raza: madre?.raza || padre?.raza || '',
        ubicacion: madre?.ubicacion || '',
      };
    }
    return VACIO;
  });
  const [unidadPeso, setUnidadPeso] = useState('kg');
  const [errores, setErrores] = useState({});
  const [guardando, setGuardando] = useState(false);
  const [mensaje, setMensaje] = useState('');

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  // Alternar unidad entre kg y lbs convirtiendo el valor actual mostrado
  const cambiarUnidadPeso = (nuevaUnidad) => {
    if (nuevaUnidad === unidadPeso) return;
    setUnidadPeso(nuevaUnidad);
    if (!form.peso) return;
    const n = Number(String(form.peso).replace(',', '.'));
    if (!Number.isFinite(n) || n <= 0) return;
    if (nuevaUnidad === 'lbs') {
      // De kg a lbs
      setForm((f) => ({ ...f, peso: String(kgToLbs(n)) }));
    } else {
      // De lbs a kg
      setForm((f) => ({ ...f, peso: String(lbsToKg(n) ?? '') }));
    }
  };

  const candidatos = useMemo(() => {
    const otros = animales.filter((a) => a.id !== id);
    return {
      machos: otros.filter((a) => a.sexo === 'macho'),
      hembras: otros.filter((a) => a.sexo === 'hembra'),
    };
  }, [animales, id]);

  const sugerenciasRaza = useMemo(
    () => [...new Set([...RAZAS_SUGERIDAS, ...razas])].filter(Boolean).sort(),
    [razas]
  );

  const sugerenciasUbicacion = useMemo(
    () => [...new Set([...UBICACIONES_SUGERIDAS, ...ubicaciones])].filter(Boolean).sort(),
    [ubicaciones]
  );

  if (id && !existente) {
    return (
      <div className="pagina">
        <p>No se encontró el animal.</p>
        <Link to="/animales" className="btn btn-sec">Volver</Link>
      </div>
    );
  }

  const validar = () => {
    const e = {};
    const arete = form.arete.trim();
    if (!arete) e.arete = 'El arete / número es obligatorio.';
    else if (animales.some((a) => a.id !== id && String(a.arete).toLowerCase() === arete.toLowerCase()))
      e.arete = 'Ya existe un animal con ese arete.';
    if (form.fechaNacimiento && form.fechaNacimiento > hoy()) e.fechaNacimiento = 'La fecha no puede ser futura.';
    if (form.peso && aNumero(form.peso) === null) e.peso = 'Peso inválido.';
    if (form.numeroPartos && (aNumero(form.numeroPartos) === null || !Number.isInteger(Number(form.numeroPartos))))
      e.numeroPartos = 'Ingresa un número de partos válido (entero >= 0).';
    if (form.precioCompra && aNumero(form.precioCompra) === null) e.precioCompra = 'Precio inválido.';
    if (form.padreId && form.padreId === form.madreId) e.padreId = 'Padre y madre no pueden ser el mismo.';
    setErrores(e);
    return Object.keys(e).length === 0;
  };

  const onSubmit = async (ev) => {
    ev.preventDefault();
    if (!validar()) return;
    setGuardando(true);
    setMensaje('');

    const comprado = form.proveniencia === 'comprado';
    const esHembra = form.sexo === 'hembra';
    const datos = {
      arete: form.arete.trim(),
      apodo: form.apodo.trim(),
      sexo: form.sexo,
      raza: form.raza.trim(),
      fechaNacimiento: form.fechaNacimiento,
      proveniencia: form.proveniencia,
      fechaCompra: comprado ? form.fechaCompra : '',
      precioCompra: comprado ? aNumero(form.precioCompra) : null,
      vendedor: comprado ? form.vendedor.trim() : '',
      ubicacion: form.ubicacion.trim(),
      proposito: form.proposito,
      estatus: form.estatus,
      color: form.color.trim(),
      peso: unidadPeso === 'lbs' ? lbsToKg(form.peso) : aNumero(form.peso),
      numeroPartos: esHembra ? aNumero(form.numeroPartos) : null,
      padreId: form.padreId || null,
      madreId: form.madreId || null,
      padreExterno: form.padreId ? '' : form.padreExterno.trim(),
      madreExterno: form.madreId ? '' : form.madreExterno.trim(),
      notas: form.notas.trim(),
      foto: form.fotos && form.fotos.length > 0 ? form.fotos[0] : (form.foto || ''),
      fotos: form.fotos && form.fotos.length > 0 ? JSON.stringify(form.fotos) : '',
      actualizadoEn: serverTimestamp(),
    };

    try {
      const batch = writeBatch(db);
      let ref;
      if (existente) {
        ref = doc(db, 'animales', id);
        batch.update(ref, datos);
        if (existente.proposito !== datos.proposito) {
          batch.set(doc(collection(ref, 'historial')), {
            proposito: datos.proposito,
            fecha: hoy(),
            nota: `Cambio desde ${PROPOSITOS[existente.proposito]?.label || existente.proposito} (edición)`,
            creadoEn: serverTimestamp(),
          });
        }
      } else {
        ref = doc(collection(db, 'animales'));
        batch.set(ref, {
          ...datos,
          usuarioId: usuario.uid,
          creadoEn: serverTimestamp(),
        });
        batch.set(doc(collection(ref, 'historial')), {
          proposito: datos.proposito,
          fecha: comprado && form.fechaCompra ? form.fechaCompra : form.fechaNacimiento || hoy(),
          nota: 'Registro inicial',
          creadoEn: serverTimestamp(),
        });
      }
      await escribir(batch.commit());
      navigate(`/animales/${ref.id}`, { replace: true });
    } catch (err) {
      console.error(err);
      setMensaje('No se pudo guardar: ' + err.message);
      setGuardando(false);
    }
  };

  return (
    <div className="pagina">
      <div className="pagina-head">
        <h1>{existente ? `Editar ${nombreAnimal(existente)}` : 'Nuevo animal'}</h1>
      </div>

      <form className="formulario" onSubmit={onSubmit} noValidate>
        <section className="tarjeta">
          <h2>Identificación y Fotografías</h2>
          <FotoUploader
            fotos={form.fotos}
            onChange={(nuevasFotos) =>
              setForm((f) => ({
                ...f,
                fotos: nuevasFotos,
                foto: nuevasFotos.length > 0 ? nuevasFotos[0] : '',
              }))
            }
            disabled={guardando}
          />
          <div className="form-grid mt">
            <Campo label="Arete / número *" error={errores.arete}>
              <input value={form.arete} onChange={set('arete')} required maxLength={50} autoFocus={!existente} />
            </Campo>
            <Campo label="Apodo">
              <input value={form.apodo} onChange={set('apodo')} maxLength={80} placeholder="Ej. La Pinta" />
            </Campo>
            <Campo label="Sexo *">
              <div className="segmentado">
                {[
                  ['hembra', '♀ Hembra'],
                  ['macho', '♂ Macho'],
                ].map(([v, l]) => (
                  <button
                    type="button"
                    key={v}
                    className={form.sexo === v ? 'activo' : ''}
                    onClick={() => setForm((f) => ({ ...f, sexo: v }))}
                  >
                    {l}
                  </button>
                ))}
              </div>
            </Campo>
            {form.sexo === 'hembra' && (
              <Campo label="Número de partos" error={errores.numeroPartos}>
                <div style={{ display: 'flex', gap: '0.4rem', alignItems: 'center' }}>
                  <input
                    type="number"
                    inputMode="numeric"
                    min="0"
                    step="1"
                    placeholder="Ej. 0, 1, 2, 3..."
                    value={form.numeroPartos}
                    onChange={set('numeroPartos')}
                    style={{ flex: 1 }}
                  />
                  {form.numeroPartos === '' && (
                    <button
                      type="button"
                      className="btn btn-sec btn-sm"
                      onClick={() => setForm((f) => ({ ...f, numeroPartos: '0' }))}
                      title="Primeriza / Sin partos"
                      style={{ whiteSpace: 'nowrap' }}
                    >
                      Primeriza (0)
                    </button>
                  )}
                </div>
              </Campo>
            )}
            <Campo label="Raza">
              <input value={form.raza} onChange={set('raza')} list="lista-razas" maxLength={80} />
              <datalist id="lista-razas">
                {sugerenciasRaza.map((r) => (
                  <option key={r} value={r} />
                ))}
              </datalist>
            </Campo>
            <Campo label="Fecha de nacimiento" error={errores.fechaNacimiento}>
              <input type="date" value={form.fechaNacimiento} onChange={set('fechaNacimiento')} max={hoy()} />
            </Campo>
            <Campo label="Color / señas particulares">
              <input value={form.color} onChange={set('color')} maxLength={120} placeholder="Ej. Pinta negra, mancha en frente" />
            </Campo>
            <Campo label="Peso" error={errores.peso}>
              <div style={{ display: 'flex', gap: '0.4rem', alignItems: 'center' }}>
                <input
                  type="number"
                  inputMode="decimal"
                  min="0"
                  step="0.1"
                  placeholder={unidadPeso === 'kg' ? 'Ej. 385.5' : 'Ej. 850'}
                  value={form.peso}
                  onChange={set('peso')}
                  style={{ flex: 1 }}
                />
                <div className="segmentado" style={{ flexShrink: 0, minWidth: '120px' }}>
                  <button
                    type="button"
                    className={unidadPeso === 'kg' ? 'activo' : ''}
                    onClick={() => cambiarUnidadPeso('kg')}
                    title="Kilogramos"
                  >
                    kg
                  </button>
                  <button
                    type="button"
                    className={unidadPeso === 'lbs' ? 'activo' : ''}
                    onClick={() => cambiarUnidadPeso('lbs')}
                    title="Libras"
                  >
                    lbs
                  </button>
                </div>
              </div>
              {form.peso && Number(form.peso) > 0 && (
                <small className="muted" style={{ display: 'block', marginTop: '2px' }}>
                  ≈ {unidadPeso === 'kg' ? `${kgToLbs(form.peso)} lbs` : `${lbsToKg(form.peso)} kg`}
                </small>
              )}
            </Campo>
          </div>
        </section>

        <section className="tarjeta">
          <h2>Estado y ubicación</h2>
          <div className="form-grid">
            <Campo label="Propósito actual *">
              <select value={form.proposito} onChange={set('proposito')}>
                {Object.entries(PROPOSITOS).map(([k, v]) => (
                  <option key={k} value={k}>{v.label}</option>
                ))}
              </select>
            </Campo>
            <Campo label="Estatus *">
              <select value={form.estatus} onChange={set('estatus')}>
                {Object.entries(ESTATUS).map(([k, v]) => (
                  <option key={k} value={k}>{v.label}</option>
                ))}
              </select>
            </Campo>
            <Campo label="Localización (potrero / rancho)">
              <input value={form.ubicacion} onChange={set('ubicacion')} list="lista-ubicaciones" maxLength={120} placeholder="Selecciona o escribe una nueva..." />
              <datalist id="lista-ubicaciones">
                {sugerenciasUbicacion.map((u) => (
                  <option key={u} value={u} />
                ))}
              </datalist>
            </Campo>
          </div>
        </section>

        <section className="tarjeta">
          <h2>Proveniencia</h2>
          <div className="segmentado segmentado-ancho">
            {Object.entries(PROVENIENCIAS).map(([v, l]) => (
              <button
                type="button"
                key={v}
                className={form.proveniencia === v ? 'activo' : ''}
                onClick={() => setForm((f) => ({ ...f, proveniencia: v }))}
              >
                {l}
              </button>
            ))}
          </div>
          {form.proveniencia === 'comprado' && (
            <div className="form-grid mt">
              <Campo label="Fecha de compra">
                <input type="date" value={form.fechaCompra} onChange={set('fechaCompra')} max={hoy()} />
              </Campo>
              <Campo label="Precio de compra (Lempiras - L)" error={errores.precioCompra}>
                <input type="number" inputMode="decimal" min="0" step="0.01" value={form.precioCompra} onChange={set('precioCompra')} placeholder="Ej. 15000" />
              </Campo>
              <Campo label="Vendedor / lugar de origen">
                <input value={form.vendedor} onChange={set('vendedor')} maxLength={120} />
              </Campo>
            </div>
          )}
        </section>

        <section className="tarjeta">
          <h2>Genealogía</h2>
          <p className="muted small">
            Elige al padre o la madre si están registrados. Si no, escribe su nombre o referencia (ej. "Toro del vecino", "Inseminación Angus").
          </p>
          <div className="form-grid">
            <Campo label="Padre" error={errores.padreId}>
              <select value={form.padreId} onChange={set('padreId')}>
                <option value="">— No registrado en el hato —</option>
                {candidatos.machos.map((a) => (
                  <option key={a.id} value={a.id}>
                    {nombreAnimal(a)}{a.estatus !== 'activo' ? ` [${ESTATUS[a.estatus]?.label}]` : ''}
                  </option>
                ))}
              </select>
              {!form.padreId && (
                <input
                  className="mt-xs"
                  value={form.padreExterno}
                  onChange={set('padreExterno')}
                  maxLength={120}
                  placeholder="Padre externo / desconocido"
                />
              )}
            </Campo>
            <Campo label="Madre">
              <select value={form.madreId} onChange={set('madreId')}>
                <option value="">— No registrada en el hato —</option>
                {candidatos.hembras.map((a) => (
                  <option key={a.id} value={a.id}>
                    {nombreAnimal(a)}{a.estatus !== 'activo' ? ` [${ESTATUS[a.estatus]?.label}]` : ''}
                  </option>
                ))}
              </select>
              {!form.madreId && (
                <input
                  className="mt-xs"
                  value={form.madreExterno}
                  onChange={set('madreExterno')}
                  maxLength={120}
                  placeholder="Madre externa / desconocida"
                />
              )}
            </Campo>
          </div>
        </section>

        <section className="tarjeta">
          <h2>Notas</h2>
          <textarea value={form.notas} onChange={set('notas')} rows={4} maxLength={2000} placeholder="Observaciones generales…" />
        </section>

        {mensaje && <div className="aviso aviso-error">{mensaje}</div>}

        <div className="acciones-form">
          <button type="button" className="btn btn-sec" onClick={() => navigate(-1)}>
            Cancelar
          </button>
          <button className="btn btn-pri" disabled={guardando}>
            {guardando ? 'Guardando…' : 'Guardar'}
          </button>
        </div>
      </form>
    </div>
  );
}

function Campo({ label, error, children }) {
  return (
    <label className={`campo${error ? ' campo-error' : ''}`}>
      <span>{label}</span>
      {children}
      {error && <small className="error-txt">{error}</small>}
    </label>
  );
}
