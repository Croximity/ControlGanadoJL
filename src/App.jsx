import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './context/AuthContext';
import { DataProvider, useData } from './context/DataContext';
import Layout from './components/Layout';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import Animales from './pages/Animales';
import AnimalForm from './pages/AnimalForm';
import AnimalDetalle from './pages/AnimalDetalle';
import Sanidad from './pages/Sanidad';
import TratamientoForm from './pages/TratamientoForm';
import Pesaje from './pages/Pesaje';
import Ventas from './pages/Ventas';
import Leche from './pages/Leche';
import RanchoOnboarding from './pages/RanchoOnboarding';

export default function App() {
  const { usuario, cargando } = useAuth();

  if (cargando) {
    return (
      <div className="pantalla-carga">
        <img src="/icon.svg" alt="" width="72" height="72" />
        <p>Cargando…</p>
      </div>
    );
  }

  if (!usuario) {
    return (
      <Routes>
        <Route path="*" element={<Login />} />
      </Routes>
    );
  }

  return (
    <DataProvider>
      <AppAutenticada />
    </DataProvider>
  );
}

function AppAutenticada() {
  const { perfilRancho, cargandoPerfil } = useData();

  if (cargandoPerfil) {
    return (
      <div className="pantalla-carga">
        <img src="/icon.svg" alt="" width="72" height="72" />
        <p>Cargando rancho…</p>
      </div>
    );
  }

  // Si el usuario no tiene configurado su rancho aún (primer inicio de sesión), mostrar onboarding
  if (!perfilRancho) {
    return <RanchoOnboarding />;
  }

  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Dashboard />} />
        <Route path="animales" element={<Animales />} />
        <Route path="animales/nuevo" element={<AnimalForm />} />
        <Route path="animales/:id" element={<AnimalDetalle />} />
        <Route path="animales/:id/editar" element={<AnimalForm />} />
        <Route path="pesaje" element={<Pesaje />} />
        <Route path="ventas" element={<Ventas />} />
        <Route path="leche" element={<Leche />} />
        <Route path="sanidad" element={<Sanidad />} />
        <Route path="sanidad/nuevo" element={<TratamientoForm />} />
        <Route path="sanidad/:tratId/editar" element={<TratamientoForm />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
