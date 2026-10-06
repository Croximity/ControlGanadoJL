import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { collection, doc, onSnapshot, query, setDoc, updateDoc, where } from 'firebase/firestore';
import { db } from '../firebase';
import { useAuth } from './AuthContext';

const DataContext = createContext(null);

export function DataProvider({ children }) {
  const { usuario } = useAuth();
  const [perfilRancho, setPerfilRancho] = useState(null);
  const [cargandoPerfil, setCargandoPerfil] = useState(true);

  const [animales, setAnimales] = useState([]);
  const [tratamientos, setTratamientos] = useState([]);
  const [pesos, setPesos] = useState([]);
  const [ventas, setVentas] = useState([]);
  const [entregasLeche, setEntregasLeche] = useState([]);
  const [pagosQuincenaLeche, setPagosQuincenaLeche] = useState([]);

  const [cargando, setCargando] = useState({
    animales: true,
    tratamientos: true,
    pesos: true,
    ventas: true,
    leche: true,
    pagosLeche: true,
  });
  const [error, setError] = useState('');

  // Escuchar perfil del rancho de este usuario
  useEffect(() => {
    if (!usuario?.uid) {
      setPerfilRancho(null);
      setCargandoPerfil(false);
      return;
    }
    setCargandoPerfil(true);
    const unsub = onSnapshot(
      doc(db, 'usuarios', usuario.uid),
      (docSnap) => {
        if (docSnap.exists()) {
          setPerfilRancho({ id: docSnap.id, ...docSnap.data() });
        } else {
          setPerfilRancho(null);
        }
        setCargandoPerfil(false);
      },
      (err) => {
        console.error('Error cargando perfil:', err);
        setCargandoPerfil(false);
      }
    );
    return () => unsub();
  }, [usuario?.uid]);

  // Escuchar colecciones filtradas estrictamente por usuarioId == usuario.uid
  useEffect(() => {
    if (!usuario?.uid) return;

    const uid = usuario.uid;

    const qAnimales = query(collection(db, 'animales'), where('usuarioId', '==', uid));
    const unsubA = onSnapshot(
      qAnimales,
      (snap) => {
        setAnimales(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
        setCargando((c) => ({ ...c, animales: false }));
      },
      (e) => {
        console.error(e);
        setError('No se pudieron cargar los animales: ' + e.message);
        setCargando((c) => ({ ...c, animales: false }));
      }
    );

    const qTratamientos = query(collection(db, 'tratamientos'), where('usuarioId', '==', uid));
    const unsubT = onSnapshot(
      qTratamientos,
      (snap) => {
        setTratamientos(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
        setCargando((c) => ({ ...c, tratamientos: false }));
      },
      (e) => {
        console.error(e);
        setError('No se pudieron cargar los tratamientos: ' + e.message);
        setCargando((c) => ({ ...c, tratamientos: false }));
      }
    );

    const qPesos = query(collection(db, 'pesos'), where('usuarioId', '==', uid));
    const unsubP = onSnapshot(
      qPesos,
      (snap) => {
        setPesos(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
        setCargando((c) => ({ ...c, pesos: false }));
      },
      (e) => {
        console.error(e);
        setError('No se pudieron cargar los pesos: ' + e.message);
        setCargando((c) => ({ ...c, pesos: false }));
      }
    );

    const qVentas = query(collection(db, 'ventas'), where('usuarioId', '==', uid));
    const unsubV = onSnapshot(
      qVentas,
      (snap) => {
        setVentas(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
        setCargando((c) => ({ ...c, ventas: false }));
      },
      (e) => {
        console.error(e);
        setError('No se pudieron cargar las ventas: ' + e.message);
        setCargando((c) => ({ ...c, ventas: false }));
      }
    );

    const qLeche = query(collection(db, 'entregasLeche'), where('usuarioId', '==', uid));
    const unsubL = onSnapshot(
      qLeche,
      (snap) => {
        setEntregasLeche(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
        setCargando((c) => ({ ...c, leche: false }));
      },
      (e) => {
        console.error(e);
        setError('No se pudieron cargar las entregas de leche: ' + e.message);
        setCargando((c) => ({ ...c, leche: false }));
      }
    );

    const qPagosLeche = query(collection(db, 'pagosQuincenaLeche'), where('usuarioId', '==', uid));
    const unsubPL = onSnapshot(
      qPagosLeche,
      (snap) => {
        setPagosQuincenaLeche(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
        setCargando((c) => ({ ...c, pagosLeche: false }));
      },
      (e) => {
        console.error(e);
        setError('No se pudieron cargar los pagos de leche: ' + e.message);
        setCargando((c) => ({ ...c, pagosLeche: false }));
      }
    );

    return () => {
      unsubA();
      unsubT();
      unsubP();
      unsubV();
      unsubL();
      unsubPL();
    };
  }, [usuario?.uid]);

  const actualizarPerfilRancho = async (nuevosDatos) => {
    if (!usuario?.uid) return;
    const ref = doc(db, 'usuarios', usuario.uid);
    await updateDoc(ref, nuevosDatos);
  };

  const value = useMemo(() => {
    const porId = new Map(animales.map((a) => [a.id, a]));
    const ordenados = [...animales].sort((a, b) =>
      String(a.arete).localeCompare(String(b.arete), 'es', { numeric: true })
    );
    const razas = [...new Set(animales.map((a) => a.raza).filter(Boolean))].sort();
    const ubicaciones = [...new Set(animales.map((a) => a.ubicacion).filter(Boolean))].sort();
    const productos = [...new Set(tratamientos.map((t) => t.producto).filter(Boolean))].sort();
    const aplicadores = [...new Set(tratamientos.map((t) => t.aplicadoPor).filter(Boolean))].sort();

    // Agrupación de pesajes por animal ordenados por fecha ascendente
    const pesosPorAnimal = new Map();
    for (const p of pesos) {
      if (!pesosPorAnimal.has(p.animalId)) pesosPorAnimal.set(p.animalId, []);
      pesosPorAnimal.get(p.animalId).push(p);
    }
    for (const lista of pesosPorAnimal.values()) {
      lista.sort((a, b) => a.fecha.localeCompare(b.fecha));
    }

    // Ventas mapeadas por animalId
    const ventaPorAnimal = new Map();
    for (const v of ventas) {
      ventaPorAnimal.set(v.animalId, v);
    }

    return {
      perfilRancho,
      cargandoPerfil,
      actualizarPerfilRancho,
      animales: ordenados,
      porId,
      tratamientos,
      pesos,
      pesosPorAnimal,
      ventas,
      ventaPorAnimal,
      entregasLeche,
      pagosQuincenaLeche,
      razas,
      ubicaciones,
      productos,
      aplicadores,
      cargando:
        cargandoPerfil ||
        cargando.animales ||
        cargando.tratamientos ||
        cargando.pesos ||
        cargando.ventas ||
        cargando.leche ||
        cargando.pagosLeche,
      error,
    };
  }, [
    perfilRancho,
    cargandoPerfil,
    animales,
    tratamientos,
    pesos,
    ventas,
    entregasLeche,
    pagosQuincenaLeche,
    cargando,
    error,
  ]);

  return <DataContext.Provider value={value}>{children}</DataContext.Provider>;
}

export const useData = () => useContext(DataContext);
