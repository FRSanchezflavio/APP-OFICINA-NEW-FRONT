import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import api from '../services/api';
import socketService from '../services/socket';
import { usePageContextIA } from '../context/PageContextIA';
import { ArrowLeft, Filter, AlertCircle, CheckCircle, Clock, Calendar, Trash2, FileText, ChevronDown, ChevronUp } from 'lucide-react';
import './Comisaria.css';

// Mapa de validación delito-modus operandi
const VALIDACIONES_DELITO_MODUS = {
    'HURTO': ['PUNGA', 'MECHERA', 'OPORTUNISTA', 'HURTO_MOTOVEHICULO', 'HURTO_AUTOMOTOR', 'ESCALAMIENTO', 'INHIBIDOR_ALARMAS', 'VIUDA_NEGRA'],
    'TENTATIVA_DE_HURTO': ['PUNGA', 'MECHERA', 'OPORTUNISTA', 'HURTO_MOTOVEHICULO', 'HURTO_AUTOMOTOR', 'ESCALAMIENTO', 'INHIBIDOR_ALARMAS', 'VIUDA_NEGRA'],
    'TENTATIVAS_DE_HURTO': ['PUNGA', 'MECHERA', 'OPORTUNISTA', 'HURTO_MOTOVEHICULO', 'HURTO_AUTOMOTOR', 'ESCALAMIENTO', 'INHIBIDOR_ALARMAS', 'VIUDA_NEGRA'],
    'ROBO': ['ARREBATO', 'ROBO_MOTOVEHICULO', 'ROBO_TRANSFORMADORES_(EDET)', 'ROBO_AUTOMOTOR', 'PIRANA (4 O MAS DELINCUENTES)', 'CLAVERO_AUTOS', 'BOQUETERO', 'ROMPE_VIDRIO', 'OPORTUNISTA', 'ESCRUCHE', 'SALIDERA'],
    'TENTATIVA_DE_ROBO': ['ARREBATO', 'ROBO_MOTOVEHICULO', 'ROBO_TRANSFORMADORES_(EDET)', 'ROBO_AUTOMOTOR', 'PIRANA (4 O MAS DELINCUENTES)', 'CLAVERO_AUTOS', 'BOQUETERO', 'ROMPE_VIDRIO', 'OPORTUNISTA', 'ESCRUCHE', 'SALIDERA'],
    'TENTATIVAS_DE_ROBO': ['ARREBATO', 'ROBO_MOTOVEHICULO', 'ROBO_TRANSFORMADORES_(EDET)', 'ROBO_AUTOMOTOR', 'PIRANA (4 O MAS DELINCUENTES)', 'CLAVERO_AUTOS', 'BOQUETERO', 'ROMPE_VIDRIO', 'OPORTUNISTA', 'ESCRUCHE', 'SALIDERA'],
    'ROBO_AGRAVADO': ['ASALTANTE', 'ASALTANTES_EN_BANDA', 'ENTRADERA', 'ARIETE'],
    'TENTATIVA_DE_ROBO_AGRAVADO': ['ASALTANTE', 'ASALTANTES_EN_BANDA', 'ENTRADERA', 'ARIETE'],
    'TENTATIVAS_DE_ROBO_AGRAVADO': ['ASALTANTE', 'ASALTANTES_EN_BANDA', 'ENTRADERA', 'ARIETE']
};

const DELITOS_OPCIONES = Object.keys(VALIDACIONES_DELITO_MODUS);

