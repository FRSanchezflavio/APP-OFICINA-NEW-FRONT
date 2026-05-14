import { BarChart3, Users, Map, FileText, Home, Shield, ChevronLeft, ChevronRight } from 'lucide-react';

/* ===========================
   PageTitle — Serif heading for main titles
   =========================== */
export function PageTitle({ title, subtitle, className = '' }) {
  return (
    <div className={`mb-6 ${className}`}>
      <h1 className="font-serif text-3xl md:text-4xl font-bold text-brand-dark leading-tight">
        {title}
      </h1>
      {subtitle && (
        <p className="mt-1 text-sm text-text-secondary">{subtitle}</p>
      )}
    </div>
  );
}

/* ===========================
   FormInput — Text/password input with label
   =========================== */
export function FormInput({
  label,
  type = 'text',
  placeholder,
  value,
  onChange,
  id,
  required = false,
  error,
  showPasswordToggle = false,
  showPassword = false,
  onTogglePassword,
}) {
  return (
    <div className="flex flex-col gap-1.5">
      {label && (
        <label htmlFor={id} className="text-sm font-semibold text-text-primary">
          {label}
        </label>
      )}
      <div className="relative">
        <input
          type={showPasswordToggle ? (showPassword ? 'text' : 'password') : type}
          id={id}
          value={value}
          onChange={onChange}
          placeholder={placeholder}
          required={required}
          className={`w-full px-4 py-3 border-2 rounded-lg text-[15px] outline-none transition-all duration-200
            ${error
              ? 'border-state-error focus:border-state-error focus:ring-2 focus:ring-state-error/20'
              : 'border-gray-200 focus:border-brand-navy focus:ring-2 focus:ring-brand-navy/15'
            }
            placeholder:text-text-muted`}
        />
        {showPasswordToggle && (
          <button
            type="button"
            className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-text-secondary hover:text-text-primary transition-colors rounded focus:outline-none focus:ring-2 focus:ring-brand-navy/20"
            onClick={onTogglePassword}
            aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
          >
            {showPassword ? (
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-5 h-5">
                <path d="M17.94 17.94A10.94 10.94 0 0 1 12 20c-7 0-11-8-11-8a21.15 21.15 0 0 1 5.06-6.06" />
                <path d="M14.12 14.12a3 3 0 1 1-4.24-4.24" />
                <path d="M1 1l22 22" />
              </svg>
            ) : (
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-5 h-5">
                <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8S1 12 1 12z" />
                <circle cx="12" cy="12" r="3" />
              </svg>
            )}
          </button>
        )}
      </div>
      {error && (
        <p className="text-xs text-state-error mt-0.5 animate-fade-in">{error}</p>
      )}
    </div>
  );
}

/* ===========================
   PrimaryButton — Navy blue full-width button
   =========================== */
export function PrimaryButton({
  children,
  onClick,
  disabled = false,
  loading = false,
  fullWidth = false,
  type = 'button',
  variant = 'primary',
  className = '',
}) {
  const base = 'relative px-6 py-3 rounded-lg font-semibold text-[15px] transition-all duration-200 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus:ring-2 focus:ring-offset-2';

  const variants = {
    primary: 'bg-brand-navy text-white hover:bg-brand-navy-light focus:ring-brand-navy shadow-button hover:shadow-button-hover hover:-translate-y-0.5 active:translate-y-0',
    outline: 'bg-transparent text-white border-2 border-white/60 hover:bg-white/10 hover:border-white focus:ring-white',
    ghost: 'bg-transparent text-brand-navy hover:bg-brand-navy/5 focus:ring-brand-navy',
    gold: 'bg-brand-gold text-white hover:bg-brand-gold-light focus:ring-brand-gold shadow-button hover:shadow-button-hover',
  };

  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled || loading}
      className={`${base} ${variants[variant]} ${fullWidth ? 'w-full' : ''} ${className}`}
    >
      {loading ? (
        <span className="flex items-center justify-center gap-2">
          <svg className="w-4 h-4 animate-spin" viewBox="0 0 24 24" fill="none">
            <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" className="opacity-25" />
            <path d="M4 12a8 8 0 018-8" stroke="currentColor" strokeWidth="3" strokeLinecap="round" className="opacity-75" />
          </svg>
          Procesando...
        </span>
      ) : children}
    </button>
  );
}

