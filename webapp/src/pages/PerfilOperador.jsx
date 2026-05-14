import { useState, useEffect, useCallback } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
    BarChart, Bar, PieChart, Pie, Cell, LineChart, Line,
    XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer
} from 'recharts';
import { X, Check, TrendingUp } from 'lucide-react';
import api from '../services/api';
import './PerfilOperador.css';

const TIPO_LABEL = {
    COLABORACION_DENUNCIA:     'Colaboración en denuncias',
    COLABORACION_ALLANAMIENTO: 'Colaboración en allanamientos',
    CHOFER:                    'Chofer',
    TRASLADO_DETENIDOS:        'Traslado de detenidos',
    CUARTELERO:                'Cuartelero',
    COBERTURA_GUARDIA:         'Cobertura de guardia',
    ORDEN_SERVICIO:            'Orden de servicio',
    LOGISTICA:                 'Logística',
    CAPACITACION:              'Capacitación',
    CARGA_COLABORACION:        'Carga como colaborador',
    OTRO:                      'Otro',
};

const TIPO_EMOJI = {
    COLABORACION_DENUNCIA:     '📋',
    COLABORACION_ALLANAMIENTO: '🏠',
    CHOFER:                    '🚗',
    TRASLADO_DETENIDOS:        '🔒',
    CUARTELERO:                '🏛️',
    COBERTURA_GUARDIA:         '🛡️',
    ORDEN_SERVICIO:            '📝',
    LOGISTICA:                 '📦',
    CAPACITACION:              '🎓',
    CARGA_COLABORACION:        '🤝',
    OTRO:                      '⭐',
};

const COLORES = ['#E53935','#00ACC1','#7E57C2','#26A69A','#FFA726','#66BB6A','#EC407A','#5C6BC0','#FFCA28','#8D6E63'];

function calcularFechas(periodo) {
    const hoy   = new Date();
    const hasta = hoy.toISOString().split('T')[0];
    let desde;
    if (periodo === 'mes') {
        const d = new Date(hoy); d.setDate(d.getDate() - 29);
        desde = d.toISOString().split('T')[0];
    } else if (periodo === 'trimestre') {
        const d = new Date(hoy); d.setDate(d.getDate() - 89);
        desde = d.toISOString().split('T')[0];
    } else {
        desde = `${hoy.getFullYear()}-01-01`;
    }
    return { desde, hasta };
}

