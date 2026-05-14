import { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import {
  PoliceHeader,
  SidebarNav,
  FilterPanel,
  DataTable,
  StatusBadge,
} from '../components/sic/index';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend,
  ResponsiveContainer, Cell,
} from 'recharts';

/* ===========================
   MOCK DATA
   =========================== */
const chartData = [
  { tipo: 'Robo', actual: 382, anterior: 158 },
  { tipo: 'Hurto', actual: 200, anterior: 138 },
  { tipo: 'Robo Agravado', actual: 78, anterior: 78 },
  { tipo: 'Tentativa de Robo', actual: 50, anterior: 34 },
  { tipo: 'Homicidio', actual: 1, anterior: 1 },
];

const incidentsData = [
  { id: '130001', fecha: '2024-05-15', tipo: 'Hurto Simple', comisaria: 'Cría. 1 Capital', ubicacion: 'Av. Aconquija 1200', estado: 'En Investigación', oficial: 'Sargento Pérez L.' },
  { id: '130002', fecha: '2024-05-15', tipo: 'Hurto Simple', comisaria: 'Cría. 1 Capital', ubicacion: 'Av. Aconquija 1200', estado: 'En Investigación', oficial: 'Sargento Pérez L.' },
  { id: '130003', fecha: '2024-05-15', tipo: 'Robo Agravado', comisaria: 'Cría. 1 Capital', ubicacion: 'Av. Aconquija 1200', estado: 'En Investigación', oficial: 'Sargento Pérez L.' },
  { id: '130004', fecha: '2024-05-15', tipo: 'Hurto Simple', comisaria: 'Cría. 1 Capital', ubicacion: 'Av. Aconquija 1200', estado: 'En Investigación', oficial: 'Sargento Pérez L.' },
  { id: '130005', fecha: '2024-05-15', tipo: 'Hurto Simple', comisaria: 'Cría. 1 Capital', ubicacion: 'Av. Aconquija 1200', estado: 'En Investigación', oficial: 'Sargento Pérez L.' },
  { id: '130007', fecha: '2024-05-15', tipo: 'Hurto Simple', comisaria: 'Cría. 1 Capital', ubicacion: 'Av. Aconquija 1200', estado: 'En Investigación', oficial: 'Sargento Pérez L.' },
  { id: '130008', fecha: '2024-05-15', tipo: 'Hurto Simple', comisaria: 'Cría. 1 Capital', ubicacion: 'Av. Aconquija 1200', estado: 'En Investigación', oficial: 'Sargento Pérez L.' },
  { id: '130209', fecha: '2024-05-15', tipo: 'Hurto Simple', comisaria: 'Cría. 1 Capital', ubicacion: 'Av. Aconquija 1200', estado: 'En Investigación', oficial: 'Sargento Pérez L.' },
  { id: '130210', fecha: '2024-05-15', tipo: 'Robo Agravado', comisaria: 'Cría. 1 Capital', ubicacion: 'Av. Aconquija 1200', estado: 'En Investigación', oficial: 'Sargento Pérez L.' },
  { id: '130112', fecha: '2024-05-15', tipo: 'Hurto Simple', comisaria: 'Cría. 1 Capital', ubicacion: 'Av. Aconquija 1200', estado: 'En Investigación', oficial: 'Sargento Pérez L.' },
];

const operatorStats = [
  { operador: 'Sargento Pérez', casos: 45, resueltos: 32 },
  { operador: 'Oficial López', casos: 38, resueltos: 28 },
  { operador: 'Cabo Martínez', casos: 29, resueltos: 21 },
];

const regionalSummary = [
  { region: 'Capital', robos: 120, hurtos: 85, agravados: 22 },
  { region: 'Norte', robos: 95, hurtos: 62, agravados: 15 },
  { region: 'Sur', robos: 88, hurtos: 71, agravados: 18 },
  { region: 'Este', robos: 79, hurtos: 45, agravados: 11 },
];

/* ===========================
   CUSTOM TOOLTIP
   =========================== */
function CustomTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-white rounded-lg shadow-lg border border-gray-200 p-3 text-sm">
      <p className="font-semibold text-text-primary mb-1">{label}</p>
      {payload.map((entry, i) => (
        <p key={i} style={{ color: entry.color }}>
          {entry.name}: <span className="font-semibold">{entry.value}</span>
        </p>
      ))}
    </div>
  );
}

/* ===========================
   CUSTOM BAR LABEL
   =========================== */
function renderBarLabel(props) {
  const { x, y, width, value } = props;
  return (
    <text x={x + width / 2} y={y - 6} textAnchor="middle" className="text-xs fill-text-secondary font-medium">
      {value}
    </text>
  );
}

/* ===========================
   MAIN COMPONENT
   =========================== */
