import { createContext, useContext, useState, useCallback } from 'react';

/**
 * PageContextIA — permite que cualquier página del sistema
 * inyecte datos de contexto al asistente IA en tiempo real.
 *
 * Uso en una página:
 *   const { setPaginaIA } = usePageContextIA();
 *   setPaginaIA({ pagina: 'comisaria', nombre: 'Comisaría 12', datos: { errores: [...] } });
 *
 * Limpiar al desmontar:
 *   useEffect(() => { return () => setPaginaIA(null); }, []);
 */

const PageContextIAContext = createContext(null);

export function PageContextIAProvider({ children }) {
    const [paginaCtx, setPaginaCtxRaw] = useState(null);

    const setPaginaIA = useCallback((ctx) => {
        setPaginaCtxRaw(ctx);
    }, []);

    return (
        <PageContextIAContext.Provider value={{ paginaCtx, setPaginaIA }}>
            {children}
        </PageContextIAContext.Provider>
    );
}

export function usePageContextIA() {
    return useContext(PageContextIAContext);
}

/**
 * Convierte el contexto de página a texto legible para el modelo IA
 */
export function formatearContextoPagina(paginaCtx) {
    if (!paginaCtx) return null;

    const { pagina, nombre, datos } = paginaCtx;

    if (pagina === 'comisaria' && datos) {
        const { errores = [], estadisticas, vistaActual, totalErrores } = datos;

        let texto = `\n=== CONTEXTO ACTUAL: ${nombre?.toUpperCase() || 'COMISARÍA'} ===\n`;
        texto += `El operador está viendo actualmente la página de "${nombre}".\n`;

        if (vistaActual) {
            const vistas = { errores: 'lista de errores', registros: 'lista de registros', otros: 'otros delitos' };
            texto += `Vista activa: ${vistas[vistaActual] || vistaActual}.\n`;
        }

        if (estadisticas) {
            texto += `\nEstadísticas de la comisaría:\n`;
            if (estadisticas.total !== undefined)     texto += `  - Total hechos: ${estadisticas.total}\n`;
            if (estadisticas.denuncias !== undefined) texto += `  - Denuncias: ${estadisticas.denuncias}\n`;
            if (estadisticas.procedimientos !== undefined) texto += `  - Procedimientos: ${estadisticas.procedimientos}\n`;
            if (estadisticas.resueltos !== undefined) texto += `  - Resueltos: ${estadisticas.resueltos}\n`;
            if (estadisticas.errores !== undefined)   texto += `  - Registros con errores: ${estadisticas.errores}\n`;
        }

        if (errores.length > 0) {
            texto += `\nRegistros con errores pendientes (${totalErrores || errores.length} en total):\n`;
            errores.slice(0, 10).forEach((e, i) => {
                texto += `  ${i + 1}. Sumario: ${e.nro_imagen_sumario || e.id_allanamiento || 'Sin nro'} | `;
                texto += `Delito: ${e.delito_cometido || '?'} | `;
                texto += `Error: ${e.tipo_error || 'error de carga'} | `;
                if (e.fecha_delito) texto += `Fecha: ${e.fecha_delito} | `;
                if (e.hora_delito) texto += `Hora: ${e.hora_delito} | `;
                if (e.franja_horaria) texto += `Franja: ${e.franja_horaria} | `;
                if (e.modus_operandi) texto += `Modus: ${e.modus_operandi}`;
                texto += `\n`;
            });
            if ((totalErrores || errores.length) > 10) {
                texto += `  ... y ${(totalErrores || errores.length) - 10} más.\n`;
            }
        } else if (vistaActual === 'errores') {
            texto += `\nNo hay registros con errores en esta comisaría.\n`;
        }

        return texto;
    }

    if (pagina === 'dashboard' && datos) {
        return `\n=== CONTEXTO ACTUAL: PANEL PRINCIPAL ===\nEl operador está en el dashboard general del sistema.\n`;
    }

    return null;
}
