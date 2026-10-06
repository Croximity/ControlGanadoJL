/**
 * Comprime y redimensiona una imagen a formato JPEG en base64 (Data URL).
 * Ideal para optimizar fotos tomadas con la cámara del celular antes de
 * guardarlas directamente en Firestore o enviar por red celular.
 *
 * @param {File|Blob} archivo - Archivo de imagen o blob proveniente de cámara/galería
 * @param {Object} opciones
 * @param {number} [opciones.maxAncho=1280] - Ancho máximo en px
 * @param {number} [opciones.maxAlto=1280] - Alto máximo en px
 * @param {number} [opciones.calidad=0.72] - Calidad JPEG (0.0 a 1.0)
 * @returns {Promise<string>} Data URL base64 optimizada
 */
export async function comprimirImagen(archivo, { maxAncho = 1280, maxAlto = 1280, calidad = 0.72 } = {}) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('No se pudo leer la imagen'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Formato de imagen no soportado'));
      img.onload = () => {
        let ancho = img.width;
        let alto = img.height;

        if (ancho > maxAncho || alto > maxAlto) {
          const escala = Math.min(maxAncho / ancho, maxAlto / alto);
          ancho = Math.round(ancho * escala);
          alto = Math.round(alto * escala);
        }

        const canvas = document.createElement('canvas');
        canvas.width = ancho;
        canvas.height = alto;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('No se pudo inicializar canvas'));
          return;
        }

        // Fondo blanco por si hay transparencias PNG
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, ancho, alto);
        ctx.drawImage(img, 0, 0, ancho, alto);

        // Exportar como JPEG comprimido
        const dataUrl = canvas.toDataURL('image/jpeg', calidad);
        resolve(dataUrl);
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(archivo);
  });
}