function EstadisticasAvanzadas() {
  const navigate = useNavigate();
  const { user, logout } = useAuth();

  // Filter state
  const [region, setRegion] = useState('Capital');
  const [dateRange, setDateRange] = useState(['ultimos-30']);
  const [crimeTypes, setCrimeTypes] = useState(['Robo', 'Hurto']);
  const [comisaria, setComisaria] = useState('');
  const [sidebarOpen, setSidebarOpen] = useState(true);

  // Table columns
  const incidentColumns = useMemo(() => [
    { key: 'id', header: 'N° Incidente' },
    { key: 'fecha', header: 'Fecha' },
    { key: 'tipo', header: 'Tipo de Delito' },
    { key: 'comisaria', header: 'Comisaría' },
    { key: 'ubicacion', header: 'Ubicación' },
    {
      key: 'estado',
      header: 'Estado',
      render: (row) => <StatusBadge status={row.estado} />,
    },
    { key: 'oficial', header: 'Oficial a Cargo' },
  ], []);

  const operatorColumns = useMemo(() => [
    { key: 'operador', header: 'Operador' },
    { key: 'casos', header: 'Casos' },
    { key: 'resueltos', header: 'Resueltos' },
  ], []);

  const regionalColumns = useMemo(() => [
    { key: 'region', header: 'Región' },
    { key: 'robos', header: 'Robos' },
    { key: 'hurtos', header: 'Hurtos' },
    { key: 'agravados', header: 'Agravados' },
  ], []);

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const handleNavigation = (id) => {
    if (id === 'dashboard') navigate('/');
    else if (id === 'operadores') navigate('/operadores');
  };

  return (
    <div className="min-h-screen bg-surface-gray flex flex-col">
      {/* Header */}
      <PoliceHeader
        title="Sistema de Estadísticas - Policía de Tucumán"
        userName={user?.nombre || 'A. Rossi'}
        userRole={user?.rol || 'Comisario General'}
        onLogout={handleLogout}
      />

      {/* Body: Sidebar + Main */}
      <div className="flex flex-1">
        {/* Left Sidebar Nav */}
        <SidebarNav
          activeItem="estadisticas"
          onNavigate={handleNavigation}
        />

        {/* Content Area */}
        <div className="flex flex-1 min-w-0">
          {/* Filters Panel (collapsible on mobile) */}
          <aside className={`hidden md:block w-56 flex-shrink-0 p-4 border-r border-gray-200 bg-white transition-all duration-300`}>
            <FilterPanel
              region={region}
              setRegion={setRegion}
              dateRange={dateRange}
              setDateRange={setDateRange}
              crimeTypes={crimeTypes}
              setCrimeTypes={setCrimeTypes}
              comisaria={comisaria}
              setComisaria={setComisaria}
              onApply={() => console.log('Filtros aplicados:', { region, dateRange, crimeTypes, comisaria })}
            />
          </aside>

          {/* Mobile filter toggle */}
          <button
            className="md:hidden fixed bottom-4 left-20 z-40 bg-brand-gold text-white px-4 py-2 rounded-full shadow-lg"
            onClick={() => setSidebarOpen(s => !s)}
          >
            Filtros
          </button>

          {/* Mobile filter drawer */}
          {sidebarOpen && (
            <div className="md:hidden fixed inset-0 z-50 bg-black/50" onClick={() => setSidebarOpen(false)}>
              <div className="absolute left-16 top-0 bottom-0 w-64 bg-white p-4 overflow-y-auto" onClick={e => e.stopPropagation()}>
                <FilterPanel
                  region={region}
                  setRegion={setRegion}
                  dateRange={dateRange}
                  setDateRange={setDateRange}
                  crimeTypes={crimeTypes}
                  setCrimeTypes={setCrimeTypes}
                  comisaria={comisaria}
                  setComisaria={setComisaria}
                  onApply={() => { setSidebarOpen(false); }}
                />
              </div>
            </div>
          )}

          {/* Main Content */}
          <main className="flex-1 p-4 md:p-6 overflow-x-hidden animate-fade-in">
            {/* Chart Section */}
            <section className="bg-white rounded-xl border border-gray-200 p-4 md:p-6 mb-6 shadow-card">
              <h2 className="text-lg font-bold text-text-primary mb-4">
                Comparativa de Tipos de Delito (Último Mes)
              </h2>
              <div className="w-full h-[320px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData} barGap={4} barCategoryGap="20%">
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                    <XAxis
                      dataKey="tipo"
                      tick={{ fontSize: 12, fill: '#666' }}
                      axisLine={{ stroke: '#E2E8F0' }}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fontSize: 12, fill: '#666' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip content={<CustomTooltip />} />
                    <Legend
                      wrapperStyle={{ fontSize: 12, paddingTop: 8 }}
                    />
                    <Bar
                      dataKey="actual"
                      name="Período Actual"
                      fill="#8B1A1A"
                      radius={[4, 4, 0, 0]}
                      label={renderBarLabel}
                    />
                    <Bar
                      dataKey="anterior"
                      name="Período Anterior"
                      fill="#9E9E9E"
                      radius={[4, 4, 0, 0]}
                      label={renderBarLabel}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>

            {/* Incidents Table */}
            <section className="mb-6">
              <h2 className="text-lg font-bold text-text-primary mb-4">
                Incidentes Recientes y Detalles
              </h2>
              <DataTable columns={incidentColumns} data={incidentsData} />
            </section>

            {/* Bottom Tables Row */}
            <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Operator Stats */}
              <div>
                <h3 className="text-base font-bold text-text-primary mb-3">
                  Estadísticas por Operador
                </h3>
                <DataTable columns={operatorColumns} data={operatorStats} />
              </div>

              {/* Regional Summary */}
              <div>
                <h3 className="text-base font-bold text-text-primary mb-3">
                  Resumen Regional
                </h3>
                <DataTable columns={regionalColumns} data={regionalSummary} />
              </div>
            </section>
          </main>
        </div>
      </div>
    </div>
  );
}

export default EstadisticasAvanzadas;
