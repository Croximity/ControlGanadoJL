import { useMemo, useState } from 'react';
import { collection, deleteDoc, doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db } from '../firebase';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import { formatoFecha, hoy, moneda } from '../utils';

export default function Leche() {
  const { usuario } = useAuth();
  const { entregasLeche, pagosQuincenaLeche = [], perfilRancho, actualizarPerfilRancho, cargando } = useData();

  // Estados para modal de entrega
  const [modalAbierto, setModalAbierto] = useState(false);
  const [modalPrecioAbierto, setModalPrecioAbierto] = useState(false);
  const [fechaEntrega, setFechaEntrega] = useState(hoy());
  const [litros, setLitros] = useState('');
  const [jornada, setJornada] = useState('completa'); // 'manana' | 'tarde' | 'completa'
  const [comprador, setComprador] = useState('');
  const [notas, setNotas] = useState('');
  const [precioPersonalizado, setPrecioPersonalizado] = useState('');
  const [usarPrecioPorDefecto, setUsarPrecioPorDefecto] = useState(true);

  // Estados para modal de registro de pago de quincena
  const [modalPagoAbierto, setModalPagoAbierto] = useState(false);
  const [pagoQuincenaSeleccionada, setPagoQuincenaSeleccionada] = useState(null); // { id, nombre, estimado, rango }
  const [montoPago, setMontoPago] = useState('');
  const [fechaPago, setFechaPago] = useState(hoy());
  const [metodoPago, setMetodoPago] = useState('transferencia'); // 'efectivo' | 'transferencia' | 'cheque'
  const [notasPago, setNotasPago] = useState('');

  // Edición rápida del precio por defecto del rancho
  const [nuevoPrecioDefecto, setNuevoPrecioDefecto] = useState('');

  // Filtros
  const [filtroPeriodo, setFiltroPeriodo] = useState('quincena_actual'); // 'quincena_actual', 'mes_actual', 'semana_actual', 'dia', 'todos'
  const [filtroDia, setFiltroDia] = useState(hoy());
  const [filtroMes, setFiltroMes] = useState(() => hoy().substring(0, 7)); // 'YYYY-MM'

  const [guardando, setGuardando] = useState(false);
  const [mensaje, setMensaje] = useState('');

  const precioActualRancho = Number(perfilRancho?.precioLechePorLitro || 0);

  // Mapear pagos registrados por quincenaId
  const pagosPorQuincena = useMemo(() => {
    const mapa = new Map();
    for (const p of pagosQuincenaLeche) {
      if (p.quincenaId) mapa.set(p.quincenaId, p);
    }
    return mapa;
  }, [pagosQuincenaLeche]);

  // Lista ordenada por fecha descendente
  const entregasOrdenadas = useMemo(() => {
    return [...entregasLeche].sort((a, b) => b.fecha.localeCompare(a.fecha) || (b.creadoEn?.seconds || 0) - (a.creadoEn?.seconds || 0));
  }, [entregasLeche]);

  // Rango de la quincena actual o seleccionada
  const infoQuincenaActual = useMemo(() => {
    const fHoy = hoy();
    const [y, m, d] = fHoy.split('-').map(Number);
    const esPrimera = d <= 15;
    const ultimoDia = new Date(y, m, 0).getDate();
    return {
      nombre: esPrimera ? `1.ª Quincena (1 - 15 ${MESES_LARGOS[m - 1]})` : `2.ª Quincena (16 - ${ultimoDia} ${MESES_LARGOS[m - 1]})`,
      inicio: `${y}-${String(m).padStart(2, '0')}-${esPrimera ? '01' : '16'}`,
      fin: `${y}-${String(m).padStart(2, '0')}-${esPrimera ? '15' : String(ultimoDia).padStart(2, '0')}`,
    };
  }, []);

  // Entregas filtradas según el periodo seleccionado
  const entregasFiltradas = useMemo(() => {
    const fHoy = hoy();
    const [yH, mH] = fHoy.split('-').map(Number);

    if (filtroPeriodo === 'quincena_actual') {
      return entregasOrdenadas.filter((e) => e.fecha >= infoQuincenaActual.inicio && e.fecha <= infoQuincenaActual.fin);
    }

    if (filtroPeriodo === 'mes_actual') {
      const mesPrefix = `${yH}-${String(mH).padStart(2, '0')}`;
      return entregasOrdenadas.filter((e) => e.fecha.startsWith(mesPrefix));
    }

    if (filtroPeriodo === 'mes_especifico') {
      return entregasOrdenadas.filter((e) => e.fecha.startsWith(filtroMes));
    }

    if (filtroPeriodo === 'semana_actual') {
      const hace7Dias = sumarDiasIso(fHoy, -6);
      return entregasOrdenadas.filter((e) => e.fecha >= hace7Dias && e.fecha <= fHoy);
    }

    if (filtroPeriodo === 'dia') {
      return entregasOrdenadas.filter((e) => e.fecha === filtroDia);
    }

    return entregasOrdenadas;
  }, [entregasOrdenadas, filtroPeriodo, infoQuincenaActual, filtroMes, filtroDia]);

  // Resumen estadístico del período filtrado
  const resumen = useMemo(() => {
    let totalLitros = 0;
    let totalCobrar = 0;
    for (const e of entregasFiltradas) {
      const l = Number(e.litros || 0);
      const t = Number(e.totalLempiras || (l * Number(e.precioPorLitro || precioActualRancho)));
      totalLitros += l;
      totalCobrar += t;
    }
    const promedioDiario = entregasFiltradas.length > 0 ? (totalLitros / entregasFiltradas.length).toFixed(1) : 0;
    return {
      totalLitros: totalLitros.toLocaleString('es-HN', { minimumFractionDigits: 1, maximumFractionDigits: 1 }),
      totalCobrar,
      promedioDiario,
      cantRegistros: entregasFiltradas.length,
    };
  }, [entregasFiltradas, precioActualRancho]);

  // Cálculo especial de quincenas para el mes actual o seleccionado (1-15 y 16-fin)
  const calculoQuincenasMes = useMemo(() => {
    const mesBase = filtroPeriodo === 'mes_especifico' ? filtroMes : hoy().substring(0, 7);
    const [y, m] = mesBase.split('-').map(Number);
    const ultimoDia = new Date(y, m, 0).getDate();

    let q1Litros = 0, q1Total = 0;
    let q2Litros = 0, q2Total = 0;

    for (const e of entregasOrdenadas) {
      if (!e.fecha.startsWith(mesBase)) continue;
      const dia = Number(e.fecha.split('-')[2]);
      const l = Number(e.litros || 0);
      const t = Number(e.totalLempiras || (l * Number(e.precioPorLitro || precioActualRancho)));

      if (dia <= 15) {
        q1Litros += l;
        q1Total += t;
      } else {
        q2Litros += l;
        q2Total += t;
      }
    }

    const idQ1 = `${mesBase}-Q1`;
    const idQ2 = `${mesBase}-Q2`;
    const pagoQ1 = pagosPorQuincena.get(idQ1) || null;
    const pagoQ2 = pagosPorQuincena.get(idQ2) || null;

    const montoPagadoQ1 = pagoQ1 ? Number(pagoQ1.montoPagado || 0) : null;
    const montoPagadoQ2 = pagoQ2 ? Number(pagoQ2.montoPagado || 0) : null;

    const difQ1 = montoPagadoQ1 !== null ? montoPagadoQ1 - q1Total : null;
    const difQ2 = montoPagadoQ2 !== null ? montoPagadoQ2 - q2Total : null;

    return {
      mesNombre: `${MESES_LARGOS[m - 1]} ${y}`,
      mesBase,
      q1: {
        id: idQ1,
        litros: q1Litros,
        totalEstimado: q1Total,
        rango: '1 al 15',
        pago: pagoQ1,
        montoPagado: montoPagadoQ1,
        diferencia: difQ1,
      },
      q2: {
        id: idQ2,
        litros: q2Litros,
        totalEstimado: q2Total,
        rango: `16 al ${ultimoDia}`,
        pago: pagoQ2,
        montoPagado: montoPagadoQ2,
        diferencia: difQ2,
      },
      totalMesLitros: q1Litros + q2Litros,
      totalMesEstimado: q1Total + q2Total,
      totalMesPagado: (montoPagadoQ1 || 0) + (montoPagadoQ2 || 0),
    };
  }, [entregasOrdenadas, filtroPeriodo, filtroMes, precioActualRancho, pagosPorQuincena]);

  const abrirModalPago = (infoQ) => {
    setPagoQuincenaSeleccionada(infoQ);
    setMontoPago(infoQ.pago ? String(infoQ.pago.montoPagado) : infoQ.totalEstimado > 0 ? String(infoQ.totalEstimado) : '');
    setFechaPago(infoQ.pago?.fechaPago || hoy());
    setMetodoPago(infoQ.pago?.metodoPago || 'transferencia');
    setNotasPago(infoQ.pago?.notas || '');
    setModalPagoAbierto(true);
  };

  const guardarPagoQuincena = async (e) => {
    e.preventDefault();
    if (!pagoQuincenaSeleccionada) return;
    const mNum = Number(String(montoPago).replace(',', '.'));
    if (!Number.isFinite(mNum) || mNum < 0) return alert('Por favor ingresa un monto pagado válido.');

    setGuardando(true);
    try {
      const qId = pagoQuincenaSeleccionada.id;
      // Usar documento con id determinístico usuarioId_quincenaId o id del pago existente
      const docId = pagoQuincenaSeleccionada.pago?.id || `${usuario.uid}_${qId}`;
      await setDoc(doc(db, 'pagosQuincenaLeche', docId), {
        usuarioId: usuario.uid,
        quincenaId: qId,
        montoPagado: mNum,
        totalEstimado: pagoQuincenaSeleccionada.totalEstimado,
        diferencia: mNum - pagoQuincenaSeleccionada.totalEstimado,
        fechaPago,
        metodoPago,
        notas: notasPago.trim(),
        creadoEn: serverTimestamp(),
      });
      setModalPagoAbierto(false);
    } catch (err) {
      console.error(err);
      alert('Error al registrar el pago: ' + err.message);
    } finally {
      setGuardando(false);
    }
  };

  const eliminarPagoQuincena = async (pagoId) => {
    if (!window.confirm('¿Eliminar este registro de pago de quincena?')) return;
    try {
      await deleteDoc(doc(db, 'pagosQuincenaLeche', pagoId));
      setModalPagoAbierto(false);
    } catch (err) {
      alert('Error al eliminar el pago: ' + err.message);
    }
  };

  const registrarEntrega = async (e) => {
    e.preventDefault();
    setMensaje('');
    const lNum = Number(String(litros).replace(',', '.'));
    if (!lNum || lNum <= 0) return setMensaje('Ingresa una cantidad de litros válida.');

    const pLitro = usarPrecioPorDefecto
      ? precioActualRancho
      : Number(String(precioPersonalizado).replace(',', '.')) || precioActualRancho;

    const totalCobro = Math.round(lNum * pLitro * 100) / 100;

    setGuardando(true);
    try {
      const entregaRef = doc(collection(db, 'entregasLeche'));
      await setDoc(entregaRef, {
        usuarioId: usuario.uid,
        fecha: fechaEntrega,
        litros: lNum,
        precioPorLitro: pLitro,
        totalLempiras: totalCobro,
        jornada,
        comprador: comprador.trim(),
        notas: notas.trim(),
        creadoEn: serverTimestamp(),
      });

      setModalAbierto(false);
      setLitros('');
      setNotas('');
      setComprador('');
      setPrecioPersonalizado('');
      setUsarPrecioPorDefecto(true);
    } catch (err) {
      console.error(err);
      setMensaje('Error al guardar la entrega: ' + err.message);
    } finally {
      setGuardando(false);
    }
  };

  const eliminarEntrega = async (id) => {
    if (!window.confirm('¿Eliminar este registro de entrega de leche?')) return;
    try {
      await deleteDoc(doc(db, 'entregasLeche', id));
    } catch (err) {
      alert('Error al eliminar: ' + err.message);
    }
  };

  const guardarPrecioDefectoRancho = async (e) => {
    e.preventDefault();
    const num = Number(String(nuevoPrecioDefecto).replace(',', '.'));
    if (!Number.isFinite(num) || num < 0) return alert('Ingresa un precio válido');
    setGuardando(true);
    try {
      await actualizarPerfilRancho({ precioLechePorLitro: num });
      setModalPrecioAbierto(false);
    } catch (err) {
      alert('Error al actualizar precio: ' + err.message);
    } finally {
      setGuardando(false);
    }
  };

  if (cargando) return <p className="muted">Cargando entregas de leche…</p>;

  return (
    <div className="pagina">
      <div className="pagina-head">
        <div>
          <h1>Entrega de Leche</h1>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', marginTop: '0.2rem' }}>
            <span className="small muted">
              Precio actual por litro:{' '}
              <strong style={{ color: 'var(--verde)' }}>{moneda(precioActualRancho)}</strong>
            </span>
            <button
              type="button"
              className="link small"
              onClick={() => {
                setNuevoPrecioDefecto(String(precioActualRancho));
                setModalPrecioAbierto(true);
              }}
            >
              (Cambiar)
            </button>
          </div>
        </div>
        <button className="btn btn-pri" onClick={() => setModalAbierto(true)}>
          + Registrar Entrega
        </button>
      </div>

      {/* Tarjeta de Cálculo de Quincenas (1-15 y 16-fin) */}
      <section className="tarjeta" style={{ borderLeft: '6px solid var(--verde)' }}>
        <div className="tarjeta-head">
          <div>
            <h2 style={{ margin: 0 }}>Liquidación por Quincenas ({calculoQuincenasMes.mesNombre})</h2>
            <small className="muted">
              Cálculo estimado a recibir de pago según los litros entregados a {moneda(precioActualRancho)} / L
            </small>
          </div>
        </div>

        <div className="grid-2 mt">
          {/* 1ra Quincena */}
          <div
            style={{
              background: '#f8faf8',
              border: '1px solid #dce8dd',
              borderRadius: '12px',
              padding: '1rem',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
            }}
          >
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <strong>1.ª Quincena ({calculoQuincenasMes.q1.rango})</strong>
                <span className="badge" style={{ background: '#e3efe5', color: 'var(--verde)' }}>
                  {calculoQuincenasMes.q1.litros.toLocaleString('es-HN')} Litros
                </span>
              </div>

              <div style={{ marginTop: '0.85rem', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: '0.65rem' }}>
                <div style={{ background: '#fff', padding: '0.55rem 0.75rem', borderRadius: '8px', border: '1px solid #e1e9e2' }}>
                  <small className="muted d-block" style={{ fontSize: '0.75rem' }}>Estimado a recibir:</small>
                  <strong style={{ fontSize: '1.25rem', color: 'var(--verde)', display: 'block', marginTop: '2px' }}>
                    {moneda(calculoQuincenasMes.q1.totalEstimado)}
                  </strong>
                </div>

                <div style={{ background: '#fff', padding: '0.55rem 0.75rem', borderRadius: '8px', border: '1px solid #e1e9e2' }}>
                  <small className="muted d-block" style={{ fontSize: '0.75rem' }}>Pago registrado:</small>
                  <strong style={{ fontSize: '1.25rem', color: calculoQuincenasMes.q1.pago ? '#1b4332' : '#888', display: 'block', marginTop: '2px' }}>
                    {calculoQuincenasMes.q1.pago ? moneda(calculoQuincenasMes.q1.montoPagado) : 'Sin registrar'}
                  </strong>
                </div>

                <div style={{
                  background: calculoQuincenasMes.q1.pago
                    ? calculoQuincenasMes.q1.diferencia === 0
                      ? '#f0fdf4'
                      : calculoQuincenasMes.q1.diferencia > 0
                        ? '#eff6ff'
                        : '#fef2f2'
                    : '#fff',
                  padding: '0.55rem 0.75rem',
                  borderRadius: '8px',
                  border: '1px solid #e1e9e2',
                }}>
                  <small className="muted d-block" style={{ fontSize: '0.75rem' }}>Diferencia:</small>
                  <strong style={{
                    fontSize: '1.15rem',
                    display: 'block',
                    marginTop: '2px',
                    color: !calculoQuincenasMes.q1.pago
                      ? '#888'
                      : calculoQuincenasMes.q1.diferencia === 0
                        ? '#16a34a'
                        : calculoQuincenasMes.q1.diferencia > 0
                          ? '#2563eb'
                          : '#dc2626',
                  }}>
                    {calculoQuincenasMes.q1.pago
                      ? (calculoQuincenasMes.q1.diferencia > 0 ? '+' : '') + moneda(calculoQuincenasMes.q1.diferencia)
                      : '—'}
                  </strong>
                  {calculoQuincenasMes.q1.pago && (
                    <small style={{ fontSize: '0.68rem', color: '#666', display: 'block' }}>
                      {calculoQuincenasMes.q1.diferencia === 0
                        ? 'Exacto ✓'
                        : calculoQuincenasMes.q1.diferencia > 0
                          ? 'A favor rancho'
                          : 'Pendiente/Faltante'}
                    </small>
                  )}
                </div>
              </div>
            </div>

            <div style={{ marginTop: '0.9rem', display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', alignItems: 'center' }}>
              {calculoQuincenasMes.q1.pago && (
                <small className="muted" style={{ marginRight: 'auto', fontSize: '0.78rem' }}>
                  Pagado el {formatoFecha(calculoQuincenasMes.q1.pago.fechaPago)} ({calculoQuincenasMes.q1.pago.metodoPago})
                </small>
              )}
              <button
                type="button"
                className={`btn btn-sm ${calculoQuincenasMes.q1.pago ? 'btn-sec' : 'btn-pri'}`}
                onClick={() => abrirModalPago({
                  id: calculoQuincenasMes.q1.id,
                  nombre: `1.ª Quincena (${calculoQuincenasMes.q1.rango})`,
                  totalEstimado: calculoQuincenasMes.q1.totalEstimado,
                  pago: calculoQuincenasMes.q1.pago,
                })}
              >
                {calculoQuincenasMes.q1.pago ? '✎ Editar Pago' : '💳 Registrar Pago'}
              </button>
            </div>
          </div>

          {/* 2da Quincena */}
          <div
            style={{
              background: '#f8faf8',
              border: '1px solid #dce8dd',
              borderRadius: '12px',
              padding: '1rem',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
            }}
          >
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <strong>2.ª Quincena ({calculoQuincenasMes.q2.rango})</strong>
                <span className="badge" style={{ background: '#e3efe5', color: 'var(--verde)' }}>
                  {calculoQuincenasMes.q2.litros.toLocaleString('es-HN')} Litros
                </span>
              </div>

              <div style={{ marginTop: '0.85rem', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: '0.65rem' }}>
                <div style={{ background: '#fff', padding: '0.55rem 0.75rem', borderRadius: '8px', border: '1px solid #e1e9e2' }}>
                  <small className="muted d-block" style={{ fontSize: '0.75rem' }}>Estimado a recibir:</small>
                  <strong style={{ fontSize: '1.25rem', color: 'var(--verde)', display: 'block', marginTop: '2px' }}>
                    {moneda(calculoQuincenasMes.q2.totalEstimado)}
                  </strong>
                </div>

                <div style={{ background: '#fff', padding: '0.55rem 0.75rem', borderRadius: '8px', border: '1px solid #e1e9e2' }}>
                  <small className="muted d-block" style={{ fontSize: '0.75rem' }}>Pago registrado:</small>
                  <strong style={{ fontSize: '1.25rem', color: calculoQuincenasMes.q2.pago ? '#1b4332' : '#888', display: 'block', marginTop: '2px' }}>
                    {calculoQuincenasMes.q2.pago ? moneda(calculoQuincenasMes.q2.montoPagado) : 'Sin registrar'}
                  </strong>
                </div>

                <div style={{
                  background: calculoQuincenasMes.q2.pago
                    ? calculoQuincenasMes.q2.diferencia === 0
                      ? '#f0fdf4'
                      : calculoQuincenasMes.q2.diferencia > 0
                        ? '#eff6ff'
                        : '#fef2f2'
                    : '#fff',
                  padding: '0.55rem 0.75rem',
                  borderRadius: '8px',
                  border: '1px solid #e1e9e2',
                }}>
                  <small className="muted d-block" style={{ fontSize: '0.75rem' }}>Diferencia:</small>
                  <strong style={{
                    fontSize: '1.15rem',
                    display: 'block',
                    marginTop: '2px',
                    color: !calculoQuincenasMes.q2.pago
                      ? '#888'
                      : calculoQuincenasMes.q2.diferencia === 0
                        ? '#16a34a'
                        : calculoQuincenasMes.q2.diferencia > 0
                          ? '#2563eb'
                          : '#dc2626',
                  }}>
                    {calculoQuincenasMes.q2.pago
                      ? (calculoQuincenasMes.q2.diferencia > 0 ? '+' : '') + moneda(calculoQuincenasMes.q2.diferencia)
                      : '—'}
                  </strong>
                  {calculoQuincenasMes.q2.pago && (
                    <small style={{ fontSize: '0.68rem', color: '#666', display: 'block' }}>
                      {calculoQuincenasMes.q2.diferencia === 0
                        ? 'Exacto ✓'
                        : calculoQuincenasMes.q2.diferencia > 0
                          ? 'A favor rancho'
                          : 'Pendiente/Faltante'}
                    </small>
                  )}
                </div>
              </div>
            </div>

            <div style={{ marginTop: '0.9rem', display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', alignItems: 'center' }}>
              {calculoQuincenasMes.q2.pago && (
                <small className="muted" style={{ marginRight: 'auto', fontSize: '0.78rem' }}>
                  Pagado el {formatoFecha(calculoQuincenasMes.q2.pago.fechaPago)} ({calculoQuincenasMes.q2.pago.metodoPago})
                </small>
              )}
              <button
                type="button"
                className={`btn btn-sm ${calculoQuincenasMes.q2.pago ? 'btn-sec' : 'btn-pri'}`}
                onClick={() => abrirModalPago({
                  id: calculoQuincenasMes.q2.id,
                  nombre: `2.ª Quincena (${calculoQuincenasMes.q2.rango})`,
                  totalEstimado: calculoQuincenasMes.q2.totalEstimado,
                  pago: calculoQuincenasMes.q2.pago,
                })}
              >
                {calculoQuincenasMes.q2.pago ? '✎ Editar Pago' : '💳 Registrar Pago'}
              </button>
            </div>
          </div>
        </div>

        <div
          style={{
            marginTop: '0.75rem',
            paddingTop: '0.75rem',
            borderTop: '1px solid #efebe2',
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            alignItems: 'center',
            fontSize: '0.9rem',
            gap: '0.5rem',
          }}
        >
          <span className="muted">Resumen mensual ({calculoQuincenasMes.mesNombre}):</span>
          <div style={{ display: 'flex', gap: '1.25rem', alignItems: 'center' }}>
            <span>
              Entregados: <strong>{calculoQuincenasMes.totalMesLitros.toLocaleString('es-HN')} Lts</strong>
            </span>
            <span>
              Estimado: <strong style={{ color: 'var(--verde)' }}>{moneda(calculoQuincenasMes.totalMesEstimado)}</strong>
            </span>
            {calculoQuincenasMes.totalMesPagado > 0 && (
              <span>
                Total Cobrado: <strong style={{ color: '#16a34a' }}>{moneda(calculoQuincenasMes.totalMesPagado)}</strong>
              </span>
            )}
          </div>
        </div>
      </section>

      {/* Filtros de periodo */}
      <section className="tarjeta">
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', alignItems: 'center' }}>
          <span className="small muted">Ver por:</span>
          <div className="segmentado" style={{ flexWrap: 'wrap' }}>
            <button
              type="button"
              className={filtroPeriodo === 'quincena_actual' ? 'activo' : ''}
              onClick={() => setFiltroPeriodo('quincena_actual')}
            >
              Quincena Actual
            </button>
            <button
              type="button"
              className={filtroPeriodo === 'mes_actual' ? 'activo' : ''}
              onClick={() => setFiltroPeriodo('mes_actual')}
            >
              Mes Actual
            </button>
            <button
              type="button"
              className={filtroPeriodo === 'semana_actual' ? 'activo' : ''}
              onClick={() => setFiltroPeriodo('semana_actual')}
            >
              Últimos 7 días
            </button>
            <button
              type="button"
              className={filtroPeriodo === 'dia' ? 'activo' : ''}
              onClick={() => setFiltroPeriodo('dia')}
            >
              Día Específico
            </button>
            <button
              type="button"
              className={filtroPeriodo === 'mes_especifico' ? 'activo' : ''}
              onClick={() => setFiltroPeriodo('mes_especifico')}
            >
              Otro Mes
            </button>
            <button
              type="button"
              className={filtroPeriodo === 'todos' ? 'activo' : ''}
              onClick={() => setFiltroPeriodo('todos')}
            >
              Histórico Completo
            </button>
          </div>
        </div>

        {/* Inputs condicionales para día o mes específico */}
        {filtroPeriodo === 'dia' && (
          <div style={{ marginTop: '0.75rem', maxWidth: '240px' }}>
            <label className="campo">
              <span>Selecciona fecha</span>
              <input type="date" value={filtroDia} onChange={(e) => setFiltroDia(e.target.value)} max={hoy()} />
            </label>
          </div>
        )}

        {filtroPeriodo === 'mes_especifico' && (
          <div style={{ marginTop: '0.75rem', maxWidth: '240px' }}>
            <label className="campo">
              <span>Selecciona mes y año</span>
              <input type="month" value={filtroMes} onChange={(e) => setFiltroMes(e.target.value)} max={hoy().substring(0, 7)} />
            </label>
          </div>
        )}

        {/* Cifras rápidas del filtro seleccionado */}
        <div className="grid-stats mt">
          <div className="stat stat-pri">
            <span className="stat-num">{resumen.totalLitros}</span>
            <span className="stat-lbl">Litros en este período</span>
          </div>
          <div className="stat">
            <span className="stat-num">{moneda(resumen.totalCobrar)}</span>
            <span className="stat-lbl">Total estimado a recibir</span>
          </div>
          <div className="stat">
            <span className="stat-num">{resumen.promedioDiario} L</span>
            <span className="stat-lbl">Promedio por entrega</span>
          </div>
          <div className="stat">
            <span className="stat-num">{resumen.cantRegistros}</span>
            <span className="stat-lbl">Días / Entregas registradas</span>
          </div>
        </div>
      </section>

      {/* Lista detallada de entregas */}
      <section className="tarjeta">
        <div className="tarjeta-head">
          <h2>Entregas registradas ({entregasFiltradas.length})</h2>
        </div>

        {entregasFiltradas.length === 0 ? (
          <div className="vacio">
            <p>No hay entregas de leche registradas para el período seleccionado.</p>
            <button className="btn btn-sec" onClick={() => setModalAbierto(true)}>
              Registrar entrega del día
            </button>
          </div>
        ) : (
          <ul className="lista">
            {entregasFiltradas.map((e) => {
              const totalEntrega = e.totalLempiras != null ? e.totalLempiras : (e.litros * (e.precioPorLitro || precioActualRancho));
              return (
                <li key={e.id} className="fila">
                  <div className="fila-main">
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                      <strong style={{ fontSize: '1.05rem' }}>{formatoFecha(e.fecha)}</strong>
                      {e.jornada && (
                        <span className="badge badge-neutro">
                          {e.jornada === 'manana' ? '☀️ Mañana' : e.jornada === 'tarde' ? '⛅ Tarde' : '🥛 Día completo'}
                        </span>
                      )}
                    </div>
                    <small>
                      {e.comprador ? `Destino/Comprador: ${e.comprador} · ` : ''}
                      Precio aplicado: {moneda(e.precioPorLitro || precioActualRancho)} / Litro
                    </small>
                    {e.notas && <small className="muted">{e.notas}</small>}
                  </div>

                  <div className="fila-acciones">
                    <div style={{ textAlign: 'right' }}>
                      <strong style={{ fontSize: '1.2rem', color: 'var(--verde)', display: 'block' }}>
                        {Number(e.litros).toLocaleString('es-HN')} Lts
                      </strong>
                      <span className="small muted">
                        {moneda(totalEntrega)}
                      </span>
                    </div>
                    <button
                      type="button"
                      className="btn-icono small"
                      onClick={() => eliminarEntrega(e.id)}
                      title="Eliminar registro"
                    >
                      🗑️
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Modal: Registrar Entrega Diaria */}
      {modalAbierto && (
        <div className="modal-fondo" onClick={() => setModalAbierto(false)}>
          <form className="modal" onClick={(e) => e.stopPropagation()} onSubmit={registrarEntrega}>
            <h2>Registrar Entrega de Leche</h2>
            <p className="muted small">
              Anota la entrega diaria para acumular tus quincenas y calcular el pago exacto.
            </p>

            <div className="form-grid">
              <label className="campo">
                <span>Fecha de entrega *</span>
                <input
                  type="date"
                  value={fechaEntrega}
                  onChange={(e) => setFechaEntrega(e.target.value)}
                  max={hoy()}
                  required
                />
              </label>

              <label className="campo">
                <span>Litros entregados *</span>
                <input
                  type="number"
                  inputMode="decimal"
                  step="0.1"
                  min="0.5"
                  placeholder="Ej. 120"
                  value={litros}
                  onChange={(e) => setLitros(e.target.value)}
                  required
                  autoFocus
                />
              </label>

              <label className="campo">
                <span>Jornada / Ordeño</span>
                <select value={jornada} onChange={(e) => setJornada(e.target.value)}>
                  <option value="completa">Día completo (Mañana y Tarde)</option>
                  <option value="manana">Mañana</option>
                  <option value="tarde">Tarde</option>
                </select>
              </label>

              <label className="campo">
                <span>Comprador / Quesera / Ruta</span>
                <input
                  type="text"
                  placeholder="Ej. Camión recolector, Don Mario..."
                  value={comprador}
                  onChange={(e) => setComprador(e.target.value)}
                  maxLength={120}
                />
              </label>
            </div>

            {/* Ajuste de precio para esta entrega si fuese diferente */}
            <div style={{ marginTop: '0.75rem', padding: '0.75rem', background: '#f8faf8', borderRadius: '10px', border: '1px solid #dce8dd' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span className="small">
                  Precio: <strong>{moneda(usarPrecioPorDefecto ? precioActualRancho : (Number(precioPersonalizado) || precioActualRancho))}</strong> / L
                </span>
                <button
                  type="button"
                  className="link small"
                  onClick={() => setUsarPrecioPorDefecto(!usarPrecioPorDefecto)}
                >
                  {usarPrecioPorDefecto ? 'Cambiar para esta entrega' : 'Usar precio de rancho'}
                </button>
              </div>

              {!usarPrecioPorDefecto && (
                <div style={{ marginTop: '0.5rem' }}>
                  <input
                    type="number"
                    inputMode="decimal"
                    step="0.01"
                    min="0"
                    placeholder={`Ej. ${precioActualRancho}`}
                    value={precioPersonalizado}
                    onChange={(e) => setPrecioPersonalizado(e.target.value)}
                  />
                </div>
              )}

              {litros && Number(litros) > 0 && (
                <div style={{ marginTop: '0.4rem', fontSize: '0.88rem', color: 'var(--verde)', fontWeight: 700 }}>
                  Subtotal estimado a cobrar:{' '}
                  {moneda(Number(litros) * (usarPrecioPorDefecto ? precioActualRancho : (Number(precioPersonalizado) || precioActualRancho)))}
                </div>
              )}
            </div>

            <label className="campo" style={{ marginTop: '0.75rem' }}>
              <span>Nota u observación (opcional)</span>
              <input
                type="text"
                placeholder="Ej. Muestra de acidez aprobada..."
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
              <button className="btn btn-pri" disabled={guardando}>
                {guardando ? 'Guardando…' : 'Registrar Entrega'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Registrar o Editar Pago de Quincena */}
      {modalPagoAbierto && pagoQuincenaSeleccionada && (
        <div className="modal-fondo" onClick={() => setModalPagoAbierto(false)}>
          <form className="modal" style={{ maxWidth: '440px' }} onClick={(e) => e.stopPropagation()} onSubmit={guardarPagoQuincena}>
            <h2>{pagoQuincenaSeleccionada.pago ? 'Editar Pago de Quincena' : 'Registrar Pago de Quincena'}</h2>
            <p className="muted small" style={{ margin: '0 0 0.85rem' }}>
              {pagoQuincenaSeleccionada.nombre} ({calculoQuincenasMes.mesNombre})
            </p>

            {/* Cuadro de resumen comparativo en el modal */}
            <div style={{
              background: '#f8faf8',
              border: '1px solid #dce8dd',
              borderRadius: '10px',
              padding: '0.85rem',
              marginBottom: '1rem',
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.35rem' }}>
                <span className="muted small">Estimado a recibir:</span>
                <strong style={{ color: 'var(--verde)' }}>{moneda(pagoQuincenaSeleccionada.totalEstimado)}</strong>
              </div>

              {montoPago && !isNaN(Number(montoPago)) && (
                <>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.35rem' }}>
                    <span className="muted small">Monto que te pagaron:</span>
                    <strong>{moneda(Number(montoPago))}</strong>
                  </div>
                  <div style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    paddingTop: '0.35rem',
                    borderTop: '1px dashed #c8d8ca',
                    fontWeight: 700,
                  }}>
                    <span className="small">Diferencia:</span>
                    <span style={{
                      color: Number(montoPago) - pagoQuincenaSeleccionada.totalEstimado === 0
                        ? '#16a34a'
                        : Number(montoPago) - pagoQuincenaSeleccionada.totalEstimado > 0
                          ? '#2563eb'
                          : '#dc2626',
                    }}>
                      {Number(montoPago) - pagoQuincenaSeleccionada.totalEstimado > 0 ? '+' : ''}
                      {moneda(Number(montoPago) - pagoQuincenaSeleccionada.totalEstimado)}
                      <small style={{ fontSize: '0.72rem', fontWeight: 500, marginLeft: '4px' }}>
                        {Number(montoPago) - pagoQuincenaSeleccionada.totalEstimado === 0
                          ? '(Exacto)'
                          : Number(montoPago) - pagoQuincenaSeleccionada.totalEstimado > 0
                            ? '(A favor)'
                            : '(Faltante)'}
                      </small>
                    </span>
                  </div>
                </>
              )}
            </div>

            <label className="campo">
              <span>Monto pagado / recibido (Lempiras) *</span>
              <input
                type="number"
                inputMode="decimal"
                step="0.01"
                min="0"
                placeholder="Ej. 8500.00"
                value={montoPago}
                onChange={(e) => setMontoPago(e.target.value)}
                required
                autoFocus
              />
            </label>

            <div className="form-grid">
              <label className="campo">
                <span>Fecha de cobro / pago *</span>
                <input
                  type="date"
                  value={fechaPago}
                  onChange={(e) => setFechaPago(e.target.value)}
                  max={hoy()}
                  required
                />
              </label>

              <label className="campo">
                <span>Método de pago</span>
                <select value={metodoPago} onChange={(e) => setMetodoPago(e.target.value)}>
                  <option value="transferencia">Transferencia bancaria</option>
                  <option value="efectivo">Efectivo</option>
                  <option value="cheque">Cheque</option>
                  <option value="otro">Otro</option>
                </select>
              </label>
            </div>

            <label className="campo">
              <span>Notas o detalle (ej. deducción por flete, cuajada...)</span>
              <input
                type="text"
                placeholder="Opcional..."
                value={notasPago}
                onChange={(e) => setNotasPago(e.target.value)}
                maxLength={200}
              />
            </label>

            <div className="acciones-form">
              {pagoQuincenaSeleccionada.pago && (
                <button
                  type="button"
                  className="btn btn-peligro"
                  style={{ marginRight: 'auto' }}
                  onClick={() => eliminarPagoQuincena(pagoQuincenaSeleccionada.pago.id)}
                  disabled={guardando}
                >
                  Eliminar
                </button>
              )}
              <button
                type="button"
                className="btn btn-sec"
                onClick={() => setModalPagoAbierto(false)}
                disabled={guardando}
              >
                Cancelar
              </button>
              <button className="btn btn-pri" disabled={guardando}>
                {guardando ? 'Guardando…' : 'Guardar Pago'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Cambiar precio por defecto del rancho */}
      {modalPrecioAbierto && (
        <div className="modal-fondo" onClick={() => setModalPrecioAbierto(false)}>
          <form className="modal" onClick={(e) => e.stopPropagation()} onSubmit={guardarPrecioDefectoRancho}>
            <h2>Precio de la Leche por Litro</h2>
            <p className="muted small">
              Define el valor en Lempiras que paga la planta, quesera o comprador por cada litro entregado.
            </p>

            <label className="campo">
              <span>Precio en Lempiras (L / litro) *</span>
              <input
                type="number"
                inputMode="decimal"
                step="0.01"
                min="0"
                placeholder="Ej. 14.50"
                value={nuevoPrecioDefecto}
                onChange={(e) => setNuevoPrecioDefecto(e.target.value)}
                required
                autoFocus
              />
            </label>

            <div className="acciones-form">
              <button
                type="button"
                className="btn btn-sec"
                onClick={() => setModalPrecioAbierto(false)}
                disabled={guardando}
              >
                Cancelar
              </button>
              <button className="btn btn-pri" disabled={guardando}>
                {guardando ? 'Guardando…' : 'Actualizar Precio'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

const MESES_LARGOS = [
  'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
  'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'
];

function sumarDiasIso(iso, dias) {
  const [y, m, d] = iso.split('-').map(Number);
  const f = new Date(y, m - 1, d);
  f.setDate(f.getDate() + Number(dias));
  const ny = f.getFullYear();
  const nm = String(f.getMonth() + 1).padStart(2, '0');
  const nd = String(f.getDate()).padStart(2, '0');
  return `${ny}-${nm}-${nd}`;
}
