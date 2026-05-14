import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import './ChatIA.css';
import { usePageContextIA, formatearContextoPagina } from '../context/PageContextIA';

const API_BASE = import.meta.env.VITE_API_URL ?? '';

// ─── Componente principal ─────────────────────────────────────────────────────
export default function ChatIA() {
    const navigate = useNavigate();
    const [abierto, setAbierto] = useState(false);
    const [mensajes, setMensajes] = useState([]);
    const [input, setInput] = useState('');
    const [cargando, setCargando] = useState(false);
    const [estado, setEstado] = useState(null); // { activo, modelo_activo, modelos }
    const [errorConexion, setErrorConexion] = useState(false);
    const [contexto, setContexto] = useState(null); // datos reales del sistema
    const [comisarias, setComisarias] = useState([]); // lista para navegacion
    const { paginaCtx } = usePageContextIA();

    const chatRef = useRef(null);
    const inputRef = useRef(null);
    const abortRef = useRef(null);

    // Cargar comisarías una sola vez para el resolver de navegación
    useEffect(() => {
        fetch(`${API_BASE}/api/mapa/comisarias`)
            .then(r => r.ok ? r.json() : [])
            .then(data => setComisarias(Array.isArray(data) ? data : []))
            .catch(() => {});
    }, []);

    // Verificar estado de Ollama al abrir
    useEffect(() => {
        if (abierto && estado === null) {
            verificarEstado();
        }
    }, [abierto]);

    // Auto-scroll al último mensaje
    useEffect(() => {
        if (chatRef.current) {
            chatRef.current.scrollTop = chatRef.current.scrollHeight;
        }
    }, [mensajes]);

    // Focus al input cuando se abre
    useEffect(() => {
        if (abierto && inputRef.current) {
            setTimeout(() => inputRef.current?.focus(), 100);
        }
    }, [abierto]);

    const verificarEstado = async () => {
        try {
            const token = localStorage.getItem('token');
            // Cargar estado de Ollama y contexto del sistema en paralelo
            const [resEstado, resCtx] = await Promise.allSettled([
                fetch(`${API_BASE}/api/ia-local/status`, { headers: { Authorization: `Bearer ${token}` } }),
                fetch(`${API_BASE}/api/ia-local/contexto`, { headers: { Authorization: `Bearer ${token}` } })
            ]);

            const data = resEstado.status === 'fulfilled' ? await resEstado.value.json() : { activo: false };
            setEstado(data);
            setErrorConexion(!data.activo);

            if (resCtx.status === 'fulfilled' && resCtx.value.ok) {
                const ctx = await resCtx.value.json();
                setContexto(ctx);

                if (data.activo && mensajes.length === 0) {
                    setMensajes([{
                        rol: 'asistente',
                        contenido: `¡Hola! Soy el asistente del sistema. ¿En qué puedo ayudarte?`,
                        timestamp: new Date()
                    }]);
                }
            } else if (data.activo && mensajes.length === 0) {
                setMensajes([{
                    rol: 'asistente',
                    contenido: `¡Hola! Soy el asistente del sistema. ¿En qué puedo ayudarte?`,
                    timestamp: new Date()
                }]);
            }
        } catch {
            setErrorConexion(true);
            setEstado({ activo: false });
        }
    };

    // ─── Resolver de navegación ────────────────────────────────────────────────
    // Analiza el mensaje del usuario y devuelve botones de acceso rápido a páginas.
    const sinAcentos = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

    const resolverNavegacion = useCallback((texto) => {
        const t = texto.toLowerCase();
        const resultado = [];

        // ── Detectar comisaría por número o nombre ────────────────────────────
        const matchNum = texto.match(/(?:comisari\w+|cria\.?|comis\.?)\s*(?:n[°º]?\s*)?(\d+)\b/i)
            ?? texto.match(/(?:la|n[°º]?)\s*(\d+)\s*(?:comisari\w+|cria\.?)/i);

        let comisariaObj = null;
        if (matchNum) {
            const num = matchNum[1];
            comisariaObj = comisarias.find(c =>
                c.nombre && new RegExp(`\\b${num}\\b`).test(c.nombre)
            );
        } else {
            // Buscar por nombre: "comisaria de santa lucia", "mostrame santa lucia", etc.
            const matchNombre = texto.match(/comisari\w+\s*(?:de\s+)?([a-záéíóúüñA-ZÁÉÍÓÚÜÑ][a-záéíóúüñA-ZÁÉÍÓÚÜÑ\s\.]{2,30})/i)
                ?? texto.match(/(?:mostrame?|ver|abrir|ir\s+a)\s+(?:la\s+)?([a-záéíóúüñA-ZÁÉÍÓÚÜÑ][a-záéíóúüñA-ZÁÉÍÓÚÜÑ\s\.]{2,30})/i);
            if (matchNombre) {
                const frag = sinAcentos(matchNombre[1].trim());
                comisariaObj = comisarias.find(c => sinAcentos(c.nombre || '').includes(frag));
            }
        }

        // ── Detectar sección / intención ──────────────────────────────────────
        const esError        = /error(?:es)?|problem|incorrectos?|corregir|sin nro|sin sumario|falt/i.test(t);
        const esEstadistica  = /estad[ií]stica|datos?\s*de|resumen|gr[aá]fico|ranking|cu[aá]ntos?|cuantas?|total|cantidad|hechos?|casos?|registros?/i.test(t);
        const esMapa         = /\bmapa\b/i.test(t);
        const esDashboard    = /\bdashboard\b|\binicio\b|\bprincipal\b/i.test(t);
        const esOperadores   = /operadores?|agentes?|personal/i.test(t);
        const esAvanzadas    = /avanzadas?/i.test(t);
        const esNotif        = /notificaci[oó]n|notificaciones|errores?\s*globales?/i.test(t);
        const esInforme      = /informe|reporte/i.test(t);
        // Navegación pura = "mostrá / ver / ir a / abrir" sin intención de consulta de datos
        const esSoloNavegacion = !esEstadistica && !esError &&
            /mostrar?me?|ver\b|abrir|ir\s+a|navegar|acceder|llev[aá]/i.test(t);

        if (comisariaObj) {
            const base = `/comisaria/${comisariaObj.id}`;
            if (esError) {
                resultado.push({ label: `Errores — ${comisariaObj.nombre}`, ruta: `${base}?tab=errores`, icono: '⚠️' });
            }
            if (esEstadistica) {
                resultado.push({ label: `Estadísticas — ${comisariaObj.nombre}`, ruta: `${base}?tab=estadisticas`, icono: '📊' });
            }
            if (!esError && !esEstadistica) {
                resultado.push({ label: `Ver ${comisariaObj.nombre}`, ruta: base, icono: '🏢' });
            }
        }

        if (esMapa)       resultado.push({ label: 'Mapa de Delitos',         ruta: '/mapa',                     icono: '🗺️' });
        if (esDashboard)  resultado.push({ label: 'Dashboard principal',      ruta: '/',                         icono: '🏠' });
        if (esOperadores) resultado.push({ label: 'Gestión de Operadores',    ruta: '/operadores',               icono: '👮' });
        if (esAvanzadas || (esEstadistica && !comisariaObj))
                          resultado.push({ label: 'Estadísticas Avanzadas',    ruta: '/estadisticas-avanzadas',   icono: '📈' });
        if (esNotif)      resultado.push({ label: 'Notificaciones / Errores', ruta: '/notificaciones-errores',   icono: '🔔' });
        if (esInforme)    resultado.push({ label: 'Generador de Informes',    ruta: '/informe',                  icono: '📋' });

        return { chips: resultado.slice(0, 3), soloNavegacion: esSoloNavegacion && resultado.length > 0 };
    }, [comisarias]);

    // Detecta si el mensaje menciona un número de sumario o allanamiento
    const detectarNumeroRegistro = (texto) => {
        // D-XXXXXX/YYYY, A-XXXX/YYYY, IMG.D-XX, MEMORANDUM, EXCEL, etc.
        const patron = /\b([DA]-[\w\d.]+(?:\/\d{4})?|IMG\.[\w.-]+|MEMORANDUM[\s\w/-]*|EXCEL[\s\w/-]*)\b/i;
        const match = texto.match(patron);
        return match ? match[1].trim() : null;
    };

    // Formatea un registro completo en texto rico para el modelo
    const formatearRegistroParaIA = (registro, causantes) => {
        const r = registro;
        let txt = `\n=== REGISTRO ENCONTRADO ===\n`;
        txt += `Identificador: ${r.nro_imagen_sumario || r.id_allanamiento || 'Sin nro'}\n`;
        if (r.id_allanamiento && r.id_allanamiento !== r.nro_imagen_sumario) txt += `Allanamiento: ${r.id_allanamiento}\n`;
        txt += `Tipo: ${r.tipo_hecho || '?'}\n`;
        txt += `Delito: ${r.delito_cometido || '?'}\n`;
        txt += `Modus operandi: ${r.modus_operandi || '?'}\n`;
        txt += `Fecha del hecho: ${r.fecha_delito || '?'}\n`;
        txt += `Hora: ${r.hora_delito || '?'} | Franja horaria: ${r.franja_horaria || '?'}\n`;
        txt += `Lugar: ${r.lugar_hecho || '?'} — ${r.detalle_lugar || '?'}\n`;
        if (r.barrio) txt += `Barrio: ${r.barrio}\n`;
        if (r.elemento_sustraido) txt += `Elemento sustraído: ${r.elemento_sustraido}\n`;
        if (r.arma_utilizada) txt += `Arma utilizada: ${r.arma_utilizada}\n`;
        if (r.victima_nombre || r.victima) txt += `Víctima: ${r.victima_nombre || r.victima}\n`;
        if (r.denunciante) txt += `Denunciante: ${r.denunciante}\n`;
        txt += `Resuelto: ${r.hecho_resuelto || 'NO'}\n`;
        if (r.resuelto_por) txt += `Resuelto por: ${r.resuelto_por}\n`;
        if (r.observaciones) txt += `Observaciones: ${r.observaciones}\n`;
        txt += `Editado manualmente: ${r.editado_manualmente ? 'Sí' : 'No'}\n`;
        if (causantes && causantes.length > 0) {
            txt += `Causantes/Imputados:\n`;
            causantes.forEach((c, i) => {
                txt += `  ${i + 1}. ${c.apellido || ''} ${c.nombre || ''} — DNI: ${c.documento || '?'} — Rol: ${c.rol || '?'}\n`;
            });
        }
        if (r.errores_detectados && r.errores_detectados.length > 0) {
            txt += `\nERRORES DE CARGA DETECTADOS (${r.errores_detectados.length}):\n`;
            r.errores_detectados.forEach((e, i) => { txt += `  ${i + 1}. ${e}\n`; });
        } else {
            txt += `\nSin errores de carga detectados.\n`;
        }
        txt += `=== FIN DEL REGISTRO ===\n`;
        return txt;
    };

    const enviarMensaje = useCallback(async (texto) => {
        const textoFinal = (texto || input).trim();
        if (!textoFinal || cargando) return;

        setInput('');
        setCargando(true);

        const nuevoMensaje = { rol: 'usuario', contenido: textoFinal, timestamp: new Date() };
        const historial = [...mensajes, nuevoMensaje];
        setMensajes(historial);

        // Detectar navegación ANTES de llamar a la IA
        const { chips: navChips, soloNavegacion } = resolverNavegacion(textoFinal);

        // Si es navegación pura ("mostrame X"), solo chips — sin llamar a la IA
        if (soloNavegacion) {
            setMensajes(prev => [...prev, {
                rol: 'asistente',
                contenido: '',
                timestamp: new Date(),
                id: Date.now(),
                escribiendo: false,
                navegaciones: navChips
            }]);
            setCargando(false);
            return;
        }

        // Placeholder para la respuesta en streaming (con chips si hay)
        const idRespuesta = Date.now();
        setMensajes(prev => [...prev, {
            rol: 'asistente',
            contenido: '',
            timestamp: new Date(),
            id: idRespuesta,
            escribiendo: true,
            navegaciones: navChips.length > 0 ? navChips : undefined
        }]);

        try {
            const token = localStorage.getItem('token');

            // ── Detección automática de número de registro ──────────────────
            let ctxRegistro = '';
            const numeroDetectado = detectarNumeroRegistro(textoFinal);
            if (numeroDetectado) {
                try {
                    const resReg = await fetch(
                        `${API_BASE}/api/ia-local/registro/${encodeURIComponent(numeroDetectado)}`,
                        { headers: { Authorization: `Bearer ${token}` } }
                    );
                    if (resReg.ok) {
                        const { registro, causantes } = await resReg.json();
                        ctxRegistro = formatearRegistroParaIA(registro, causantes);
                    } else if (resReg.status === 404) {
                        ctxRegistro = `\nNota: No se encontró ningún registro con el identificador "${numeroDetectado}" en el sistema.\n`;
                    }
                } catch { /* si falla la búsqueda, continuar igual */ }
            }

            // Convertir historial al formato esperado por la API
            const mensajesApi = historial.map(m => ({
                role: m.rol === 'usuario' ? 'user' : 'assistant',
                content: m.contenido
            }));

            const controller = new AbortController();
            abortRef.current = controller;

            // Combinar contexto global + contexto de página + registro individual
            const ctxPagina = formatearContextoPagina(paginaCtx);
            const ctxCompleto = [contexto?.resumen, ctxPagina, ctxRegistro].filter(Boolean).join('\n') || null;

            const res = await fetch(`${API_BASE}/api/ia-local/chat`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${token}`
                },
                body: JSON.stringify({
                    mensajes: mensajesApi,
                    modo: 'chat_ui',
                    contexto: ctxCompleto
                }),
                signal: controller.signal
            });

            if (!res.ok) {
                throw new Error(`Error ${res.status}: ${await res.text()}`);
            }

            const reader = res.body.getReader();
            const decoder = new TextDecoder();
            let acumulado = '';
            let buffer = '';

            const procesarLineaSSE = (lineaCruda) => {
                const linea = lineaCruda.trim();
                if (!linea.startsWith('data:')) return;

                const payload = linea.slice(5).trim();
                if (!payload || payload === '[DONE]') return;

                try {
                    const json = JSON.parse(payload);
                    if (json.error) throw new Error(json.error);

                    acumulado += json.token || '';

                    setMensajes(prev => prev.map(m => {
                        if (m.id !== idRespuesta) return m;
                        return { ...m, contenido: acumulado, escribiendo: !json.finalizado };
                    }));
                } catch (e) {
                    if (e.message && !e.message.includes('JSON')) {
                        throw e;
                    }
                }
            };

            while (true) {
                const { done, value } = await reader.read();
                if (done) break;

                buffer += decoder.decode(value, { stream: true });
                const partes = buffer.split('\n');
                buffer = partes.pop() || '';

                for (const parte of partes) {
                    procesarLineaSSE(parte);
                }
            }

            if (buffer.trim()) {
                procesarLineaSSE(buffer);
            }

        } catch (error) {
            if (error.name === 'AbortError') return;

            setMensajes(prev => prev.map(m =>
                m.id === idRespuesta
                    ? { ...m, contenido: `❌ Error: ${error.message}`, escribiendo: false, error: true }
                    : m
            ));
        } finally {
            setCargando(false);
            abortRef.current = null;
            inputRef.current?.focus();
        }
    }, [input, mensajes, cargando, contexto, paginaCtx]);

    const detenerGeneracion = () => {
        abortRef.current?.abort();
        setCargando(false);
        setMensajes(prev => prev.map((m, i) =>
            i === prev.length - 1 && m.escribiendo
                ? { ...m, escribiendo: false }
                : m
        ));
    };

    const limpiarChat = () => {
        setMensajes([]);
        verificarEstado();
    };

    const handleKeyDown = (e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            enviarMensaje();
        }
    };

    const renderContenidoMensaje = (msg) => {
        if (!msg.contenido) return null;

        if (msg.rol === 'asistente') {
            return (
                <div className="chat-ia-markdown">
                    <ReactMarkdown
                        remarkPlugins={[remarkGfm]}
                        components={{
                            table: (props) => (
                                <div className="chat-ia-md-table-wrap">
                                    <table className="chat-ia-md-table" {...props} />
                                </div>
                            ),
                            a: (props) => <a target="_blank" rel="noreferrer" {...props} />
                        }}
                    >
                        {msg.contenido}
                    </ReactMarkdown>
                </div>
            );
        }

        return <span style={{ whiteSpace: 'pre-wrap' }}>{msg.contenido}</span>;
    };

    const badgeModelo = estado?.modelo_activo?.split(':')[0] || 'IA';

    return (
        <>
            {/* ── Botón flotante ── */}
            <button
                className={`chat-ia-fab ${abierto ? 'chat-ia-fab--abierto' : ''} ${estado?.activo === false ? 'chat-ia-fab--offline' : ''}`}
                onClick={() => setAbierto(v => !v)}
                title="Asistente IA Local"
            >
                {abierto ? '✕' : '🤖'}
                {!abierto && estado?.activo && (
                    <span className="chat-ia-fab__badge">{badgeModelo}</span>
                )}
                {!abierto && estado?.activo === false && (
                    <span className="chat-ia-fab__dot chat-ia-fab__dot--offline" />
                )}
                {!abierto && estado?.activo === true && (
                    <span className="chat-ia-fab__dot chat-ia-fab__dot--online" />
                )}
            </button>

            {/* ── Panel de chat ── */}
            {abierto && (
                <div className="chat-ia-panel">
                    {/* Header */}
                    <div className="chat-ia-header">
                        <div className="chat-ia-header__info">
                            <span className="chat-ia-header__titulo">Asistente IA Local</span>
                            {estado?.activo ? (
                                <span className="chat-ia-header__estado chat-ia-header__estado--online">
                                    ● {estado.modelo_activo}
                                </span>
                            ) : (
                                <span className="chat-ia-header__estado chat-ia-header__estado--offline">
                                    ● Ollama desconectado
                                </span>
                            )}
                            {paginaCtx?.nombre && (
                                <span className="chat-ia-header__pagina" title="Viendo datos de esta página">
                                    👁 {paginaCtx.nombre}
                                </span>
                            )}
                        </div>
                        <div className="chat-ia-header__acciones">
                            <button onClick={limpiarChat} title="Nueva conversación" className="chat-ia-btn-icon">🗑️</button>
                            <button onClick={verificarEstado} title="Verificar conexión" className="chat-ia-btn-icon">🔄</button>
                        </div>
                    </div>

                    {/* Advertencia si Ollama no está disponible */}
                    {errorConexion && (
                        <div className="chat-ia-aviso">
                            <strong>⚠️ Ollama no está disponible</strong>
                            <p>Instalá Ollama en el servidor y ejecutá:</p>
                            <code>ollama pull qwen2.5:3b</code>
                            <p>Luego iniciá el servicio con: <code>ollama serve</code></p>
                        </div>
                    )}

                    {/* Mensajes */}
                    <div className="chat-ia-mensajes" ref={chatRef}>
                        {mensajes.length === 0 && !errorConexion && (
                            <div className="chat-ia-vacio">
                                <div className="chat-ia-vacio__icono">🤖</div>
                                <p>¡Hola! Soy tu asistente de análisis policial.</p>
                                <p style={{ fontSize: '0.9em', opacity: 0.8, marginTop: '4px' }}>
                                    Podés preguntarme sobre estadísticas, análisis del delito, o cualquier consulta del sistema.
                                </p>
                                <div style={{ 
                                    marginTop: '20px', 
                                    display: 'flex', 
                                    flexDirection: 'column', 
                                    gap: '8px',
                                    width: '100%',
                                    maxWidth: '400px'
                                }}>
                                    <p style={{ fontSize: '0.85em', fontWeight: '600', opacity: 0.7 }}>
                                        💡 Consultas profesionales sugeridas:
                                    </p>
                                    <button
                                        className="chat-ia-sugerencia"
                                        onClick={() => enviarMensaje('¿Qué es el método IZE en análisis del delito?')}
                                        disabled={!estado?.activo}
                                    >
                                        ¿Qué es el método IZE en análisis del delito?
                                    </button>
                                    <button
                                        className="chat-ia-sugerencia"
                                        onClick={() => enviarMensaje('Explicame las diferencias entre delito, problema delictivo y patrón delictivo')}
                                        disabled={!estado?.activo}
                                    >
                                        Diferencias entre delito, problema delictivo y patrón delictivo
                                    </button>
                                    <button
                                        className="chat-ia-sugerencia"
                                        onClick={() => enviarMensaje('¿Cuáles son los 10 principios de análisis del delito del manual de Tucumán?')}
                                        disabled={!estado?.activo}
                                    >
                                        Principios de análisis del delito
                                    </button>
                                    <button
                                        className="chat-ia-sugerencia"
                                        onClick={() => enviarMensaje('¿Qué fuentes de información se usan para el análisis del delito?')}
                                        disabled={!estado?.activo}
                                    >
                                        Fuentes de información para análisis
                                    </button>
                                </div>
                            </div>
                        )}

                        {mensajes.map((msg, idx) => (
                            <div
                                key={msg.id || idx}
                                className={`chat-ia-msg chat-ia-msg--${msg.rol} ${msg.error ? 'chat-ia-msg--error' : ''}`}
                            >
                                <div className="chat-ia-msg__burbuja">
                                    {/* Chips de navegación — aparecen primero, antes del texto */}
                                    {msg.rol === 'asistente' && msg.navegaciones?.length > 0 && (
                                        <div className="chat-ia-nav">
                                            <span className="chat-ia-nav__label">📍 Acceso rápido:</span>
                                            <div className="chat-ia-nav__chips">
                                                {msg.navegaciones.map((nav, ni) => (
                                                    <button
                                                        key={ni}
                                                        className="chat-ia-nav__chip"
                                                        onClick={() => { setAbierto(false); navigate(nav.ruta); }}
                                                        title={nav.ruta}
                                                    >
                                                        <span>{nav.icono}</span>
                                                        <span>{nav.label}</span>
                                                    </button>
                                                ))}
                                            </div>
                                        </div>
                                    )}
                                    {msg.contenido ? (
                                        renderContenidoMensaje(msg)
                                    ) : (
                                        msg.escribiendo && <span className="chat-ia-cursor">▌</span>
                                    )}
                                    {msg.escribiendo && msg.contenido && (
                                        <span className="chat-ia-cursor">▌</span>
                                    )}
                                </div>
                                <div className="chat-ia-msg__hora">
                                    {new Date(msg.timestamp).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' })}
                                </div>
                            </div>
                        ))}
                    </div>



                    {/* Input */}
                    <div className="chat-ia-input-area">
                        <textarea
                            ref={inputRef}
                            className="chat-ia-input"
                            value={input}
                            onChange={e => setInput(e.target.value)}
                            onKeyDown={handleKeyDown}
                            placeholder={estado?.activo ? 'Escribí tu consulta... (Enter para enviar)' : 'Ollama no disponible'}
                            disabled={!estado?.activo || cargando}
                            rows={1}
                        />
                        {cargando ? (
                            <button className="chat-ia-btn-enviar chat-ia-btn-enviar--detener" onClick={detenerGeneracion} title="Detener">
                                ⏹
                            </button>
                        ) : (
                            <button
                                className="chat-ia-btn-enviar"
                                onClick={() => enviarMensaje()}
                                disabled={!input.trim() || !estado?.activo}
                                title="Enviar"
                            >
                                ➤
                            </button>
                        )}
                    </div>
                </div>
            )}
        </>
    );
}