/* ===========================
   InfoCard — Dashboard info card with icon
   =========================== */
const iconMap = {
  'estadisticas': BarChart3,
  'personal': Users,
  'mapa': Map,
  'reportes': FileText,
  'home': Home,
  'shield': Shield,
};

export function InfoCard({ icon, title, description, onClick, className = '' }) {
  const IconComponent = typeof icon === 'string' ? (iconMap[icon] || BarChart3) : icon;

  return (
    <button
      onClick={onClick}
      className={`group w-full text-left bg-white border-2 border-surface-card rounded-xl p-5 
        transition-all duration-200 hover:shadow-card-hover hover:-translate-y-0.5 
        hover:border-brand-gold/40 cursor-pointer focus:outline-none focus:ring-2 
        focus:ring-brand-gold/30 ${className}`}
    >
      <div className="flex items-start gap-4">
        <div className="flex-shrink-0 w-12 h-12 rounded-lg bg-brand-gold/10 flex items-center justify-center group-hover:bg-brand-gold/20 transition-colors">
          <IconComponent className="w-6 h-6 text-brand-gold" strokeWidth={1.8} />
        </div>
        <div className="flex-1 min-w-0">
          <h3 className="text-base font-semibold text-text-primary group-hover:text-brand-dark transition-colors">
            {title}
          </h3>
          <p className="mt-1 text-sm text-text-secondary leading-relaxed">
            {description}
          </p>
        </div>
      </div>
    </button>
  );
}

/* ===========================
   RegionalCard — Dark card with gold border
   =========================== */
const regionalIcons = {
  'Capital': (
    <svg className="w-7 h-7" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
      <circle cx="12" cy="12" r="10" />
      <path d="M12 2a15 15 0 0 1 4 10 15 15 0 0 1-4 10 15 15 0 0 1-4-10 15 15 0 0 1 4-10z" />
      <path d="M2 12h20" />
    </svg>
  ),
  'Norte': (
    <svg className="w-7 h-7" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
      <path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7z" />
      <circle cx="12" cy="9" r="2.5" />
    </svg>
  ),
  'Sur': (
    <svg className="w-7 h-7" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
      <path d="M3 21L12 3l9 18H3z" />
      <path d="M7 21L12 7l5 14" />
    </svg>
  ),
  'Este': (
    <svg className="w-7 h-7" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
      <path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z" />
    </svg>
  ),
};

export function RegionalCard({ name, onViewClick, className = '' }) {
  const icon = regionalIcons[name] || regionalIcons['Capital'];

  return (
    <div className={`bg-brand-dark border-2 border-brand-gold rounded-xl p-5 flex flex-col items-center gap-3 
      transition-all duration-200 hover:scale-[1.03] hover:shadow-card-hover ${className}`}
    >
      <div className="text-brand-gold">{icon}</div>
      <h3 className="text-white font-semibold text-lg">{name}</h3>
      <button
        onClick={onViewClick}
        className="mt-1 px-4 py-1.5 text-sm text-white border border-white/50 rounded-md 
          hover:bg-white/10 hover:border-white transition-all duration-200 cursor-pointer
          focus:outline-none focus:ring-2 focus:ring-white/30"
      >
        Ver comisarías
      </button>
    </div>
  );
}

/* ===========================
   FilterDropdown — Select dropdown for filters
   =========================== */