function PerfilOperador({ idExterno }) {
    const { id } = useParams();
    const navigate = useNavigate();
    const idOperador = idExterno || id;
    const usuario = JSON.parse(localStorage.getItem('usuario') || '{}');
    const esJefeOAdmin = ['admin', 'jefe'].includes(usuario.rol);
    const esOperadorPropio = !esJefeOAdmin && !idExterno;
    const puedeVerMeritos = esJefeOAdmin || esOperadorPropio;

    // Perfil & méritos
    const [perfil, setPerfil] = useState(null);
    const [meritos, setMeritos] = useState([]);
    const [totalTokens, setTotalTokens] = useState(0);
    const [resumenTipo, setResumenTipo] = useState([]);
    const [loading, setLoading] = useState(true);
    const [filtroTipo, setFiltroTipo] = useState('');
    const [confirmDelete, setConfirmDelete] = useState(null);

    // Estadísticas
    const [statsLoading, setStatsLoading] = useState(false);
    const [periodoStats, setPeriodoStats] = useState('mes');
    const [panelPeriodoOpen, setPanelPeriodoOpen] = useState(false);
    const [customDesde, setCustomDesde] = useState(() => { const d = new Date(); d.setMonth(d.getMonth()-1); return d.toISOString().split('T')[0]; });
    const [customHasta, setCustomHasta] = useState(() => new Date().toISOString().split('T')[0]);
    const [comisariaSeleccionada, setComisariaSeleccionada] = useState(null); // null = todas
    const [tabStats, setTabStats] = useState('delitos');
    const [topDelitos, setTopDelitos]       = useState([]);
    const [porFranja, setPorFranja]         = useState([]);
    const [porDia, setPorDia]               = useState([]);
    const [vehiculosData, setVehiculosData] = useState([]);
    const [ocurrencia, setOcurrencia]       = useState([]);
    const [periodoDisplay, setPeriodoDisplay] = useState({ actual: null, anterior: null });

    // Colaboración
    const [misColaboraciones, setMisColaboraciones] = useState([]);
    const [modalColab, setModalColab] = useState(false);
    const [todosOperadores, setTodosOperadores] = useState([]);
    const [operadorSelecCollab, setOperadorSelecCollab] = useState(null);
    const [loadingColab, setLoadingColab] = useState(false);

    // ── Carga inicial ──────────────────────────────────────────────────────────
    useEffect(() => { cargar(); }, [idOperador]);

    const cargar = async () => {
        setLoading(true);
        try {
            const endpoint = idOperador
                ? `/operadores/${idOperador}/perfil`
                : '/operadores/mi-perfil';

            if (puedeVerMeritos) {
                const [perfilRes, meritosRes] = await Promise.all([
                    api.get(endpoint),
                    api.get(idOperador
                        ? `/meritos/operador/${idOperador}`
                        : `/meritos/operador/${usuario.id_operador}`)
                ]);
                setPerfil(perfilRes.data);
                setMeritos(meritosRes.data.meritos || []);
                setTotalTokens(meritosRes.data.total_tokens || 0);
                setResumenTipo(meritosRes.data.resumen_tipo || []);
            } else {
                const perfilRes = await api.get('/operadores/mi-perfil');
                setPerfil(perfilRes.data);
            }
        } catch (err) {
            console.error('Error cargando perfil:', err);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        if (!esOperadorPropio) return;
        cargarColaboraciones();
    }, [esOperadorPropio]);

    const cargarColaboraciones = async () => {
        try {
            const miId = usuario.id_operador;
            if (!miId) return;
            const res = await api.get(`/operadores/${miId}/colaboraciones`);
            setMisColaboraciones(res.data || []);
        } catch (e) { console.error('Error cargando colaboraciones:', e); }
    };

    // ── Estadísticas ──────────────────────────────────────────────────────────
    const getDesdeHasta = useCallback((periodo) => {
        if (periodo === 'personalizado') return { desde: customDesde, hasta: customHasta };
        return calcularFechas(periodo);
    }, [customDesde, customHasta]);

    const stripNum = (str) => (str || '').replace(/^\d+-/, '');

    const cargarEstadisticas = useCallback(async (ids, periodo) => {
        if (!ids || ids.length === 0) return;
        setStatsLoading(true);
        const { desde, hasta } = getDesdeHasta(periodo);
        const qIds  = ids.map(id => `id_comisarias[]=${id}`).join('&');
        const qBase = `alcance=comisaria&${qIds}&desde=${desde}&hasta=${hasta}`;
        try {
            const [delRes, frRes, diaRes, vRes, ocRes] = await Promise.all([
                api.get(`/estadisticas/top-delitos?${qBase}`),
                api.get(`/estadisticas/por-franja?${qBase}`),
                api.get(`/estadisticas/por-dia-semana?${qBase}`),
                api.get(`/estadisticas/vehiculos?${qBase}`),
                api.get(`/estadisticas/delitos-por-dia?${qBase}`),
            ]);
            const fmtDate = (s) => s ? new Date(s + 'T00:00:00').toLocaleDateString('es-AR', { day:'2-digit', month:'2-digit', year:'numeric' }) : '';
            setTopDelitos((delRes.data?.delitos?.slice(0, 8) || []).map(d => ({
                ...d,
                delitoLabel: `${stripNum(d.delito)} — ${d.modalidad}`,
            })));
            if (delRes.data?.periodo) {
                const p = delRes.data.periodo;
                const pa = delRes.data.periodoAnterior;
                setPeriodoDisplay({
                    actual:   pa ? `${fmtDate(p.desde)} – ${fmtDate(p.hasta)}` : null,
                    anterior: pa ? `${fmtDate(pa.desde)} – ${fmtDate(pa.hasta)}` : null,
                });
            }
            setPorFranja(frRes.data?.franjas || []);
            setPorDia(diaRes.data?.dias || []);
            setVehiculosData(vRes.data?.vehiculos?.slice(0, 8) || []);
            setOcurrencia(ocRes.data || []);
        } catch (e) {
            console.error('Error cargando estadísticas:', e);
        } finally {
            setStatsLoading(false);
        }
    }, [getDesdeHasta]);

    useEffect(() => {
        if (!perfil?.comisarias) return;
        const ids = comisariaSeleccionada
            ? [comisariaSeleccionada]
            : perfil.comisarias.map(c => c.id);
        cargarEstadisticas(ids, periodoStats);
    }, [perfil, periodoStats, comisariaSeleccionada, cargarEstadisticas]);

    // ── Méritos ───────────────────────────────────────────────────────────────
    const eliminarMerito = async (id) => {
        try {
            await api.delete(`/meritos/${id}`);
            setConfirmDelete(null);
            cargar();
        } catch { alert('Error al eliminar mérito'); }
    };

    const meritosFiltrados = filtroTipo ? meritos.filter(m => m.tipo === filtroTipo) : meritos;

    // ── Colaboración ──────────────────────────────────────────────────────────
    const abrirModalColab = async () => {
        setModalColab(true);
        setOperadorSelecCollab(null);
        try {
            const res = await api.get('/operadores/todos-con-comisarias');
            const miId = usuario.id_operador;
            setTodosOperadores((res.data || []).filter(op => op.id !== miId));
        } catch (e) { console.error('Error cargando operadores para colaborar:', e); }
    };

    const confirmarColaboracion = async () => {
        if (!operadorSelecCollab) return;
        setLoadingColab(true);
        try {
            const miId = usuario.id_operador;
            await api.post(`/operadores/${miId}/colaboraciones`, { id_destino: operadorSelecCollab.id });
            alert(`✅ Ahora colaborás con ${operadorSelecCollab.nombre_completo}. Sus comisarías aparecerán en tu perfil.`);
            setModalColab(false);
            await cargar();
            await cargarColaboraciones();
        } catch (e) {
            alert(e.response?.data?.error || 'Error agregando colaboración');
        } finally {
            setLoadingColab(false);
        }
    };

    const quitarColaboracion = async (idDestino, nombreDestino) => {
        if (!confirm(`¿Quitar la colaboración con ${nombreDestino}?`)) return;
        try {
            await api.delete(`/operadores/${usuario.id_operador}/colaboraciones/${idDestino}`);
            await cargar();
            await cargarColaboraciones();
        } catch { alert('Error al quitar colaboración'); }
    };

    // ── Render ────────────────────────────────────────────────────────────────
    if (loading) return (
        <div className="perfil-loading">
            <div className="perfil-spinner"></div>
            <p>Cargando perfil...</p>
        </div>
    );

    if (!perfil) return (
        <div className="perfil-error">
            <p>No se encontró el perfil.</p>
            <button onClick={() => navigate(-1)}>Volver</button>
        </div>
    );

    const comisariaIds = (perfil.comisarias || []).map(c => c.id);

    return (
        <div className="perfil-operador">
            {/* Header */}
            <div className="perfil-header">
                <button className="perfil-btn-volver" onClick={() => navigate(-1)}>← Volver</button>
                <div className="perfil-identidad">
                    <div className="perfil-avatar">
                        {perfil.nombre_completo?.charAt(0)?.toUpperCase() || '?'}
                    </div>
                    <div className="perfil-info-principal">
                        <h1>{perfil.nombre_completo}</h1>
                        {perfil.usuario_email && <span className="perfil-email">✉️ {perfil.usuario_email}</span>}
                        {perfil.usuario_rol && (
                            <span className={`perfil-rol perfil-rol-${perfil.usuario_rol}`}>
                                {perfil.usuario_rol.toUpperCase()}
                            </span>
                        )}
                    </div>
                </div>
                {esJefeOAdmin && (
                    <div className="perfil-token-total">
                        <div className="token-numero">{totalTokens}</div>
                        <div className="token-label">tokens totales</div>
                    </div>
                )}
            </div>

            <div className="perfil-body">

                {/* Comisarías */}
                {perfil.comisarias && perfil.comisarias.length > 0 && (
                    <section className="perfil-seccion">
                        <h2 className="perfil-seccion-titulo">🏛️ Comisarías asignadas</h2>
                        <div className="comisarias-perfil-grid">
                            {perfil.comisarias.map(c => (
                                <div key={c.id}
                                    className={`comisaria-perfil-card${c.es_colaboracion ? ' colab-card' : ''}`}
                                    onClick={() => navigate(`/comisaria/${c.id}`)}
                                    style={{ cursor: 'pointer' }}
                                >
                                    {!!c.es_colaboracion && (
                                        <span className="badge-colaboracion">🤝 Colaboración</span>
                                    )}
                                    <div className="cpc-nombre">{c.nombre}</div>
                                    <div className="cpc-stats">
                                        <span>📅 {c.hechos_mes_actual ?? 0} este mes</span>
                                        <span>📍 {c.total_hechos ?? 0} total</span>
                                    </div>
                                    {!!c.es_colaboracion && c.operador_destino_nombre && (
                                        <div className="cpc-propietario">👤 {c.operador_destino_nombre}</div>
                                    )}
                                </div>
                            ))}
                        </div>
                    </section>
                )}

                {/* Colaboración — solo para el operador en su propio perfil */}
                {esOperadorPropio && (
                    <section className="perfil-seccion">
                        <div className="perfil-seccion-head">
                            <h2 className="perfil-seccion-titulo">🤝 Mis colaboraciones</h2>
                            <button className="btn-nueva-colaboracion" onClick={abrirModalColab}>
                                + Colaborar con operador
                            </button>
                        </div>
                        {misColaboraciones.length === 0 ? (
                            <p className="perfil-vacio">No tenés colaboraciones activas. Usá el botón para colaborar con otro operador y acceder a sus comisarías.</p>
                        ) : (
                            <div className="colaboraciones-lista">
                                {misColaboraciones.map(col => (
                                    <div key={col.id} className="colaboracion-item">
                                        <span className="colab-nombre">🤝 {col.nombre_destino}</span>
                                        <span className="colab-fecha">desde {new Date(col.fecha_inicio).toLocaleDateString('es-AR')}</span>
                                        <button className="colab-btn-quitar" onClick={() => quitarColaboracion(col.id_destino, col.nombre_destino)}>
                                            <X size={14} />
                                        </button>
                                    </div>
                                ))}
                            </div>
                        )}
                    </section>
                )}

                {/* Estadísticas de comisarías */}
                {comisariaIds.length > 0 && (
                    <section className="perfil-seccion perfil-stats-seccion">
                        <div className="perfil-seccion-head">
                            <h2 className="perfil-seccion-titulo"><TrendingUp size={18} style={{ verticalAlign: 'middle', marginRight: 6 }} />Estadísticas de mis comisarías</h2>
                            {/* Selector de período — dropdown */}
                            <div style={{ position:'relative' }}>
                                <button
                                    className="periodo-btn activo"
                                    style={{ display:'flex', alignItems:'center', gap:6 }}
                                    onClick={() => setPanelPeriodoOpen(o => !o)}
                                >
                                    {{ mes:'Último mes', trimestre:'Trimestre', anio:'Este año', personalizado:'Personalizado' }[periodoStats]}
                                    {panelPeriodoOpen ? ' ▲' : ' ▼'}
                                </button>
                                {panelPeriodoOpen && (
                                    <div style={{ position:'absolute', top:'calc(100% + 6px)', right:0, zIndex:300, background:'#fff', border:'1px solid #d0d6df', borderRadius:8, boxShadow:'0 4px 16px rgba(0,0,0,0.13)', minWidth:200, padding:'8px 0' }}>
                                        {[['mes','Último mes (30 días)'],['trimestre','Trimestre (90 días)'],['anio','Este año']].map(([p, lbl]) => (
                                            <div key={p}
                                                onClick={() => { setPeriodoStats(p); setPanelPeriodoOpen(false); }}
                                                style={{ padding:'8px 16px', cursor:'pointer', fontWeight: periodoStats===p ? 700 : 400, color: periodoStats===p ? '#2b4c8c' : '#1a1a1a', background: periodoStats===p ? '#eef2fa' : 'transparent' }}
                                            >{lbl}</div>
                                        ))}
                                        <div
                                            onClick={() => setPeriodoStats('personalizado')}
                                            style={{ padding:'8px 16px', cursor:'pointer', fontWeight: periodoStats==='personalizado' ? 700 : 400, color: periodoStats==='personalizado' ? '#2b4c8c' : '#1a1a1a', background: periodoStats==='personalizado' ? '#eef2fa' : 'transparent', borderTop:'1px solid #e2e8f0' }}
                                        >📅 Personalizado</div>
                                        {periodoStats === 'personalizado' && (
                                            <div style={{ padding:'10px 16px', display:'flex', flexDirection:'column', gap:8, borderTop:'1px solid #e2e8f0' }}>
                                                <label style={{ fontSize:12, color:'#555', display:'flex', flexDirection:'column', gap:3 }}>
                                                    Desde
                                                    <input type="date" value={customDesde} max={customHasta}
                                                        onChange={e => setCustomDesde(e.target.value)}
                                                        style={{ padding:'4px 8px', border:'1px solid #d0d6df', borderRadius:6, fontSize:13 }} />
                                                </label>
                                                <label style={{ fontSize:12, color:'#555', display:'flex', flexDirection:'column', gap:3 }}>
                                                    Hasta
                                                    <input type="date" value={customHasta} min={customDesde}
                                                        onChange={e => setCustomHasta(e.target.value)}
                                                        style={{ padding:'4px 8px', border:'1px solid #d0d6df', borderRadius:6, fontSize:13 }} />
                                                </label>
                                                <button
                                                    className="periodo-btn activo"
                                                    style={{ marginTop:2 }}
                                                    onClick={() => {
                                                        setPanelPeriodoOpen(false);
                                                        const ids = comisariaSeleccionada ? [comisariaSeleccionada] : perfil.comisarias.map(c => c.id);
                                                        cargarEstadisticas(ids, 'personalizado');
                                                    }}
                                                >Aplicar</button>
                                            </div>
                                        )}
                                    </div>
                                )}
                            </div>
                        </div>

                        {/* Selector de comisaría */}
                        {perfil.comisarias.length > 1 && (
                            <div style={{ display:'flex', flexWrap:'wrap', gap:6, marginBottom:10 }}>
                                <button
                                    className={`stats-tab${!comisariaSeleccionada ? ' activo' : ''}`}
                                    onClick={() => setComisariaSeleccionada(null)}
                                >Todas</button>
                                {perfil.comisarias.map(c => (
                                    <button key={c.id}
                                        className={`stats-tab${comisariaSeleccionada === c.id ? ' activo' : ''}`}
                                        onClick={() => setComisariaSeleccionada(c.id)}
                                    >{c.nombre}</button>
                                ))}
                            </div>
                        )}

                        <div className="stats-tabs">
                            {[
                                { id:'delitos',   label:'🔴 Delitos' },
                                { id:'franja',    label:'🕐 Franja' },
                                { id:'dia',       label:'📅 Día' },
                                { id:'vehiculos', label:'🚗 Vehículos' },
                                { id:'ocurr',     label:'📈 Ocurrencia' },
                            ].map(t => (
                                <button key={t.id} className={`stats-tab${tabStats === t.id ? ' activo' : ''}`} onClick={() => setTabStats(t.id)}>
                                    {t.label}
                                </button>
                            ))}
                        </div>

                        {statsLoading ? (
                            <div className="stats-loading"><div className="perfil-spinner"></div></div>
                        ) : (
                            <div className="stats-grafico">
                                {tabStats === 'delitos' && (
    <>
        <h3 className="stats-sub-titulo">Top delitos</h3>

        {topDelitos.length === 0
            ? (
                <p className="perfil-vacio">
                    Sin datos para el período.
                </p>
            ) : (
                <>
                    <ResponsiveContainer width="100%" height={320}>
                        <BarChart
                            data={topDelitos.map(d => ({
                                ...d,
                                delitoLabel: `${stripNum(d.delito)} — ${d.modalidad || 'Sin modalidad'}`
                            }))}
                            layout="vertical"
                            margin={{ left: 130, right: 30, top: 5, bottom: 5 }}
                        >
                            <CartesianGrid strokeDasharray="3 3" stroke="#2d3748" />

                            <XAxis
                                type="number"
                                tick={{ fill:'#a0aec0', fontSize:11 }}
                            />

                            <YAxis
                                type="category"
                                dataKey="delitoLabel"
                                tick={{ fill:'#e2e8f0', fontSize:10 }}
                                width={200}
                            />

                            <Tooltip
                                contentStyle={{
                                    background:'#1a2233',
                                    border:'1px solid #4a5568',
                                    borderRadius:8
                                }}
                                labelStyle={{ color:'#e2e8f0' }}
                            />

                            <Bar
                                dataKey="cantidadActual"
                                name={periodoDisplay.actual || 'Período actual'}
                                fill="#E53935"
                                radius={[0,4,4,0]}
                            />

                            {topDelitos[0]?.cantidadAnterior !== undefined && (
                                <Bar
                                    dataKey="cantidadAnterior"
                                    name={periodoDisplay.anterior || 'Período anterior'}
                                    fill="#4a5568"
                                    radius={[0,4,4,0]}
                                />
                            )}

                            <Legend
                                wrapperStyle={{
                                    color:'#a0aec0',
                                    fontSize:11
                                }}
                            />
                        </BarChart>
                    </ResponsiveContainer>

                    <table className="stats-tabla">
                        <thead>
                            <tr>
                                <th>Delito — Modalidad</th>

                                <th>
                                    {periodoDisplay.actual || 'Actual'}
                                </th>

                                {topDelitos[0]?.cantidadAnterior !== undefined && (
                                    <th>
                                        {periodoDisplay.anterior || 'Anterior'}
                                    </th>
                                )}
                            </tr>
                        </thead>

                        <tbody>
                            {topDelitos.map((d, i) => (
                                <tr key={i}>
                                    <td>
                                        {stripNum(d.delito)} — {d.modalidad || 'Sin modalidad'}
                                    </td>

                                    <td>
                                        {d.cantidadActual}
                                    </td>

                                    {d.cantidadAnterior !== undefined && (
                                        <td>
                                            {d.cantidadAnterior}
                                        </td>
                                    )}
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </>
            )
        }
    </>
)}

                                {tabStats === 'franja' && (
                                    <>
                                        <h3 className="stats-sub-titulo">Por franja horaria</h3>
                                        {porFranja.length === 0
                                            ? <p className="perfil-vacio">Sin datos para el período.</p>
                                            : <>
                                                <ResponsiveContainer width="100%" height={280}>
                                                    <BarChart data={porFranja} margin={{ left:10, right:20, top:5, bottom:5 }}>
                                                        <CartesianGrid strokeDasharray="3 3" stroke="#2d3748" />
                                                        <XAxis dataKey="franja_horaria" tick={{ fill:'#a0aec0', fontSize:11 }} />
                                                        <YAxis tick={{ fill:'#a0aec0', fontSize:11 }} />
                                                        <Tooltip contentStyle={{ background:'#1a2233', border:'1px solid #4a5568', borderRadius:8 }} labelStyle={{ color:'#e2e8f0' }} />
                                                        <Bar dataKey="cantidad" name="Hechos" fill="#00ACC1" radius={[4,4,0,0]} />
                                                    </BarChart>
                                                </ResponsiveContainer>
                                                <table className="stats-tabla">
                                                    <thead><tr><th>Franja</th><th>Cantidad</th></tr></thead>
                                                    <tbody>{porFranja.map((f,i) => <tr key={i}><td>{f.franja_horaria}</td><td>{f.cantidad}</td></tr>)}</tbody>
                                                </table>
                                            </>
                                        }
                                    </>
                                )}

                                {tabStats === 'dia' && (
                                    <>
                                        <h3 className="stats-sub-titulo">Por día de semana</h3>
                                        {porDia.length === 0
                                            ? <p className="perfil-vacio">Sin datos para el período.</p>
                                            : <>
                                                <ResponsiveContainer width="100%" height={280}>
                                                    <BarChart data={porDia} margin={{ left:10, right:20, top:5, bottom:5 }}>
                                                        <CartesianGrid strokeDasharray="3 3" stroke="#2d3748" />
                                                        <XAxis dataKey="dia" tick={{ fill:'#a0aec0', fontSize:11 }} />
                                                        <YAxis tick={{ fill:'#a0aec0', fontSize:11 }} />
                                                        <Tooltip contentStyle={{ background:'#1a2233', border:'1px solid #4a5568', borderRadius:8 }} labelStyle={{ color:'#e2e8f0' }} />
                                                        <Bar dataKey="cantidad" name="Hechos" fill="#7E57C2" radius={[4,4,0,0]} />
                                                    </BarChart>
                                                </ResponsiveContainer>
                                                <table className="stats-tabla">
                                                    <thead><tr><th>Día</th><th>Cantidad</th></tr></thead>
                                                    <tbody>{porDia.map((d,i) => <tr key={i}><td>{d.dia}</td><td>{d.cantidad}</td></tr>)}</tbody>
                                                </table>
                                            </>
                                        }
                                    </>
                                )}

                                {tabStats === 'vehiculos' && (
                                    <>
                                        <h3 className="stats-sub-titulo">Vehículos utilizados</h3>
                                        {vehiculosData.length === 0
                                            ? <p className="perfil-vacio">Sin datos para el período.</p>
                                            : <div style={{ display:'flex', gap:24, flexWrap:'wrap', alignItems:'flex-start' }}>
                                                <ResponsiveContainer width={280} height={280}>
                                                    <PieChart>
                                                        <Pie data={vehiculosData} dataKey="cantidad" nameKey="vehiculo" cx="50%" cy="50%" outerRadius={110}>
                                                            {vehiculosData.map((_, i) => <Cell key={i} fill={COLORES[i % COLORES.length]} />)}
                                                        </Pie>
                                                        <Tooltip contentStyle={{ background:'#1a2233', border:'1px solid #4a5568', borderRadius:8 }} />
                                                        <Legend wrapperStyle={{ color:'#a0aec0', fontSize:11 }} />
                                                    </PieChart>
                                                </ResponsiveContainer>
                                                <table className="stats-tabla" style={{ flex:1, minWidth:200 }}>
                                                    <thead><tr><th>Vehículo</th><th>Cantidad</th></tr></thead>
                                                    <tbody>{vehiculosData.map((v,i) => <tr key={i}><td><span style={{ color:COLORES[i%COLORES.length] }}>■ </span>{v.vehiculo}</td><td>{v.cantidad}</td></tr>)}</tbody>
                                                </table>
                                            </div>
                                        }
                                    </>
                                )}

                                {tabStats === 'ocurr' && (() => {
                                    const DIAS = [
                                        { key:'lunes',     label:'Lun' },
                                        { key:'martes',    label:'Mar' },
                                        { key:'miercoles', label:'Mié' },
                                        { key:'jueves',    label:'Jue' },
                                        { key:'viernes',   label:'Vie' },
                                        { key:'sabado',    label:'Sáb' },
                                        { key:'domingo',   label:'Dom' },
                                    ];
                                    const delitosSeries = ocurrencia.slice(0, 5);
                                    const chartData = DIAS.map(({ key, label }) => {
                                        const row = { dia: label };
                                        delitosSeries.forEach(d => { row[d.delito_modalidad] = d[key] || 0; });
                                        return row;
                                    });
                                    const barColors = ['#E53935','#00ACC1','#7E57C2','#FFA726','#66BB6A'];
                                    return (
                                        <>
                                            <h3 className="stats-sub-titulo">Ocurrencia por día de la semana</h3>
                                            {ocurrencia.length === 0
                                                ? <p className="perfil-vacio">Sin datos para el período.</p>
                                                : <>
                                                    <ResponsiveContainer width="100%" height={300}>
                                                        <BarChart data={chartData} margin={{ left:10, right:20, top:5, bottom:5 }}>
                                                            <CartesianGrid strokeDasharray="3 3" stroke="#2d3748" />
                                                            <XAxis dataKey="dia" tick={{ fill:'#a0aec0', fontSize:12 }} />
                                                            <YAxis tick={{ fill:'#a0aec0', fontSize:11 }} />
                                                            <Tooltip contentStyle={{ background:'#1a2233', border:'1px solid #4a5568', borderRadius:8 }} labelStyle={{ color:'#e2e8f0' }} />
                                                            <Legend wrapperStyle={{ color:'#a0aec0', fontSize:10 }} />
                                                            {delitosSeries.map((d, i) => (
                                                                <Bar key={d.delito_modalidad} dataKey={d.delito_modalidad}
                                                                    name={`${stripNum(d.delito)} — ${d.modalidad}`}
                                                                    fill={barColors[i % barColors.length]} radius={[3,3,0,0]} />
                                                            ))}
                                                        </BarChart>
                                                    </ResponsiveContainer>
                                                    <table className="stats-tabla">
                                                        <thead><tr><th>Delito</th><th>Lun</th><th>Mar</th><th>Mié</th><th>Jue</th><th>Vie</th><th>Sáb</th><th>Dom</th><th>Total</th></tr></thead>
                                                        <tbody>{delitosSeries.map((d,i) => (
                                                            <tr key={i}>
                                                                <td>{stripNum(d.delito)} — {d.modalidad}</td>
                                                                {['lunes','martes','miercoles','jueves','viernes','sabado','domingo'].map(k => <td key={k}>{d[k] || 0}</td>)}
                                                                <td><strong>{d.total}</strong></td>
                                                            </tr>
                                                        ))}</tbody>
                                                    </table>
                                                </>
                                            }
                                        </>
                                    );
                                })()}
                            </div>
                        )}
                    </section>
                )}

                {/* Méritos — solo para admin/jefe */}
                {esJefeOAdmin && (
                    <>
                        <section className="perfil-seccion">
                            <h2 className="perfil-seccion-titulo">🏆 Méritos por categoría</h2>
                            {resumenTipo.length === 0
                                ? <p className="perfil-vacio">Sin méritos registrados todavía.</p>
                                : <div className="meritos-grid">
                                    {resumenTipo.map(item => (
                                        <div key={item.tipo}
                                            className={`merito-card ${filtroTipo === item.tipo ? 'activa' : ''}`}
                                            onClick={() => setFiltroTipo(f => f === item.tipo ? '' : item.tipo)}
                                            title="Clic para filtrar"
                                        >
                                            <span className="merito-card-emoji">{TIPO_EMOJI[item.tipo] || '⭐'}</span>
                                            <span className="merito-card-cantidad">{item.cantidad}</span>
                                            <span className="merito-card-label">{item.label || TIPO_LABEL[item.tipo]}</span>
                                        </div>
                                    ))}
                                </div>
                            }
                        </section>

                        <section className="perfil-seccion">
                            <div className="perfil-seccion-head">
                                <h2 className="perfil-seccion-titulo">
                                    📋 Historial
                                    {filtroTipo && (
                                        <span className="filtro-activo">
                                            {TIPO_LABEL[filtroTipo]}
                                            <button onClick={() => setFiltroTipo('')}>✕</button>
                                        </span>
                                    )}
                                </h2>
                                <span className="meritos-count">{meritosFiltrados.length} registros</span>
                            </div>
                            {meritosFiltrados.length === 0
                                ? <p className="perfil-vacio">No hay méritos en esta categoría.</p>
                                : <div className="meritos-lista">
                                    {meritosFiltrados.map(m => (
                                        <div key={m.id} className="merito-fila">
                                            <span className="mf-emoji">{TIPO_EMOJI[m.tipo] || '⭐'}</span>
                                            <div className="mf-info">
                                                <span className="mf-tipo">{m.tipo_label || TIPO_LABEL[m.tipo]}</span>
                                                {m.descripcion && <span className="mf-descripcion">{m.descripcion}</span>}
                                            </div>
                                            <div className="mf-meta">
                                                <span className="mf-fecha">
                                                    {new Date(m.fecha).toLocaleDateString('es-AR', { day:'2-digit', month:'short', year:'numeric' })}
                                                </span>
                                                <span className="mf-hora">{m.hora?.substring(0, 5)}</span>
                                                {m.cargado_por_nombre && (
                                                    <span className="mf-cargador" title="Cargado por">👤 {m.cargado_por_nombre}</span>
                                                )}
                                            </div>
                                            <span className="mf-token">+1</span>
                                            <button className="mf-btn-eliminar" title="Eliminar mérito" onClick={() => setConfirmDelete(m)}>✕</button>
                                        </div>
                                    ))}
                                </div>
                            }
                        </section>
                    </>
                )}

            </div>

            {/* Modal Colaboración */}
            {modalColab && (
                <div className="perfil-overlay" onClick={() => setModalColab(false)}>
                    <div className="perfil-modal-colab" onClick={e => e.stopPropagation()}>
                        <div className="modal-colab-header">
                            <h2>🤝 Colaborar con operador</h2>
                            <button onClick={() => setModalColab(false)}><X size={20} /></button>
                        </div>
                        <div className="modal-colab-body">
                            <p className="modal-colab-instruccion">
                                Seleccioná un operador. Sus comisarías aparecerán en tu perfil y al cargar un hecho en ellas obtendrás +1 mérito de colaboración.
                            </p>
                            <div className="operadores-colab-lista">
                                {todosOperadores.length === 0
                                    ? <p className="perfil-vacio">Cargando operadores...</p>
                                    : todosOperadores.map(op => (
                                        <div key={op.id}
                                            className={`op-colab-item${operadorSelecCollab?.id === op.id ? ' seleccionado' : ''}`}
                                            onClick={() => setOperadorSelecCollab(op.id === operadorSelecCollab?.id ? null : op)}
                                        >
                                            <div className="op-colab-nombre">
                                                <span className="op-colab-avatar">{op.nombre_completo?.charAt(0)}</span>
                                                {op.nombre_completo}
                                            </div>
                                            {operadorSelecCollab?.id === op.id && (
                                                <div className="op-colab-comisarias">
                                                    {op.comisarias?.length > 0
                                                        ? <>
                                                            <span className="op-colab-coms-titulo">Comisarías que verás:</span>
                                                            {op.comisarias.map(c => (
                                                                <span key={c.id} className="op-colab-com-badge">{c.nombre}</span>
                                                            ))}
                                                          </>
                                                        : <span style={{ color:'#718096', fontSize:12 }}>Sin comisarías asignadas</span>
                                                    }
                                                </div>
                                            )}
                                        </div>
                                    ))
                                }
                            </div>
                        </div>
                        <div className="modal-colab-footer">
                            <button className="btn-cancelar-colab" onClick={() => setModalColab(false)}>Cancelar</button>
                            <button
                                className="btn-confirmar-colab"
                                onClick={confirmarColaboracion}
                                disabled={!operadorSelecCollab || loadingColab}
                            >
                                <Check size={16} />
                                {loadingColab ? 'Guardando...' : `Colaborar con ${operadorSelecCollab?.nombre_completo || '...'}`}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Modal confirmar eliminación de mérito */}
            {confirmDelete && (
                <div className="perfil-overlay" onClick={() => setConfirmDelete(null)}>
                    <div className="perfil-modal-confirm" onClick={e => e.stopPropagation()}>
                        <p>¿Eliminar el mérito <strong>{confirmDelete.tipo_label}</strong> del {new Date(confirmDelete.fecha).toLocaleDateString('es-AR')}?</p>
                        <div className="perfil-modal-confirm-btns">
                            <button onClick={() => setConfirmDelete(null)}>Cancelar</button>
                            <button className="btn-confirmar-eliminar" onClick={() => eliminarMerito(confirmDelete.id)}>Eliminar</button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}

export default PerfilOperador;
