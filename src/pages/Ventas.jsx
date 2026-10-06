import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { collection, doc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { db } from '../firebase';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import { escribir, formatoFecha, hoy, moneda, nombreAnimal, kgToLbs, lbsToKg, formatoPeso } from '../utils';

export default function Ventas() {
  const { usuario } = useAuth();
  const { animales, porId, ventas, cargando } = useData();
  const [modalAbierto, setModalAbierto] = useState(false);
  const [animalId, setAnimalId] = useState('');
  const [fechaVenta, setFechaVenta] = useState(hoy());
  const [precioVenta, setPrecioVenta] = useState('');
  const [pesoVenta, setPesoVenta] = useState('');
  const [unidadPesoVenta, setUnidadPesoVenta] = useState('kg');
  const [comprador, setComprador] = useState('');
  const [notas, setNotas] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [mensaje, setMensaje] = useState('');
  const [q, setQ] = useState('');

  // Cálculos consolidados de ventas y utilidades
  const metricas = useMemo(() => {
    let ingresosTotales = 0;
    let inversionTotal = 0;
    let gananciasTotales = 0;

    for (const v of ventas) {
      const pVenta = Number(v.precioVenta) || 0;
      ingresosTotales += pVenta;

      if (v.precioCompra != null) {
        const pCompra = Number(v.precioCompra) || 0;
        inversionTotal += pCompra;
        gananciasTotales += pVenta - pCompra;
      } else {
        // En animales criollos (nacidos en el rancho), el precio de venta es ganancia bruta
        gananciasTotales += pVenta;
      }
    }

    return {
      totalVentas: ventas.length,
      ingresosTotales,
      inversionTotal,
      gananciasTotales,
    };
  }, [ventas]);

  const animalActual = porId.get(animalId);

  // Lista de ventas filtrada y ordenada
  const ventasFiltradas = useMemo(() => {
    const texto = q.trim().toLowerCase();
    return [...ventas]
      .filter((v) => {
        if (!texto) return true;
        const a = porId.get(v.animalId);
        const s = `${a?.arete || ''} ${a?.apodo || ''} ${v.comprador || ''} ${v.notas || ''}`.toLowerCase();
        return s.includes(texto);
      })
      .sort((a, b) => b.fecha.localeCompare(a.fecha));
  }, [ventas, porId, q]);

  const cambiarUnidadPesoVenta = (nueva) => {
    if (nueva === unidadPesoVenta) return;
    setUnidadPesoVenta(nueva);
    if (!pesoVenta) return;
    const n = Number(String(pesoVenta).replace(',', '.'));
    if (!Number.isFinite(n) || n <= 0) return;
    if (nueva === 'lbs') {
      setPesoVenta(String(kgToLbs(n)));
    } else {
      setPesoVenta(String(lbsToKg(n) ?? ''));
    }
  };

  const registrarVenta = async (e) => {
    e.preventDefault();
    setMensaje('');
    if (!animalId) return setMensaje('Selecciona el animal vendido.');
    const pVenta = Number(String(precioVenta).replace(',', '.'));
    if (!pVenta || pVenta <= 0) return setMensaje('Ingresa un precio de venta válido.');
    if (!fechaVenta) return setMensaje('Ingresa la fecha de la venta.');

    const pCompra = animalActual?.precioCompra != null ? Number(animalActual.precioCompra) : null;
    const ganancia = pCompra != null ? pVenta - pCompra : pVenta;
    let pKg = null;
    if (pesoVenta) {
      const n = Number(String(pesoVenta).replace(',', '.'));
      pKg = unidadPesoVenta === 'lbs' ? lbsToKg(n) : n;
    } else if (animalActual?.peso != null) {
      pKg = Number(animalActual.peso);
    }

    setGuardando(true);
    try {
      const batch = writeBatch(db);
      const ventaRef = doc(collection(db, 'ventas'));

      batch.set(ventaRef, {
        usuarioId: usuario.uid,
        animalId,
        fecha: fechaVenta,
        precioVenta: pVenta,
        pesoVenta: pKg,
        comprador: comprador.trim(),
        precioCompra: pCompra,
        gananciaNeta: ganancia,
        notas: notas.trim(),
        creadoEn: serverTimestamp(),
      });

      // Actualizar el estado del animal a "vendido"
      const animalRef = doc(db, 'animales', animalId);
      batch.update(animalRef, {
        estatus: 'vendido',
        actualizadoEn: serverTimestamp(),
      });

      await escribir(batch.commit());
      setModalAbierto(false);
      setAnimalId('');
      setPrecioVenta('');
      setPesoVenta('');
      setUnidadPesoVenta('kg');
      setComprador('');
      setNotas('');
    } catch (err) {
      console.error(err);
      setMensaje('Error al registrar la venta: ' + err.message);
    } finally {
      setGuardando(false);
    }
  };

  if (cargando) return <p className="muted">Cargando módulo de ventas…</p>;

  return (
    <div className="pagina">
      <div className="pagina-head">
        <h1>Ventas y Ganancias</h1>
        <button className="btn btn-pri" onClick={() => setModalAbierto(true)}>
          + Registrar Venta
        </button>
      </div>

      <div className="grid-stats">
        <div className="stat stat-pri">
          <span className="stat-num">{moneda(metricas.gananciasTotales)}</span>
          <span className="stat-lbl">Ganancia neta total</span>
        </div>
        <div className="stat">
          <span className="stat-num">{moneda(metricas.ingresosTotales)}</span>
          <span className="stat-lbl">Ingresos brutos</span>
        </div>
        <div className="stat">
          <span className="stat-num">{metricas.totalVentas}</span>
          <span className="stat-lbl">Cabezas vendidas</span>
        </div>
        <div className="stat">
          <span className="stat-num">{moneda(metricas.inversionTotal)}</span>
          <span className="stat-lbl">Costo inicial recuperado</span>
        </div>
      </div>

      <section className="tarjeta">
        <div className="tarjeta-head">
          <h2>Historial de Ventas</h2>
          <span className="muted small">{ventasFiltradas.length} venta(s)</span>
        </div>
        <input
          type="search"
          className="buscador mb"
          placeholder="Buscar por arete, apodo, comprador…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />

        {ventasFiltradas.length === 0 ? (
          <div className="vacio">
            <p>No se han registrado ventas.</p>
            <button className="btn btn-sec" onClick={() => setModalAbierto(true)}>
              Registrar primera venta
            </button>
          </div>
        ) : (
          <ul className="lista">
            {ventasFiltradas.map((v) => {
              const a = porId.get(v.animalId);
              const ganancia = v.gananciaNeta != null ? v.gananciaNeta : v.precioVenta;
              const esPositiva = ganancia >= 0;

              return (
                <li key={v.id} className="fila">
                  <div className="fila-main">
                    <Link to={`/animales/${v.animalId}`} className="link">
                      <strong>{nombreAnimal(a)}</strong>
                    </Link>
                    <small>
                      {formatoFecha(v.fecha)}
                      {v.comprador && ` · Cliente: ${v.comprador}`}
                      {v.pesoVenta && ` · Peso: ${formatoPeso(v.pesoVenta)}`}
                    </small>
                    {a?.precioCompra != null && (
                      <small className="muted">
                        Compra: {moneda(a.precioCompra)} ➔ Venta: {moneda(v.precioVenta)}
                      </small>
                    )}
                  </div>
                  <div className="fila-acciones">
                    <div style={{ textAlign: 'right' }}>
                      <strong style={{ display: 'block', fontSize: '1.1rem' }}>
                        {moneda(v.precioVenta)}
                      </strong>
                      <span
                        className="badge"
                        style={{
                          background: esPositiva ? '#dff0e1' : '#f3d9d9',
                          color: esPositiva ? '#2f7d3a' : '#b03a2e',
                        }}
                      >
                        {esPositiva ? `+ Ganancia: ${moneda(ganancia)}` : `Pérdida: ${moneda(ganancia)}`}
                      </span>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {modalAbierto && (
        <div className="modal-fondo" onClick={() => setModalAbierto(false)}>
          <form className="modal" onClick={(e) => e.stopPropagation()} onSubmit={registrarVenta}>
            <h2>Registrar Venta de Ganado</h2>
            <p className="muted small">
              Calcula automáticamente la utilidad neta comparando el precio de venta con el precio original de compra.
            </p>

            <label className="campo">
              <span>Animal vendido *</span>
              <select
                value={animalId}
                onChange={(e) => {
                  setAnimalId(e.target.value);
                  const a = porId.get(e.target.value);
                  if (a?.peso) setPesoVenta(a.peso);
                }}
                required
              >
                <option value="">— Seleccionar animal activo —</option>
                {animales.filter((a) => a.estatus === 'activo').map((a) => (
                  <option key={a.id} value={a.id}>
                    {nombreAnimal(a)} {a.proveniencia === 'comprado' && a.precioCompra ? `[Compra: ${moneda(a.precioCompra)}]` : '[Criollo]'}
                  </option>
                ))}
              </select>
            </label>

            {animalActual && (
              <div className="aviso" style={{ background: '#f5f8f5', border: '1px solid #d7e6da' }}>
                <small className="muted d-block">Detalles de origen del animal:</small>
                <strong>{animalActual.proveniencia === 'comprado' ? `Comprado en ${moneda(animalActual.precioCompra || 0)}` : 'Criollo (Nacido en el rancho)'}</strong>
                {animalActual.peso && <span> · Último peso: {formatoPeso(animalActual.peso)}</span>}
              </div>
            )}

            <div className="form-grid">
              <label className="campo">
                <span>Fecha de venta *</span>
                <input
                  type="date"
                  value={fechaVenta}
                  onChange={(e) => setFechaVenta(e.target.value)}
                  max={hoy()}
                  required
                />
              </label>

              <label className="campo">
                <span>Precio de venta (Lempiras - L) *</span>
                <input
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  min="1"
                  placeholder="Ej. 18500"
                  value={precioVenta}
                  onChange={(e) => setPrecioVenta(e.target.value)}
                  required
                  autoFocus
                />
              </label>

              <label className="campo">
                <span>Peso en la venta</span>
                <div style={{ display: 'flex', gap: '0.4rem', alignItems: 'center' }}>
                  <input
                    type="number"
                    inputMode="decimal"
                    step="0.1"
                    min="1"
                    placeholder={unidadPesoVenta === 'kg' ? 'Ej. 420' : 'Ej. 925'}
                    value={pesoVenta}
                    onChange={(e) => setPesoVenta(e.target.value)}
                    style={{ flex: 1 }}
                  />
                  <div className="segmentado" style={{ flexShrink: 0, minWidth: '120px' }}>
                    <button
                      type="button"
                      className={unidadPesoVenta === 'kg' ? 'activo' : ''}
                      onClick={() => cambiarUnidadPesoVenta('kg')}
                      title="Kilogramos"
                    >
                      kg
                    </button>
                    <button
                      type="button"
                      className={unidadPesoVenta === 'lbs' ? 'activo' : ''}
                      onClick={() => cambiarUnidadPesoVenta('lbs')}
                      title="Libras"
                    >
                      lbs
                    </button>
                  </div>
                </div>
                {pesoVenta && Number(pesoVenta) > 0 && (
                  <small className="muted" style={{ display: 'block', marginTop: '2px' }}>
                    ≈ {unidadPesoVenta === 'kg' ? `${kgToLbs(pesoVenta)} lbs` : `${lbsToKg(pesoVenta)} kg`}
                  </small>
                )}
              </label>

              <label className="campo">
                <span>Comprador / Destino</span>
                <input
                  type="text"
                  placeholder="Ej. Don Manuel, Carnicería central..."
                  value={comprador}
                  onChange={(e) => setComprador(e.target.value)}
                  maxLength={120}
                />
              </label>
            </div>

            {/* Simulación previa de ganancia en vivo */}
            {precioVenta && (
              <div className="tarjeta" style={{ background: '#faf8f3', padding: '0.75rem' }}>
                <small className="muted d-block">Utilidad calculada:</small>
                <strong style={{ fontSize: '1.2rem', color: 'var(--verde)' }}>
                  {(() => {
                    const pv = Number(String(precioVenta).replace(',', '.')) || 0;
                    const pc = animalActual?.precioCompra != null ? Number(animalActual.precioCompra) : 0;
                    const gan = pv - pc;
                    return `${moneda(gan)} ${animalActual?.proveniencia === 'criollo' ? '(Sin costo de compra inicial)' : ''}`;
                  })()}
                </strong>
              </div>
            )}

            <label className="campo">
              <span>Notas de la transacción</span>
              <input
                type="text"
                placeholder="Ej. Pago en efectivo, flete a cargo del comprador..."
                value={notas}
                onChange={(e) => setNotas(e.target.value)}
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
                {guardando ? 'Guardando…' : 'Registrar Venta'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