export function FilterDropdown({ label, options, value, onChange, multiple = false, id }) {
  if (multiple) {
    return (
      <div className="flex flex-col gap-1.5">
        {label && <label className="text-sm font-semibold text-text-primary">{label}</label>}
        <div className="border border-gray-200 rounded-lg overflow-hidden bg-white max-h-32 overflow-y-auto">
          {options.map((opt) => (
            <label
              key={opt.value}
              className="flex items-center gap-2 px-3 py-1.5 hover:bg-surface-gray cursor-pointer text-sm"
            >
              <input
                type="checkbox"
                checked={value?.includes(opt.value)}
                onChange={() => {
                  const newVal = value?.includes(opt.value)
                    ? value.filter(v => v !== opt.value)
                    : [...(value || []), opt.value];
                  onChange(newVal);
                }}
                className="rounded border-gray-300 text-brand-navy focus:ring-brand-navy"
              />
              {opt.label}
            </label>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-1.5">
      {label && <label htmlFor={id} className="text-sm font-semibold text-text-primary">{label}</label>}
      <select
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm bg-white 
          focus:border-brand-navy focus:ring-2 focus:ring-brand-navy/15 outline-none 
          transition-all duration-200 cursor-pointer appearance-none
          bg-[url('data:image/svg+xml;charset=UTF-8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%2212%22%20height%3D%2212%22%20viewBox%3D%220%200%2012%2012%22%3E%3Cpath%20fill%3D%22%23666%22%20d%3D%22M6%208L1%203h10z%22%2F%3E%3C%2Fsvg%3E')]
          bg-no-repeat bg-[right_0.75rem_center]"
      >
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>{opt.label}</option>
        ))}
      </select>
    </div>
  );
}

/* ===========================
   FilterPanel — Sidebar filter panel (Statistics page)
   =========================== */
export function FilterPanel({
  region, setRegion,
  dateRange, setDateRange,
  crimeTypes, setCrimeTypes,
  comisaria, setComisaria,
  onApply,
}) {
  const regionOptions = [
    { value: 'Capital', label: 'Capital' },
    { value: 'Norte', label: 'Norte' },
    { value: 'Sur', label: 'Sur' },
    { value: 'Este', label: 'Este' },
    { value: 'Oeste', label: 'Oeste' },
  ];

  const dateRangeOptions = [
    { value: 'ultimos-30', label: 'Últimos 30 días' },
    { value: 'este-ano', label: 'Este Año' },
    { value: 'ultimo-trimestre', label: 'Último Trimestre' },
  ];

  const crimeTypeOptions = [
    { value: 'Robo', label: 'Robo' },
    { value: 'Hurto', label: 'Hurto' },
    { value: 'Agravado', label: 'Agravado' },
    { value: 'Oeste', label: 'Oeste' },
  ];

  const comisariaOptions = [
    { value: '', label: 'Comisaría' },
    { value: 'cria-1', label: 'Cría. 1 Capital' },
    { value: 'cria-2', label: 'Cría. 2 Capital' },
    { value: 'cria-3', label: 'Cría. 3 Capital' },
    { value: 'cria-4', label: 'Cría. 4 Capital' },
  ];

  return (
    <div className="bg-white rounded-xl border border-gray-200 p-4 space-y-4 animate-slide-in-left">
      <div className="bg-brand-navy text-white text-sm font-semibold px-4 py-2 rounded-lg -mx-4 -mt-4 mb-4">
        Filtros de Datos
      </div>

      <FilterDropdown
        label="Región Policial"
        id="filter-region"
        options={regionOptions}
        value={region}
        onChange={setRegion}
      />

      <FilterDropdown
        label="Rango de Fechas"
        id="filter-date"
        options={dateRangeOptions}
        value={dateRange}
        onChange={setDateRange}
        multiple
      />

      <FilterDropdown
        label="Tipo de Delito"
        id="filter-crime"
        options={crimeTypeOptions}
        value={crimeTypes}
        onChange={setCrimeTypes}
        multiple
      />

      <FilterDropdown
        label="Comisaría"
        id="filter-comisaria"
        options={comisariaOptions}
        value={comisaria}
        onChange={setComisaria}
      />

      <PrimaryButton onClick={onApply} fullWidth variant="gold" className="!mt-5">
        Aplicar Filtros
      </PrimaryButton>
    </div>
  );
}

/* ===========================
   PoliceHeader — Top navigation bar
   =========================== */
export function PoliceHeader({ title = 'Sistema de Inteligencia', userName, userRole, onLogout }) {
  return (
    <header className="bg-brand-dark text-white shadow-header sticky top-0 z-50">
      <div className="max-w-[1400px] mx-auto px-4 md:px-6 h-16 flex items-center justify-between">
        {/* Left: Logo + Title */}
        <div className="flex items-center gap-3">
          <img
            src="/LOGOPOLICIA.png"
            alt="Policía de Tucumán"
            className="w-10 h-10 rounded-full object-cover bg-white/10 p-0.5"
          />
          <div className="hidden sm:block">
            <span className="text-xs text-white/60 tracking-wider uppercase">Policía de Tucumán</span>
            <h2 className="text-base font-semibold leading-tight">{title}</h2>
          </div>
        </div>

        {/* Right: User profile */}
        <div className="flex items-center gap-3">
          {userName && (
            <div className="hidden sm:block text-right">
              <p className="text-sm font-medium">{userRole || 'Usuario'}</p>
              <p className="text-xs text-white/70">{userName}</p>
            </div>
          )}
          <div className="relative group">
            <button 
              className="w-9 h-9 rounded-full bg-white/15 flex items-center justify-center hover:bg-white/25 transition-colors cursor-pointer"
              onClick={onLogout}
              title="Cerrar sesión"
            >
              <Users className="w-4.5 h-4.5 text-white" />
            </button>
          </div>
        </div>
      </div>
    </header>
  );
}

/* ===========================
   DataTable — Responsive table with styled header
   =========================== */
export function DataTable({ columns, data, className = '' }) {
  return (
    <div className={`overflow-x-auto rounded-xl border border-gray-200 ${className}`}>
      <table className="w-full text-sm">
        <thead>
          <tr className="bg-table-header text-white">
            {columns.map((col, i) => (
              <th
                key={i}
                className="px-4 py-3 text-left font-semibold text-xs uppercase tracking-wide whitespace-nowrap first:rounded-tl-xl last:rounded-tr-xl"
              >
                {col.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {data.map((row, rowIdx) => (
            <tr
              key={rowIdx}
              className={`border-t border-table-border transition-colors hover:bg-brand-navy/5
                ${rowIdx % 2 === 0 ? 'bg-table-row-even' : 'bg-table-row-odd'}`}
            >
              {columns.map((col, colIdx) => (
                <td key={colIdx} className="px-4 py-2.5 whitespace-nowrap text-text-primary">
                  {col.render ? col.render(row) : row[col.key]}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/* ===========================
   SidebarNav — Left sidebar navigation (Statistics page)
   =========================== */
export function SidebarNav({ activeItem, onNavigate, collapsed = false, onToggle }) {
  const items = [
    { id: 'dashboard', icon: Home, label: 'Inicio' },
    { id: 'operadores', icon: Users, label: 'Operadores' },
    { id: 'estadisticas', icon: BarChart3, label: 'Estadísticas' },
  ];

  return (
    <aside className={`bg-brand-dark text-white flex flex-col transition-all duration-300 
      ${collapsed ? 'w-16' : 'w-16'} min-h-screen`}
    >
      <nav className="flex-1 pt-4 space-y-1">
        {items.map((item) => {
          const Icon = item.icon;
          const isActive = activeItem === item.id;
          return (
            <button
              key={item.id}
              onClick={() => onNavigate(item.id)}
              title={item.label}
              className={`w-full flex items-center justify-center py-3 transition-all duration-200 cursor-pointer
                ${isActive
                  ? 'bg-white/15 text-brand-gold border-r-2 border-brand-gold'
                  : 'text-white/60 hover:text-white hover:bg-white/8'
                }`}
            >
              <Icon className="w-5 h-5" />
            </button>
          );
        })}
      </nav>
    </aside>
  );
}

/* ===========================
   StatusBadge — Status indicator
   =========================== */
export function StatusBadge({ status }) {
  const styles = {
    'En Investigación': 'bg-state-warning-light text-state-warning',
    'Resuelto': 'bg-state-success-light text-state-success',
    'Cerrado': 'bg-surface-gray text-text-secondary',
    'Activo': 'bg-state-info-light text-state-info',
  };

  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${styles[status] || styles['Activo']}`}>
      {status}
    </span>
  );
}
