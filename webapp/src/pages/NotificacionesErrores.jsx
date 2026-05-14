import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../services/api';
import { ArrowLeft, Bell, RotateCcw, Trash2 } from 'lucide-react';
import './NotificacionesErrores.css';
import io from 'socket.io-client';

function NotificacionesErrores() {
    const [errores, setErrores] = useState([]);
    const [loading, setLoading] = useState(true);
    const [ejecutando, setEjecutando] = useState(false);
    const navigate = useNavigate();

    useEffect(() => {
        cargarErrores();

        console.log('🔧 Inicializando socket connection en NotificacionesErrores...');
        
        // Conectar al socket para notificaciones de errores
        const socketConnection = io('http://localhost:3001');
        
        socketConnection.on('connect', () => {
            console.log('📡 NotificacionesErrores conectado al socket para notificaciones de errores - ID:', socketConnection.id);
        });

        socketConnection.on('nuevos-errores', (data) => {
            console.log('🔔 Nuevos errores recibidos en NotificacionesErrores:', data.errores ? data.errores.length : 0, 'errores');
            const nuevosErrores = data.errores || [];
            setErrores(nuevosErrores);
        });

        socketConnection.on('disconnect', () => {
            console.log('📡 NotificacionesErrores desconectado del socket');
        });

        socketConnection.on('connect_error', (error) => {
            console.error('📡 Error de conexión socket en NotificacionesErrores:', error);
        });

        // Cleanup
        return () => {
            socketConnection.disconnect();
        };
    }, []);

    const cargarErrores = async () => {
        try {
            const response = await api.get('/registros/errores-globales');
            console.log('📊 Errores cargados en NotificacionesErrores:', response.data);
            setErrores(response.data.errores || []);
        } catch (error) {
            console.error('Error cargando errores:', error);
        } finally {
            setLoading(false);
        }
    };

    const ejecutarDeteccionErrores = async () => {
        setEjecutando(true);
        try {
            console.log('🔍 Ejecutando detección de errores...');
            const response = await api.post('/registros/ejecutar-detectar-errores');
            console.log('✅ Resultado:', response.data);
            // El socket actualizará automáticamente los errores
        } catch (error) {
            console.error('❌ Error ejecutando detección de errores:', error);
            alert('Error ejecutando detección de errores');
        } finally {
            setEjecutando(false);
        }
    };

    const limpiarErrores = () => {
        setErrores([]);
    };

    if (loading) {
        return (
            <div className="notificaciones-errores-container">
                <div className="loading">Cargando errores...</div>
            </div>
        );
    }

    return (
        <div className="notificaciones-errores-container">
            <nav className="notificaciones-errores-nav">
                <div className="nav-content">
                    <button
                        className="btn-volver"
                        onClick={() => navigate('/')}
                        title="Volver al Dashboard"
                    >
                        <ArrowLeft size={18} />
                        Volver
                    </button>
                    <h1 className="nav-title">
                        <Bell size={24} />
                        Notificaciones de Errores de Carga
                    </h1>
                    <div className="nav-actions">
                        <button
                            className="btn-reload"
                            onClick={ejecutarDeteccionErrores}
                            disabled={ejecutando}
                            title="Buscar nuevos errores de carga"
                        >
                            <RotateCcw size={18} className={ejecutando ? 'rotating' : ''} />
                            {ejecutando ? 'Buscando...' : 'Buscar Nuevos'}
                        </button>
                        <button
                            className="btn-limpiar"
                            onClick={limpiarErrores}
                            title="Limpiar lista de errores"
                        >
                            <Trash2 size={18} />
                            Limpiar
                        </button>
                    </div>
                </div>
            </nav>

            <main className="notificaciones-errores-main">
                <div className="errores-header">
                    <h2>Errores Detectados ({errores.length})</h2>
                    <p>Errores de carga en datos delictivos desde enero 2026</p>
                </div>

                <div className="errores-list">
                    {errores.length === 0 ? (
                        <div className="sin-errores">
                            <Bell size={48} />
                            <h3>No hay errores de carga</h3>
                            <p>Todos los datos están correctamente cargados</p>
                        </div>
                    ) : (
                        errores.map(error => (
                            <div key={error.id} className="error-card">
                                <div className="error-header">
                                    <div className="error-info">
                                        <span className="error-comisaria">{error.nombre_comisaria}</span>
                                        <span className="error-regional">{error.nombre_regional}</span>
                                        <span className="error-fecha">{error.fecha_delito || 'Sin fecha'}</span>
                                    </div>
                                    <div className="error-id">ID: {error.id}</div>
                                </div>
                                
                                <div className="error-tipo">
                                    ⚠️ {error.tipo_error}
                                </div>

                                <div className="error-detalles-grid">
                                    <div className="detalle-section">
                                        <h4>📋 Identificadores</h4>
                                        <div className="detalle-item">
                                            <span className="label">N° Sumario:</span>
                                            <span className="value">{error.nro_imagen_sumario || 'No especificado'}</span>
                                        </div>
                                        <div className="detalle-item">
                                            <span className="label">Allanamiento:</span>
                                            <span className="value">{error.id_allanamiento || 'No especificado'}</span>
                                        </div>
                                    </div>

                                    <div className="detalle-section">
                                        <h4>📅 Fecha y Hora</h4>
                                        <div className="detalle-item">
                                            <span className="label">Fecha:</span>
                                            <span className="value">{error.fecha_delito || 'No especificada'}</span>
                                        </div>
                                        <div className="detalle-item">
                                            <span className="label">Hora:</span>
                                            <span className="value">{error.hora_delito || 'No especificada'}</span>
                                        </div>
                                        <div className="detalle-item">
                                            <span className="label">Franja:</span>
                                            <span className="value">{error.franja_horaria || 'No especificada'}</span>
                                        </div>
                                    </div>

                                    <div className="detalle-section">
                                        <h4>🚨 Delito</h4>
                                        <div className="detalle-item">
                                            <span className="label">Delito:</span>
                                            <span className="value">{error.delito_cometido || 'No especificado'}</span>
                                        </div>
                                        <div className="detalle-item">
                                            <span className="label">Modus:</span>
                                            <span className="value">{error.modus_operandi || 'No especificado'}</span>
                                        </div>
                                        <div className="detalle-item">
                                            <span className="label">Elemento:</span>
                                            <span className="value">{error.elemento_sustraido || 'No especificado'}</span>
                                        </div>
                                        <div className="detalle-item">
                                            <span className="label">Arma:</span>
                                            <span className="value">{error.arma_utilizada || 'No especificada'}</span>
                                        </div>
                                    </div>

                                    <div className="detalle-section">
                                        <h4>📍 Ubicación</h4>
                                        <div className="detalle-item">
                                            <span className="label">Dirección:</span>
                                            <span className="value">{error.direccion_hecho || 'No especificada'}</span>
                                        </div>
                                        <div className="detalle-item">
                                            <span className="label">Lugar:</span>
                                            <span className="value">{error.lugar_hecho || 'No especificado'}</span>
                                        </div>
                                        <div className="detalle-item">
                                            <span className="label">Detalle:</span>
                                            <span className="value">{error.detalle_lugar || 'No especificado'}</span>
                                        </div>
                                        <div className="detalle-item">
                                            <span className="label">Coordenadas:</span>
                                            <span className="value">
                                                {error.coord_x && error.coord_y ? 
                                                    `${error.coord_x}, ${error.coord_y}` : 
                                                    'No especificadas'}
                                            </span>
                                        </div>
                                    </div>

                                    <div className="detalle-section">
                                        <h4>📝 Información Adicional</h4>
                                        <div className="detalle-item">
                                            <span className="label">Resuelto:</span>
                                            <span className="value">{error.hecho_resuelto ? 'Sí' : 'No'}</span>
                                        </div>
                                        {error.resuelto_por && (
                                            <div className="detalle-item">
                                                <span className="label">Resuelto por:</span>
                                                <span className="value">{error.resuelto_por}</span>
                                            </div>
                                        )}
                                        <div className="detalle-item">
                                            <span className="label">Editado:</span>
                                            <span className="value">{error.editado_manualmente ? 'Sí' : 'No'}</span>
                                        </div>
                                    </div>
                                </div>

                                {error.reseña_hecho && (
                                    <div className="error-relato">
                                        <h4>📖 Relato del Hecho</h4>
                                        <p>{error.reseña_hecho}</p>
                                    </div>
                                )}
                            </div>
                        ))
                    )}
                </div>
            </main>
        </div>
    );
}

export default NotificacionesErrores;