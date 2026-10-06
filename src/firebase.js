import { initializeApp } from 'firebase/app';
import { getAuth, browserLocalPersistence, setPersistence } from 'firebase/auth';
import {
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
} from 'firebase/firestore';

// La configuración web de Firebase es pública por diseño (no es un secreto).
// La seguridad real la dan las reglas de Firestore + el usuario único con claim "admin".
// NUNCA coloques aquí la llave de servicio (firebase-adminsdk ... .json).
const firebaseConfig = {
  apiKey: 'AIzaSyCbMtW8KC3XEXDqrbRbUVEO9hRhmLrsfZU',
  authDomain: 'controlganadojl.firebaseapp.com',
  projectId: 'controlganadojl',
  storageBucket: 'controlganadojl.firebasestorage.app',
  messagingSenderId: '948849065600',
  appId: '1:948849065600:web:0ba177dc65d7ed3751f065',
};

export const app = initializeApp(firebaseConfig);

export const auth = getAuth(app);
setPersistence(auth, browserLocalPersistence);

// Caché local persistente: la app sigue funcionando sin señal (en el potrero)
// y sincroniza los cambios cuando vuelve la conexión.
export const db = initializeFirestore(app, {
  localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
});
