// Configura Firebase Authentication del proyecto usando la llave de servicio:
//  - Habilita el inicio de sesión con correo/contraseña
//  - DESHABILITA el registro de nuevos usuarios desde el cliente (nadie puede crear cuentas)
//  - Deshabilita que el usuario se elimine a sí mismo desde el cliente
//
// Uso:  npm run configurar-auth
// La ruta de la llave se toma de GOOGLE_APPLICATION_CREDENTIALS o de la carpeta Descargas.

import { readFileSync, existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { GoogleAuth } from 'google-auth-library';

const RUTA_DEFECTO = join(homedir(), 'Downloads', 'controlganadojl-firebase-adminsdk-fbsvc-70c8f69d93.json');
const rutaLlave = process.env.GOOGLE_APPLICATION_CREDENTIALS || RUTA_DEFECTO;

if (!existsSync(rutaLlave)) {
  console.error(`No se encontró la llave de servicio en: ${rutaLlave}`);
  process.exit(1);
}

const credenciales = JSON.parse(readFileSync(rutaLlave, 'utf8'));
const proyecto = credenciales.project_id;

const auth = new GoogleAuth({
  credentials: credenciales,
  scopes: ['https://www.googleapis.com/auth/cloud-platform'],
});
const cliente = await auth.getClient();

const base = `https://identitytoolkit.googleapis.com/admin/v2/projects/${proyecto}/config`;
const mascara = [
  'signIn.email.enabled',
  'signIn.email.passwordRequired',
  'client.permissions.disabledUserSignup',
  'client.permissions.disabledUserDeletion',
].join(',');

try {
  const { data } = await cliente.request({
    url: `${base}?updateMask=${encodeURIComponent(mascara)}`,
    method: 'PATCH',
    data: {
      signIn: { email: { enabled: true, passwordRequired: true } },
      client: { permissions: { disabledUserSignup: true, disabledUserDeletion: true } },
    },
  });
  console.log('✔ Autenticación configurada en', proyecto);
  console.log('  Correo/contraseña habilitado:', data.signIn?.email?.enabled === true);
  console.log('  Registro de usuarios deshabilitado:', data.client?.permissions?.disabledUserSignup === true);
  console.log('  Auto-eliminación deshabilitada:', data.client?.permissions?.disabledUserDeletion === true);
} catch (e) {
  console.error('✖ No se pudo configurar Auth:', e.response?.data?.error?.message || e.message);
  console.error('  Si Authentication no está iniciado, entra a la consola de Firebase > Authentication > "Comenzar".');
  process.exit(1);
}