// Mapa de validación lugar_hecho → detalle_lugar
const VALIDACIONES_LUGAR_DETALLE = {
     'VIVIENDA': ['CASA', 'DEPARTAMENTO', 'COUNTRY', 'COUNTRIES', 'EDIFICIO', 'PATIO', 'FONDO', 'GARAGE', 'COCHERA', 'TERRAZA', 'SOTANO', 'INTERIOR', 'EXTERIOR','HALL', 'GALERIA', 'PATIO', 'PENSION', 'KIOSKO', 'FINCA', 'CRIADERO', 'DESPENSA'],
    'VIA_PUBLICA': ['CALLE', 'GARITA', 'AVENIDA', 'ESQUINA', 'VEREDA', 'PLAZA', 'PLAZOLETA', 'PARQUE', 'PEATONAL', 'SEMAFORO', 'PARADA_DE_COLECTIVOS', 'ROTONDA', 'AUTOPISTA', 'RUTA', 'VIAS_FERREAS', 'BALDIO', 'DESCAMPADO', 'TERRENO_VALDIO', 'VENDEDOR/A_AMBULANTE', 'PARADA_DE_COLECTIVOS', 'AUTO_RURAL', 'PARADOR'],
    'COMERCIO': ['SUPERMERCADO', 'MINISERVICE', 'CONSTRUCTORA', 'DESPENSA', 'DRUGSTORE', 'KIOSKO', 'FARMACIA', 'PANADERIA', 'CARNICERIA', 'VERDULERIA', 'FERRETERIA', 'CORRALON', 'LIBRERIA', 'MERCERIA', 'PINTURERIA', 'VETERINARIA', 'GOMERIA', 'ESTACION_DE_SERVICIO', 'LAVADERO_VEHICULOS', 'PELUQUERIA', 'JOYERIA/RELOJERIA', 'LOCAL_VENTA_DE_ARTICULOS_VARIOS', 'LOCAL_VENTA_DE_ELECTRONICA', 'LOCAL_VENTA_DE_INFORMATICA', 'LOCAL_VENTA_DE_REPUESTOS_AUTOMOTOR', 'LOCAL_VENTA_DE_REPUESTOS_MOTOVEHICULOS', 'LOCAL_VENTA-REPARACION_DE_CELULARES', 'LOCAL_VENTAS_DE_ROPA', 'HELADERIA', 'POLLERIA', 'ROTISERIA', 'RESTORANT', 'BAR', 'LOCAL_DE_COMIDAS_RAPIDAS', 'VIVERO', 'FORRAJERIA', 'SEXSHOP', 'ESTETICA', 'ZAPATERIA', 'TALLER', 'TALLER_MECANICO_DE_AUTOMOTORES', 'TALLER_MECANICO_DE_MOTOVEHICULOS', 'METALURGICA', 'CARPINTERIA', 'DESARMADERO', 'FRACCIONADORA', 'DISTRIBUIDORA', 'CONCESIONARIO_DE_AUTOMOTORES', 'CINE', 'TEATRO', 'CIRCO', 'LOCAL_BAILABLE', 'CASINO', 'SALON_DE_FIESTA', 'QUINIELA', 'ESTACIONAMIENTO', 'OFICINA', 'DEPOSITO', 'MERCOFRUT', 'MERCADO_EN_GENERAL', 'GIMNASIO', 'SHOPPING', 'PARADOR', 'GALERIA', 'CYBER_CAFE', 'CIBER_CAFE', 'PAGO_FACIL', 'RAPIPAGO', 'COCHERA', 'CAJERO_AUTOMATICO', 'CAJERO'],
    'ESTABLECIMIENTO_EDUCATIVO_PUBLICO': ['ESCUELA_PRIMARIA', 'ESCUELA_SECUNDARIA', 'PARROQUIA', 'ESCUELA_TECNICA', 'ESCUELA_ESPECIAL', 'ESCUELA_DE_OFICIOS', 'COLEGIO_PRIMARIO', 'COLEGIO_SECUNDARIO', 'JARDIN_DE_INFANTES', 'UNIVERSIDAD', 'INSTITUTO', 'ESTACIONAMIENTO', 'PATIO'],
    'ESTABLECIMIENTO_EDUCATIVO_PRIVADO': ['ESCUELA_PRIMARIA', 'ESCUELA_SECUNDARIA', 'PARROQUIA', 'ESCUELA_TECNICA', 'ESCUELA_ESPECIAL', 'ESCUELA_DE_OFICIOS', 'COLEGIO_PRIMARIO', 'COLEGIO_SECUNDARIO', 'JARDIN_DE_INFANTES', 'UNIVERSIDAD', 'INSTITUTO', 'ESTACIONAMIENTO', 'PATIO'],
    'ESTABLECIMIENTO_PUBLICO_SALUD': ['HOSPITAL', 'CLINICA', 'SANATORIO', 'MATERNIDAD', 'CAPS', 'CENTRO_MEDICO', 'CONSULTORIO', 'CONSULTORIO_ODONTOLOGICO', 'GERIATRICO', 'ESTACIONAMIENTO', 'PATIO'],
    'ESTABLECIMIENTO_PRIVADO_DE_SALUD': ['HOSPITAL', 'CLINICA', 'SANATORIO', 'MATERNIDAD', 'CAPS', 'CENTRO_MEDICO', 'CONSULTORIO', 'CONSULTORIO_ODONTOLOGICO', 'GERIATRICO', 'ESTACIONAMIENTO', 'PATIO'],
    'OFICINA': ['OFICINA', 'CEMENTERIO', 'CONSULTORIO', 'ESCRIBANIA', 'OBRA_SOCIAL', 'SEGUROS', 'FUNDACION', 'MUNICIPALIDAD', 'SEDE_POLITICA'],
    'BANCO': ['CAJERO_AUTOMATICO', 'CAJERO', 'OFICINA', 'ESTACIONAMIENTO'],
    'LUGAR_DE_ESPARCIMIENTO': ['PLAZA', 'PARQUE', 'CANCHA'],
    'HOTEL': ['HOTEL', 'HOSTEL', 'HOSTAL', 'HOTEL_TRANSITORIO', 'ESTACIONAMIENTO', 'EDIFICIO'],
    'TRANSPORTE_PUBLICO_DE_PASAJEROS': ['COLECTIVO', 'TAXI', 'UBER'],
    'TRANSPORTE_OTROS': ['DELIVERY', 'TAXI', 'UBER','COLECTIVO', 'AUTO_RURAL', 'VIAS_FERREAS'],
    'EDIFICIO': ['EDIFICIO', 'HOTEL', 'DEPARTAMENTO', 'HALL', 'TERRAZA', 'SOTANO', 'COCHERA', 'GALERIA', 'PATIO', 'ESTACIONAMIENTO', 'OFICINA', 'PLAYA_DE_ESTACIONAMIENTO', 'GARAGE'],
    'OBRAS_EN_CONSTRUCCION': null, 
    'ESTABLECIMIENTO_PUBLICO': ['CARCEL_PENAL', 'ESTACIONAMIENTO', 'INSTITUTO', 'HOGAR_DE_MENORES', 'COMEDORES', 'IGLESIA', 'IGLESIA_CATOLICA', 'PARROQUIA', 'TEMPLO_EVANGELISTA', 'MUSEO', 'CIC', 'CEMENTERIO', 'COMPLEJO','DEPOSITO', 'TERMINAL_DE_OMNIBUS', 'FUNDACION', 'VETERINARIA', 'OFICINA', 'TALLER', 'MUNICIPALIDAD'],
    'ESTABLECIMIENTO_PRIVADO': ['CARCEL_PENAL', 'INGENIO',  'INSTITUTO', 'FRACCIONADORA', 'EDIFICIO', 'HOGAR_DE_MENORES', 'COMEDORES', 'IGLESIA', 'IGLESIA_CATOLICA', 'PARROQUIA', 'TEMPLO_EVANGELISTA', 'MUSEO', 'CIC', 'CEMENTERIO', 'CLUB', 'GIMNASIO', 'CANCHA', 'LOCAL_BAILABLE', 'CASINO', 'SALON_DE_FIESTA', 'COMPLEJO', 'PARQUE_INDUSTRIAL', 'COMPLEJO','DEPOSITO', 'GALPON', 'ESTACIONAMIENTO', 'COCHERA', 'HOSTEL', 'HOSTAL', 'CONSTRUCTORA', 'FUNDACION', 'VETERINARIA', 'OFICINA', 'TALLER', 'LAVADERO_VEHICULOS'],
    'CAMPO': ['FINCA', 'CRIADERO', 'CASA', 'INGENIO', 'CRIADERO', 'CANAVERAL', 'POZO_DE_AGUA', 'SILO', 'DESCAMPADO', 'BALDIO', 'TERRENO_PRIVADO'],
    'PREDIO': ['FINCA', 'TERRENO_PRIVADO', 'GALPON', 'COMPLEJO', 'CLUB', 'MUNICIPALIDAD', 'DEPOSITO', 'INGENIO', 'CRIADERO', 'CANAVERAL', 'POZO_DE_AGUA', 'SILO', 'DESCAMPADO', 'BALDIO', 'TALLER', 'TALLER_MECANICO_DE_AUTOMOTORES', 'TALLER_MECANICO_DE_MOTOVEHICULOS', 'METALURGICA', 'CARPINTERIA', 'DESARMADERO', 'PARQUE_INDUSTRIAL', 'FRACCIONADORA', 'DISTRIBUIDORA', 'ESTACIONAMIENTO', 'PLAYA_DE_ESTACIONAMIENTO', 'CONCESIONARIO_DE_AUTOMOTORES', 'VENDEDOR/A_AMBULANTE', 'VIAS_FERREAS'],
    'LUGAR_PUBLICO': ['PLAZA', 'PARQUE', 'PLAZOLETA', 'PEATONAL', 'GALERIA', 'CLUB', 'PARADOR']
};

const LUGARES_OPCIONES = Object.keys(VALIDACIONES_LUGAR_DETALLE);

// Obtener todos los detalles únicos
const DETALLES_OPCIONES = [...new Set(
    Object.values(VALIDACIONES_LUGAR_DETALLE).flat().filter(d => d)
)].sort();

