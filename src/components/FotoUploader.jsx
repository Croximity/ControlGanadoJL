import { useRef, useState } from 'react';
import { comprimirImagen } from '../utils/imageCompressor';

/**
 * Componente para subir y gestionar múltiples fotografías de un animal.
 * Soporta cámara directa (con apertura en bucle/una tras otra) o selección múltiple desde galería.
 */
export default function FotoUploader({ fotos = [], onChange, disabled, maxFotos = 2 }) {
  const [procesando, setProcesando] = useState(false);
  const [error, setError] = useState('');
  const camaraInputRef = useRef(null);
  const galeriaInputRef = useRef(null);

  // Aseguramos que fotos sea siempre un array
  const listaFotos = Array.isArray(fotos) ? fotos : fotos ? [fotos] : [];
  const limiteAlcanzado = listaFotos.length >= maxFotos;

  const agregarFotos = async (archivos) => {
    if (!archivos || archivos.length === 0) return;
    setError('');
    setProcesando(true);
    try {
      const nuevas = [];
      for (const archivo of archivos) {
        // Límite de seguridad: máximo 2 fotos por animal
        if (listaFotos.length + nuevas.length >= maxFotos) {
          setError(`Se ha alcanzado el límite máximo de ${maxFotos} fotos por animal.`);
          break;
        }
        const dataUrl = await comprimirImagen(archivo, {
          maxAncho: 1000,
          maxAlto: 1000,
          calidad: 0.70,
        });
        nuevas.push(dataUrl);
      }
      if (nuevas.length > 0) {
        onChange([...listaFotos, ...nuevas]);
      }
    } catch (err) {
      console.error(err);
      setError('Error al procesar la(s) imagen(es): ' + (err.message || 'Intenta con otra'));
    } finally {
      setProcesando(false);
    }
  };

  const onCamaraChange = (e) => {
    const file = e.target.files?.[0];
    if (file) {
      agregarFotos([file]);
    }
    e.target.value = '';
  };

  const onGaleriaChange = (e) => {
    const files = Array.from(e.target.files || []);
    if (files.length > 0) {
      agregarFotos(files);
    }
    e.target.value = '';
  };

  const quitarFoto = (index) => {
    const copia = listaFotos.filter((_, idx) => idx !== index);
    onChange(copia);
  };

  const hacerPrincipal = (index) => {
    if (index === 0) return;
    const item = listaFotos[index];
    const sinItem = listaFotos.filter((_, idx) => idx !== index);
    onChange([item, ...sinItem]);
  };

  return (
    <div className="foto-uploader-multiple">
      {/* Input oculto para cámara directa (móvil) */}
      <input
        type="file"
        ref={camaraInputRef}
        accept="image/*"
        capture="environment"
        style={{ display: 'none' }}
        onChange={onCamaraChange}
        disabled={disabled || procesando || limiteAlcanzado}
      />

      {/* Input oculto para galería con múltiple selección */}
      <input
        type="file"
        ref={galeriaInputRef}
        accept="image/*"
        multiple
        style={{ display: 'none' }}
        onChange={onGaleriaChange}
        disabled={disabled || procesando || limiteAlcanzado}
      />

      {listaFotos.length === 0 ? (
        <div className="foto-placeholder-multiple">
          <span className="foto-placeholder-icono">📷</span>
          <span>Sin fotografías registradas</span>
          <small className="muted">Puedes tomar foto o seleccionar hasta 2 de tu galería</small>
        </div>
      ) : (
        <div className="galeria-preview-grid">
          {listaFotos.map((imgSrc, idx) => (
            <div key={idx} className={`foto-preview-item ${idx === 0 ? 'foto-principal' : ''}`}>
              <img src={imgSrc} alt={`Foto ${idx + 1}`} />
              {idx === 0 && <span className="etiqueta-principal">Principal</span>}
              <div className="foto-item-acciones">
                {idx !== 0 && (
                  <button
                    type="button"
                    className="btn-hacer-principal"
                    onClick={() => hacerPrincipal(idx)}
                    disabled={disabled || procesando}
                    title="Definir como foto principal"
                  >
                    ⭐
                  </button>
                )}
                <button
                  type="button"
                  className="btn-quitar-foto-item"
                  onClick={() => quitarFoto(idx)}
                  disabled={disabled || procesando}
                  title="Eliminar foto"
                >
                  ✕
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="foto-botones mt-xs">
        <button
          type="button"
          className="btn btn-sec btn-sm"
          onClick={() => camaraInputRef.current?.click()}
          disabled={disabled || procesando || limiteAlcanzado}
        >
          📸 {procesando ? 'Procesando…' : 'Tomar foto'}
        </button>
        <button
          type="button"
          className="btn btn-sec btn-sm"
          onClick={() => galeriaInputRef.current?.click()}
          disabled={disabled || procesando || limiteAlcanzado}
        >
          🖼️ {limiteAlcanzado ? 'Límite alcanzado' : 'Galería'}
        </button>
        {listaFotos.length > 0 && (
          <button
            type="button"
            className="btn btn-sm btn-peligro"
            onClick={() => onChange([])}
            disabled={disabled || procesando}
          >
            Quitar todas ({listaFotos.length})
          </button>
        )}
      </div>

      <small className="muted text-center d-block">
        {listaFotos.length} de {maxFotos} fotos permitidas · {listaFotos.length === 0 ? 'Máximo 2 fotos por animal para ahorrar espacio' : 'La primera foto es la principal'}
      </small>

      {error && <small className="error-txt d-block text-center">{error}</small>}
    </div>
  );
}
