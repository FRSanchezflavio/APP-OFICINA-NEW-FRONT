import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import {
  PoliceHeader,
  PageTitle,
  InfoCard,
  RegionalCard,
} from '../components/sic/index';
import { BarChart3, Users, Map, FileText } from 'lucide-react';

function Dashboard() {
  const navigate = useNavigate();
  const { user, logout } = useAuth();

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const infoCards = [
    {
      icon: BarChart3,
      title: 'Estadísticas Avanzadas',
      description: 'Análisis detallado de datos delictuales y tendencias con gráficos interactivos.',
      path: '/estadisticas-avanzadas',
    },
    {
      icon: Users,
      title: 'Gestión de Personal',
      description: 'Administración de recursos humanos, asignaciones y roles.',
      path: '/operadores',
    },
    {
      icon: Map,
      title: 'Mapa del Delito',
      description: 'Visualización geográfica de incidentes, puntos calientes y rutas.',
      path: '/mapa',
    },
    {
      icon: FileText,
      title: 'Reportes de Inteligencia',
      description: 'Generación y consulta de informes clasificados y análisis estratégicos.',
      path: '/informe',
    },
  ];

  const regionales = ['Capital', 'Norte', 'Sur', 'Este'];

  return (
    <div className="min-h-screen bg-surface-gray flex flex-col">
      {/* Header */}
      <PoliceHeader
        title="Sistema de Inteligencia"
        userName={user?.nombre || 'A. Rossi'}
        userRole={user?.rol || 'Comisario General'}
        onLogout={handleLogout}
      />

      {/* Main Content */}
      <main className="flex-1 max-w-[1200px] mx-auto w-full px-4 md:px-6 py-8 animate-fade-in">
        {/* Dashboard Title */}
        <PageTitle title="Tablero de Mando de Inteligencia" />

        {/* Info Cards Grid */}
        <section className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-10">
          {infoCards.map((card) => (
            <InfoCard
              key={card.title}
              icon={card.icon}
              title={card.title}
              description={card.description}
              onClick={() => navigate(card.path)}
            />
          ))}
        </section>

        {/* Regionales Section */}
        <section className="mb-10">
          <h2 className="text-2xl font-bold text-text-primary mb-5">Regionales</h2>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {regionales.map((name) => (
              <RegionalCard
                key={name}
                name={name}
                onViewClick={() => navigate(`/regional/${name.toLowerCase()}`)}
              />
            ))}
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="bg-white border-t border-gray-200 py-4 text-center">
        <p className="text-xs text-text-secondary">
          © {new Date().getFullYear()} Policía de Tucumán - Todos los derechos reservados
        </p>
      </footer>
    </div>
  );
}

export default Dashboard;
