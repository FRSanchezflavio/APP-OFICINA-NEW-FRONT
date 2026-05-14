import { useState, useRef, useEffect } from 'react';
import { useInforme } from '../context/InformeContext';
import { FileText, Download, Trash2, Save, Upload, Heading1, Heading2, Type, FileImage, Image as ImageIcon, Link, Video, GripVertical, ArrowUp, ArrowDown, Plus } from 'lucide-react';
import { BarChart, Bar, LineChart, Line, PieChart, Pie, Cell, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import { toPng } from 'html-to-image';
import jsPDF from 'jspdf';
import EditorDocumento from '../components/EditorDocumento';
import './GeneradorInformes.css';

// Componente para imágenes con posición libre
function ImagenLibre({ elemento, elementosInforme, reordenarElementos, eliminarElemento, offsetPaginaY = 0 }) {
    const [posicion, setPosicion] = useState(elemento.posicion || { x: 100, y: 100 });
    const [tamaño, setTamaño] = useState(elemento.tamaño || { width: 200, height: 200 });
    const [arrastrando, setArrastrando] = useState(false);
    const [redimensionando, setRedimensionando] = useState(false);
    const [offset, setOffset] = useState({ x: 0, y: 0 });
    const imgRef = useRef(null);

    const handleMouseDown = (e) => {
        if (e.target.classList.contains('resize-handle')) return;
        setArrastrando(true);
        
        // Obtener posición relativa al contenedor pagina-informe
        const paginaInforme = imgRef.current.closest('.pagina-informe');
        if (paginaInforme) {
            const rect = paginaInforme.getBoundingClientRect();
            setOffset({
                x: e.clientX - posicion.x - rect.left,
                y: e.clientY - posicion.y - rect.top
            });
        } else {
            setOffset({
                x: e.clientX - posicion.x,
                y: e.clientY - posicion.y
            });
        }
    };

    const handleMouseMove = (e) => {
        if (arrastrando) {
            // Calcular posición relativa al contenedor pagina-informe
            const paginaInforme = imgRef.current.closest('.pagina-informe');
            if (paginaInforme) {
                const rect = paginaInforme.getBoundingClientRect();
                const nuevaX = e.clientX - offset.x - rect.left;
                const nuevaY = e.clientY - offset.y - rect.top;
                setPosicion({ x: nuevaX, y: nuevaY });
            } else {
                const nuevaX = e.clientX - offset.x;
                const nuevaY = e.clientY - offset.y;
                setPosicion({ x: nuevaX, y: nuevaY });
            }
        } else if (redimensionando) {
            const rect = imgRef.current.getBoundingClientRect();
            const nuevoWidth = e.clientX - rect.left;
            const nuevoHeight = e.clientY - rect.top;
            if (nuevoWidth > 50 && nuevoHeight > 50) {
                setTamaño({ width: nuevoWidth, height: nuevoHeight });
            }
        }
    };

    const handleMouseUp = () => {
        if (arrastrando || redimensionando) {
            // Guardar cambios - convertir posición relativa a absoluta
            const posicionAbsoluta = {
                x: posicion.x,
                y: posicion.y + offsetPaginaY  // Sumar el offset de la página
            };
            
            const elementosActualizados = elementosInforme.map(el => 
                el.id === elemento.id 
                    ? { ...el, posicion: posicionAbsoluta, tamaño }
                    : el
            );
            reordenarElementos(elementosActualizados);
        }
        setArrastrando(false);
        setRedimensionando(false);
    };

    const cambiarZIndex = (direccion) => {
        const elementosActualizados = elementosInforme.map(el => 
            el.id === elemento.id 
                ? { ...el, zIndex: (el.zIndex || 1) + direccion }
                : el
        );
        reordenarElementos(elementosActualizados);
    };

    useEffect(() => {
        if (arrastrando || redimensionando) {
            document.addEventListener('mousemove', handleMouseMove);
            document.addEventListener('mouseup', handleMouseUp);
            return () => {
                document.removeEventListener('mousemove', handleMouseMove);
                document.removeEventListener('mouseup', handleMouseUp);
            };
        }
    }, [arrastrando, redimensionando, offset, posicion, tamaño]);

    return (
        <div 
            ref={imgRef}
            className="imagen-libre"
            style={{
                position: 'absolute',
                left: `${posicion.x}px`,
                top: `${posicion.y}px`,
                width: `${tamaño.width}px`,
                height: `${tamaño.height}px`,
                zIndex: elemento.zIndex || 1000,
                pointerEvents: 'none'
            }}
        >
            {!elemento.ocultarControles && (
                <div 
                    className="drag-handle"
                    onMouseDown={handleMouseDown}
                    style={{
                        position: 'absolute',
                        top: '-10px',
                        left: '-10px',
                        width: '20px',
                        height: '20px',
                        background: 'rgba(0,0,0,0.8)',
                        borderRadius: '50%',
                        cursor: 'move',
                        zIndex: 10,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: '12px',
                        color: 'white',
                        pointerEvents: 'auto'
                    }}
                >
                    ↕
                </div>
            )}
            <img 
                src={elemento.imageData}
                alt={elemento.titulo || 'Imagen'}
                crossOrigin="anonymous"
                style={{
                    width: '100%',
                    height: '100%',
                    objectFit: 'fill',
                    pointerEvents: 'none',
                    display: 'block'
                }}
            />
            {!elemento.ocultarControles && (
                <div className="imagen-libre-controles" style={{ pointerEvents: 'auto' }}>
                    <button 
                        className="btn-zindex" 
                        onClick={() => cambiarZIndex(1)}
                        title="Traer al frente"
                    >
                        <ArrowUp size={14} />
                    </button>
                    <button 
                        className="btn-zindex" 
                        onClick={() => cambiarZIndex(-1)}
                        title="Enviar atrás"
                    >
                        <ArrowDown size={14} />
                    </button>
                    <button 
                        className="btn-zindex btn-eliminar-img" 
                        onClick={() => eliminarElemento(elemento.id)}
                        title="Eliminar imagen"
                    >
                        <Trash2 size={14} />
                    </button>
                </div>
            )}
            {!elemento.ocultarControles && (
                <div 
                    className="resize-handle"
                    onMouseDown={(e) => {
                        e.stopPropagation();
                        setRedimensionando(true);
                    }}
                    style={{ pointerEvents: 'auto' }}
                />
            )}
        </div>
    );
}

// Componente para gráficos con posición libre
function GraficoLibre({ elemento, elementosInforme, reordenarElementos, eliminarElemento, offsetPaginaY = 0 }) {
    const [posicion, setPosicion] = useState(elemento.posicion || { x: 50, y: 50 });
    const [tamaño, setTamaño] = useState(elemento.tamaño || { width: 400, height: 300 });
    const [arrastrando, setArrastrando] = useState(false);
    const [redimensionando, setRedimensionando] = useState(false);
    const [offset, setOffset] = useState({ x: 0, y: 0 });
    const graficoRef = useRef(null);

    const handleMouseDown = (e) => {
        if (e.target.classList.contains('resize-handle')) return;
        setArrastrando(true);
        
        // Obtener posición relativa al contenedor pagina-informe
        const paginaInforme = graficoRef.current.closest('.pagina-informe');
        if (paginaInforme) {
            const rect = paginaInforme.getBoundingClientRect();
            setOffset({
                x: e.clientX - posicion.x - rect.left,
                y: e.clientY - posicion.y - rect.top
            });
        } else {
            setOffset({
                x: e.clientX - posicion.x,
                y: e.clientY - posicion.y
            });
        }
    };

    const handleMouseMove = (e) => {
        if (arrastrando) {
            // Calcular posición relativa al contenedor pagina-informe
            const paginaInforme = graficoRef.current.closest('.pagina-informe');
            if (paginaInforme) {
                const rect = paginaInforme.getBoundingClientRect();
                const nuevaX = e.clientX - offset.x - rect.left;
                const nuevaY = e.clientY - offset.y - rect.top;
                setPosicion({ x: nuevaX, y: nuevaY });
            } else {
                const nuevaX = e.clientX - offset.x;
                const nuevaY = e.clientY - offset.y;
                setPosicion({ x: nuevaX, y: nuevaY });
            }
        } else if (redimensionando) {
            const rect = graficoRef.current.getBoundingClientRect();
            const nuevoWidth = e.clientX - rect.left;
            const nuevoHeight = e.clientY - rect.top;
            if (nuevoWidth > 100 && nuevoHeight > 100) {
                setTamaño({ width: nuevoWidth, height: nuevoHeight });
            }
        }
    };

    const handleMouseUp = () => {
        if (arrastrando || redimensionando) {
            // Guardar cambios - convertir posición relativa a absoluta
            const posicionAbsoluta = {
                x: posicion.x,
                y: posicion.y + offsetPaginaY  // Sumar el offset de la página
            };
            
            const elementosActualizados = elementosInforme.map(el => 
                el.id === elemento.id 
                    ? { ...el, posicion: posicionAbsoluta, tamaño }
                    : el
            );
            reordenarElementos(elementosActualizados);
        }
        setArrastrando(false);
        setRedimensionando(false);
    };

    const cambiarZIndex = (direccion) => {
        const elementosActualizados = elementosInforme.map(el => 
            el.id === elemento.id 
                ? { ...el, zIndex: (el.zIndex || 1) + direccion }
                : el
        );
        reordenarElementos(elementosActualizados);
    };

    useEffect(() => {
        if (arrastrando || redimensionando) {
            document.addEventListener('mousemove', handleMouseMove);
            document.addEventListener('mouseup', handleMouseUp);
            return () => {
                document.removeEventListener('mousemove', handleMouseMove);
                document.removeEventListener('mouseup', handleMouseUp);
            };
        }
    }, [arrastrando, redimensionando, offset, posicion, tamaño]);

    return (
        <div 
            ref={graficoRef}
            className="grafico-libre"
            style={{
                position: 'absolute',
                left: `${posicion.x}px`,
                top: `${posicion.y}px`,
                width: `${tamaño.width}px`,
                height: `${tamaño.height}px`,
                zIndex: elemento.zIndex || 1000,
                pointerEvents: 'none'
            }}
        >
            {!elemento.ocultarControles && (
                <div 
                    className="drag-handle"
                    onMouseDown={handleMouseDown}
                    style={{
                        position: 'absolute',
                        top: '-10px',
                        left: '-10px',
                        width: '20px',
                        height: '20px',
                        background: 'rgba(0,0,0,0.8)',
                        borderRadius: '50%',
                        cursor: 'move',
                        zIndex: 10,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: '12px',
                        color: 'white',
                        pointerEvents: 'auto'
                    }}
                >
                    ↕
                </div>
            )}
            <div style={{
                width: '100%',
                height: '100%',
                overflow: 'hidden',
                pointerEvents: 'auto',
                background: 'white',
                borderRadius: '8px',
                border: '1px solid #e2e8f0',
                boxShadow: '0 2px 8px rgba(0,0,0,0.1)',
                display: 'flex',
                flexDirection: 'column'
            }}>
                {elemento.titulo && (
                    <div style={{
                        padding: '8px 12px',
                        borderBottom: '1px solid #e2e8f0',
                        fontWeight: 'bold',
                        fontSize: '14px',
                        color: '#2d3748',
                        flexShrink: 0
                    }}>
                        {elemento.titulo}
                    </div>
                )}
                {elemento.imageData && (
                    <img 
                        src={elemento.imageData}
                        alt={elemento.titulo || 'Gráfico'}
                        crossOrigin="anonymous"
                        style={{
                            width: '100%',
                            height: '100%',
                            objectFit: 'contain',
                            pointerEvents: 'none'
                        }}
                    />
                )}
            </div>
            {!elemento.ocultarControles && (
                <div className="grafico-libre-controles" style={{ pointerEvents: 'auto' }}>
                    <button 
                        className="btn-zindex" 
                        onClick={() => cambiarZIndex(1)}
                        title="Traer al frente"
                    >
                        <ArrowUp size={14} />
                    </button>
                    <button 
                        className="btn-zindex" 
                        onClick={() => cambiarZIndex(-1)}
                        title="Enviar atrás"
                    >
                        <ArrowDown size={14} />
                    </button>
                    <button 
                        className="btn-zindex btn-eliminar-grafico" 
                        onClick={() => eliminarElemento(elemento.id)}
                        title="Eliminar gráfico"
                    >
                        <Trash2 size={14} />
                    </button>
                </div>
            )}
            {!elemento.ocultarControles && (
                <div 
                    className="resize-handle"
                    onMouseDown={(e) => {
                        e.stopPropagation();
                        setRedimensionando(true);
                    }}
                    style={{ pointerEvents: 'auto' }}
                />
            )}
        </div>
    );
}

// Componente para cuadro de referencia con posición libre
function CuadroReferenciaLibre({ elemento, elementosInforme, reordenarElementos, eliminarElemento, offsetPaginaY = 0 }) {
    const [posicion, setPosicion] = useState(elemento.posicion || { x: 50, y: 50 });
    const [tamaño, setTamaño] = useState(elemento.tamaño || { width: 400, height: 300 });
    const [arrastrando, setArrastrando] = useState(false);
    const [redimensionando, setRedimensionando] = useState(false);
    const [offset, setOffset] = useState({ x: 0, y: 0 });
    const cuadroRef = useRef(null);

    const handleMouseDown = (e) => {
        if (e.target.classList.contains('resize-handle') || e.target.closest('.cuadro-referencia')) return;
        setArrastrando(true);
        
        // Obtener posición relativa al contenedor pagina-informe
        const paginaInforme = cuadroRef.current.closest('.pagina-informe');
        if (paginaInforme) {
            const rect = paginaInforme.getBoundingClientRect();
            setOffset({
                x: e.clientX - posicion.x - rect.left,
                y: e.clientY - posicion.y - rect.top
            });
        } else {
            setOffset({
                x: e.clientX - posicion.x,
                y: e.clientY - posicion.y
            });
        }
    };

    const handleMouseMove = (e) => {
        if (arrastrando) {
            // Calcular posición relativa al contenedor pagina-informe
            const paginaInforme = cuadroRef.current.closest('.pagina-informe');
            if (paginaInforme) {
                const rect = paginaInforme.getBoundingClientRect();
                const nuevaX = e.clientX - offset.x - rect.left;
                const nuevaY = e.clientY - offset.y - rect.top;
                setPosicion({ x: nuevaX, y: nuevaY });
            } else {
                const nuevaX = e.clientX - offset.x;
                const nuevaY = e.clientY - offset.y;
                setPosicion({ x: nuevaX, y: nuevaY });
            }
        } else if (redimensionando) {
            const rect = cuadroRef.current.getBoundingClientRect();
            const nuevoWidth = e.clientX - rect.left;
            const nuevoHeight = e.clientY - rect.top;
            if (nuevoWidth > 200 && nuevoHeight > 150) {
                setTamaño({ width: nuevoWidth, height: nuevoHeight });
            }
        }
    };

    const handleMouseUp = () => {
        if (arrastrando || redimensionando) {
            // Guardar cambios - convertir posición relativa a absoluta
            const posicionAbsoluta = {
                x: posicion.x,
                y: posicion.y + offsetPaginaY  // Sumar el offset de la página
            };
            
            const elementosActualizados = elementosInforme.map(el => 
                el.id === elemento.id 
                    ? { ...el, posicion: posicionAbsoluta, tamaño }
                    : el
            );
            reordenarElementos(elementosActualizados);
        }
        setArrastrando(false);
        setRedimensionando(false);
    };

    const cambiarZIndex = (direccion) => {
        const elementosActualizados = elementosInforme.map(el => 
            el.id === elemento.id 
                ? { ...el, zIndex: (el.zIndex || 1) + direccion }
                : el
        );
        reordenarElementos(elementosActualizados);
    };

    useEffect(() => {
        if (arrastrando || redimensionando) {
            document.addEventListener('mousemove', handleMouseMove);
            document.addEventListener('mouseup', handleMouseUp);
            return () => {
                document.removeEventListener('mousemove', handleMouseMove);
                document.removeEventListener('mouseup', handleMouseUp);
            };
        }
    }, [arrastrando, redimensionando, offset, posicion, tamaño]);

    return (
        <div 
            ref={cuadroRef}
            className="cuadro-referencia-libre"
            style={{
                position: 'absolute',
                left: `${posicion.x}px`,
                top: `${posicion.y}px`,
                width: `${tamaño.width}px`,
                height: `${tamaño.height}px`,
                zIndex: elemento.zIndex || 1000,
                pointerEvents: 'none'
            }}
        >
            {!elemento.ocultarControles && (
                <div 
                    className="drag-handle"
                    onMouseDown={handleMouseDown}
                    style={{
                        position: 'absolute',
                        top: '-10px',
                        left: '-10px',
                        width: '20px',
                        height: '20px',
                        background: 'rgba(0,0,0,0.8)',
                        borderRadius: '50%',
                        cursor: 'move',
                        zIndex: 10,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: '12px',
                        color: 'white',
                        pointerEvents: 'auto'
                    }}
                >
                    ↕
                </div>
            )}
            <div className="cuadro-referencia" style={{ 
                width: '100%', 
                height: '100%', 
                overflow: 'hidden',
                pointerEvents: 'auto',
                display: 'flex',
                flexDirection: 'column',
                fontSize: 'clamp(10px, 1.5vw, 12px)'
            }}>
                <h4 style={{ 
                    margin: '0 0 0.5rem 0', 
                    fontSize: 'clamp(11px, 1.8vw, 14px)', 
                    fontWeight: '600',
                    color: '#1a1a1a',
                    borderBottom: '2px solid #d4af37',
                    paddingBottom: '0.3rem',
                    textTransform: 'uppercase',
                    letterSpacing: '0.5px',
                    flexShrink: 0
                }}>
                    📊 Ref
                </h4>
                
                <div className="referencias-agrupadas" style={{
                    flex: 1,
                    overflow: 'hidden',
                    fontSize: 'clamp(10px, 1.5vw, 11px)',
                    lineHeight: '1.2'
                }}>
                    {elemento.estadisticasAgrupadas.map((grupo, gIdx) => {
                        // Saltar esclarecidos aquí (se renderizan en INDICACIONES)
                        if (grupo.tipo === 'esclarecido') {
                            return null;
                        }
                        
                        // Renderizar grupos de delitos
                        return (
                        <div key={gIdx} className="grupo-delito" style={{ marginBottom: '4px', padding: '4px 0', borderBottom: '1px solid #eee' }}>
                            <div className="grupo-header" style={{ fontWeight: 'bold', fontSize: 'clamp(10px, 1.6vw, 12px)', marginBottom: '2px' }}>
                                {grupo.nombre}
                            </div>
                            
                            {/* Modalidades del grupo */}
                            <div className="grupo-modalidades" style={{ display: 'flex', flexDirection: 'column', gap: '2px', padding: '2px 0' }}>
                                {grupo.modalidades.map((modalidad, mIdx) => {
                                    return (
                                        <div key={mIdx} className="modalidad-item" style={{ 
                                            display: 'flex', 
                                            gap: '4px', 
                                            alignItems: 'center',
                                            padding: '2px 0',
                                            minHeight: 'auto'
                                        }}>
                                            <div className="modalidad-simbolo" style={{ flexShrink: 0 }}>
                                                <svg width="16" height="16" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                                                    {modalidad.esTentativa && (
                                                        <rect x="3" y="3" width="18" height="18" fill="none" stroke="#000000" strokeWidth="2.5"/>
                                                    )}
                                                    {modalidad.forma === 'circle' && (
                                                        <circle cx="12" cy="12" r="7" fill={modalidad.color} stroke="#fff" strokeWidth="1.5"/>
                                                    )}
                                                    {modalidad.forma === 'triangle' && (
                                                        <path d="M12 4 L20 20 L4 20 Z" fill={modalidad.color} stroke="#fff" strokeWidth="1.5"/>
                                                    )}
                                                    {modalidad.forma === 'square' && (
                                                        <rect x="6" y="6" width="12" height="12" fill={modalidad.color} stroke="#fff" strokeWidth="1.5"/>
                                                    )}
                                                </svg>
                                            </div>
                                            <span className="modalidad-label" style={{ flex: 1, minWidth: 0, textOverflow: 'ellipsis', overflow: 'hidden', whiteSpace: 'nowrap' }}>{modalidad.label}</span>
                                            <span className="modalidad-cantidad" style={{ flexShrink: 0, fontWeight: 'bold' }}>{modalidad.cantidad}</span>
                                        </div>
                                    );
                                })}
                            </div>
                            
                            {/* Subtotal del grupo */}
                            <div className="grupo-subtotal" style={{ display: 'flex', justifyContent: 'space-between', fontSize: 'clamp(9px, 1.3vw, 10px)', fontWeight: 'bold', marginTop: '2px', paddingTop: '2px', borderTop: '1px solid #ddd' }}>
                                <span className="subtotal-label">{grupo.nombre}:</span>
                                <span className="subtotal-cantidad">{grupo.subtotal}</span>
                            </div>
                        </div>
                        );
                    })}
                    
                    {/* Total general */}
                    {elemento.totalGeneral > 0 && (
                        <div className="total-general" style={{ display: 'flex', justifyContent: 'space-between', fontSize: 'clamp(10px, 1.5vw, 11px)', fontWeight: 'bold', marginTop: '3px', paddingTop: '3px', borderTop: '2px solid #d4af37', color: '#000' }}>
                            <span className="total-label">TOTAL:</span>
                            <span className="total-cantidad">{elemento.totalGeneral}</span>
                        </div>
                    )}
                    
                    {/* INDICACIONES - Esclarecidos */}
                    {elemento.totalEsclarecidos > 0 && (
                        <div className="indicaciones-section" style={{ marginTop: '3px', paddingTop: '3px', borderTop: '2px solid #d4af37' }}>
                            <div className="indicaciones-header" style={{ fontWeight: 'bold', fontSize: 'clamp(9px, 1.3vw, 10px)', marginBottom: '2px' }}>✓ ESC.</div>
                            <div className="indicaciones-list">
                                {elemento.estadisticasAgrupadas.map((grupo, gIdx) => {
                                    if (grupo.tipo === 'esclarecido') {
                                        const simbolo = `
                                            <svg width="20" height="20" viewBox="0 0 24 24">
                                                <circle cx="12" cy="12" r="8" 
                                                    fill="none" 
                                                    stroke="${grupo.color}" 
                                                    stroke-width="3"/>
                                            </svg>
                                        `;
                                        
                                        return (
                                            <div key={gIdx} className="indicacion-item" style={{ display: 'flex', gap: '3px', alignItems: 'center', padding: '1px 0', fontSize: 'clamp(8px, 1.2vw, 9px)' }}>
                                                <div 
                                                    className="indicacion-simbolo" 
                                                    dangerouslySetInnerHTML={{ __html: simbolo }}
                                                    style={{ flexShrink: 0 }}
                                                />
                                                <span className="indicacion-label" style={{ flex: 1, minWidth: 0, textOverflow: 'ellipsis', overflow: 'hidden', whiteSpace: 'nowrap' }}>
                                                    {grupo.tipoEsclarecido}:
                                                </span>
                                                <span className="indicacion-cantidad" style={{ flexShrink: 0, fontWeight: 'bold' }}>{grupo.cantidad}</span>
                                            </div>
                                        );
                                    }
                                    return null;
                                })}
                            </div>
                        </div>
                    )}
                </div>
            </div>
            {!elemento.ocultarControles && (
                <div className="cuadro-referencia-controles" style={{ pointerEvents: 'auto' }}>
                    <button 
                        className="btn-zindex" 
                        onClick={() => cambiarZIndex(1)}
                        title="Traer al frente"
                    >
                        <ArrowUp size={14} />
                    </button>
                    <button 
                        className="btn-zindex" 
                        onClick={() => cambiarZIndex(-1)}
                        title="Enviar atrás"
                    >
                        <ArrowDown size={14} />
                    </button>
                    <button 
                        className="btn-zindex btn-eliminar-cuadro" 
                        onClick={() => eliminarElemento(elemento.id)}
                        title="Eliminar cuadro de referencia"
                    >
                        <Trash2 size={14} />
                    </button>
                </div>
            )}
            {!elemento.ocultarControles && (
                <div 
                    className="resize-handle"
                    onMouseDown={(e) => {
                        e.stopPropagation();
                        setRedimensionando(true);
                    }}
                    style={{ pointerEvents: 'auto' }}
                />
            )}
        </div>
    );
}

// Componente para mapa con herramientas de dibujo
function MapaConDibujo({ elemento }) {
    const [modoDibujo, setModoDibujo] = useState(false);
    const [herramienta, setHerramienta] = useState('lapiz'); // lapiz, linea, circulo, rectangulo
    const [color, setColor] = useState('#FF0000');
    const [grosor, setGrosor] = useState(2);
    const [estilo, setEstilo] = useState('solid'); // solid o dashed
    const [dibujando, setDibujando] = useState(false);
    const [startPos, setStartPos] = useState({ x: 0, y: 0 });
    const [currentPos, setCurrentPos] = useState({ x: 0, y: 0 }); // Posición actual del mouse
    const [historialDibujos, setHistorialDibujos] = useState([]); // Historial de dibujos completados
    const imgRef = useRef(null);
    const canvasRef = useRef(null);
    const ctxRef = useRef(null);

    useEffect(() => {
        if (!canvasRef.current || !imgRef.current) return;
        
        const canvas = canvasRef.current;
        const img = imgRef.current;
        
        // Esperar a que la imagen cargue
        const actualizarCanvas = () => {
            canvas.width = img.offsetWidth;
            canvas.height = img.offsetHeight;
            const ctx = canvas.getContext('2d');
            ctxRef.current = ctx;
        };

        if (img.complete) {
            actualizarCanvas();
        } else {
            img.addEventListener('load', actualizarCanvas);
            return () => img.removeEventListener('load', actualizarCanvas);
        }
    }, [elemento.imagenUrl, modoDibujo]);

    const handleMouseDown = (e) => {
        if (!modoDibujo) return;
        
        e.preventDefault();
        e.stopPropagation();
        setDibujando(true);
        const rect = canvasRef.current.getBoundingClientRect();
        const posInicial = {
            x: e.clientX - rect.left,
            y: e.clientY - rect.top
        };
        setStartPos(posInicial);
        
        // Para lápiz, inicializar array de puntos
        if (herramienta === 'lapiz') {
            setStartPos({ ...posInicial, puntos: [posInicial] });
        }
    };

    const handleMouseMove = (e) => {
        if (!dibujando || !modoDibujo || !ctxRef.current) return;
        
        e.preventDefault();
        e.stopPropagation();

        const canvas = canvasRef.current;
        const rect = canvas.getBoundingClientRect();
        const currentX = e.clientX - rect.left;
        const currentY = e.clientY - rect.top;
        
        // Guardar posición actual para mouseUp
        setCurrentPos({ x: currentX, y: currentY });

        const ctx = ctxRef.current;
        
        // Redibujar canvas limpio
        ctx.clearRect(0, 0, canvas.width, canvas.height);

        // Redibujar todos los dibujos anteriores
        historialDibujos.forEach(dibujo => {
            ctx.strokeStyle = dibujo.color;
            ctx.fillStyle = dibujo.color;
            ctx.lineWidth = dibujo.grosor;
            if (dibujo.estilo === 'dashed') {
                ctx.setLineDash([5, 5]);
            } else {
                ctx.setLineDash([]);
            }
            ctx.lineCap = 'round';
            ctx.lineJoin = 'round';

            if (dibujo.tipo === 'lapiz') {
                dibujo.puntos.forEach((punto, idx) => {
                    if (idx === 0) {
                        ctx.beginPath();
                        ctx.moveTo(punto.x, punto.y);
                    } else {
                        ctx.lineTo(punto.x, punto.y);
                        ctx.stroke();
                    }
                });
            } else if (dibujo.tipo === 'linea') {
                ctx.beginPath();
                ctx.moveTo(dibujo.start.x, dibujo.start.y);
                ctx.lineTo(dibujo.end.x, dibujo.end.y);
                ctx.stroke();
            } else if (dibujo.tipo === 'rectangulo') {
                ctx.strokeRect(dibujo.start.x, dibujo.start.y, dibujo.end.x - dibujo.start.x, dibujo.end.y - dibujo.start.y);
            } else if (dibujo.tipo === 'circulo') {
                const radius = Math.sqrt(Math.pow(dibujo.end.x - dibujo.start.x, 2) + Math.pow(dibujo.end.y - dibujo.start.y, 2));
                ctx.beginPath();
                ctx.arc(dibujo.start.x, dibujo.start.y, radius, 0, 2 * Math.PI);
                ctx.stroke();
            }
        });

        // Configurar estilo
        ctx.strokeStyle = color;
        ctx.fillStyle = color;
        ctx.lineWidth = grosor;
        if (estilo === 'dashed') {
            ctx.setLineDash([5, 5]);
        } else {
            ctx.setLineDash([]);
        }
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        switch (herramienta) {
            case 'lapiz':
                // Dibujo libre acumulando puntos
                const nuevosPuntos = startPos.puntos ? [...startPos.puntos] : [startPos];
                nuevosPuntos.push({ x: currentX, y: currentY });
                setStartPos({ ...startPos, puntos: nuevosPuntos });
                
                ctx.beginPath();
                ctx.moveTo(currentX - 1, currentY);
                ctx.lineTo(currentX, currentY);
                ctx.stroke();
                break;
            case 'linea':
                ctx.beginPath();
                ctx.moveTo(startPos.x, startPos.y);
                ctx.lineTo(currentX, currentY);
                ctx.stroke();
                break;
            case 'rectangulo':
                const width = currentX - startPos.x;
                const height = currentY - startPos.y;
                ctx.strokeRect(startPos.x, startPos.y, width, height);
                break;
            case 'circulo':
                const radius = Math.sqrt(Math.pow(currentX - startPos.x, 2) + Math.pow(currentY - startPos.y, 2));
                ctx.beginPath();
                ctx.arc(startPos.x, startPos.y, radius, 0, 2 * Math.PI);
                ctx.stroke();
                break;
            default:
                break;
        }
    };

    const handleMouseUp = () => {
        if (!dibujando || !modoDibujo) return;
        
        // Crear objeto del dibujo completado
        const nuevoDibujo = {
            tipo: herramienta,
            color,
            grosor,
            estilo,
            start: { x: startPos.x, y: startPos.y }
        };

        // Agregar propiedades específicas según el tipo
        if (herramienta === 'lapiz' && startPos.puntos) {
            nuevoDibujo.puntos = startPos.puntos;
        } else {
            // Para linea, rectangulo y circulo usamos end
            nuevoDibujo.end = { x: currentPos.x, y: currentPos.y };
        }

        // Agregar a historial
        setHistorialDibujos([...historialDibujos, nuevoDibujo]);
        
        setDibujando(false);
    };

    const limpiarDibujo = () => {
        if (ctxRef.current && canvasRef.current) {
            ctxRef.current.clearRect(0, 0, canvasRef.current.width, canvasRef.current.height);
            setHistorialDibujos([]);
        }
    };

    return (
        <div className="mapa-con-dibujo" style={{ 
            position: 'relative',
            pointerEvents: modoDibujo ? 'none' : 'auto',
            userSelect: modoDibujo ? 'none' : 'auto'
        }}>
            <div style={{
                position: 'absolute',
                top: '10px',
                left: '10px',
                backgroundColor: 'white',
                padding: '12px',
                borderRadius: '8px',
                boxShadow: '0 2px 8px rgba(0,0,0,0.1)',
                zIndex: 100,
                display: 'flex',
                gap: '8px',
                alignItems: 'center',
                flexWrap: 'wrap',
                maxWidth: '500px',
                pointerEvents: 'auto'
            }}>
                <button
                    onClick={() => setModoDibujo(!modoDibujo)}
                    style={{
                        padding: '6px 12px',
                        backgroundColor: modoDibujo ? '#4CAF50' : '#667eea',
                        color: 'white',
                        border: 'none',
                        borderRadius: '4px',
                        cursor: 'pointer',
                        fontWeight: 'bold',
                        fontSize: '12px'
                    }}
                >
                    {modoDibujo ? '✓ Dibujando' : '🎨 Dibujar'}
                </button>

                {modoDibujo && (
                    <>
                        <select
                            value={herramienta}
                            onChange={(e) => setHerramienta(e.target.value)}
                            style={{ padding: '6px', borderRadius: '4px', border: '1px solid #ccc', fontSize: '12px' }}
                        >
                            <option value="lapiz">✏️ Lápiz</option>
                            <option value="linea">📏 Línea</option>
                            <option value="rectangulo">▭ Rectángulo</option>
                            <option value="circulo">● Círculo</option>
                        </select>

                        <input
                            type="color"
                            value={color}
                            onChange={(e) => setColor(e.target.value)}
                            title="Color"
                            style={{ width: '30px', height: '30px', cursor: 'pointer', border: 'none', borderRadius: '4px' }}
                        />

                        <select
                            value={grosor}
                            onChange={(e) => setGrosor(parseInt(e.target.value))}
                            style={{ padding: '6px', borderRadius: '4px', border: '1px solid #ccc', fontSize: '12px' }}
                        >
                            <option value="1">1px</option>
                            <option value="2">2px</option>
                            <option value="3">3px</option>
                            <option value="4">4px</option>
                            <option value="5">5px</option>
                            <option value="6">6px</option>
                        </select>

                        <select
                            value={estilo}
                            onChange={(e) => setEstilo(e.target.value)}
                            style={{ padding: '6px', borderRadius: '4px', border: '1px solid #ccc', fontSize: '12px' }}
                        >
                            <option value="solid">─ Sólida</option>
                            <option value="dashed">- - Punteada</option>
                        </select>

                        <button
                            onClick={limpiarDibujo}
                            style={{
                                padding: '6px 12px',
                                backgroundColor: '#f44336',
                                color: 'white',
                                border: 'none',
                                borderRadius: '4px',
                                cursor: 'pointer',
                                fontSize: '12px'
                            }}
                        >
                            🗑️ Limpiar
                        </button>
                    </>
                )}
            </div>

            <div style={{ position: 'relative', display: 'inline-block', width: '100%' }}>
                <img
                    ref={imgRef}
                    src={elemento.imagenUrl}
                    alt="Mapa"
                    draggable={false}
                    style={{
                        width: '100%',
                        height: 'auto',
                        maxHeight: '550px',
                        objectFit: 'cover',
                        display: 'block',
                        pointerEvents: modoDibujo ? 'none' : 'auto',
                        userSelect: 'none'
                    }}
                />
                {elemento.imagenUrl && (
                    <canvas
                        ref={canvasRef}
                        onMouseDown={handleMouseDown}
                        onMouseMove={handleMouseMove}
                        onMouseUp={handleMouseUp}
                        onMouseLeave={handleMouseUp}
                        style={{
                            position: 'absolute',
                            top: 0,
                            left: 0,
                            cursor: modoDibujo ? 'crosshair' : 'default',
                            pointerEvents: modoDibujo ? 'auto' : 'none',
                            touchAction: modoDibujo ? 'none' : 'auto'
                        }}
                    />
                )}
            </div>
        </div>
    );
}

function GeneradorInformes() {
    const { 
        elementosInforme, 
        eliminarElemento, 
        reordenarElementos, 
        limpiarInforme, 
        agregarElemento,
        contenidoTextoLibre,
        tituloInforme,
        setTituloInforme,
        actualizarContenidoTextoLibre,
        guardarInforme,
        cargarInforme
    } = useInforme();
    const [dragSourceId, setDragSourceId] = useState(null);
    const [generando, setGenerando] = useState(false);
    const [generandoGraficos, setGenerandoGraficos] = useState(false);
    const [mostrarMenuAgregar, setMostrarMenuAgregar] = useState(false);
    const [mostrarModalSIDIC, setMostrarModalSIDIC] = useState(false);
    const [comisarias, setComisarias] = useState([]);
    const [comisariaSeleccionada, setComisariaSeleccionada] = useState('');
    const [fechaInicioSIDIC, setFechaInicioSIDIC] = useState('');
    const [fechaFinSIDIC, setFechaFinSIDIC] = useState('');
    const [modoEditorLibre, setModoEditorLibre] = useState(true); // Modo editor tipo Word por defecto
    const informeRef = useRef(null);
    const editorRef = useRef(null);
    
    // Estados para modo dibujo global
    const [modoDibujoGlobal, setModoDibujoGlobal] = useState(false);
    const [herramientaDibujo, setHerramientaDibujo] = useState('lapiz'); // lapiz, linea, circulo, rectangulo
    const [colorDibujo, setColorDibujo] = useState('#FF0000');
    const [grosorDibujo, setGrosorDibujo] = useState(3);
    const [estiloDibujo, setEstiloDibujo] = useState('solid'); // solid o dashed
    const canvasGlobalRef = useRef(null);
    const [dibujando, setDibujando] = useState(false);
    const [posInicial, setPosInicial] = useState(null);
    const [trazosLibres, setTrazosLibres] = useState([]);
    const [historialDibujosGlobal, setHistorialDibujosGlobal] = useState([]);

    const COLORS = ['#667eea', '#764ba2', '#f093fb', '#4facfe', '#43e97b', '#fa709a', '#fee140', '#30cfd0'];

    // Cargar lista de comisarías al montar
    useEffect(() => {
        const cargarComisarias = async () => {
            try {
                const token = localStorage.getItem('token');
                const response = await fetch('http://localhost:3001/api/regionales/comisarias', {
                    headers: {
                        'Authorization': 'Bearer ' + token
                    }
                });
                
                if (response.ok) {
                    const data = await response.json();
                    setComisarias(data);
                }
            } catch (error) {
                console.error('Error cargando comisarías:', error);
            }
        };
        
        cargarComisarias();
    }, []);

    // Funciones para el dibujo global
    const iniciarDibujoGlobal = (e) => {
        if (!modoDibujoGlobal || !canvasGlobalRef.current) return;
        
        const canvas = canvasGlobalRef.current;
        const rect = canvas.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;
        
        setDibujando(true);
        setPosInicial({ x, y });
        
        if (herramientaDibujo === 'lapiz') {
            setTrazosLibres([{ x, y }]);
        }
    };

    const dibujarGlobal = (e) => {
        if (!dibujando || !modoDibujoGlobal || !canvasGlobalRef.current) return;
        
        const canvas = canvasGlobalRef.current;
        const ctx = canvas.getContext('2d');
        const rect = canvas.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;
        
        // Limpiar canvas
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        
        // Redibujar historial
        historialDibujosGlobal.forEach(dibujo => {
            ctx.strokeStyle = dibujo.color;
            ctx.lineWidth = dibujo.grosor;
            ctx.setLineDash(dibujo.estilo === 'dashed' ? [5, 5] : []);
            ctx.lineCap = 'round';
            ctx.lineJoin = 'round';
            
            if (dibujo.tipo === 'lapiz') {
                ctx.beginPath();
                dibujo.puntos.forEach((punto, idx) => {
                    if (idx === 0) {
                        ctx.moveTo(punto.x, punto.y);
                    } else {
                        ctx.lineTo(punto.x, punto.y);
                    }
                });
                ctx.stroke();
            } else if (dibujo.tipo === 'linea') {
                ctx.beginPath();
                ctx.moveTo(dibujo.inicio.x, dibujo.inicio.y);
                ctx.lineTo(dibujo.fin.x, dibujo.fin.y);
                ctx.stroke();
            } else if (dibujo.tipo === 'rectangulo') {
                const w = dibujo.fin.x - dibujo.inicio.x;
                const h = dibujo.fin.y - dibujo.inicio.y;
                ctx.strokeRect(dibujo.inicio.x, dibujo.inicio.y, w, h);
            } else if (dibujo.tipo === 'circulo') {
                const radio = Math.sqrt(Math.pow(dibujo.fin.x - dibujo.inicio.x, 2) + Math.pow(dibujo.fin.y - dibujo.inicio.y, 2));
                ctx.beginPath();
                ctx.arc(dibujo.inicio.x, dibujo.inicio.y, radio, 0, 2 * Math.PI);
                ctx.stroke();
            }
        });
        
        // Dibujar forma actual
        ctx.strokeStyle = colorDibujo;
        ctx.lineWidth = grosorDibujo;
        ctx.setLineDash(estiloDibujo === 'dashed' ? [5, 5] : []);
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        
        if (herramientaDibujo === 'lapiz') {
            const nuevosPuntos = [...trazosLibres, { x, y }];
            setTrazosLibres(nuevosPuntos);
            
            ctx.beginPath();
            nuevosPuntos.forEach((punto, idx) => {
                if (idx === 0) {
                    ctx.moveTo(punto.x, punto.y);
                } else {
                    ctx.lineTo(punto.x, punto.y);
                }
            });
            ctx.stroke();
        } else if (herramientaDibujo === 'linea') {
            ctx.beginPath();
            ctx.moveTo(posInicial.x, posInicial.y);
            ctx.lineTo(x, y);
            ctx.stroke();
        } else if (herramientaDibujo === 'rectangulo') {
            const w = x - posInicial.x;
            const h = y - posInicial.y;
            ctx.strokeRect(posInicial.x, posInicial.y, w, h);
        } else if (herramientaDibujo === 'circulo') {
            const radio = Math.sqrt(Math.pow(x - posInicial.x, 2) + Math.pow(y - posInicial.y, 2));
            ctx.beginPath();
            ctx.arc(posInicial.x, posInicial.y, radio, 0, 2 * Math.PI);
            ctx.stroke();
        }
    };

    const finalizarDibujoGlobal = (e) => {
        if (!dibujando || !modoDibujoGlobal) return;
        
        const canvas = canvasGlobalRef.current;
        const rect = canvas.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;
        
        const nuevoDibujo = {
            tipo: herramientaDibujo,
            color: colorDibujo,
            grosor: grosorDibujo,
            estilo: estiloDibujo
        };
        
        if (herramientaDibujo === 'lapiz') {
            nuevoDibujo.puntos = [...trazosLibres, { x, y }];
        } else {
            nuevoDibujo.inicio = posInicial;
            nuevoDibujo.fin = { x, y };
        }
        
        setHistorialDibujosGlobal([...historialDibujosGlobal, nuevoDibujo]);
        setDibujando(false);
        setPosInicial(null);
        setTrazosLibres([]);
    };

    const limpiarDibujosGlobales = () => {
        setHistorialDibujosGlobal([]);
        if (canvasGlobalRef.current) {
            const ctx = canvasGlobalRef.current.getContext('2d');
            ctx.clearRect(0, 0, canvasGlobalRef.current.width, canvasGlobalRef.current.height);
        }
    };

    // Actualizar tamaño del canvas cuando cambie el contenido
    useEffect(() => {
        if (!canvasGlobalRef.current || !informeRef.current) return;
        
        const updateCanvasSize = () => {
            const canvas = canvasGlobalRef.current;
            const contenedor = informeRef.current;
            
            if (canvas && contenedor) {
                canvas.width = contenedor.scrollWidth;
                canvas.height = contenedor.scrollHeight;
                
                // Redibujar historial después de redimensionar
                const ctx = canvas.getContext('2d');
                historialDibujosGlobal.forEach(dibujo => {
                    ctx.strokeStyle = dibujo.color;
                    ctx.lineWidth = dibujo.grosor;
                    ctx.setLineDash(dibujo.estilo === 'dashed' ? [5, 5] : []);
                    ctx.lineCap = 'round';
                    ctx.lineJoin = 'round';
                    
                    if (dibujo.tipo === 'lapiz') {
                        ctx.beginPath();
                        dibujo.puntos.forEach((punto, idx) => {
                            if (idx === 0) {
                                ctx.moveTo(punto.x, punto.y);
                            } else {
                                ctx.lineTo(punto.x, punto.y);
                            }
                        });
                        ctx.stroke();
                    } else if (dibujo.tipo === 'linea') {
                        ctx.beginPath();
                        ctx.moveTo(dibujo.inicio.x, dibujo.inicio.y);
                        ctx.lineTo(dibujo.fin.x, dibujo.fin.y);
                        ctx.stroke();
                    } else if (dibujo.tipo === 'rectangulo') {
                        const w = dibujo.fin.x - dibujo.inicio.x;
                        const h = dibujo.fin.y - dibujo.inicio.y;
                        ctx.strokeRect(dibujo.inicio.x, dibujo.inicio.y, w, h);
                    } else if (dibujo.tipo === 'circulo') {
                        const radio = Math.sqrt(Math.pow(dibujo.fin.x - dibujo.inicio.x, 2) + Math.pow(dibujo.fin.y - dibujo.inicio.y, 2));
                        ctx.beginPath();
                        ctx.arc(dibujo.inicio.x, dibujo.inicio.y, radio, 0, 2 * Math.PI);
                        ctx.stroke();
                    }
                });
            }
        };
        
        updateCanvasSize();
        window.addEventListener('resize', updateCanvasSize);
        
        return () => {
            window.removeEventListener('resize', updateCanvasSize);
        };
    }, [modoDibujoGlobal, historialDibujosGlobal, elementosInforme]);

    // Función para remover fondo blanco de imágenes
    const removerFondoBlanco = async (dataUrl) => {
        return new Promise((resolve) => {
            try {
                const canvas = document.createElement('canvas');
                const ctx = canvas.getContext('2d');
                
                if (!ctx) {
                    console.error('No se pudo obtener contexto 2D del canvas');
                    resolve(dataUrl);
                    return;
                }
                
                const img = document.createElement('img');
                
                img.onload = () => {
                    try {
                        canvas.width = img.width;
                        canvas.height = img.height;
                        ctx.drawImage(img, 0, 0);
                        
                        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
                        const data = imageData.data;
                        
                        // Remover pixeles blancos o casi blancos
                        for (let i = 0; i < data.length; i += 4) {
                            const r = data[i];
                            const g = data[i + 1];
                            const b = data[i + 2];
                            
                            // Si es blanco o muy cercano a blanco, hacer transparente
                            if (r > 220 && g > 220 && b > 220) {
                                data[i + 3] = 0;
                            }
                        }
                        
                        ctx.putImageData(imageData, 0, 0);
                        resolve(canvas.toDataURL('image/png'));
                    } catch (error) {
                        console.error('Error procesando imagen:', error);
                        resolve(dataUrl);
                    }
                };
                
                img.onerror = (error) => {
                    console.error('Error cargando imagen:', error);
                    resolve(dataUrl);
                };
                
                img.onabort = () => {
                    console.error('Carga de imagen abortada');
                    resolve(dataUrl);
                };
                
                img.src = dataUrl;
            } catch (error) {
                console.error('Error en removerFondoBlanco:', error);
                resolve(dataUrl);
            }
        });
    };

    // Listener para pegar imágenes desde el portapapeles
    useEffect(() => {
        const handlePaste = async (e) => {
            // Verificar si el pegado es dentro del editor TipTap
            const targetElement = e.target;
            const isInEditor = targetElement?.closest('.documento-editor-content') || 
                              targetElement?.classList?.contains('ProseMirror') ||
                              targetElement?.closest('.ProseMirror');
            
            // Si está dentro del editor, dejar que TipTap maneje el pegado
            if (isInEditor) {
                return;
            }

            const items = e.clipboardData?.items;
            if (!items || items.length === 0) return;

            let imagenProcesada = false;
            let textoPegado = false;

            for (let i = 0; i < items.length; i++) {
                const item = items[i];
                
                // Verificar si es una imagen
                if (item.type.startsWith('image/')) {
                    imagenProcesada = true;
                    const blob = item.getAsFile();
                    
                    if (!blob) continue;
                    
                    const reader = new FileReader();
                    
                    reader.onerror = () => {
                        console.error('Error leyendo archivo de imagen');
                        alert('Error al procesar la imagen. Intenta de nuevo.');
                    };
                    
                    reader.onload = async (event) => {
                        try {
                            // Preguntar al usuario qué tipo de imagen es
                            const esMapa = window.confirm('¿Es una captura del MAPA?\n\n✓ ACEPTAR = Se asigna al mapa\n✗ CANCELAR = Se agrega como firma/imagen (sin fondo)');
                            
                            if (esMapa) {
                                // Buscar si hay un elemento de tipo 'mapa' sin imagen
                                const mapaIndex = elementosInforme.findIndex(el => el.tipo === 'mapa' && !el.imagenUrl);
                                
                                if (mapaIndex !== -1) {
                                    // NO procesar el mapa - guardar directamente sin remover fondo
                                    const elementosActualizados = [...elementosInforme];
                                    elementosActualizados[mapaIndex] = {
                                        ...elementosActualizados[mapaIndex],
                                        imagenUrl: event.target.result
                                    };
                                    reordenarElementos(elementosActualizados);
                                } else {
                                    alert('No hay mapa disponible en el informe');
                                }
                            } else {
                                // Es una imagen libre (firma, sello, etc.) - remover fondo blanco
                                const imagenSinFondo = await removerFondoBlanco(event.target.result);
                                agregarElemento({
                                    tipo: 'imagen-libre',
                                    imageData: imagenSinFondo,
                                    titulo: 'Firma/Sello',
                                    posicion: { x: 50, y: 50 },
                                    tamaño: { width: 250, height: 150 },
                                    zIndex: 1,
                                    timestamp: new Date().toISOString()
                                });
                            }
                        } catch (error) {
                            console.error('Error al procesar la imagen:', error);
                            alert('Error al procesar la imagen. Por favor, intenta de nuevo.');
                        }
                    };
                    
                    reader.readAsDataURL(blob);
                    e.preventDefault();
                    e.stopPropagation();
                    break;
                }
                
                // Verificar si es texto
                if (item.type === 'text/plain' || item.type === 'text/html') {
                    textoPegado = true;
                    item.getAsString((string) => {
                        // Limpiar el HTML si es necesario
                        let textoLimpio = string;
                        if (item.type === 'text/html') {
                            // Crear un elemento temporal para limpiar el HTML
                            const tempDiv = document.createElement('div');
                            tempDiv.innerHTML = string;
                            // Remover atributos no deseados
                            const elements = tempDiv.querySelectorAll('*');
                            elements.forEach(el => {
                                el.removeAttribute('lang');
                                // Mantener solo etiquetas básicas
                                if (!['p', 'br', 'strong', 'em', 'u', 'span'].includes(el.tagName.toLowerCase())) {
                                    // Convertir a span o remover
                                    if (el.tagName.toLowerCase() === 'div') {
                                        el.outerHTML = el.innerHTML;
                                    } else {
                                        el.outerHTML = el.innerHTML;
                                    }
                                }
                            });
                            textoLimpio = tempDiv.innerHTML;
                        }
                        
                        // Insertar el texto en el editor activo
                        const selection = window.getSelection();
                        if (selection.rangeCount > 0) {
                            const range = selection.getRangeAt(0);
                            range.deleteContents();
                            
                            if (item.type === 'text/html') {
                                // Insertar HTML
                                const fragment = document.createDocumentFragment();
                                const tempDiv = document.createElement('div');
                                tempDiv.innerHTML = textoLimpio;
                                while (tempDiv.firstChild) {
                                    fragment.appendChild(tempDiv.firstChild);
                                }
                                range.insertNode(fragment);
                                range.setStartAfter(fragment.lastChild || fragment);
                                range.setEndAfter(fragment.lastChild || fragment);
                            } else {
                                // Insertar texto plano
                                const textNode = document.createTextNode(textoLimpio);
                                range.insertNode(textNode);
                                range.setStartAfter(textNode);
                                range.setEndAfter(textNode);
                            }
                            
                            selection.removeAllRanges();
                            selection.addRange(range);
                        }
                    });
                    e.preventDefault();
                    e.stopPropagation();
                    break;
                }
            }

            if (imagenProcesada || textoPegado) {
                e.preventDefault();
                e.stopPropagation();
            }
        };

        // Agregar listener al documento completo
        document.addEventListener('paste', handlePaste, true);
        
        return () => {
            document.removeEventListener('paste', handlePaste, true);
        };
    }, [agregarElemento, elementosInforme, reordenarElementos]);

    const handleDragStart = (e, elementId) => {
        setDragSourceId(elementId);
        e.dataTransfer.effectAllowed = 'move';
    };

    const handleDragOver = (e) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
    };

    const handleDragEnd = () => {
        setDragSourceId(null);
    };

    const handleDragEnter = (e) => {
        e.preventDefault();
    };

    const handleDrop = (e, targetElementId) => {
        e.preventDefault();
        e.stopPropagation();
        
        if (dragSourceId === null || dragSourceId === targetElementId) {
            setDragSourceId(null);
            return;
        }
        
        // Encontrar índices por ID
        const sourceIndex = elementosInforme.findIndex(el => el.id === dragSourceId);
        const targetIndex = elementosInforme.findIndex(el => el.id === targetElementId);
        
        if (sourceIndex === -1 || targetIndex === -1) {
            setDragSourceId(null);
            return;
        }
        
        // Reorganizar elementos
        const elementos = [...elementosInforme];
        const [elementoMovido] = elementos.splice(sourceIndex, 1);
        elementos.splice(targetIndex, 0, elementoMovido);
        
        reordenarElementos(elementos);
        setDragSourceId(null);
    };

    const generarPDF = async () => {
        if (!informeRef.current) return;

        setGenerando(true);
        
        informeRef.current.classList.add('exporting');
        
        await new Promise(resolve => setTimeout(resolve, 500));
        
        try {
            const html2canvas = (await import('html2canvas')).default;
            
            const contenedorDocumento = informeRef.current.querySelector('.contenido-sobre-paginas');
            
            if (!contenedorDocumento) {
                throw new Error('No se encontró el contenedor del documento');
            }
            
            console.log('Capturando documento...');
            
            const canvasDocumento = await html2canvas(contenedorDocumento, {
                backgroundColor: '#ffffff',
                scale: 2,
                logging: true,
                useCORS: true,
                allowTaint: true,
                imageTimeout: 15000,
                removeContainer: false,
                foreignObjectRendering: false
            });
            
            // Si hay dibujos, crear un canvas compuesto
            let canvasFinal = canvasDocumento;
            
            if (canvasGlobalRef.current && historialDibujosGlobal.length > 0) {
                console.log('Componiendo dibujos con el documento...');
                
                // Crear un nuevo canvas para combinar todo
                canvasFinal = document.createElement('canvas');
                canvasFinal.width = canvasDocumento.width;
                canvasFinal.height = canvasDocumento.height;
                const ctx = canvasFinal.getContext('2d');
                
                // Dibujar primero el documento
                ctx.drawImage(canvasDocumento, 0, 0);
                
                // Obtener posiciones reales en la pantalla
                const editorRect = informeRef.current.getBoundingClientRect();
                const contenedorRect = contenedorDocumento.getBoundingClientRect();
                
                // El canvas está posicionado sobre el editor, pero capturamos solo el contenedor
                // Necesitamos el offset entre el contenedor y el editor
                const offsetX = (contenedorRect.left - editorRect.left) + 2; // Ajuste fino para moverlos a la izquierda
                const offsetY = (contenedorRect.top - editorRect.top) + 53; // Ajuste fino para subirlos
                
                // La escala de html2canvas es 2
                const escala = 2;
                
                console.log('Offset contenedor respecto editor: X=', offsetX, 'Y=', offsetY);
                console.log('Canvas documento:', canvasDocumento.width, 'x', canvasDocumento.height);
                console.log('Canvas dibujo:', canvasGlobalRef.current.width, 'x', canvasGlobalRef.current.height);
                console.log('Escala aplicada:', escala);
                
                // Dibujar todos los trazos escalados y ajustados por offset
                historialDibujosGlobal.forEach((dibujo, idx) => {
                    ctx.strokeStyle = dibujo.color;
                    ctx.lineWidth = dibujo.grosor * escala;
                    ctx.setLineDash(dibujo.estilo === 'dashed' ? [10, 10] : []);
                    ctx.lineCap = 'round';
                    ctx.lineJoin = 'round';
                    
                    if (dibujo.tipo === 'lapiz') {
                        ctx.beginPath();
                        dibujo.puntos.forEach((punto, pIdx) => {
                            const x = (punto.x - offsetX) * escala;
                            const y = (punto.y - offsetY) * escala;
                            if (pIdx === 0) {
                                ctx.moveTo(x, y);
                            } else {
                                ctx.lineTo(x, y);
                            }
                        });
                        ctx.stroke();
                    } else if (dibujo.tipo === 'linea') {
                        const x1 = (dibujo.inicio.x - offsetX) * escala;
                        const y1 = (dibujo.inicio.y - offsetY) * escala;
                        const x2 = (dibujo.fin.x - offsetX) * escala;
                        const y2 = (dibujo.fin.y - offsetY) * escala;
                        ctx.beginPath();
                        ctx.moveTo(x1, y1);
                        ctx.lineTo(x2, y2);
                        ctx.stroke();
                    } else if (dibujo.tipo === 'rectangulo') {
                        const x = (dibujo.inicio.x - offsetX) * escala;
                        const y = (dibujo.inicio.y - offsetY) * escala;
                        const w = (dibujo.fin.x - dibujo.inicio.x) * escala;
                        const h = (dibujo.fin.y - dibujo.inicio.y) * escala;
                        ctx.strokeRect(x, y, w, h);
                    } else if (dibujo.tipo === 'circulo') {
                        const cx = (dibujo.inicio.x - offsetX) * escala;
                        const cy = (dibujo.inicio.y - offsetY) * escala;
                        const radioX = (dibujo.fin.x - dibujo.inicio.x);
                        const radioY = (dibujo.fin.y - dibujo.inicio.y);
                        const radio = Math.sqrt(radioX * radioX + radioY * radioY) * escala;
                        ctx.beginPath();
                        ctx.arc(cx, cy, radio, 0, 2 * Math.PI);
                        ctx.stroke();
                    }
                });
                
                console.log(`${historialDibujosGlobal.length} dibujos agregados al PDF`);
            }
            
            // Buscar y agregar elementos flotantes manualmente (cuadro ref, gráficos, imágenes)
            const elementosFlotantes = informeRef.current.querySelectorAll('.cuadro-referencia, .grafico-libre, .imagen-libre');
            
            if (elementosFlotantes.length > 0) {
                console.log(`Capturando ${elementosFlotantes.length} elementos flotantes...`);
                
                // Si aún no tenemos canvas final (no había dibujos), crearlo ahora
                if (canvasFinal === canvasDocumento) {
                    canvasFinal = document.createElement('canvas');
                    canvasFinal.width = canvasDocumento.width;
                    canvasFinal.height = canvasDocumento.height;
                    const ctx = canvasFinal.getContext('2d');
                    ctx.drawImage(canvasDocumento, 0, 0);
                }
                
                const ctx = canvasFinal.getContext('2d');
                const contenedorRect = informeRef.current.querySelector('.contenido-sobre-paginas').getBoundingClientRect();
                
                for (const elemento of elementosFlotantes) {
                    try {
                        console.log(`Capturando elemento flotante: ${elemento.className}`);
                        
                        // Capturar el elemento como imagen
                        const canvasElemento = await html2canvas(elemento, {
                            backgroundColor: null, // Transparente para imágenes
                            scale: 2,
                            logging: false,
                            useCORS: true,
                            allowTaint: true
                        });
                        
                        // Obtener la posición del elemento respecto al contenedor
                        const elementoRect = elemento.getBoundingClientRect();
                        
                        // Calcular posición relativa al contenedor capturado
                        const elementoX = (elementoRect.left - contenedorRect.left) * 2; // escala 2
                        const elementoY = (elementoRect.top - contenedorRect.top) * 2; // escala 2
                        
                        console.log(`Posición en canvas: X=${elementoX}, Y=${elementoY}, W=${canvasElemento.width}, H=${canvasElemento.height}`);
                        
                        // Dibujar el elemento en el canvas final
                        ctx.drawImage(canvasElemento, elementoX, elementoY);
                        
                    } catch (error) {
                        console.error('Error capturando elemento flotante:', error);
                    }
                }
                
                console.log(`${elementosFlotantes.length} elementos flotantes agregados al PDF`);
            }
            
            const imgData = canvasFinal.toDataURL('image/png');
            const imgWidth = 794;
            const imgHeight = (canvasFinal.height * imgWidth) / canvasFinal.width;
            
            // Crear PDF con páginas A4
            const pdf = new jsPDF({
                orientation: 'p',
                unit: 'px',
                format: [794, 1123]
            });
            
            const pageHeight = 1123;
            let heightLeft = imgHeight;
            let position = 0;
            let pageNumber = 0;
            
            // Agregar imagen dividiéndola en páginas
            while (heightLeft > 0) {
                if (pageNumber > 0) {
                    pdf.addPage([794, 1123]);
                }
                
                pdf.addImage(imgData, 'PNG', 0, position, imgWidth, imgHeight);
                heightLeft -= pageHeight;
                position -= pageHeight;
                pageNumber++;
                
                console.log(`Página ${pageNumber} agregada`);
            }
            
            const fecha = new Date().toISOString().split('T')[0];
            pdf.save(`${tituloInforme.replace(/\s+/g, '_')}_${fecha}.pdf`);
            alert(`PDF generado: ${pageNumber} página(s)`);
            
        } catch (error) {
            console.error('Error generando PDF:', error);
            alert('Error al generar el PDF: ' + error.message);
        } finally {
            if (informeRef.current) {
                informeRef.current.classList.remove('exporting');
            }
            setGenerando(false);
        }
    };

    // Funciones para agregar elementos personalizados
    const agregarTitulo = () => {
        agregarElemento({
            tipo: 'titulo',
            contenido: 'Título del Informe',
            nivel: 1,
            timestamp: new Date().toISOString()
        });
    };

    const agregarSubtitulo = () => {
        agregarElemento({
            tipo: 'titulo',
            contenido: 'Subtítulo',
            nivel: 2,
            timestamp: new Date().toISOString()
        });
    };

    const agregarParrafo = () => {
        agregarElemento({
            tipo: 'parrafo',
            contenido: 'Escribí tu análisis aquí...',
            timestamp: new Date().toISOString()
        });
    };

    // Manejar cambios en el editor de texto libre
    const handleTextoLibreChange = (contenido) => {
        actualizarContenidoTextoLibre([contenido]);
    };

    const agregarLogoDepartamento = () => {
        const input = document.createElement('input');
        input.type = 'file';
        input.accept = 'image/*';
        input.onchange = (e) => {
            const file = e.target.files[0];
            if (file) {
                const reader = new FileReader();
                reader.onload = (event) => {
                    agregarElemento({
                        tipo: 'logo-departamento',
                        imageData: event.target.result,
                        timestamp: new Date().toISOString()
                    });
                };
                reader.readAsDataURL(file);
            }
        };
        input.click();
    };

    const agregarLogo = () => {
        const input = document.createElement('input');
        input.type = 'file';
        input.accept = 'image/*';
        input.onchange = (e) => {
            const file = e.target.files[0];
            if (file) {
                const reader = new FileReader();
                reader.onload = (event) => {
                    agregarElemento({
                        tipo: 'imagen-libre',
                        imageData: event.target.result,
                        titulo: 'Imagen',
                        posicion: { x: 100, y: 100 },
                        tamaño: { width: 200, height: 200 },
                        zIndex: 1,
                        timestamp: new Date().toISOString()
                    });
                };
                reader.readAsDataURL(file);
            }
        };
        input.click();
    };

    const agregarEnlace = () => {
        const url = prompt('Ingresá la URL:');
        const texto = prompt('Texto del enlace:');
        if (url && texto) {
            agregarElemento({
                tipo: 'enlace',
                url,
                texto,
                timestamp: new Date().toISOString()
            });
        }
    };

    const agregarVideo = () => {
        const url = prompt('Ingresá la URL del video de YouTube:');
        if (url) {
            let videoId = '';
            // Extraer ID del video
            if (url.includes('youtube.com/watch?v=')) {
                videoId = url.split('v=')[1]?.split('&')[0];
            } else if (url.includes('youtu.be/')) {
                videoId = url.split('youtu.be/')[1]?.split('?')[0];
            }
            
            if (videoId) {
                agregarElemento({
                    tipo: 'video',
                    videoId,
                    url,
                    timestamp: new Date().toISOString()
                });
            } else {
                alert('URL de YouTube no válida');
            }
        }
    };

    const generarGraficosAutomaticos = async () => {
        if (!comisariaSeleccionada || !fechaInicioSIDIC || !fechaFinSIDIC) {
            alert('Por favor completá todos los campos');
            return;
        }
        
        setGenerandoGraficos(true);
        
        try {
            const token = localStorage.getItem('token');
            const response = await fetch('http://localhost:3001/api/sidic/generar-graficos', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': 'Bearer ' + token
                },
                body: JSON.stringify({
                    id_comisaria: comisariaSeleccionada,
                    fecha_inicio: fechaInicioSIDIC,
                    fecha_fin: fechaFinSIDIC
                })
            });
            
            if (!response.ok) {
                const error = await response.json();
                console.error('Error del servidor:', error);
                throw new Error(error.error || 'Error generando gráficos');
            }
            
            const data = await response.json();
            console.log('Respuesta del servidor:', data);
            
            if (!data.success) {
                throw new Error(data.error || 'Error en la respuesta');
            }
            
            // Cerrar modal
            setMostrarModalSIDIC(false);
            
            // Agregar título informativo como elemento de texto
            agregarElemento({
                tipo: 'titulo',
                contenido: `<strong>Gráficos Generados Automáticamente por S.I.D.I.C</strong><br>Comisaría: ${data.comisaria}<br>Período: ${data.fecha_inicio} al ${data.fecha_fin}<br>Total de hechos: ${data.total_hechos}`,
                nivel: 2,
                timestamp: new Date().toISOString()
            });
            
            // Agregar cada gráfico como elemento movible y su tabla correspondiente
            data.graficos.forEach((grafico, index) => {
                console.log(`Procesando gráfico ${index}:`, {
                    nombre: grafico.nombre,
                    tiene_grafico: !!grafico.data,
                    tiene_tabla: !!grafico.tabla_data
                });
                
                // Agregar el gráfico
                agregarElemento({
                    tipo: 'grafico-libre',
                    titulo: grafico.nombre,
                    imageData: grafico.data,
                    posicion: { x: 50 + (index * 20), y: 50 + (index * 20) },
                    tamaño: { width: 500, height: 350 },
                    zIndex: 1 + index,
                    timestamp: new Date().toISOString()
                });
                
                // Agregar la tabla como imagen si existe
                if (grafico.tabla_data) {
                    console.log(`Agregando tabla para ${grafico.nombre}`);
                    agregarElemento({
                        tipo: 'imagen-libre',
                        imageData: grafico.tabla_data,
                        titulo: grafico.nombre,
                        posicion: { x: 50 + (index * 20) + 520, y: 50 + (index * 20) },
                        tamaño: { width: 600, height: 400 },
                        zIndex: 1 + index,
                        timestamp: new Date().toISOString()
                    });
                } else {
                    console.warn(`No hay tabla_data para ${grafico.nombre}`);
                }
            });
            
            alert('¡Gráficos y tablas generados exitosamente! Se agregaron ' + data.graficos.length + ' gráficos y sus tablas correspondientes al informe. Puedes moverlos y redimensionarlos libremente.');
            
            // Limpiar formulario
            setComisariaSeleccionada('');
            setFechaInicioSIDIC('');
            setFechaFinSIDIC('');
            
        } catch (error) {
            console.error('Error generando gráficos:', error);
            alert('Error al generar gráficos: ' + error.message);
        } finally {
            setGenerandoGraficos(false);
        }
    };

    const agregarSaltoPagina = () => {
        agregarElemento({
            tipo: 'salto-pagina',
            timestamp: new Date().toISOString()
        });
    };

    const agregarCuadroReferencia = () => {
        // Buscar el último elemento de mapa que tenga estadísticas agrupadas
        const ultimoMapa = [...elementosInforme].reverse().find(el => el.tipo === 'mapa' && el.estadisticasAgrupadas && el.estadisticasAgrupadas.length > 0);
        
        if (!ultimoMapa) {
            alert('Necesitás agregar un mapa con estadísticas primero para crear el cuadro de referencia');
            return;
        }

        agregarElemento({
            tipo: 'cuadro-referencia',
            estadisticasAgrupadas: ultimoMapa.estadisticasAgrupadas,
            totalGeneral: ultimoMapa.totalGeneral || 0,
            totalEsclarecidos: ultimoMapa.totalEsclarecidos || 0,
            posicion: { x: 50, y: 50 },
            tamaño: { width: 400, height: 300 },
            zIndex: 1,
            timestamp: new Date().toISOString()
        });
    };

    const renderGrafico = (elemento) => {
        const { data, tipoGrafico, dataKey, dataKey2, nameKey, multipleKeys } = elemento;

        // Gráfico de barras múltiples (para delitos × día/franja)
        if (multipleKeys && multipleKeys.length > 0) {
            const COLORES_MULTI = [
                '#E53935', '#00ACC1', '#7E57C2', '#26A69A', '#FFA726',
                '#66BB6A', '#EC407A', '#5C6BC0', '#FFCA28', '#8D6E63'
            ];
            return (
                <ResponsiveContainer width="100%" height={300}>
                    <BarChart data={data}>
                        <CartesianGrid strokeDasharray="3 3" />
                        <XAxis dataKey={nameKey || 'name'} fontSize={11} />
                        <YAxis fontSize={11} />
                        <Tooltip />
                        <Legend />
                        {multipleKeys.map((key, index) => (
                            <Bar 
                                key={index} 
                                dataKey={key} 
                                fill={COLORES_MULTI[index % COLORES_MULTI.length]} 
                            />
                        ))}
                    </BarChart>
                </ResponsiveContainer>
            );
        }

        switch (tipoGrafico) {
            case 'bar':
                return (
                    <ResponsiveContainer width="100%" height={300}>
                        <BarChart data={data}>
                            <CartesianGrid strokeDasharray="3 3" />
                            <XAxis dataKey={nameKey || 'name'} angle={-45} textAnchor="end" height={80} fontSize={11} />
                            <YAxis fontSize={11} />
                            <Tooltip />
                            <Legend />
                            <Bar dataKey={dataKey || 'value'} fill="#667eea" />
                        </BarChart>
                    </ResponsiveContainer>
                );
            case 'barComparativo':
                return (
                    <ResponsiveContainer width="100%" height={300}>
                        <BarChart data={data}>
                            <CartesianGrid strokeDasharray="3 3" />
                            <XAxis dataKey={nameKey || 'name'} angle={-45} textAnchor="end" height={80} fontSize={11} />
                            <YAxis fontSize={11} />
                            <Tooltip />
                            <Legend />
                            <Bar dataKey={dataKey || 'cantidadActual'} fill="#667eea" name="Período Actual" />
                            <Bar dataKey={dataKey2 || 'cantidadAnterior'} fill="#cbd5e0" name="Período Anterior" />
                        </BarChart>
                    </ResponsiveContainer>
                );
            case 'pie':
                return (
                    <ResponsiveContainer width="100%" height={300}>
                        <PieChart>
                            <Pie 
                                data={data} 
                                dataKey={dataKey || 'value'} 
                                nameKey={nameKey || 'name'} 
                                cx="50%" 
                                cy="50%" 
                                outerRadius={90} 
                                label
                            >
                                {data.map((entry, index) => (
                                    <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                                ))}
                            </Pie>
                            <Tooltip />
                            <Legend />
                        </PieChart>
                    </ResponsiveContainer>
                );
            case 'line':
                return (
                    <ResponsiveContainer width="100%" height={300}>
                        <LineChart data={data}>
                            <CartesianGrid strokeDasharray="3 3" />
                            <XAxis dataKey={nameKey || 'name'} fontSize={11} />
                            <YAxis fontSize={11} />
                            <Tooltip />
                            <Legend />
                            <Line type="monotone" dataKey={dataKey || 'value'} stroke="#667eea" strokeWidth={2} />
                        </LineChart>
                    </ResponsiveContainer>
                );
            default:
                return <p>Tipo de gráfico no soportado</p>;
        }
    };

    const renderElemento = (elemento, offsetPaginaY = 0) => {
        switch (elemento.tipo) {
            case 'grafico':
                return (
                    <div className="elemento-grafico">
                        {elemento.titulo && <h3>{elemento.titulo}</h3>}
                        {renderGrafico(elemento)}
                    </div>
                );
            case 'tabla':
                return (
                    <div className="elemento-tabla">
                        {elemento.titulo && <h3>{elemento.titulo}</h3>}
                        <table>
                            <thead>
                                <tr>
                                    {elemento.columnas.map((col, i) => <th key={i}>{col}</th>)}
                                </tr>
                            </thead>
                            <tbody>
                                {elemento.filas.map((fila, i) => (
                                    <tr key={i}>
                                        {fila.map((celda, j) => <td key={j}>{celda}</td>)}
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                );
            case 'mapa':
                return (
                    <div className="elemento-mapa">
                        {elemento.imagenUrl ? (
                            <MapaConDibujo elemento={elemento} />
                        ) : (
                            <div className="mapa-placeholder" style={{
                                minHeight: '600px',
                                border: '3px dashed #cbd5e0',
                                borderRadius: '8px',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                backgroundColor: '#f7fafc',
                                textAlign: 'center',
                                padding: '40px',
                                color: '#718096'
                            }}>
                                <div>
                                    <div style={{ fontSize: '48px', marginBottom: '10px' }}>📸</div>
                                    <div style={{ fontSize: '16px', fontWeight: '500', marginBottom: '5px' }}>
                                        Pegá tu captura de pantalla aquí
                                    </div>
                                    <div style={{ fontSize: '14px', opacity: 0.7 }}>
                                        Tomá la captura con Impr Pant o Win+Shift+S
                                    </div>
                                </div>
                            </div>
                        )}
                    </div>
                );
            case 'cuadro-referencia':
                return (
                    <CuadroReferenciaLibre 
                        elemento={elemento} 
                        elementosInforme={elementosInforme} 
                        reordenarElementos={reordenarElementos} 
                        eliminarElemento={eliminarElemento}
                        offsetPaginaY={offsetPaginaY}
                    />
                );
            case 'grafico-libre':
                return (
                    <GraficoLibre 
                        elemento={elemento} 
                        elementosInforme={elementosInforme} 
                        reordenarElementos={reordenarElementos} 
                        eliminarElemento={eliminarElemento}
                        offsetPaginaY={offsetPaginaY}
                    />
                );
            case 'texto':
                return (
                    <div className="elemento-texto">
                        {elemento.titulo && <h3>{elemento.titulo}</h3>}
                        <div className="texto-contenido" dangerouslySetInnerHTML={{ __html: elemento.contenido }} />
                    </div>
                );
            case 'titulo':
                return (
                    <div className="elemento-titulo">
                        <EditorTipTap
                            contenido={elemento.contenido}
                            onChange={(html) => {
                                const elementosActualizados = [...elementosInforme];
                                const idx = elementosInforme.findIndex(el => el.id === elemento.id);
                                if (idx !== -1) {
                                    elementosActualizados[idx].contenido = html;
                                    reordenarElementos(elementosActualizados);
                                }
                            }}
                            placeholder={elemento.nivel === 1 ? 'Título principal...' : 'Subtítulo...'}
                        />
                    </div>
                );
            case 'parrafo':
                return (
                    <div className="elemento-parrafo">
                        {!elemento.ocultarControles && (
                            <button 
                                className="btn-eliminar-elemento" 
                                onClick={() => eliminarElemento(elemento.id)}
                                title="Eliminar elemento"
                            >
                                <Trash2 size={16} />
                            </button>
                        )}
                        <EditorTipTap
                            contenido={elemento.contenido}
                            onChange={(html) => {
                                const elementosActualizados = [...elementosInforme];
                                const idx = elementosInforme.findIndex(el => el.id === elemento.id);
                                if (idx !== -1) {
                                    elementosActualizados[idx].contenido = html;
                                    reordenarElementos(elementosActualizados);
                                }
                            }}
                            placeholder="Escribe tu análisis aquí..."
                        />
                    </div>
                );
            case 'logo-departamento':
                return (
                    <div className="elemento-logo-departamento">
                        <div className="logo-dpto-container">
                            <img 
                                src={elemento.imageData} 
                                alt="Logo del Departamento" 
                                style={{ 
                                    maxWidth: '100%',
                                    width: '100%',
                                    height: 'auto',
                                    display: 'block',
                                    margin: '0 auto'
                                }} 
                            />
                        </div>
                    </div>
                );
            case 'imagen-libre':
                return (
                    <ImagenLibre 
                        elemento={elemento} 
                        elementosInforme={elementosInforme}
                        reordenarElementos={reordenarElementos}
                        eliminarElemento={eliminarElemento}
                    />
                );
            case 'logo':
                return (
                    <div className="elemento-logo">
                        <div className="logo-container">
                            <img 
                                src={elemento.imageData} 
                                alt="Logo" 
                                style={{ 
                                    maxWidth: '300px',
                                    height: 'auto',
                                    display: 'block',
                                    margin: '0 auto'
                                }} 
                            />
                        </div>
                    </div>
                );
            case 'enlace':
                return (
                    <div className="elemento-enlace">
                        <a href={elemento.url} target="_blank" rel="noopener noreferrer" className="enlace-externo">
                            🔗 {elemento.texto}
                        </a>
                    </div>
                );
            case 'video':
                return (
                    <div className="elemento-video">
                        {generando ? (
                            // Durante la exportación del PDF, mostrar miniatura
                            <div className="video-thumbnail">
                                <img 
                                    src={`https://img.youtube.com/vi/${elemento.videoId}/0.jpg`}
                                    alt="Video thumbnail"
                                    style={{
                                        width: '100%',
                                        height: 'auto',
                                        maxHeight: '400px',
                                        objectFit: 'cover',
                                        borderRadius: '8px'
                                    }}
                                />
                                <div className="video-overlay-pdf">
                                    <div className="play-icon-pdf">▶</div>
                                    <div className="video-link-pdf">
                                        <a href={elemento.url} target="_blank" rel="noopener noreferrer">
                                            {elemento.url}
                                        </a>
                                    </div>
                                </div>
                            </div>
                        ) : (
                            // En el editor, mostrar iframe interactivo
                            <div className="video-container">
                                <iframe 
                                    width="100%" 
                                    height="400" 
                                    src={`https://www.youtube.com/embed/${elemento.videoId}`}
                                    frameBorder="0"
                                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                                    allowFullScreen
                                    title="Video"
                                />
                            </div>
                        )}
                    </div>
                );
            case 'imagen':
                return (
                    <div className="elemento-imagen" style={{ margin: '20px 0', padding: '15px', background: '#f8f9fa', borderRadius: '8px' }}>
                        {elemento.titulo && <h3 style={{ marginBottom: '15px', color: '#2c3e50' }}>{elemento.titulo}</h3>}
                        <div className="imagen-container">
                            <img 
                                src={elemento.imageData} 
                                alt={elemento.titulo || 'Imagen'} 
                                crossOrigin="anonymous"
                                onError={(e) => {
                                    console.error('Error cargando imagen:', elemento.titulo);
                                    e.target.style.display = 'none';
                                    e.target.parentElement.innerHTML = '<p style="color: red;">Error cargando imagen</p>';
                                }}
                                onLoad={() => console.log('Imagen cargada:', elemento.titulo)}
                                style={{ 
                                    width: '100%',
                                    height: 'auto',
                                    maxHeight: '600px',
                                    objectFit: 'contain',
                                    borderRadius: '8px',
                                    border: '1px solid #e2e8f0',
                                    display: 'block'
                                }} 
                            />
                        </div>
                    </div>
                );
            case 'salto-pagina':
                return <div className={`salto-pagina ${elemento.ocultarControles ? 'ocultar' : ''}`} />;
            default:
                return <div>Tipo de elemento desconocido</div>;
        }
    };

    return (
        <div className="generador-informes-container">
            <div className="generador-informes-main">
                <div className="informe-header">
                    <div className="header-content">
                        <div className="header-izq">
                            <FileText size={28} />
                            <div>
                                <h1>Generador de Informes</h1>
                                <p>{elementosInforme.length} elemento(s) en el informe</p>
                            </div>
                        </div>
                        <div className="header-der">
                            <div className="toolbar-editor">
                                <button className="btn-tool btn-logo-dpto" onClick={agregarLogoDepartamento} title="Logo del Departamento">
                                    🏛️
                                </button>
                                <button className="btn-tool" onClick={agregarTitulo} title="Agregar Título">
                                    <Heading1 size={18} />
                                </button>
                                <button className="btn-tool" onClick={agregarSubtitulo} title="Agregar Subtítulo">
                                    <Heading2 size={18} />
                                </button>
                                <button className="btn-tool" onClick={agregarParrafo} title="Agregar Texto">
                                    <Type size={18} />
                                </button>
                                <button className="btn-tool" onClick={agregarLogo} title="Agregar Logo/Imagen">
                                    <FileImage size={18} />
                                </button>
                                <button className="btn-tool" onClick={agregarEnlace} title="Agregar Enlace">
                                    <Link size={18} />
                                </button>
                                <button className="btn-tool" onClick={agregarVideo} title="Agregar Video YouTube">
                                    <Video size={18} />
                                </button>
                                <button className="btn-tool" onClick={agregarSaltoPagina} title="Agregar Salto de Página">
                                    📄
                                </button>
                                <button className="btn-tool" onClick={agregarCuadroReferencia} title="Agregar Cuadro de Referencia">
                                    📊
                                </button>
                            </div>
                            
                            {/* Separador visual */}
                            <div style={{ width: '2px', height: '40px', background: '#e2e8f0', margin: '0 8px' }}></div>
                            
                            {/* Herramientas de dibujo */}
                            <div className="toolbar-dibujo">
                                <button 
                                    className={`btn-tool ${modoDibujoGlobal ? 'activo' : ''}`}
                                    onClick={() => setModoDibujoGlobal(!modoDibujoGlobal)} 
                                    title={modoDibujoGlobal ? "Desactivar modo dibujo" : "Activar modo dibujo"}
                                    style={{
                                        background: modoDibujoGlobal ? '#4CAF50' : 'white',
                                        color: modoDibujoGlobal ? 'white' : '#4a5568'
                                    }}
                                >
                                    🎨
                                </button>
                                
                                {modoDibujoGlobal && (
                                    <>
                                        <select
                                            value={herramientaDibujo}
                                            onChange={(e) => setHerramientaDibujo(e.target.value)}
                                            className="select-herramienta"
                                            title="Seleccionar herramienta"
                                        >
                                            <option value="lapiz">✏️ Lápiz</option>
                                            <option value="linea">📏 Línea</option>
                                            <option value="rectangulo">▭ Rectángulo</option>
                                            <option value="circulo">● Círculo</option>
                                        </select>

                                        <input
                                            type="color"
                                            value={colorDibujo}
                                            onChange={(e) => setColorDibujo(e.target.value)}
                                            className="input-color-dibujo"
                                            title="Color"
                                        />

                                        <select
                                            value={grosorDibujo}
                                            onChange={(e) => setGrosorDibujo(parseInt(e.target.value))}
                                            className="select-grosor"
                                            title="Grosor"
                                        >
                                            <option value="1">1px</option>
                                            <option value="2">2px</option>
                                            <option value="3">3px</option>
                                            <option value="4">4px</option>
                                            <option value="5">5px</option>
                                            <option value="6">6px</option>
                                            <option value="8">8px</option>
                                            <option value="10">10px</option>
                                        </select>

                                        <select
                                            value={estiloDibujo}
                                            onChange={(e) => setEstiloDibujo(e.target.value)}
                                            className="select-estilo"
                                            title="Estilo de línea"
                                        >
                                            <option value="solid">─ Sólida</option>
                                            <option value="dashed">- - Punteada</option>
                                        </select>

                                        <button
                                            className="btn-limpiar-dibujo"
                                            onClick={limpiarDibujosGlobales}
                                            title="Limpiar todos los dibujos"
                                        >
                                            🗑️
                                        </button>
                                    </>
                                )}
                            </div>
                            
                            <button className="btn-limpiar" onClick={limpiarInforme} disabled={!contenidoTextoLibre[0] && elementosInforme.length === 0}>
                                <Trash2 size={18} /> Limpiar
                            </button>
                            <button className="btn-guardar" onClick={guardarInforme} title="Guardar Informe">
                                <Save size={18} /> Guardar
                            </button>
                            <button className="btn-cargar" onClick={cargarInforme} title="Cargar Informe">
                                <Upload size={18} /> Cargar
                            </button>
                            <button 
                                className="btn-generar-graficos-sidic" 
                                onClick={() => setMostrarModalSIDIC(true)} 
                                disabled={generandoGraficos}
                                title="Generar Gráficos Automáticos con S.I.D.I.C"
                            >
                                📊 Gráficos S.I.D.I.C
                            </button>
                            <button className="btn-generar-pdf" onClick={generarPDF} disabled={generando}>
                                <Download size={18} /> {generando ? 'Generando...' : 'PDF'}
                            </button>
                        </div>
                    </div>
                </div>

            {/* Contenedor scrolleable con canvas de dibujo */}
            <div className="contenedor-scrolleable">
                {/* Editor TipTap mejorado */}
                <div className="editor-documento-fullscreen" ref={informeRef} style={{ position: 'relative' }}>
                    <EditorDocumento
                        ref={editorRef}
                        contenido={contenidoTextoLibre[0] || ''}
                        onChange={handleTextoLibreChange}
                        mostrarCabecera={true}
                    />
                    
                    {/* Renderizar elementos flotantes sobre el editor */}
                    {elementosInforme.map((elemento) => {
                        if (elemento.tipo === 'cuadro-referencia') {
                            return (
                                <CuadroReferenciaLibre 
                                    key={elemento.id}
                                    elemento={elemento} 
                                    elementosInforme={elementosInforme} 
                                    reordenarElementos={reordenarElementos} 
                                    eliminarElemento={eliminarElemento}
                                    offsetPaginaY={0}
                                />
                            );
                        }
                        if (elemento.tipo === 'grafico-libre') {
                            return (
                                <GraficoLibre 
                                    key={elemento.id}
                                    elemento={elemento} 
                                    elementosInforme={elementosInforme} 
                                    reordenarElementos={reordenarElementos} 
                                    eliminarElemento={eliminarElemento}
                                    offsetPaginaY={0}
                                />
                            );
                        }
                        if (elemento.tipo === 'imagen-libre') {
                            return (
                                <ImagenLibre 
                                    key={elemento.id}
                                    elemento={elemento} 
                                    elementosInforme={elementosInforme}
                                    reordenarElementos={reordenarElementos}
                                    eliminarElemento={eliminarElemento}
                                    offsetPaginaY={0}
                                />
                            );
                        }
                        return null;
                    })}
                    
                    {/* Canvas global para dibujar sobre todo el informe */}
                    <canvas
                        ref={canvasGlobalRef}
                        className="canvas-dibujo-global"
                        onMouseDown={iniciarDibujoGlobal}
                        onMouseMove={dibujarGlobal}
                        onMouseUp={finalizarDibujoGlobal}
                        onMouseLeave={finalizarDibujoGlobal}
                        style={{
                            position: 'absolute',
                            top: 0,
                            left: 0,
                            pointerEvents: modoDibujoGlobal ? 'auto' : 'none',
                            cursor: modoDibujoGlobal ? 'crosshair' : 'default',
                            zIndex: modoDibujoGlobal ? 9999 : 100,
                            opacity: historialDibujosGlobal.length > 0 || modoDibujoGlobal ? 1 : 0
                        }}
                    />
                </div>
            </div>

            {/* Modal S.I.D.I.C */}
            {mostrarModalSIDIC && (
                <div className="modal-overlay-sidic" onClick={() => setMostrarModalSIDIC(false)}>
                    <div className="modal-sidic" onClick={(e) => e.stopPropagation()}>
                        <div className="modal-sidic-header">
                            <h2>📊 S.I.D.I.C - Generar Gráficos Automáticos</h2>
                            <button 
                                className="btn-cerrar-modal-sidic"
                                onClick={() => setMostrarModalSIDIC(false)}
                            >
                                ✕
                            </button>
                        </div>
                        
                        <div className="modal-sidic-body">
                            <div className="form-group-sidic">
                                <label htmlFor="comisaria-select">Comisaría:</label>
                                <select 
                                    id="comisaria-select"
                                    value={comisariaSeleccionada}
                                    onChange={(e) => setComisariaSeleccionada(e.target.value)}
                                    className="select-sidic"
                                >
                                    <option value="">Seleccionar comisaría...</option>
                                    {comisarias.map(com => (
                                        <option key={com.id} value={com.id}>
                                            {com.nombre}
                                        </option>
                                    ))}
                                </select>
                            </div>
                            
                            <div className="form-group-sidic">
                                <label htmlFor="fecha-inicio-sidic">Fecha de inicio:</label>
                                <input 
                                    id="fecha-inicio-sidic"
                                    type="date"
                                    value={fechaInicioSIDIC}
                                    onChange={(e) => setFechaInicioSIDIC(e.target.value)}
                                    className="input-date-sidic"
                                />
                            </div>
                            
                            <div className="form-group-sidic">
                                <label htmlFor="fecha-fin-sidic">Fecha de fin:</label>
                                <input 
                                    id="fecha-fin-sidic"
                                    type="date"
                                    value={fechaFinSIDIC}
                                    onChange={(e) => setFechaFinSIDIC(e.target.value)}
                                    className="input-date-sidic"
                                />
                            </div>
                            
                            <div className="modal-sidic-info">
                                <p>ℹ️ El sistema generará automáticamente 5 gráficos:</p>
                                <ul>
                                    <li>Delitos con modalidades</li>
                                    <li>Días de la semana</li>
                                    <li>Franja horaria</li>
                                    <li>Medios de movilidad</li>
                                    <li>Uso de armas</li>
                                </ul>
                            </div>
                        </div>
                        
                        <div className="modal-sidic-footer">
                            <button 
                                className="btn-cancelar-sidic"
                                onClick={() => setMostrarModalSIDIC(false)}
                            >
                                Cancelar
                            </button>
                            <button 
                                className="btn-generar-sidic"
                                onClick={generarGraficosAutomaticos}
                                disabled={generandoGraficos}
                            >
                                {generandoGraficos ? '⏳ Generando...' : '✨ Generar Gráficos'}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            </div>
        </div>
    );
}

export default GeneradorInformes;
