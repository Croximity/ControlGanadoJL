// Crea (o rota la contraseña de) el ÚNICO usuario con acceso a la app.
// Genera una contraseña aleatoria y segura y le asigna el claim { admin: true },
// que es lo que exigen las reglas de Firestore.
//
// Uso:
//   npm run crear-usuario -- correo@ejemplo.com            (crear)
//   npm run crear-usuario -- correo@ejemplo.com --rotar    (nueva contraseña)
//
// La ruta de la llave se toma de GOOGLE_APPLICATION_CREDENTIALS o de la carpeta Descargas.

import { readFileSync, existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { randomInt } from 'node:crypto';
import { initializeApp, cert } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

const RUTA_DEFECTO = join(homedir(), 'Downloads', 'controlganadojl-firebase-adminsdk-fbsvc-70c8f69d93.json');
const rutaLlave = process.env.GOOGLE_APPLICATION_CREDENTIALS || RUTA_DEFECTO;

const args = process.argv.slice(2);
const email = args.find((a) => !a.startsWith('--'));
const rotar = args.includes('--rotar');

if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
  console.error('Indica un correo válido:  npm run crear-usuario -- correo@ejemplo.com');
  process.exit(1);
}
if (!existsSync(rutaLlave)) {
  console.error(`No se encontró la llave de servicio en: ${rutaLlave}`);
  process.exit(1);
}

function generarContrasena(longitud = 20) {
  // Sin caracteres ambiguos (0/O, 1/l/I) para que sea fácil de teclear en el celular.
  const grupos = [
    'ABCDEFGHJKLMNPQRSTUVWXYZ',
    'abcdefghijkmnpqrstuvwxyz',
    '23456789',
    '!@#$%&*?-_=+',
  ];
  const todos = grupos.join('');
  const chars = grupos.map((g) => g[randomInt(g.length)]);
  while (chars.length < longitud) chars.push(todos[randomInt(todos.length)]);
  for (let i = chars.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join('');
}

initializeApp({ credential: cert(JSON.parse(readFileSync(rutaLlave, 'utf8'))) });
const auth = getAuth();

const password = generarContrasena();
let usuario;
try {
  usuario = await auth.getUserByEmail(email);
} catch (e) {
  if (e.code !== 'auth/user-not-found') throw e;
}

if (usuario && !rotar) {
  console.error(`El usuario ${email} ya existe. Usa --rotar para generar una nueva contraseña.`);
  process.exit(1);
}

if (usuario) {
  await auth.updateUser(usuario.uid, { password, disabled: false });
  await auth.revokeRefreshTokens(usuario.uid); // cierra sesiones abiertas en otros dispositivos
} else {
  usuario = await auth.createUser({ email, password, emailVerified: true, displayName: 'Administrador' });
}
await auth.setCustomUserClaims(usuario.uid, { admin: true });

console.log('\n✔ Usuario listo');
console.log('  Correo:     ', email);
console.log('  Contraseña: ', password);
console.log('  UID:        ', usuario.uid);
console.log('\n  Guarda esta contraseña en un gestor de contraseñas. No se vuelve a mostrar.\n');
