import { createContext, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithEmailAndPassword, signOut } from 'firebase/auth';
import { auth } from '../firebase';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [usuario, setUsuario] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    return onAuthStateChanged(auth, async (u) => {
      if (!u) {
        setUsuario(null);
        setCargando(false);
        return;
      }
      // Solo se permite el usuario con el claim "admin" (creado con el script).
      const token = await u.getIdTokenResult();
      if (token.claims.admin !== true) {
        setError('Esta cuenta no tiene acceso.');
        await signOut(auth);
        setUsuario(null);
      } else {
        setUsuario(u);
      }
      setCargando(false);
    });
  }, []);

  const entrar = async (email, password) => {
    setError('');
    await signInWithEmailAndPassword(auth, email.trim(), password);
  };

  const salir = () => signOut(auth);

  return (
    <AuthContext.Provider value={{ usuario, cargando, entrar, salir, error, setError }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
