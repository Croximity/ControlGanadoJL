import { useState } from 'react';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db } from '../firebase';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';

export default function RanchoOnboarding() {
  const { usuario } = useAuth();
  const { refrescarPerfil } = useData();
  const [nombreRancho, setNombreRancho] = useState('');
  const [precioLeche, setPrecioLeche] = useState('14.00'); // Precio sugerido en Lempiras por litro en Honduras
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState('');

  const onSubmit = async (e) => {
    e.preventDefault();
    const nombre = nombreRancho.trim();
    if (!nombre) {
      return setError('Por favor escribe el nombre de tu rancho o finca.');
    }

    setGuardando(true);
    setError('');
    try {
      const precioNum = precioLeche ? Number(String(precioLeche).replace(',', '.')) : 0;
      await setDoc(doc(db, 'usuarios', usuario.uid), {
        nombreRancho: nombre,
        precioLechePorLitro: Number.isFinite(precioNum) && precioNum >= 0 ? precioNum : 0,
        usuarioId: usuario.uid,
        creadoEn: serverTimestamp(),
        actualizadoEn: serverTimestamp(),
      });
      if (refrescarPerfil) await refrescarPerfil();
    } catch (err) {
      console.error(err);
      setError('No se pudo guardar la información del rancho: ' + err.message);
      setGuardando(false);
    }
  };

  return (
    <div className="login" style={{ minHeight: '100dvh', padding: '1rem' }}>
      <form className="login-card" style={{ maxWidth: '440px' }} onSubmit={onSubmit}>
        <div style={{ textAlign: 'center' }}>
          <img src="/icon.svg" alt="" width="80" height="80" style={{ margin: '0 auto 0.5rem' }} />
          <h1 style={{ fontSize: '1.45rem', marginBottom: '0.35rem' }}>¡Bienvenido a Control de Ganado JL!</h1>
          <p className="muted small" style={{ margin: 0 }}>
            Para comenzar a organizar tu ganado, indícanos el nombre de tu propiedad.
          </p>
        </div>

        <label className="campo" style={{ marginTop: '0.5rem' }}>
          <span>Nombre de tu Rancho / Finca / Hacienda *</span>
          <input
            type="text"
            placeholder="Ej. Rancho San Rafael, Finca El Roble..."
            value={nombreRancho}
            onChange={(e) => setNombreRancho(e.target.value)}
            maxLength={100}
            required
            autoFocus
          />
        </label>

        <label className="campo">
          <span>Precio de leche por litro (Lempiras - L)</span>
          <input
            type="number"
            inputMode="decimal"
            step="0.01"
            min="0"
            placeholder="Ej. 14.50"
            value={precioLeche}
            onChange={(e) => setPrecioLeche(e.target.value)}
          />
          <small className="muted">
            Este precio se usará por defecto para calcular tus pagos quincenales (puedes cambiarlo después).
          </small>
        </label>

        {error && <div className="aviso aviso-error">{error}</div>}

        <button className="btn btn-pri btn-block" style={{ marginTop: '0.5rem' }} disabled={guardando}>
          {guardando ? 'Guardando...' : 'Comenzar a usar el sistema →'}
        </button>
      </form>
    </div>
  );
}
