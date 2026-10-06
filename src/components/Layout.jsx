import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';

const LINKS = [
  { to: '/', label: 'Inicio', icon: '🏠', end: true },
  { to: '/animales', label: 'Ganado', icon: '🐄' },
  { to: '/pesaje', label: 'Pesos', icon: '⚖️' },
  { to: '/ventas', label: 'Ventas', icon: '💰' },
  { to: '/leche', label: 'Leche', icon: '🥛' },
  { to: '/sanidad', label: 'Sanidad', icon: '💉' },
  { to: '/animales/nuevo', label: 'Agregar', icon: '➕', destacado: true },
];

function useEnLinea() {
  const [enLinea, setEnLinea] = useState(navigator.onLine);
  useEffect(() => {
    const on = () => setEnLinea(true);
    const off = () => setEnLinea(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);
  return enLinea;
}

export default function Layout() {
  const { salir, usuario } = useAuth();
  const { error, perfilRancho } = useData();
  const enLinea = useEnLinea();
  const { pathname } = useLocation();

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

  const nombreRancho = perfilRancho?.nombreRancho || 'Mi Rancho';

  const [confirmarSalida, setConfirmarSalida] = useState(false);

  return (
    <div className="app">
      {/* Barra superior común / Adaptable: En PC es la barra principal con todos los enlaces; en móvil es cabecera compacta */}
      <header className="topbar">
        <div className="topbar-marca">
          <NavLink to="/" className="marca-enlace" title={`Control de Ganado JL: Rancho "${nombreRancho}"`}>
            <img src="/icon.svg" alt="" width="36" height="36" />
            <div className="marca-texto">
              <strong>Control de Ganado JL</strong>
              <small>Rancho &ldquo;{nombreRancho}&rdquo;</small>
            </div>
          </NavLink>
        </div>

        {/* Enlaces de navegación horizontal para PC / Escritorio */}
        <nav className="desktop-nav" aria-label="Navegación principal">
          {LINKS.map((l) => (
            <NavLink
              key={l.to}
              to={l.to}
              end={l.end ?? l.to === '/animales/nuevo'}
              className={({ isActive }) =>
                `desktop-link${l.destacado ? ' link-agregar' : ''}${isActive ? ' active' : ''}`
              }
            >
              <span className="link-icon" aria-hidden="true">{l.icon}</span>
              <span>{l.label}</span>
            </NavLink>
          ))}
        </nav>

        {/* Usuario y botón de salir */}
        <div className="topbar-usuario">
          {usuario?.email && (
            <span className="usuario-email" title={usuario.email}>
              👤 {usuario.email}
            </span>
          )}
          <button
            type="button"
            className="btn-cerrar-sesion"
            onClick={() => setConfirmarSalida(true)}
            aria-label="Cerrar sesión"
            title="Cerrar sesión"
          >
            <span className="btn-texto-pc">Salir</span>
            <span className="btn-icono-mobile">⎋</span>
          </button>
        </div>
      </header>

      {/* Modal de confirmación para cerrar sesión */}
      {confirmarSalida && (
        <div className="modal-fondo" onClick={() => setConfirmarSalida(false)}>
          <div className="modal" style={{ maxWidth: '400px', textAlign: 'center' }} onClick={(e) => e.stopPropagation()}>
            <div style={{ fontSize: '3rem', lineHeight: 1, marginBottom: '0.75rem' }}>
              ⚠️
            </div>
            <h2 style={{ margin: '0 0 0.5rem', fontSize: '1.35rem' }}>¿Cerrar sesión?</h2>
            <p className="muted" style={{ margin: '0 0 1.25rem', fontSize: '0.95rem' }}>
              ¿Estás seguro de que deseas salir del sistema? Deberás ingresar tus credenciales nuevamente para acceder a tu rancho.
            </p>
            <div className="acciones-form" style={{ justifyContent: 'center', gap: '0.75rem' }}>
              <button
                type="button"
                className="btn btn-sec"
                onClick={() => setConfirmarSalida(false)}
                autoFocus
              >
                Cancelar
              </button>
              <button
                type="button"
                className="btn btn-peligro"
                onClick={() => {
                  setConfirmarSalida(false);
                  salir();
                }}
              >
                Sí, cerrar sesión
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Contenido principal */}
      <main className="contenido">
        {!enLinea && (
          <div className="aviso aviso-offline">
            Sin conexión. Puedes seguir trabajando; los cambios se sincronizarán al volver la señal.
          </div>
        )}
        {error && <div className="aviso aviso-error">{error}</div>}
        <Outlet />
      </main>

      {/* Barra inferior exclusiva para celular con indicador sombreado activo */}
      <nav className="bottombar" aria-label="Navegación móvil">
        {LINKS.map((l) => (
          <NavLink
            key={l.to}
            to={l.to}
            end={l.end ?? l.to === '/animales/nuevo'}
            className={({ isActive }) =>
              `bottom-link${l.destacado ? ' link-agregar-movil' : ''}${isActive ? ' active' : ''}`
            }
          >
            <span className="bottom-icon" aria-hidden="true">{l.icon}</span>
            <span className="bottom-label">{l.label}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
