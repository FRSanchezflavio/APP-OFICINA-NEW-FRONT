import {
  BrowserRouter,
  HashRouter,
  Routes,
  Route,
  Navigate,
  useLocation
} from 'react-router-dom';

import { AuthProvider, useAuth } from './context/AuthContext';
import { InformeProvider } from './context/InformeContext';
import { PageContextIAProvider } from './context/PageContextIA';

import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import Regional from './pages/Regional';
import Comisaria from './pages/Comisaria';
import EstadisticasAvanzadas from './pages/EstadisticasAvanzadas';
import GestionOperadores from './pages/GestionOperadores';
import MapaDelitos from './pages/MapaDelitos';
import MapaDelitosIA from './pages/MapaDelitosIA';
import GeneradorInformes from './pages/GeneradorInformes';
import NotificacionesErrores from './pages/NotificacionesErrores';
import PerfilOperador from './pages/PerfilOperador';
import ChatIA from './components/ChatIA';

function ProtectedRoute({ children }) {
  const { isAuthenticated } = useAuth();
  return isAuthenticated ? children : <Navigate to="/login" />;
}

function ChatIACondicional() {
  const location = useLocation();
  const { isAuthenticated } = useAuth();
  if (!isAuthenticated || location.pathname === '/login') return null;
  return <ChatIA />;
}

function App() {
  // 🔥 Detectar Electron
  const isElectron =
    typeof window !== 'undefined' &&
    window.navigator.userAgent.toLowerCase().includes('electron');

  const Router = isElectron ? HashRouter : BrowserRouter;

  return (
    <AuthProvider>
      <PageContextIAProvider>
        <InformeProvider>
          <Router>
            <Routes>
              <Route path="/login" element={<Login />} />

              <Route
                path="/"
                element={
                  <ProtectedRoute>
                    <Dashboard />
                  </ProtectedRoute>
                }
              />

              <Route
                path="/regional/:id"
                element={
                  <ProtectedRoute>
                    <Regional />
                  </ProtectedRoute>
                }
              />

              <Route
                path="/comisaria/:id"
                element={
                  <ProtectedRoute>
                    <Comisaria />
                  </ProtectedRoute>
                }
              />

              <Route
                path="/estadisticas-avanzadas"
                element={
                  <ProtectedRoute>
                    <EstadisticasAvanzadas />
                  </ProtectedRoute>
                }
              />

              <Route
                path="/operadores"
                element={
                  <ProtectedRoute>
                    <GestionOperadores />
                  </ProtectedRoute>
                }
              />

              <Route
                path="/mapa"
                element={
                  <ProtectedRoute>
                    <MapaDelitos />
                  </ProtectedRoute>
                }
              />

              <Route
                path="/mapa-ia"
                element={
                  <ProtectedRoute>
                    <MapaDelitosIA />
                  </ProtectedRoute>
                }
              />

              <Route
                path="/informe"
                element={
                  <ProtectedRoute>
                    <GeneradorInformes />
                  </ProtectedRoute>
                }
              />

              <Route
                path="/notificaciones-errores"
                element={
                  <ProtectedRoute>
                    <NotificacionesErrores />
                  </ProtectedRoute>
                }
              />

              <Route
                path="/operadores/:id/perfil"
                element={
                  <ProtectedRoute>
                    <PerfilOperador />
                  </ProtectedRoute>
                }
              />

              <Route
                path="/mi-perfil"
                element={
                  <ProtectedRoute>
                    <PerfilOperador />
                  </ProtectedRoute>
                }
              />
            </Routes>

            <ChatIACondicional />
          </Router>
        </InformeProvider>
      </PageContextIAProvider>
    </AuthProvider>
  );
}

export default App;