function Comisaria() {
    const { id } = useParams();
    const navigate = useNavigate();
    const { setPaginaIA } = usePageContextIA();
    const [comisaria, setComisaria] = useState(null);
    const [registros, setRegistros] = useState([]);
    const [estadisticas, setEstadisticas] = useState(null);
    const [filtros, setFiltros] = useState({
        tipo: 'todos',
        estado: 'todos',
        fechaDesde: '',
        fechaHasta: '',
        busqueda: ''
    });
    const [vistaActual, setVistaActual] = useState('registros'); // 'registros' o 'errores'
    const [loading, setLoading] = useState(true);
    const [loadingRegistros, setLoadingRegistros] = useState(false);
    const [registrosEditados, setRegistrosEditados] = useState({});
    const [guardando, setGuardando] = useState(false);
    const [registroEnEdicion, setRegistroEnEdicion] = useState(null);
    const [registrosExpandidos, setRegistrosExpandidos] = useState({});
    const [paginaActual, setPaginaActual] = useState(0);
    const [hayMasRegistros, setHayMasRegistros] = useState(true);
    const [causantes, setCausantes] = useState({}); // {id_hecho: [causantes]}
    const [supervisorIA, setSupervisorIA] = useState({ cargando: false, registroId: null, observaciones: [], error: null });

    useEffect(() => {
        cargarDatos();
        
        // Conectar socket para actualizaciones en tiempo real
        const socket = socketService.connect();
        socketService.subscribeToComisaria(id);

        socket.on(`comisaria-${id}-update`, () => {
            cargarRegistros();
        });

        return () => {
            socketService.unsubscribeFromComisaria(id);
            setPaginaIA(null); // limpiar contexto al salir
        };
    }, [id]);

    useEffect(() => {
        setPaginaActual(0);
        setHayMasRegistros(true);
        cargarRegistros(0, false);
    }, [filtros, vistaActual]);

    const cargarDatos = async () => {
        try {
            const [comisariasRes, statsRes, erroresRes] = await Promise.all([
                api.get('/regionales'),
                api.get(`/registros/${id}/estadisticas`),
                api.get(`/registros/${id}/errores`).catch(() => ({ data: [] }))
            ]);

            // Buscar la comisaría en todas las regionales
            let comisariaEncontrada = null;
            for (const regional of comisariasRes.data) {
                const comisariasRes = await api.get(`/regionales/${regional.id_regional}/comisarias`);
                comisariaEncontrada = comisariasRes.data.find(c => c.id === parseInt(id));
                if (comisariaEncontrada) break;
            }

            setComisaria(comisariaEncontrada);
            setEstadisticas(statsRes.data);

            // Actualizar contexto IA con datos de esta comisaría + errores completos
            setPaginaIA(prev => ({
                pagina: 'comisaria',
                nombre: comisariaEncontrada?.nombre || `Comisaría ${id}`,
                datos: {
                    estadisticas: statsRes.data,
                    vistaActual,
                    errores: erroresRes.data || [],
                    totalErrores: (erroresRes.data || []).length || statsRes.data?.errores || 0
                }
            }));
        } catch (error) {
            console.error('Error cargando datos:', error);
        } finally {
            setLoading(false);
        }
    };

    const cargarRegistros = async (pagina = 0, append = false) => {
        setLoadingRegistros(true);
        try {
            let endpoint = `/registros/${id}`;
            const REGISTROS_POR_PAGINA = 20;
            
            if (vistaActual === 'errores') {
                const params = new URLSearchParams();
                if (filtros.fechaDesde) params.append('fecha_desde', filtros.fechaDesde);
                if (filtros.fechaHasta) params.append('fecha_hasta', filtros.fechaHasta);
                endpoint = `/registros/${id}/errores${params.toString() ? '?' + params.toString() : ''}`;
            } else if (vistaActual === 'otros') {
                endpoint = `/registros/${id}?tipo=otros&limit=${REGISTROS_POR_PAGINA}&offset=${pagina * REGISTROS_POR_PAGINA}`;
            } else {
                const params = new URLSearchParams();
                if (filtros.fechaDesde) params.append('fecha_desde', filtros.fechaDesde);
                if (filtros.fechaHasta) params.append('fecha_hasta', filtros.fechaHasta);
                if (filtros.tipo !== 'todos') params.append('tipo', filtros.tipo);
                if (filtros.estado !== 'todos') params.append('estado_resolucion', filtros.estado);
                
                params.append('limit', REGISTROS_POR_PAGINA);
                params.append('offset', pagina * REGISTROS_POR_PAGINA);
                
                if (params.toString()) {
                    endpoint += `?${params.toString()}`;
                }
            }

            const response = await api.get(endpoint);
            let registrosFiltrados = response.data;
            
            // Filtro de búsqueda por sumario/allanamiento (lado cliente)
            if (filtros.busqueda && vistaActual === 'registros') {
                const busquedaUpper = filtros.busqueda.toUpperCase();
                registrosFiltrados = registrosFiltrados.filter(reg => 
                    (reg.nro_imagen_sumario && reg.nro_imagen_sumario.toUpperCase().includes(busquedaUpper)) ||
                    (reg.id_allanamiento && reg.id_allanamiento.toUpperCase().includes(busquedaUpper))
                );
            }
            
            // Determinar si hay más registros
            setHayMasRegistros(registrosFiltrados.length === REGISTROS_POR_PAGINA);
            
            // Agregar o reemplazar registros
            if (append) {
                setRegistros(prev => [...prev, ...registrosFiltrados]);
            } else {
                setRegistros(registrosFiltrados);
            }

            // Actualizar contexto IA con los registros actuales (especialmente errores)
            if (vistaActual === 'errores') {
                setPaginaIA(prev => prev ? {
                    ...prev,
                    datos: {
                        ...prev.datos,
                        errores: append ? [...(prev.datos?.errores || []), ...registrosFiltrados] : registrosFiltrados,
                        totalErrores: registrosFiltrados.length,
                        vistaActual
                    }
                } : null);
            } else {
                setPaginaIA(prev => prev ? { ...prev, datos: { ...prev.datos, vistaActual } } : null);
            }
            
            // Cargar causantes para los registros nuevos
            const nuevosRegistros = append ? [...registros, ...registrosFiltrados] : registrosFiltrados;
            const idsHechos = nuevosRegistros.map(r => r.id).filter(id => !causantes[id]);
            
            if (idsHechos.length > 0) {
                try {
                    const causantesPromises = idsHechos.map(id => api.get(`/registros/${id}/causantes`));
                    const causantesResponses = await Promise.all(causantesPromises);
                    
                    const nuevosCausantes = {};
                    idsHechos.forEach((id, index) => {
                        nuevosCausantes[id] = causantesResponses[index].data;
                    });
                    
                    setCausantes(prev => ({ ...prev, ...nuevosCausantes }));
                } catch (error) {
                    console.error('Error cargando causantes:', error);
                }
            }
            
            setPaginaActual(pagina);
        } catch (error) {
            console.error('Error cargando registros:', error);
        } finally {
            setLoadingRegistros(false);
        }
    };

    const getColorEstado = (estado) => {
        if (!estado) return '';
        const estadoLower = estado.toLowerCase();
        if (estadoLower === 'si') return 'resuelto-si';
        if (estadoLower === 'parcialmente') return 'resuelto-parcial';
        return '';
    };

    const handleEditarCampo = (registroId, campo, valor) => {
        setRegistrosEditados(prev => ({
            ...prev,
            [registroId]: {
                ...(prev[registroId] || registros.find(r => r.id === registroId)),
                [campo]: valor
            }
        }));
    };

    const guardarCambios = async () => {
        const registrosAGuardar = Object.values(registrosEditados);
        
        if (registrosAGuardar.length === 0) {
            alert('No hay cambios para guardar');
            return;
        }

        setGuardando(true);
        try {
            await api.post('/registros/batch-update', {
                registros: registrosAGuardar
            });

            alert(`${registrosAGuardar.length} registro(s) actualizado(s) correctamente`);
            setRegistrosEditados({});
            cargarDatos();
            cargarRegistros();
        } catch (error) {
            console.error('Error guardando cambios:', error);
            alert('Error al guardar los cambios');
        } finally {
            setGuardando(false);
        }
    };

    const cancelarCambios = () => {
        setRegistrosEditados({});
        setRegistroEnEdicion(null);
    };

    const habilitarEdicion = (registroId) => {
        setRegistroEnEdicion(registroId);
    };

    const cancelarEdicionRegistro = (registroId) => {
        setRegistroEnEdicion(null);
        setSupervisorIA({ cargando: false, registroId: null, observaciones: [], error: null });
        // Limpiar cambios de este registro
        setRegistrosEditados(prev => {
            const nuevo = { ...prev };
            delete nuevo[registroId];
            return nuevo;
        });
    };

    const revisarConIA = async (registroId) => {
        // Obtener el registro con cambios pendientes aplicados
        const registroBase = registros.find(r => r.id === registroId) || {};
        const cambiosPendientes = registrosEditados[registroId] || {};
        const registroFinal = { ...registroBase, ...cambiosPendientes };

        setSupervisorIA({ cargando: true, registroId, observaciones: [], error: null });
        try {
            const res = await api.post('/ia-local/revisar-registro', { registro: registroFinal });
            setSupervisorIA({ cargando: false, registroId, observaciones: res.data.observaciones || [], error: null });
        } catch (err) {
            const msg = err.response?.data?.detalle || err.response?.data?.error || err.message;
            setSupervisorIA({ cargando: false, registroId, observaciones: [], error: msg });
        }
    };

    const ignorarError = async (registroId) => {
        if (!confirm('¿Deseas ignorar este error? El registro se ocultará de la lista de errores pero seguirá en la base de datos.')) {
            return;
        }

        try {
            // Marcar como editado_manualmente para que no aparezca en errores
            await api.put(`/registros/${registroId}`, {
                ...registros.find(r => r.id === registroId),
                editado_manualmente: 1
            });

            // Eliminar del estado local
            setRegistros(prev => prev.filter(r => r.id !== registroId));
            
            // Recargar estadísticas
            const statsRes = await api.get(`/registros/${id}/estadisticas`);
            setEstadisticas(statsRes.data);
            
            alert('Error ignorado correctamente');
        } catch (error) {
            console.error('Error ignorando registro:', error);
            alert('Error al ignorar el registro');
        }
    };

    const eliminarRegistro = async (registroId, sumario) => {
        if (!confirm(`¿Estás seguro de eliminar el registro ${sumario || 'sin identificador'}? Este cambio es permanente y no se volverá a sincronizar desde QGIS.`)) {
            return;
        }

        try {
            await api.delete(`/registros/${registroId}`);
            
            // Eliminar del estado local inmediatamente
            setRegistros(prev => prev.filter(r => r.id !== registroId));
            
            // Limpiar de registros editados si estaba ahí
            setRegistrosEditados(prev => {
                const nuevo = { ...prev };
                delete nuevo[registroId];
                return nuevo;
            });
            
            // Recargar estadísticas
            const statsRes = await api.get(`/registros/${id}/estadisticas`);
            setEstadisticas(statsRes.data);
            
            alert('Registro eliminado correctamente');
        } catch (error) {
            console.error('Error eliminando registro:', error);
            alert('Error al eliminar el registro');
        }
    };

    const descargarPDF = async () => {
        try {
            const params = new URLSearchParams();
            if (filtros.fechaDesde) params.append('fecha_desde', filtros.fechaDesde);
            if (filtros.fechaHasta) params.append('fecha_hasta', filtros.fechaHasta);
            const query = params.toString() ? '?' + params.toString() : '';
            const response = await api.get(`/registros/${id}/errores/pdf${query}`, {
                responseType: 'blob'
            });
            const url = window.URL.createObjectURL(new Blob([response.data]));
            const link = document.createElement('a');
            link.href = url;
            link.setAttribute('download', `Errores_${comisaria?.nombre}_${new Date().toISOString().split('T')[0]}.pdf`);
            document.body.appendChild(link);
            link.click();
            link.remove();
            window.URL.revokeObjectURL(url);
        } catch (error) {
            console.error('Error descargando PDF:', error);
            alert('Error al generar el PDF');
        }
    };

    const getRegistroMostrado = (registro) => {
        return registrosEditados[registro.id] || registro;
    };

    const handleFechaChange = (registroId, fechaISO) => {
        // Convertir de YYYY-MM-DD a formato "día DD-MM-YYYY"
        const fecha = new Date(fechaISO + 'T00:00:00');
        const dias = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
        const nombreDia = dias[fecha.getDay()];
        const dia = String(fecha.getDate()).padStart(2, '0');
        const mes = String(fecha.getMonth() + 1).padStart(2, '0');
        const anio = fecha.getFullYear();
        
        const fechaFormateada = `${nombreDia} ${dia}-${mes}-${anio}`;
        
        // fecha_delito: texto con día "domingo 02-02-2025" (VARCHAR)
        // fecha_delito_date: solo fecha "2025-02-02" (DATE)
        handleEditarCampo(registroId, 'fecha_delito', fechaFormateada);
        handleEditarCampo(registroId, 'fecha_delito_date', fechaISO);
    };

    const parseFechaToISO = (fechaTexto) => {
        if (!fechaTexto) return '';
        
        // Formato esperado: "viernes 31-10-2025" o "31-10-2025"
        const match = fechaTexto.match(/(\d{1,2})-(\d{1,2})-(\d{4})/);
        if (!match) return '';
        
        const dia = match[1].padStart(2, '0');
        const mes = match[2].padStart(2, '0');
        const anio = match[3];
        
        return `${anio}-${mes}-${dia}`;
    };

    if (loading) {
        return <div className="loading">Cargando...</div>;
    }

    return (
        <div className="comisaria-container">
            <div className="comisaria-header">
                <button onClick={() => navigate(-1)} className="btn-back">
                    <ArrowLeft size={20} />
                    Volver
                </button>
                <h1>{comisaria?.nombre}</h1>
            </div>

            {estadisticas && (
                <div className="stats-grid">
                    <div className="stat-card">
                        <div className="stat-icon total">
                            <Filter size={24} />
                        </div>
                        <div className="stat-info">
                            <span className="stat-label">Total Registros</span>
                            <span className="stat-value">{estadisticas.total}</span>
                        </div>
                    </div>

                    <div className="stat-card">
                        <div className="stat-icon denuncias">
                            <AlertCircle size={24} />
                        </div>
                        <div className="stat-info">
                            <span className="stat-label">Denuncias</span>
                            <span className="stat-value">{estadisticas.denuncias}</span>
                        </div>
                    </div>

                    <div className="stat-card">
                        <div className="stat-icon otros">
                            <Filter size={24} />
                        </div>
                        <div className="stat-info">
                            <span className="stat-label">Otros Delitos</span>
                            <span className="stat-value">{estadisticas.otros || 0}</span>
                        </div>
                    </div>

                    <div className="stat-card">
                        <div className="stat-icon resueltos">
                            <CheckCircle size={24} />
                        </div>
                        <div className="stat-info">
                            <span className="stat-label">Esclarecidos</span>
                            <span className="stat-value">
                                {Number(estadisticas.resueltos_si) + Number(estadisticas.resueltos_parcialmente)}
                            </span>
                        </div>
                    </div>

                    <div className="stat-card">
                        <div className="stat-icon errores">
                            <AlertCircle size={24} />
                        </div>
                        <div className="stat-info">
                            <span className="stat-label">Errores</span>
                            <span className="stat-value">{estadisticas.errores}</span>
                        </div>
                    </div>
                </div>
            )}

            <div className="tabs-container">
                <div className="tabs-left">
                    <button
                        className={`tab ${vistaActual === 'registros' ? 'active' : ''}`}
                        onClick={() => setVistaActual('registros')}
                    >
                        Registros
                    </button>
                    <button
                        className={`tab ${vistaActual === 'otros' ? 'active' : ''}`}
                        onClick={() => setVistaActual('otros')}
                    >
                        Otros Delitos ({estadisticas?.otros || 0})
                    </button>
                    <button
                        className={`tab ${vistaActual === 'errores' ? 'active' : ''}`}
                        onClick={() => setVistaActual('errores')}
                    >
                        Errores de Carga ({estadisticas?.errores || 0})
                    </button>
                </div>
                {vistaActual === 'errores' && estadisticas?.errores > 0 && (
                    <button className="btn-descargar-pdf" onClick={descargarPDF}>
                        <FileText size={18} />
                        Generar PDF
                    </button>
                )}
            </div>

            {vistaActual === 'registros' && (
                <>
                    <div className="contador-resultados">
                        <strong>{registros.length}</strong> {registros.length === 1 ? 'registro' : 'registros'} encontrados
                    </div>
                    <div className="filters-container">
                    <div className="filter-group search-group">
                        <label>Buscar Sumario/Acta</label>
                        <input
                            type="text"
                            placeholder="Ej: D-123456 o A-789012"
                            value={filtros.busqueda}
                            onChange={(e) => setFiltros({ ...filtros, busqueda: e.target.value })}
                        />
                    </div>

                    <div className="filter-group">
                        <label>Tipo</label>
                        <select
                            value={filtros.tipo}
                            onChange={(e) => setFiltros({ ...filtros, tipo: e.target.value })}
                        >
                            <option value="todos">Todos</option>
                            <option value="denuncias">Denuncias</option>
                            <option value="procedimientos">Procedimientos</option>
                            <option value="robo">Robo</option>
                            <option value="hurto">Hurto</option>
                            <option value="tentativa_robo">Tentativa de Robo</option>
                            <option value="tentativa_hurto">Tentativa de Hurto</option>
                            <option value="estafa_cuento_tio">Estafa (Cuento del Tío)</option>
                        </select>
                    </div>

                    <div className="filter-group">
                        <label>Estado</label>
                        <select
                            value={filtros.estado}
                            onChange={(e) => setFiltros({ ...filtros, estado: e.target.value })}
                        >
                            <option value="todos">Todos</option>
                            <option value="esclarecidos">Esclarecidos</option>
                            <option value="si">Resueltos (Sí)</option>
                            <option value="parcialmente">Resueltos (Parcialmente)</option>
                        </select>
                    </div>

                    <div className="filter-group">
                        <label>Desde</label>
                        <input
                            type="date"
                            value={filtros.fechaDesde}
                            onChange={(e) => setFiltros({ ...filtros, fechaDesde: e.target.value })}
                        />
                    </div>

                    <div className="filter-group">
                        <label>Hasta</label>
                        <input
                            type="date"
                            value={filtros.fechaHasta}
                            onChange={(e) => setFiltros({ ...filtros, fechaHasta: e.target.value })}
                        />
                    </div>
                </div>
                </>
            )}

            {vistaActual === 'errores' && (
                <>
                    <div className="contador-resultados error">
                        <strong>{registros.length}</strong> {registros.length === 1 ? 'error' : 'errores'} de carga
                    </div>
                    {estadisticas && (estadisticas.errores_sin_identificador > 0 || estadisticas.errores_formato_sumario > 0 ||
                        estadisticas.errores_sin_fecha > 0 || estadisticas.errores_delito_modus > 0 || 
                        estadisticas.errores_franja_horaria > 0 || estadisticas.errores_elemento_sustraido > 0 || 
                        estadisticas.errores_arma_robo_agravado > 0 || estadisticas.errores_lugar_detalle > 0 || 
                        estadisticas.errores_allanamiento_incorrecto > 0) && (
                        <div className="error-breakdown">
                            <strong>Desglose de errores:</strong>
                            <div className="error-types">
                                {estadisticas.errores_sin_identificador > 0 && (
                                    <span className="error-badge">Sin identificador ({estadisticas.errores_sin_identificador})</span>
                                )}
                                {estadisticas.errores_formato_sumario > 0 && (
                                    <span className="error-badge">Formato sumario inválido ({estadisticas.errores_formato_sumario})</span>
                                )}
                                {estadisticas.errores_sin_fecha > 0 && (
                                    <span className="error-badge">Sin fecha ({estadisticas.errores_sin_fecha})</span>
                                )}
                                {estadisticas.errores_delito_modus > 0 && (
                                    <span className="error-badge">Delito-Modus incompatible ({estadisticas.errores_delito_modus})</span>
                                )}
                                {estadisticas.errores_franja_horaria > 0 && (
                                    <span className="error-badge">Franja horaria incorrecta ({estadisticas.errores_franja_horaria})</span>
                                )}
                                {estadisticas.errores_elemento_sustraido > 0 && (
                                    <span className="error-badge">Elemento sustraído incorrecto ({estadisticas.errores_elemento_sustraido})</span>
                                )}
                                {estadisticas.errores_arma_robo_agravado > 0 && (
                                    <span className="error-badge">Falta arma utilizada ({estadisticas.errores_arma_robo_agravado})</span>
                                )}
                                {estadisticas.errores_lugar_detalle > 0 && (
                                    <span className="error-badge">Lugar-Detalle incompatible ({estadisticas.errores_lugar_detalle})</span>
                                )}
                                {estadisticas.errores_allanamiento_incorrecto > 0 && (
                                    <span className="error-badge">Allanamiento incorrecto ({estadisticas.errores_allanamiento_incorrecto})</span>
                                )}
                                {estadisticas.errores_anio_2024 > 0 && (
                                    <span className="error-badge">Año 2024 ({estadisticas.errores_anio_2024})</span>
                                )}
                            </div>
                        </div>
                    )}
                    <div className="filters-container">
                    <div className="filter-group">
                        <label>Desde</label>
                        <input
                            type="date"
                            value={filtros.fechaDesde}
                            onChange={(e) => setFiltros({ ...filtros, fechaDesde: e.target.value })}
                        />
                    </div>

                    <div className="filter-group">
                        <label>Hasta</label>
                        <input
                            type="date"
                            value={filtros.fechaHasta}
                            onChange={(e) => setFiltros({ ...filtros, fechaHasta: e.target.value })}
                        />
                    </div>
                </div>
                </>
            )}

            {vistaActual === 'otros' && (
                <div className="info-message">
                    Mostrando registros de delitos que no son HURTO ni ROBO (ej: Estafa, 189 bis, etc.)
                </div>
            )}

            {vistaActual === 'errores' && Object.keys(registrosEditados).length > 0 && (
                <div className="acciones-batch">
                    <button 
                        className="btn-guardar-batch" 
                        onClick={guardarCambios}
                        disabled={guardando}
                    >
                        {guardando ? 'Guardando...' : `Guardar ${Object.keys(registrosEditados).length} cambio(s)`}
                    </button>
                    <button 
                        className="btn-cancelar-batch" 
                        onClick={cancelarCambios}
                        disabled={guardando}
                    >
                        Cancelar
                    </button>
                </div>
            )}

            <div className="registros-container">
                {loadingRegistros ? (
                    <div className="spinner-container">
                        <div className="spinner"></div>
                        <p>Cargando registros...</p>
                    </div>
                ) : registros.length === 0 ? (
                    <div className="no-registros">No hay registros para mostrar</div>
                ) : (
                    registros.map((registro) => {
                        const regMostrado = getRegistroMostrado(registro);
                        const esEditable = vistaActual === 'errores' && registroEnEdicion === registro.id;
                        const estaEnVistaErrores = vistaActual === 'errores';
                        
                        return (
                        <div key={registro.id} className={`registro-card ${getColorEstado(regMostrado.hecho_resuelto)} ${esEditable ? 'editable' : ''}`}>
                            <div className="registro-header">
                                <div className="identificadores">
                                    {esEditable ? (
                                        <>
                                            <div className="campo-editable">
                                                <label>Sumario:</label>
                                                <input
                                                    type="text"
                                                    value={regMostrado.nro_imagen_sumario || ''}
                                                    onChange={(e) => handleEditarCampo(registro.id, 'nro_imagen_sumario', e.target.value)}
                                                    placeholder="D-..."
                                                />
                                            </div>
                                            <div className="campo-editable">
                                                <label>Allanamiento:</label>
                                                <input
                                                    type="text"
                                                    value={regMostrado.id_allanamiento || ''}
                                                    onChange={(e) => handleEditarCampo(registro.id, 'id_allanamiento', e.target.value)}
                                                    placeholder="A-..."
                                                />
                                            </div>
                                        </>
                                    ) : (
                                        <>
                                            {regMostrado.nro_imagen_sumario && (
                                                <span className="sumario">Sumario: {regMostrado.nro_imagen_sumario}</span>
                                            )}
                                            {regMostrado.id_allanamiento && regMostrado.id_allanamiento !== regMostrado.nro_imagen_sumario && (
                                                <span className="allanamiento">Allanamiento: {regMostrado.id_allanamiento}</span>
                                            )}
                                            {!regMostrado.nro_imagen_sumario && !regMostrado.id_allanamiento && (
                                                <span className="sin-identificador">Sin identificador</span>
                                            )}
                                        </>
                                    )}
                                </div>
                                <div className="header-actions">
                                    {regMostrado.hecho_resuelto && (
                                        <span className={`badge-resuelto ${getColorEstado(regMostrado.hecho_resuelto)}`}>
                                            {regMostrado.hecho_resuelto}
                                        </span>
                                    )}
                                    {estaEnVistaErrores && !esEditable && (
                                        <>
                                            <button 
                                                className="btn-editar-registro"
                                                onClick={() => habilitarEdicion(registro.id)}
                                                title="Editar registro"
                                            >
                                                Modo Edición
                                            </button>
                                            <button 
                                                className="btn-ignorar-error"
                                                onClick={() => ignorarError(registro.id)}
                                                title="Ignorar este error"
                                            >
                                                Ignorar
                                            </button>
                                        </>
                                    )}
                                    {esEditable && (
                                        <>
                                            <button 
                                                className="btn-revisar-ia"
                                                onClick={() => revisarConIA(registro.id)}
                                                disabled={supervisorIA.cargando && supervisorIA.registroId === registro.id}
                                                title="Revisar con IA antes de guardar"
                                            >
                                                {supervisorIA.cargando && supervisorIA.registroId === registro.id ? '⏳ Revisando...' : '🤖 Revisar con IA'}
                                            </button>
                                            <button 
                                                className="btn-cancelar-edicion"
                                                onClick={() => cancelarEdicionRegistro(registro.id)}
                                                title="Cancelar edición"
                                            >
                                                Cancelar
                                            </button>
                                            <button 
                                                className="btn-eliminar-registro"
                                                onClick={() => eliminarRegistro(registro.id, regMostrado.nro_imagen_sumario || regMostrado.id_allanamiento)}
                                                title="Eliminar registro"
                                            >
                                                <Trash2 size={18} />
                                            </button>
                                        </>
                                    )}
                                </div>
                            </div>
                            
                            {regMostrado.tipo_error && (
                                <div className="tipo-error">
                                    <AlertCircle size={14} />
                                    <span>{regMostrado.tipo_error}</span>
                                </div>
                            )}

                            {/* Panel del Supervisor IA */}
                            {supervisorIA.registroId === registro.id && !supervisorIA.cargando && (
                                <div className="supervisor-ia-panel">
                                    <div className="supervisor-ia-titulo">🤖 Revisión del Supervisor IA</div>
                                    {supervisorIA.error ? (
                                        <div className="supervisor-ia-error">⚠️ {supervisorIA.error}</div>
                                    ) : supervisorIA.observaciones.length === 0 ? (
                                        <div className="supervisor-ia-vacio">Sin observaciones encontradas.</div>
                                    ) : (
                                        <ul className="supervisor-ia-lista">
                                            {supervisorIA.observaciones.map((obs, i) => (
                                                <li key={i} className={`supervisor-ia-item supervisor-ia-item--${obs.nivel}`}>
                                                    <span className="supervisor-ia-icono">
                                                        {obs.nivel === 'error' ? '🔴' : obs.nivel === 'advertencia' ? '🟡' : '🟢'}
                                                    </span>
                                                    <div>
                                                        {obs.campo && <strong>{obs.campo.replace(/_/g, ' ')}: </strong>}
                                                        {obs.mensaje}
                                                    </div>
                                                </li>
                                            ))}
                                        </ul>
                                    )}
                                    <button className="supervisor-ia-cerrar" onClick={() => setSupervisorIA({ cargando: false, registroId: null, observaciones: [], error: null })}>✕ Cerrar</button>
                                </div>
                            )}
                            
                            <div className="registro-info">
                                <div className="info-row">
                                    <Calendar size={16} />
                                    {esEditable ? (
                                        <input
                                            type="date"
                                            value={parseFechaToISO(regMostrado.fecha_delito)}
                                            onChange={(e) => handleFechaChange(registro.id, e.target.value)}
                                        />
                                    ) : (
                                        <span>{regMostrado.fecha_delito || 'Sin fecha'}</span>
                                    )}
                                </div>
                                <div className="info-row">
                                    <Clock size={16} />
                                    {esEditable ? (
                                        <input
                                            type="text"
                                            value={regMostrado.hora_delito || ''}
                                            onChange={(e) => handleEditarCampo(registro.id, 'hora_delito', e.target.value)}
                                            placeholder="12:00"
                                        />
                                    ) : (
                                        <span>{regMostrado.hora_delito || 'Sin hora'}</span>
                                    )}
                                </div>
                                <div className="info-row">
                                    <Clock size={16} />
                                    {esEditable ? (
                                        <select
                                            value={regMostrado.franja_horaria || ''}
                                            onChange={(e) => handleEditarCampo(registro.id, 'franja_horaria', e.target.value)}
                                        >
                                            <option value="MADRUGADA">MADRUGADA (00:00-04:59)</option>
                                            <option value="MANANA">MAÑANA (05:00-08:59)</option>
                                            <option value="VESPERTINA">VESPERTINA (09:00-12:59)</option>
                                            <option value="SIESTA">SIESTA (13:00-16:59)</option>
                                            <option value="TARDE">TARDE (17:00-19:59)</option>
                                            <option value="NOCHE">NOCHE (20:00-23:59)</option>
                                        </select>
                                    ) : (
                                        <span>{regMostrado.franja_horaria || 'Sin franja'}</span>
                                    )}
                                </div>
                                <div className="info-row">
                                    <FileText size={16} />
                                    <span>Fecha de Carga: {regMostrado.fecha_registro ? new Date(regMostrado.fecha_registro).toLocaleString('es-ES') : 'No especificada'}</span>
                                </div>
                                {regMostrado.pdf_denuncia && (
                                    <div className="info-row">
                                        <FileText size={16} />
                                        <a
                                            href={`http://localhost:3001/public/uploads/denuncias/${regMostrado.pdf_denuncia}`}
                                            target="_blank"
                                            rel="noreferrer"
                                            style={{ color: '#1565c0', fontWeight: 600, fontSize: 13 }}
                                        >
                                            📥 Descargar PDF de denuncia
                                        </a>
                                    </div>
                                )}
                            </div>

                            <div className="registro-detalle">
                                <div className="detalle-item">
                                    <strong>Delito:</strong>
                                    {esEditable ? (
                                        <select
                                            value={regMostrado.delito_cometido || ''}
                                            onChange={(e) => {
                                                handleEditarCampo(registro.id, 'delito_cometido', e.target.value);
                                                // Limpiar modus operandi cuando cambia el delito
                                                handleEditarCampo(registro.id, 'modus_operandi', '');
                                            }}
                                        >
                                            {!regMostrado.delito_cometido && <option value="">Seleccione delito...</option>}
                                            {regMostrado.delito_cometido && !DELITOS_OPCIONES.includes(regMostrado.delito_cometido) && (
                                                <option value={regMostrado.delito_cometido}>{regMostrado.delito_cometido}</option>
                                            )}
                                            {DELITOS_OPCIONES.map(delito => (
                                                <option key={delito} value={delito}>
                                                    {delito.replace(/_/g, ' ')}
                                                </option>
                                            ))}
                                        </select>
                                    ) : (
                                        <span>{regMostrado.delito_cometido || 'N/A'}</span>
                                    )}
                                </div>
                                <div className="detalle-item">
                                    <strong>Modus Operandi:</strong>
                                    {esEditable ? (
                                        <select
                                            value={regMostrado.modus_operandi || ''}
                                            onChange={(e) => handleEditarCampo(registro.id, 'modus_operandi', e.target.value)}
                                            disabled={!regMostrado.delito_cometido || !VALIDACIONES_DELITO_MODUS[regMostrado.delito_cometido]}
                                        >
                                            {!regMostrado.modus_operandi && <option value="">Seleccione modalidad...</option>}
                                            {regMostrado.modus_operandi && 
                                                (!regMostrado.delito_cometido || 
                                                 !VALIDACIONES_DELITO_MODUS[regMostrado.delito_cometido] ||
                                                 !VALIDACIONES_DELITO_MODUS[regMostrado.delito_cometido].includes(regMostrado.modus_operandi)) && (
                                                <option value={regMostrado.modus_operandi}>{regMostrado.modus_operandi}</option>
                                            )}
                                            {regMostrado.delito_cometido && VALIDACIONES_DELITO_MODUS[regMostrado.delito_cometido] && 
                                                VALIDACIONES_DELITO_MODUS[regMostrado.delito_cometido].map(modus => (
                                                    <option key={modus} value={modus}>
                                                        {modus.replace(/_/g, ' ')}
                                                    </option>
                                                ))
                                            }
                                        </select>
                                    ) : (
                                        <span>{regMostrado.modus_operandi || 'N/A'}</span>
                                    )}
                                </div>
                                <div className="detalle-item">
                                    <strong>Lugar:</strong>
                                    {esEditable ? (
                                        <select
                                            value={regMostrado.lugar_hecho || ''}
                                            onChange={(e) => handleEditarCampo(registro.id, 'lugar_hecho', e.target.value)}
                                        >
                                            <option value="">Seleccionar...</option>
                                            {regMostrado.lugar_hecho && !LUGARES_OPCIONES.includes(regMostrado.lugar_hecho) && (
                                                <option value={regMostrado.lugar_hecho}>{regMostrado.lugar_hecho} (actual)</option>
                                            )}
                                            {LUGARES_OPCIONES.map(lugar => (
                                                <option key={lugar} value={lugar}>{lugar}</option>
                                            ))}
                                        </select>
                                    ) : (
                                        <span>{regMostrado.lugar_hecho || 'N/A'}</span>
                                    )}
                                </div>
                                {(regMostrado.detalle_lugar || esEditable) && (
                                    <div className="detalle-item">
                                        <strong>Detalle del Lugar:</strong>
                                        {esEditable ? (
                                            <select
                                                value={regMostrado.detalle_lugar || ''}
                                                onChange={(e) => handleEditarCampo(registro.id, 'detalle_lugar', e.target.value)}
                                            >
                                                <option value="">Seleccionar...</option>
                                                {regMostrado.detalle_lugar && !DETALLES_OPCIONES.includes(regMostrado.detalle_lugar) && (
                                                    <option value={regMostrado.detalle_lugar}>{regMostrado.detalle_lugar} (actual)</option>
                                                )}
                                                {DETALLES_OPCIONES.map(detalle => (
                                                    <option key={detalle} value={detalle}>{detalle}</option>
                                                ))}
                                            </select>
                                        ) : (
                                            <span>{regMostrado.detalle_lugar}</span>
                                        )}
                                    </div>
                                )}
                                {(regMostrado.direccion_hecho || esEditable) && (
                                    <div className="detalle-item">
                                        <strong>Dirección:</strong>
                                        {esEditable ? (
                                            <input
                                                type="text"
                                                value={regMostrado.direccion_hecho || ''}
                                                onChange={(e) => handleEditarCampo(registro.id, 'direccion_hecho', e.target.value)}
                                            />
                                        ) : (
                                            <span>{regMostrado.direccion_hecho}</span>
                                        )}
                                    </div>
                                )}
                                
                                {(regMostrado.arma_utilizada || esEditable) && (
                                    <div className="detalle-item">
                                        <strong>Arma:</strong>
                                        {esEditable ? (
                                            <input
                                                type="text"
                                                value={regMostrado.arma_utilizada || ''}
                                                onChange={(e) => handleEditarCampo(registro.id, 'arma_utilizada', e.target.value)}
                                            />
                                        ) : (
                                            <span>{regMostrado.arma_utilizada}</span>
                                        )}
                                    </div>
                                )}
                                {(regMostrado.elemento_sustraido || regMostrado.descripcion_elemento || esEditable) && (
                                    <>
                                        <div className="detalle-item">
                                            <strong>Elemento Sustraído:</strong>
                                            {esEditable ? (
                                                <input
                                                    type="text"
                                                    value={regMostrado.elemento_sustraido || ''}
                                                    onChange={(e) => handleEditarCampo(registro.id, 'elemento_sustraido', e.target.value)}
                                                />
                                            ) : (
                                                <span>{regMostrado.elemento_sustraido}</span>
                                            )}
                                        </div>
                                        {regMostrado.descripcion_elemento && (
                                            <div className="detalle-item">
                                                <strong>Descripción:</strong>
                                                <span>{regMostrado.descripcion_elemento}</span>
                                            </div>
                                        )}
                                    </>
                                )}
                                {(regMostrado.vehiculos_utilizados || esEditable) && (
                                    <div className="detalle-item">
                                        <strong>Vehículos Utilizados:</strong>
                                        {esEditable ? (
                                            <input
                                                type="text"
                                                value={regMostrado.vehiculos_utilizados || ''}
                                                onChange={(e) => handleEditarCampo(registro.id, 'vehiculos_utilizados', e.target.value)}
                                            />
                                        ) : (
                                            <span>{regMostrado.vehiculos_utilizados}</span>
                                        )}
                                    </div>
                                )}
                            </div>
                            
                            {(regMostrado.reseña_hecho || esEditable) && (
                                <div className="resena-container">
                                    <button 
                                        className="btn-expandir-resena"
                                        onClick={() => setRegistrosExpandidos(prev => ({
                                            ...prev,
                                            [registro.id]: !prev[registro.id]
                                        }))}
                                    >
                                        {registrosExpandidos[registro.id] ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                                        Reseña del Hecho
                                    </button>
                                    {registrosExpandidos[registro.id] && (
                                        <div className="resena-contenido">
                                            {esEditable ? (
                                                <textarea
                                                    value={regMostrado.reseña_hecho || ''}
                                                    onChange={(e) => handleEditarCampo(registro.id, 'reseña_hecho', e.target.value)}
                                                    placeholder="Descripción detallada del hecho..."
                                                    rows={4}
                                                />
                                            ) : (
                                                <p>{regMostrado.reseña_hecho}</p>
                                            )}
                                        </div>
                                    )}
                                </div>
                            )}
                            
                            {/* Sección de Causantes/Mencionados */}
                            {causantes[registro.id] && causantes[registro.id].length > 0 && (
                                <div className="causantes-container">
                                    <div className="causantes-header">
                                        <strong>Causantes/Mencionados ({causantes[registro.id].length})</strong>
                                    </div>
                                    <div className="causantes-list">
                                        {causantes[registro.id].map((causante, index) => (
                                            <div key={causante.id || index} className="causante-item">
                                                <div className="causante-info">
                                                    <div className="causante-nombre">
                                                        {causante.nombre_causante || causante.alias_causante || 'Sin nombre'}
                                                    </div>
                                                    <div className="causante-detalles">
                                                        {causante.edad_causante && <span className="causante-edad">{causante.edad_causante} años</span>}
                                                        {causante.sexo_causante && <span className="causante-sexo">{causante.sexo_causante}</span>}
                                                        {causante.dni_causante && <span className="causante-dni">DNI: {causante.dni_causante}</span>}
                                                    </div>
                                                    {causante.domicilio_causante && (
                                                        <div className="causante-domicilio">
                                                            <strong>Domicilio:</strong> {causante.domicilio_causante}
                                                        </div>
                                                    )}
                                                    {causante.descripcion_causante && (
                                                        <div className="causante-descripcion">
                                                            <strong>Descripción:</strong> {causante.descripcion_causante}
                                                        </div>
                                                    )}
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}
                        </div>
                        );
                    })
                )}
            </div>
            
            {!loadingRegistros && hayMasRegistros && registros.length > 0 && vistaActual !== 'errores' && (
                <div className="cargar-mas-container">
                    <button 
                        className="btn-cargar-mas"
                        onClick={() => cargarRegistros(paginaActual + 1, true)}
                    >
                        Cargar más registros
                    </button>
                </div>
            )}
        </div>
    );
}

export default Comisaria;
