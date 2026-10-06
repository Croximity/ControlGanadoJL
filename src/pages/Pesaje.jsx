import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { collection, doc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { db } from '../firebase';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import { escribir, formatoFecha, hoy, nombreAnimal, kgToLbs, lbsToKg, formatoPeso } from '../utils';

export default function Pesaje() {
  const { usuario } = useAuth();
  const { animales, porId, pesos, pesosPorAnimal, cargando } = useData();
  const [modalAbierto, setModalAbierto] = useState(false);
  const [animalSeleccionado, setAnimalSeleccionado] = useState('');
  const [fechaPesaje, setFechaPesaje] = useState(hoy());
  const [pesoValor, setPesoValor] = useState('');
  const [unidadModal, setUnidadModal] = useState('kg'); // Unidad en la que el usuario escribe
  const [unidadVisualizacion, setUnidadVisualizacion] = useState('kg'); // Preferencia para tablas y resúmenes
  const [notaPesaje, setNotaPesaje] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [mensaje, setMensaje] = useState('');
  const [q, setQ] = useState('');

  // Estadísticas generales de pesaje
  const stats = useMemo(() => {
    const activos = animales.filter((a) => a.estatus === 'activo');
    const conPeso = activos.filter((a) => a.peso != null && a.peso > 0);
    const sumaPesos = conPeso.reduce((acc, a) => acc + Number(a.peso), 0);
    const promedio = conPeso.length ? (sumaPesos / conPeso.length).toFixed(1) : 0;

    return {
      totalActivos: activos.length,
      pesados: conPeso.length,
      promedio,
    };
  }, [animales]);

  // Lista de pesajes recientes ordenados del más nuevo al más antiguo
  const historialPesos = useMemo(() => {
    const texto = q.trim().toLowerCase();
    return [...pesos]
      .filter((p) => {
        if (!texto) return true;
        const a = porId.get(p.animalId);
        const s = `${a?.arete || ''} ${a?.apodo || ''} ${p.peso || ''} ${p.nota || ''}`.toLowerCase();
        return s.includes(texto);
      })
      .sort((a, b) => b.fecha.localeCompare(a.fecha) || (b.creadoEn?.seconds || 0) - (a.creadoEn?.seconds || 0));
  }, [pesos, porId, q]);

  const cambiarUnidadModal = (nueva) => {
    if (nueva === unidadModal) return;
    setUnidadModal(nueva);
    if (!pesoValor) return;
    const n = Number(String(pesoValor).replace(',', '.'));
    if (!Number.isFinite(n) || n <= 0) return;
    if (nueva === 'lbs') {
      setPesoValor(String(kgToLbs(n)));
    } else {
      setPesoValor(String(lbsToKg(n) ?? ''));
    }
  };

  const registrarPeso = async (e) => {
    e.preventDefault();
    setMensaje('');
    if (!animalSeleccionado) return setMensaje('Selecciona un animal.');
    const inputVal = Number(String(pesoValor).replace(',', '.'));
    if (!inputVal || inputVal <= 0) return setMensaje('Ingresa un peso válido.');

    // Normalizar a kg para almacenamiento homogéneo
    const valKg = unidadModal === 'lbs' ? lbsToKg(inputVal) : inputVal;
    if (!valKg || valKg <= 0 || valKg > 5000) {
      return setMensaje('El peso resultante en kg debe estar entre 1 y 5000 kg.');
    }
    if (!fechaPesaje) return setMensaje('Ingresa una fecha.');

    setGuardando(true);
    try {
      const batch = writeBatch(db);
      const pesoRef = doc(collection(db, 'pesos'));
      batch.set(pesoRef, {
        usuarioId: usuario.uid,
        animalId: animalSeleccionado,
        fecha: fechaPesaje,
        peso: valKg,
        nota: notaPesaje.trim(),
        creadoEn: serverTimestamp(),
      });

      // Actualizar el peso actual en la ficha del animal
      const animalRef = doc(db, 'animales', animalSeleccionado);
      batch.update(animalRef, {
        peso: valKg,
        actualizadoEn: serverTimestamp(),
      });

      await escribir(batch.commit());
      setModalAbierto(false);
      setPesoValor('');
      setNotaPesaje('');
      setAnimalSeleccionado('');
      setUnidadModal('kg');
    } catch (err) {
      console.error(err);
      setMensaje('Error al registrar pesaje: ' + err.message);
    } finally {
      setGuardando(false);
    }
  };

  if (cargando) return <p className="muted">Cargando control de pesos…</p>;

  return (
    <div className="pagina">
      <div className="pagina-head">
        <div>
          <h1>Control de Pesos</h1>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginTop: '0.25rem' }}>
            <span className="small muted">Mostrar en:</span>
            <div className="segmentado" style={{ minWidth: '110px' }}>
              <button
                type="button"
                className={unidadVisualizacion === 'kg' ? 'activo' : ''}
                onClick={() => setUnidadVisualizacion('kg')}
              >
                kg
              </button>
              <button
                type="button"
                className={unidadVisualizacion === 'lbs' ? 'activo' : ''}
                onClick={() => setUnidadVisualizacion('lbs')}
              >
                lbs
              </button>
            </div>
          </div>
        </div>
        <button className="btn btn-pri" onClick={() => setModalAbierto(true)}>
          + Registrar Peso
        </button>
      </div>

      <div className="grid-stats">
        <div className="stat stat-pri">
          <span className="stat-num">
            {unidadVisualizacion === 'kg'
              ? `${stats.promedio} kg`
              : `${kgToLbs(stats.promedio)} lbs`}
          </span>
          <span className="stat-lbl">
            Peso promedio actual ({unidadVisualizacion === 'kg' ? `≈ ${kgToLbs(stats.promedio)} lbs` : `≈ ${stats.promedio} kg`})
          </span>
        </div>
        <div className="stat">
          <span className="stat-num">{stats.pesados} / {stats.totalActivos}</span>
          <span className="stat-lbl">Animales con peso</span>
        </div>
        <div className="stat">
          <span className="stat-num">{pesos.length}</span>
          <span className="stat-lbl">Registros históricos</span>
        </div>
      </div>

      <section className="tarjeta">
        <div className="tarjeta-head">
          <h2>Historial de Pesajes</h2>
          <span className="muted small">{historialPesos.length} registro(s)</span>
        </div>
        <input
          type="search"
          className="buscador mb"
          placeholder="Buscar por arete, apodo o nota…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />

        {historialPesos.length === 0 ? (
          <div className="vacio">
            <p>No hay registros de pesaje.</p>
            <button className="btn btn-sec" onClick={() => setModalAbierto(true)}>
              Registrar el primer pesaje
            </button>
          </div>
        ) : (
          <ul className="lista">
            {historialPesos.map((p) => {
              const a = porId.get(p.animalId);
              // Calcular ganancia respecto al pesaje anterior del mismo animal
              const todosDelAnimal = pesosPorAnimal.get(p.animalId) || [];
              const idx = todosDelAnimal.findIndex((x) => x.id === p.id);
              let gananciaTexto = null;
              if (idx > 0) {
                const prev = todosDelAnimal[idx - 1];
                if (unidadVisualizacion === 'kg') {
                  const diff = (p.peso - prev.peso).toFixed(1);
                  gananciaTexto = Number(diff) >= 0 ? `+${diff} kg` : `${diff} kg`;
                } else {
                  const pLbs = kgToLbs(p.peso);
                  const prevLbs = kgToLbs(prev.peso);
                  const diff = (pLbs - prevLbs).toFixed(1);
                  gananciaTexto = Number(diff) >= 0 ? `+${diff} lbs` : `${diff} lbs`;
                }
              }

              return (
                <li key={p.id} className="fila">
                  <div className="fila-main">
                    <Link to={`/animales/${p.animalId}`} className="link">
                      <strong>{nombreAnimal(a)}</strong>
                    </Link>
                    <small>
                      {formatoFecha(p.fecha)} {p.nota && `· ${p.nota}`}
                    </small>
                  </div>
                  <div className="fila-acciones">
                    <div style={{ textAlign: 'right' }}>
                      <strong style={{ fontSize: '1.15rem', color: 'var(--verde)', display: 'block' }}>
                        {formatoPeso(p.peso, unidadVisualizacion)}
                      </strong>
                    </div>
                    {gananciaTexto && (
                      <span className={`badge ${gananciaTexto.startsWith('+') ? '' : 'badge-neutro'}`} style={{ background: gananciaTexto.startsWith('+') ? '#dff0e1' : '#f3d9d9', color: gananciaTexto.startsWith('+') ? '#2f7d3a' : '#b03a2e' }}>
                        {gananciaTexto}
                      </span>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {modalAbierto && (
        <div className="modal-fondo" onClick={() => setModalAbierto(false)}>
          <form className="modal" onClick={(e) => e.stopPropagation()} onSubmit={registrarPeso}>
            <h2>Registrar Pesaje</h2>
            <p className="muted small">
              Registra el nuevo peso para actualizar la ficha y mantener el historial de ganancia.
            </p>

            <label className="campo">
              <span>Animal *</span>
              <select
                value={animalSeleccionado}
                onChange={(e) => {
                  setAnimalSeleccionado(e.target.value);
                  const a = porId.get(e.target.value);
                  if (a?.peso) {
                    setPesoValor(unidadModal === 'kg' ? a.peso : kgToLbs(a.peso));
                  }
                }}
                required
              >
                <option value="">— Seleccionar animal —</option>
                {animales.filter((a) => a.estatus === 'activo').map((a) => (
                  <option key={a.id} value={a.id}>
                    {nombreAnimal(a)} {a.peso ? `(${formatoPeso(a.peso, unidadModal)})` : ''}
                  </option>
                ))}
              </select>
            </label>

            <div className="form-grid">
              <label className="campo">
                <span>Fecha *</span>
                <input
                  type="date"
                  value={fechaPesaje}
                  onChange={(e) => setFechaPesaje(e.target.value)}
                  max={hoy()}
                  required
                />
              </label>

              <label className="campo">
                <span>Nuevo Peso *</span>
                <div style={{ display: 'flex', gap: '0.4rem', alignItems: 'center' }}>
                  <input
                    type="number"
                    inputMode="decimal"
                    step="0.1"
                    min="1"
                    placeholder={unidadModal === 'kg' ? 'Ej. 385.5' : 'Ej. 850'}
                    value={pesoValor}
                    onChange={(e) => setPesoValor(e.target.value)}
                    required
                    autoFocus
                    style={{ flex: 1 }}
                  />
                  <div className="segmentado" style={{ flexShrink: 0, minWidth: '120px' }}>
                    <button
                      type="button"
                      className={unidadModal === 'kg' ? 'activo' : ''}
                      onClick={() => cambiarUnidadModal('kg')}
                      title="Kilogramos"
                    >
                      kg
                    </button>
                    <button
                      type="button"
                      className={unidadModal === 'lbs' ? 'activo' : ''}
                      onClick={() => cambiarUnidadModal('lbs')}
                      title="Libras"
                    >
                      lbs
                    </button>
                  </div>
                </div>
                {pesoValor && Number(pesoValor) > 0 && (
                  <small className="muted" style={{ display: 'block', marginTop: '2px' }}>
                    ≈ {unidadModal === 'kg' ? `${kgToLbs(pesoValor)} lbs` : `${lbsToKg(pesoValor)} kg`}
                  </small>
                )}
              </label>
            </div>

            <label className="campo">
              <span>Nota u observación (opcional)</span>
              <input
                type="text"
                placeholder="Ej. Báscula de corral, ayuno previo..."
                value={notaPesaje}
                onChange={(e) => setNotaPesaje(e.target.value)}
                maxLength={500}
              />
            </label>

            {mensaje && <div className="aviso aviso-error">{mensaje}</div>}

            <div className="acciones-form">
              <button
                type="button"
                className="btn btn-sec"
                onClick={() => setModalAbierto(false)}
                disabled={guardando}
              >
                Cancelar
              </button>
              <button type="submit" className="btn btn-pri" disabled={guardando}>
                {guardando ? 'Guardando…' : 'Guardar Pesaje'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
