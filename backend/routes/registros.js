const express = require('express');
const db = require('../config/database');
const { authMiddleware, checkRole } = require('../middleware/auth');

const router = express.Router();

const {
    esFranjaHorariaInvalida,
    esDelitoModusInvalido,
    esLugarDetalleLugarInvalido,
    esElementoSustraidoInvalido,
    esElementoSustraidoFaltantePorDescripcion,
    esArmaInvalidaEnRoboAgravado,
    esSumarioFormatoInvalido,
    esAllanamientoFormatoInvalido,
    esRegistroAnioAnterior,
} = require('../utils/validaciones');

// Función para clasificar tipo de delito
function esDelitoRoboHurto(delito) {
    if (!delito) return false;
    const delitoUpper = delito.toUpperCase();
    return delitoUpper.includes('HURTO') || delitoUpper.includes('ROBO');
}

// GET /api/registros/atributos - Tabla de atributos con búsqueda por columna, orden, paginación y filtros del mapa
router.get('/atributos', authMiddleware, async (req, res) => {
    try {
        const {
            column, q, order_by, order_dir, limit, offset,
            id_comisaria, id_regional, delito, modus_operandi, fecha_desde, fecha_hasta, elemento_sustraido, incluir_estafas
        } = req.query;

        const allowed = [
            'id','id_comisaria','categoria_especial','nro_imagen_sumario','id_allanamiento','jurisdiccion_allanamiento','dependencia_allanamiento',
            'jurisdiccion','dependencia','fecha_delito','fecha_delito_date','mes_delito','dia_delito','hora_delito','franja_horaria','es_zona_urbana',
            'direccion_hecho','lugar_hecho','detalle_lugar','delito_cometido','modus_operandi','vehiculos_utilizados','descripcion_vehiculos','arma_utilizada',
            'detalle_arma','elemento_sustraido','descripcion_elemento','reseña_hecho','coord_x','coord_y','sexo_victima','edad_victima','nombre_victima',
            'dni_victima','domicilio_victima','nombre_denunciante','dni_denunciante','edad_denunciante','vinculo_denunciante_victima','sexo_denunciante',
            'domicilio_denunciante','mencionado','alias_causante','sexo_causante','edad_causante','dni_causante','domicilio_causante','descripcion_causante',
            'nombre_causante','hecho_resuelto','fecha_allanamiento','hora_allanamiento','mes_allanamiento','direccion_allanamiento','detalle_lugar_allanamiento',
            'descripcion_allanamiento','dependencia_a_cargo','detalle_elementos_secu','elemento_secuestrado','detalle_elemento_secuestrado_1',
            'detalle_elemento_secuestrado_2','detalle_elemento_secuestrado_3','situacion_causante','breve_descripcion_allanamiento','activo_en_dbf',
            'editado_manualmente','fecha_registro','fecha_modificacion','resuelto_por'
        ];

        const col = allowed.includes(column) ? column : null;
        const orderCol = allowed.includes(order_by) ? order_by : 'id';
        const dir = (order_dir && order_dir.toUpperCase() === 'ASC') ? 'ASC' : 'DESC';
        const lim = parseInt(limit, 10) || 1000;
        const off = parseInt(offset, 10) || 0;

        let base = `FROM hechos_qgis h LEFT JOIN comisarias c ON h.id_comisaria = c.id`;
        const whereClauses = [];
        const params = [];

        if (id_comisaria) {
            const comps = Array.isArray(id_comisaria) ? id_comisaria : String(id_comisaria).split(',').map(x => x.trim());
            if (comps.length === 1) {
                whereClauses.push('h.id_comisaria = ?');
                params.push(comps[0]);
            } else if (comps.length > 1) {
                whereClauses.push(`h.id_comisaria IN (${comps.map(()=>'?').join(',')})`);
                params.push(...comps);
            }
        } else if (id_regional) {
            whereClauses.push('c.id_regional = ?');
            params.push(id_regional);
        }

        if (delito) {
            whereClauses.push("UPPER(TRIM(REGEXP_REPLACE(h.delito_cometido, '^\\\\d+-', ''))) = ?");
            params.push(String(delito).toUpperCase());
        }

        if (modus_operandi && !(delito && String(delito).toUpperCase().includes('ESTAFA'))) {
            whereClauses.push('h.modus_operandi = ?');
            params.push(modus_operandi);
        }

        if (elemento_sustraido) {
            whereClauses.push('h.elemento_sustraido LIKE ?');
            params.push(`%${elemento_sustraido}%`);
        }

        if (fecha_desde) {
            whereClauses.push('h.fecha_delito_date >= ?');
            params.push(fecha_desde);
        }
        if (fecha_hasta) {
            whereClauses.push('h.fecha_delito_date <= ?');
            params.push(fecha_hasta);
        }

        if (incluir_estafas === 'false' || incluir_estafas === '0') {
            whereClauses.push("(UPPER(h.delito_cometido) NOT LIKE '%ESTAFA%' OR h.modus_operandi = 'CUENTO_DEL_TIO')");
        }

        if (col && q) {
            whereClauses.push(`${col} LIKE ?`);
            params.push(`%${q}%`);
        }

        const where = whereClauses.length ? (' WHERE ' + whereClauses.join(' AND ')) : '';

        const countQuery = `SELECT COUNT(*) as total ${base} ${where}`;
        const [countRows] = await db.query(countQuery, params);
        const countRow = Array.isArray(countRows) && countRows.length > 0 ? countRows[0] : null;
        const total = countRow && (countRow.total !== undefined && countRow.total !== null) ? countRow.total : 0;

        const selectCols = allowed.map(c => `h.${c}`).join(', ');
        const query = `SELECT ${selectCols} ${base} ${where} ORDER BY h.${orderCol} ${dir} LIMIT ? OFFSET ?`;
        const finalParams = params.concat([lim, off]);
        const [rows] = await db.query(query, finalParams);

        console.log('[/api/registros/atributos] params=', params, 'count=', total, 'rows=', Array.isArray(rows) ? rows.length : typeof rows);

        res.json({ total, rows });
    } catch (error) {
        console.error('Error en /atributos:', error);
        res.status(500).json({ error: 'Error interno del servidor' });
    }
});

// Obtener registros de una comisaría con filtros
router.get('/:id_comisaria', authMiddleware, async (req, res) => {
    try {
        const { id_comisaria } = req.params;
        const { fecha_desde, fecha_hasta, tipo, estado_resolucion } = req.query;
        const limit = parseInt(req.query.limit) || 20;
        const offset = parseInt(req.query.offset) || 0;

        let query = `
            SELECT * FROM hechos_qgis 
            WHERE id_comisaria = ? AND activo_en_dbf = 1
        `;
        const params = [id_comisaria];

        // Filtro por rango de fechas
        if (fecha_desde && fecha_hasta) {
            query += ` AND fecha_delito_date BETWEEN ? AND ?`;
            params.push(fecha_desde, fecha_hasta);
        }

        // Filtro por tipo (denuncias o procedimientos) - case insensitive
        if (tipo === 'denuncias') {
            query += ` AND (UPPER(nro_imagen_sumario) LIKE 'D-%' OR UPPER(nro_imagen_sumario) LIKE 'IMG.D%') AND (id_allanamiento IS NULL OR id_allanamiento = '')`;
        } else if (tipo === 'procedimientos') {
            query += ` AND (
                -- Procedimientos en sumario
                UPPER(nro_imagen_sumario) LIKE 'A-%' OR UPPER(nro_imagen_sumario) LIKE 'EXCEL%' OR UPPER(nro_imagen_sumario) LIKE 'MEMORANDUM%' OR UPPER(nro_imagen_sumario) LIKE 'IMG.%'
                OR 
                -- Cualquier registro que tenga allanamiento válido (incluso si sumario es D-)
                (id_allanamiento IS NOT NULL AND id_allanamiento != '' AND 
                 (UPPER(id_allanamiento) LIKE 'A-%' OR UPPER(id_allanamiento) LIKE 'EXCEL%' OR UPPER(id_allanamiento) LIKE 'MEMORANDUM%' OR UPPER(id_allanamiento) LIKE 'IMG.%'))
            )`;
        } else if (tipo === 'robo') {
            query += ` AND (UPPER(delito_cometido) LIKE '%ROBO%' AND UPPER(delito_cometido) NOT LIKE '%HURTO%' AND UPPER(delito_cometido) NOT LIKE '%TENTATIVA%')`;
        } else if (tipo === 'hurto') {
            query += ` AND (UPPER(delito_cometido) LIKE '%HURTO%' AND UPPER(delito_cometido) NOT LIKE '%TENTATIVA%')`;
        } else if (tipo === 'tentativa_robo') {
            query += ` AND UPPER(delito_cometido) LIKE '%TENTATIVA%' AND UPPER(delito_cometido) LIKE '%ROBO%'`;
        } else if (tipo === 'tentativa_hurto') {
            query += ` AND UPPER(delito_cometido) LIKE '%TENTATIVA%' AND UPPER(delito_cometido) LIKE '%HURTO%'`;
        } else if (tipo === 'estafa_cuento_tio') {
            query += ` AND UPPER(delito_cometido) LIKE '%ESTAFA%' AND UPPER(modus_operandi) LIKE '%CUENTO%'`;
        } else if (tipo === 'otros') {
            query += ` AND (delito_cometido IS NOT NULL AND delito_cometido != '' AND UPPER(delito_cometido) NOT LIKE '%HURTO%' AND UPPER(delito_cometido) NOT LIKE '%ROBO%')`;
        }

        // Filtro por estado de resolución
        if (estado_resolucion === 'si') {
            query += ` AND UPPER(TRIM(hecho_resuelto)) = 'SI'`;
        } else if (estado_resolucion === 'parcialmente') {
            query += ` AND UPPER(TRIM(hecho_resuelto)) = 'PARCIALMENTE'`;
        } else if (estado_resolucion === 'esclarecidos') {
            query += ` AND (UPPER(TRIM(hecho_resuelto)) = 'SI' OR UPPER(TRIM(hecho_resuelto)) = 'PARCIALMENTE')`;
        }

        query += ` ORDER BY fecha_delito_date DESC, hora_delito DESC`;
        query += ` LIMIT ${limit} OFFSET ${offset}`;

        const [registros] = await db.execute(query, params);
        res.json(registros);
    } catch (error) {
        console.error('Error obteniendo registros:', error);
        res.status(500).json({ error: 'Error obteniendo registros' });
    }
});

// Obtener registros con errores de carga
// Permitir también a roles JEFE y OFICIAL ver los errores de su comisaría
router.get('/:id_comisaria/errores', authMiddleware, checkRole('filtrador', 'admin', 'jefe', 'oficial', 'operador'), async (req, res) => {
    try {
        const { id_comisaria } = req.params;
        const { fecha_desde, fecha_hasta } = req.query;

        let query = `
            SELECT * FROM hechos_qgis 
            WHERE id_comisaria = ? 
            AND activo_en_dbf = 1
            AND (editado_manualmente IS NULL OR editado_manualmente = 0)
        `;
        
        const params = [id_comisaria];
        
        // Filtro por rango de fechas (pero excluir registros de 2024 del filtro)
        if (fecha_desde && fecha_hasta) {
            query += ` AND (
                fecha_delito_date BETWEEN ? AND ?
                OR nro_imagen_sumario LIKE '%/2024'
                OR nro_imagen_sumario LIKE '%-2024'
                OR id_allanamiento LIKE '%/2024'
                OR id_allanamiento LIKE '%-2024'
            )`;
            params.push(fecha_desde, fecha_hasta);
        }
        
        query += `
            AND (
                -- Sin identificador válido
                (nro_imagen_sumario IS NULL OR nro_imagen_sumario = '') 
                AND (id_allanamiento IS NULL OR id_allanamiento = '')
                OR
                -- Sumario con formato incorrecto (excepto los válidos)
                (nro_imagen_sumario IS NOT NULL AND nro_imagen_sumario != '' AND
                    UPPER(nro_imagen_sumario) NOT LIKE 'D-%' 
                    AND UPPER(nro_imagen_sumario) NOT LIKE 'A-%' 
                    AND UPPER(nro_imagen_sumario) NOT LIKE 'EXCEL%' 
                    AND UPPER(nro_imagen_sumario) NOT LIKE 'MEMORANDUM%'
                    AND UPPER(nro_imagen_sumario) NOT LIKE 'IMG.%'
                )
                OR
                -- Allanamiento con formato incorrecto
                (id_allanamiento IS NOT NULL AND id_allanamiento != '' 
                    AND id_allanamiento != nro_imagen_sumario
                    AND UPPER(id_allanamiento) NOT LIKE 'A-%' 
                    AND UPPER(id_allanamiento) NOT LIKE 'EXCEL%' 
                    AND UPPER(id_allanamiento) NOT LIKE 'MEMORANDUM%'
                    AND UPPER(id_allanamiento) NOT LIKE 'IMG.A-%'
                )
                OR
                -- Sin fecha
                fecha_delito IS NULL OR fecha_delito = ''
                OR
                -- Registros de 2024 (año anterior)
                nro_imagen_sumario LIKE '%/2024'
                OR nro_imagen_sumario LIKE '%-2024'
                OR id_allanamiento LIKE '%/2024'
                OR id_allanamiento LIKE '%-2024'
            )
            ORDER BY fecha_delito_date DESC, fecha_registro DESC
        `;

        const [erroresBasicos] = await db.execute(query, params);
        
        // Query para todos los registros con mismo filtro de fecha
        let queryTodos = `
            SELECT * FROM hechos_qgis 
            WHERE id_comisaria = ? AND activo_en_dbf = 1 
            AND (editado_manualmente IS NULL OR editado_manualmente = 0)
        `;
        const paramsTodos = [id_comisaria];
        
        if (fecha_desde && fecha_hasta) {
            // Incluir registros con fecha en rango O registros de 2024 sin importar fecha
            queryTodos += ` AND (
                fecha_delito_date BETWEEN ? AND ?
                OR nro_imagen_sumario LIKE '%/2024'
                OR nro_imagen_sumario LIKE '%-2024'
                OR id_allanamiento LIKE '%/2024'
                OR id_allanamiento LIKE '%-2024'
            )`;
            paramsTodos.push(fecha_desde, fecha_hasta);
        }
        
        queryTodos += ` ORDER BY fecha_delito_date DESC, fecha_registro DESC`;
        
        const [todosRegistros] = await db.execute(queryTodos, paramsTodos);

        // Validar delito-modus, franja horaria, elemento sustraído, arma en robo agravado, lugar-detalle y año 2024
        const erroresAdicionales = todosRegistros.filter(reg => {
            const tieneErrorDelitoModus = esDelitoModusInvalido(reg.delito_cometido, reg.modus_operandi);
            const tieneErrorFranja = esFranjaHorariaInvalida(reg.hora_delito, reg.franja_horaria);
            const tieneErrorElemento = esElementoSustraidoInvalido(
                reg.delito_cometido,
                reg.modus_operandi,
                reg.elemento_sustraido,
                reg.descripcion_elemento
            );
            const tieneErrorArma = esArmaInvalidaEnRoboAgravado(reg.delito_cometido, reg.arma_utilizada);
            const tieneErrorLugarDetalle = esLugarDetalleLugarInvalido(reg.lugar_hecho, reg.detalle_lugar);
            const tieneErrorAnio2024 = esRegistroAnioAnterior(reg.nro_imagen_sumario, reg.id_allanamiento);
            return tieneErrorDelitoModus || tieneErrorFranja || tieneErrorElemento || tieneErrorArma || tieneErrorLugarDetalle || tieneErrorAnio2024;
        });

        // Combinar errores (evitando duplicados por id)
        const erroresMap = new Map();
        [...erroresBasicos, ...erroresAdicionales].forEach(error => {
            if (!erroresMap.has(error.id)) {
                // Determinar tipo(s) de error
                const tiposError = [];
                
                // Error de identificador
                if ((!error.nro_imagen_sumario || error.nro_imagen_sumario === '') && 
                    (!error.id_allanamiento || error.id_allanamiento === '')) {
                    tiposError.push('Sin identificador');
                } else {
                    if (esSumarioFormatoInvalido(error.nro_imagen_sumario)) {
                        tiposError.push('Formato sumario inválido');
                    }
                    if (esAllanamientoFormatoInvalido(error.id_allanamiento, error.nro_imagen_sumario)) {
                        tiposError.push('Formato allanamiento inválido');
                    }
                }
                
                // Error de fecha
                if (!error.fecha_delito || error.fecha_delito === '') {
                    tiposError.push('Sin fecha');
                }
                
                // Error de año 2024 (año anterior)
                if (esRegistroAnioAnterior(error.nro_imagen_sumario, error.id_allanamiento)) {
                    tiposError.push('Registro de año anterior (2024)');
                }
                
                // Error de delito-modus
                if (esDelitoModusInvalido(error.delito_cometido, error.modus_operandi)) {
                    if (!error.delito_cometido || error.delito_cometido.trim() === '' || error.delito_cometido.toUpperCase().trim() === 'N/A') {
                        tiposError.push('Delito vacío o inválido');
                    } else if (!error.modus_operandi || error.modus_operandi.trim() === '' || error.modus_operandi.toUpperCase().trim() === 'N/A') {
                        tiposError.push('Modus operandi vacío o inválido');
                    } else {
                        tiposError.push('Delito-Modus incompatible');
                    }
                }
                
                // Error de franja horaria
                if (error.hora_delito && error.franja_horaria && 
                    esFranjaHorariaInvalida(error.hora_delito, error.franja_horaria)) {
                    tiposError.push('Franja horaria incorrecta');
                }
                
                // Error de elemento sustraído
                const faltaElemento = esElementoSustraidoFaltantePorDescripcion(
                    error.delito_cometido,
                    error.modus_operandi,
                    error.elemento_sustraido,
                    error.descripcion_elemento
                );
                if (faltaElemento) {
                    tiposError.push('Falta elemento sustraído');
                } else if (esElementoSustraidoInvalido(
                    error.delito_cometido,
                    error.modus_operandi,
                    error.elemento_sustraido,
                    error.descripcion_elemento
                )) {
                    tiposError.push('Elemento sustraído incorrecto');
                }
                
                // Error de arma en robo agravado
                if (esArmaInvalidaEnRoboAgravado(error.delito_cometido, error.arma_utilizada)) {
                    tiposError.push('Falta arma utilizada');
                }
                
                // Error de lugar-detalle
                if (esLugarDetalleLugarInvalido(error.lugar_hecho, error.detalle_lugar)) {
                    if (error.detalle_lugar === '#NO_CONSTA' || error.detalle_lugar === '#OTRO') {
                        tiposError.push(`Detalle del lugar incorrecto: "${error.detalle_lugar}" no está permitido`);
                    } else if (error.lugar_hecho === '#NO_CONSTA') {
                        tiposError.push(`Lugar del hecho incorrecto: "${error.lugar_hecho}" no está permitido`);
                    } else {
                        tiposError.push(`Clasificación del lugar incorrecta: "${error.detalle_lugar}" no corresponde a "${error.lugar_hecho}"`);
                    }
                }
                
                error.tipo_error = tiposError.join(', ');
                erroresMap.set(error.id, error);
            }
        });

        const errores = Array.from(erroresMap.values());
        res.json(errores);
    } catch (error) {
        console.error('Error obteniendo errores:', error);
        res.status(500).json({ error: 'Error obteniendo errores' });
    }
});

// Obtener errores de carga de TODAS las comisarias desde enero 2026
router.get('/errores-globales', authMiddleware, checkRole('filtrador', 'admin'), async (req, res) => {
    try {
        const { fecha_desde, fecha_hasta } = req.query;

        // Usar enero 2026 como fecha mínima por defecto
        const fechaDesdeDefault = '2026-01-01';
        const fechaDesdeParam = fecha_desde || fechaDesdeDefault;
        const fechaHastaParam = fecha_hasta || new Date().toISOString().split('T')[0];

        console.log('🔍 Buscando errores globales desde', fechaDesdeParam, 'hasta', fechaHastaParam);

        let query = `
            SELECT h.*, c.nombre AS nombre_comisaria, r.nombre_regional
            FROM hechos_qgis h
            LEFT JOIN comisarias c ON h.id_comisaria = c.id
            LEFT JOIN regionales r ON c.id_regional = r.id_regional
            WHERE h.activo_en_dbf = 1
            AND (h.editado_manualmente IS NULL OR h.editado_manualmente = 0)
            AND h.fecha_delito_date >= ?
            AND h.fecha_delito_date <= ?
        `;

        const params = [fechaDesdeParam, fechaHastaParam];

        query += `
            AND (
                -- Sin identificador válido
                (h.nro_imagen_sumario IS NULL OR h.nro_imagen_sumario = '')
                AND (h.id_allanamiento IS NULL OR h.id_allanamiento = '')
                OR
                -- Sumario con formato incorrecto (excepto los válidos)
                (h.nro_imagen_sumario IS NOT NULL AND h.nro_imagen_sumario != '' AND
                    UPPER(h.nro_imagen_sumario) NOT LIKE 'D-%'
                    AND UPPER(h.nro_imagen_sumario) NOT LIKE 'A-%'
                    AND UPPER(h.nro_imagen_sumario) NOT LIKE 'EXCEL%'
                    AND UPPER(h.nro_imagen_sumario) NOT LIKE 'MEMORANDUM%'
                    AND UPPER(h.nro_imagen_sumario) NOT LIKE 'IMG.%'
                )
                OR
                -- Allanamiento con formato incorrecto
                (h.id_allanamiento IS NOT NULL AND h.id_allanamiento != ''
                    AND h.id_allanamiento != h.nro_imagen_sumario
                    AND UPPER(h.id_allanamiento) NOT LIKE 'A-%'
                    AND UPPER(h.id_allanamiento) NOT LIKE 'EXCEL%'
                    AND UPPER(h.id_allanamiento) NOT LIKE 'MEMORANDUM%'
                    AND UPPER(h.id_allanamiento) NOT LIKE 'IMG.A-%'
                )
                OR
                -- Sin fecha
                h.fecha_delito IS NULL OR h.fecha_delito = ''
            )
            ORDER BY h.fecha_delito_date DESC, h.fecha_registro DESC
        `;

        const [erroresBasicos] = await db.execute(query, params);

        // Query para todos los registros con mismo filtro de fecha para validaciones adicionales
        let queryTodos = `
            SELECT h.*, c.nombre AS nombre_comisaria, r.nombre AS nombre_regional
            FROM hechos_qgis h
            LEFT JOIN comisarias c ON h.id_comisaria = c.id
            LEFT JOIN regionales r ON c.id_regional = r.id_regional
            WHERE h.activo_en_dbf = 1
            AND (h.editado_manualmente IS NULL OR h.editado_manualmente = 0)
            AND h.fecha_delito_date >= ?
            AND h.fecha_delito_date <= ?
            ORDER BY h.fecha_delito_date DESC, h.fecha_registro DESC
        `;
        const paramsTodos = [fechaDesdeParam, fechaHastaParam];

        const [todosRegistros] = await db.execute(queryTodos, paramsTodos);

        // Validar delito-modus, franja horaria, elemento sustraído, arma en robo agravado, lugar-detalle
        const erroresAdicionales = todosRegistros.filter(reg => {
            const tieneErrorDelitoModus = esDelitoModusInvalido(reg.delito_cometido, reg.modus_operandi);
            const tieneErrorFranja = reg.hora_delito && reg.franja_horaria &&
                esFranjaHorariaInvalida(reg.hora_delito, reg.franja_horaria);
            const tieneErrorElemento = esElementoSustraidoInvalido(
                reg.delito_cometido,
                reg.modus_operandi,
                reg.elemento_sustraido,
                reg.descripcion_elemento
            );
            const tieneErrorArma = esArmaInvalidaEnRoboAgravado(reg.delito_cometido, reg.arma_utilizada);
            const tieneErrorLugarDetalle = esLugarDetalleLugarInvalido(reg.lugar_hecho, reg.detalle_lugar);
            return tieneErrorDelitoModus || tieneErrorFranja || tieneErrorElemento || tieneErrorArma || tieneErrorLugarDetalle;
        });

        // Combinar errores (evitando duplicados por id)
        const erroresMap = new Map();
        [...erroresBasicos, ...erroresAdicionales].forEach(error => {
            if (!erroresMap.has(error.id)) {
                // Determinar tipo(s) de error
                const tiposError = [];

                // Error de identificador
                if ((!error.nro_imagen_sumario || error.nro_imagen_sumario === '') &&
                    (!error.id_allanamiento || error.id_allanamiento === '')) {
                    tiposError.push('Sin identificador');
                } else {
                    if (esSumarioFormatoInvalido(error.nro_imagen_sumario)) {
                        tiposError.push('Formato sumario inválido');
                    }
                    if (esAllanamientoFormatoInvalido(error.id_allanamiento, error.nro_imagen_sumario)) {
                        tiposError.push('Formato allanamiento inválido');
                    }
                }

                // Error de fecha
                if (!error.fecha_delito || error.fecha_delito === '') {
                    tiposError.push('Sin fecha');
                }

                // Error de delito-modus
                if (esDelitoModusInvalido(error.delito_cometido, error.modus_operandi)) {
                    if (!error.delito_cometido || error.delito_cometido.trim() === '' || error.delito_cometido.toUpperCase().trim() === 'N/A') {
                        tiposError.push('Delito vacío o inválido');
                    } else if (!error.modus_operandi || error.modus_operandi.trim() === '' || error.modus_operandi.toUpperCase().trim() === 'N/A') {
                        tiposError.push('Modus operandi vacío o inválido');
                    } else {
                        tiposError.push(`Combinación delito-modus inválida: "${error.delito_cometido}" - "${error.modus_operandi}"`);
                    }
                }

                // Error de franja horaria
                if (error.hora_delito && error.franja_horaria &&
                    esFranjaHorariaInvalida(error.hora_delito, error.franja_horaria)) {
                    tiposError.push(`Franja horaria incorrecta: "${error.franja_horaria}" no corresponde a hora "${error.hora_delito}"`);
                }

                // Error de elemento sustraído
                const faltaElemento = esElementoSustraidoFaltantePorDescripcion(
                    error.delito_cometido,
                    error.modus_operandi,
                    error.elemento_sustraido,
                    error.descripcion_elemento
                );
                if (faltaElemento) {
                    tiposError.push('Falta elemento sustraído');
                } else if (esElementoSustraidoInvalido(
                    error.delito_cometido,
                    error.modus_operandi,
                    error.elemento_sustraido,
                    error.descripcion_elemento
                )) {
                    tiposError.push(`Elemento sustraído inválido para "${error.delito_cometido}" - "${error.modus_operandi}"`);
                }

                // Error de arma en robo agravado
                if (esArmaInvalidaEnRoboAgravado(error.delito_cometido, error.arma_utilizada)) {
                    tiposError.push(`Arma inválida para robo agravado: "${error.arma_utilizada}"`);
                }

                // Error de lugar-detalle
                if (esLugarDetalleLugarInvalido(error.lugar_hecho, error.detalle_lugar)) {
                    tiposError.push(`Clasificación del lugar incorrecta: "${error.detalle_lugar}" no corresponde a "${error.lugar_hecho}"`);
                }

                error.tipo_error = tiposError.join(', ');
                error.nombre_comisaria = error.nombre_comisaria || 'Comisaría desconocida';
                error.nombre_regional = error.nombre_regional || 'Regional desconocida';
                erroresMap.set(error.id, error);
            }
        });

        const errores = Array.from(erroresMap.values());
        console.log(`📊 Encontrados ${errores.length} errores de carga desde ${fechaDesdeParam} hasta ${fechaHastaParam}`);

        res.json({
            errores,
            total: errores.length,
            fecha_desde: fechaDesde,
            fecha_hasta: fechaHasta
        });
    } catch (error) {
        console.error('Error obteniendo errores globales:', error);
        res.status(500).json({ error: 'Error obteniendo errores globales' });
    }
});

// Actualizar un registro (solo filtradores y admins)
router.put('/:id', authMiddleware, checkRole('filtrador', 'admin'), async (req, res) => {
    try {
        const { id } = req.params;
        const {
            nro_imagen_sumario,
            fecha_delito,
            hora_delito,
            franja_horaria,
            delito_cometido,
            modus_operandi,
            lugar_hecho,
            direccion_hecho,
            detalle_lugar,
            arma_utilizada,
            elemento_sustraido,
            hecho_resuelto
        } = req.body;

        await db.execute(
            `UPDATE hechos_qgis SET 
                nro_imagen_sumario = ?,
                fecha_delito = ?,
                hora_delito = ?,
                franja_horaria = ?,
                delito_cometido = ?,
                modus_operandi = ?,
                lugar_hecho = ?,
                direccion_hecho = ?,
                detalle_lugar = ?,
                arma_utilizada = ?,
                elemento_sustraido = ?,
                hecho_resuelto = ?,
                editado_manualmente = 1
            WHERE id = ?`,
            [
                nro_imagen_sumario,
                fecha_delito,
                hora_delito,
                franja_horaria,
                delito_cometido,
                modus_operandi,
                lugar_hecho,
                direccion_hecho,
                detalle_lugar,
                arma_utilizada,
                elemento_sustraido,
                hecho_resuelto,
                id
            ]
        );

        res.json({ success: true, message: 'Registro actualizado correctamente' });
    } catch (error) {
        console.error('Error actualizando registro:', error);
        res.status(500).json({ error: 'Error actualizando registro' });
    }
});

// Actualizar múltiples registros en batch (solo filtradores y admins)
router.post('/batch-update', authMiddleware, checkRole('filtrador', 'admin'), async (req, res) => {
    try {
        const { registros } = req.body;
        
        if (!registros || !Array.isArray(registros) || registros.length === 0) {
            return res.status(400).json({ error: 'Se requiere un array de registros' });
        }

        console.log(`Actualizando ${registros.length} registros...`);

        // Función para convertir fecha a formato correcto según el campo
        const convertirFechaTexto = (fecha) => {
            if (!fecha) return null;
            
            // Si ya está en formato texto correcto, devolverla
            if (typeof fecha === 'string' && /^(lunes|martes|miércoles|jueves|viernes|sábado|domingo)/.test(fecha.toLowerCase())) {
                return fecha;
            }
            
            // Si es formato ISO, convertir a texto con día
            if (typeof fecha === 'string' && (fecha.includes('T') || fecha.includes('Z'))) {
                const date = new Date(fecha);
                const dias = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
                const nombreDia = dias[date.getDay()];
                const dia = String(date.getDate()).padStart(2, '0');
                const mes = String(date.getMonth() + 1).padStart(2, '0');
                const anio = date.getFullYear();
                return `${nombreDia} ${dia}-${mes}-${anio}`;
            }
            
            return fecha;
        };

        const convertirFechaDate = (fecha) => {
            if (!fecha) return null;
            
            // Si ya está en formato YYYY-MM-DD, devolverla
            if (typeof fecha === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(fecha)) {
                return fecha;
            }
            
            // Si es formato ISO completo, extraer solo la fecha
            if (typeof fecha === 'string' && (fecha.includes('T') || fecha.includes('Z'))) {
                return fecha.split('T')[0];
            }
            
            // Si es formato texto "domingo 02-02-2025", convertir a YYYY-MM-DD
            if (typeof fecha === 'string') {
                const match = fecha.match(/(\d{1,2})-(\d{1,2})-(\d{4})/);
                if (match) {
                    const dia = match[1].padStart(2, '0');
                    const mes = match[2].padStart(2, '0');
                    const anio = match[3];
                    return `${anio}-${mes}-${dia}`;
                }
            }
            
            return fecha;
        };

        // Actualizar cada registro
        try {
            for (const registro of registros) {
                const {
                    id,
                    nro_imagen_sumario,
                    id_allanamiento,
                    fecha_delito,
                    fecha_delito_date,
                    hora_delito,
                    franja_horaria,
                    delito_cometido,
                    modus_operandi,
                    lugar_hecho,
                    direccion_hecho,
                    detalle_lugar,
                    arma_utilizada,
                    elemento_sustraido,
                    hecho_resuelto
                } = registro;

                // Convertir fechas al formato correcto
                const fechaDelitoFinal = convertirFechaTexto(fecha_delito);
                const fechaDelitoDateFinal = convertirFechaDate(fecha_delito_date);

                console.log(`Actualizando registro ID ${id}:`, {
                    nro_imagen_sumario,
                    fecha_delito: fechaDelitoFinal,
                    fecha_delito_date: fechaDelitoDateFinal
                });

                await db.execute(
                    `UPDATE hechos_qgis SET 
                        nro_imagen_sumario = ?,
                        id_allanamiento = ?,
                        fecha_delito = ?,
                        fecha_delito_date = ?,
                        hora_delito = ?,
                        franja_horaria = ?,
                        delito_cometido = ?,
                        modus_operandi = ?,
                        lugar_hecho = ?,
                        direccion_hecho = ?,
                        detalle_lugar = ?,
                        arma_utilizada = ?,
                        elemento_sustraido = ?,
                        hecho_resuelto = ?,
                        editado_manualmente = 1
                    WHERE id = ?`,
                    [
                        nro_imagen_sumario || null,
                        id_allanamiento || null,
                        fechaDelitoFinal || null,
                        fechaDelitoDateFinal || null,
                        hora_delito || null,
                        franja_horaria || null,
                        delito_cometido || null,
                        modus_operandi || null,
                        lugar_hecho || null,
                        direccion_hecho || null,
                        detalle_lugar || null,
                        arma_utilizada || null,
                        elemento_sustraido || null,
                        hecho_resuelto || null,
                        id
                    ]
                );
            }

            console.log('✅ Todos los registros actualizados correctamente');
            res.json({ 
                success: true, 
                message: `${registros.length} registro(s) actualizado(s) correctamente` 
            });
        } catch (error) {
            console.error('❌ Error en actualización individual:', error);
            throw error;
        }
    } catch (error) {
        console.error('Error en actualización batch:', error);
        res.status(500).json({ error: 'Error actualizando registros' });
    }
});

// Borrado lógico de un registro (solo filtradores y admins)
router.delete('/:id', authMiddleware, checkRole('filtrador', 'admin'), async (req, res) => {
    try {
        const { id } = req.params;

        // Marcar como inactivo y editado manualmente para que no se vuelva a sincronizar
        await db.execute(
            `UPDATE hechos_qgis SET 
                activo_en_dbf = 0,
                editado_manualmente = 1
            WHERE id = ?`,
            [id]
        );

        res.json({ success: true, message: 'Registro eliminado correctamente' });
    } catch (error) {
        console.error('Error eliminando registro:', error);
        res.status(500).json({ error: 'Error eliminando registro' });
    }
});

// Obtener estadísticas de una comisaría
router.get('/:id_comisaria/estadisticas', authMiddleware, async (req, res) => {
    try {
        const { id_comisaria } = req.params;

        const [stats] = await db.execute(
            `SELECT 
                COUNT(*) as total,
                -- Denuncias: solo D- o IMG.D- en nro_imagen_sumario SIN id_allanamiento Y no de 2024
                SUM(CASE WHEN 
                    (UPPER(nro_imagen_sumario) LIKE 'D-%' OR UPPER(nro_imagen_sumario) LIKE 'IMG.D%')
                    AND (id_allanamiento IS NULL OR id_allanamiento = '')
                    AND nro_imagen_sumario NOT LIKE '%/2024'
                    AND nro_imagen_sumario NOT LIKE '%-2024'
                    THEN 1 ELSE 0 END) as denuncias,
                -- Procedimientos: cuenta cada campo por separado (sumario + allanamiento) Y no de 2024
                -- TAMBIÉN cuenta registros con D- en sumario pero que tienen allanamiento
                (SUM(CASE WHEN 
                    (UPPER(nro_imagen_sumario) LIKE 'A-%' OR UPPER(nro_imagen_sumario) LIKE 'IMG.A%' 
                    OR UPPER(nro_imagen_sumario) LIKE 'EXCEL%' OR UPPER(nro_imagen_sumario) LIKE 'MEMORANDUM%')
                    AND nro_imagen_sumario NOT LIKE '%/2024'
                    AND nro_imagen_sumario NOT LIKE '%-2024'
                    THEN 1 ELSE 0 END) +
                SUM(CASE WHEN 
                    id_allanamiento IS NOT NULL AND id_allanamiento != ''
                    AND (UPPER(id_allanamiento) LIKE 'A-%' OR UPPER(id_allanamiento) LIKE 'IMG.A%' 
                         OR UPPER(id_allanamiento) LIKE 'EXCEL%' OR UPPER(id_allanamiento) LIKE 'MEMORANDUM%')
                    AND id_allanamiento NOT LIKE '%/2024'
                    AND id_allanamiento NOT LIKE '%-2024'
                    THEN 1 ELSE 0 END)) as procedimientos,
                -- Otros delitos: no son HURTO ni ROBO Y no son de 2024
                SUM(CASE WHEN 
                    delito_cometido IS NOT NULL AND delito_cometido != ''
                    AND UPPER(delito_cometido) NOT LIKE '%HURTO%' 
                    AND UPPER(delito_cometido) NOT LIKE '%ROBO%'
                    AND nro_imagen_sumario NOT LIKE '%/2024'
                    AND nro_imagen_sumario NOT LIKE '%-2024'
                    AND (id_allanamiento IS NULL OR (id_allanamiento NOT LIKE '%/2024' AND id_allanamiento NOT LIKE '%-2024'))
                    THEN 1 ELSE 0 END) as otros,
                SUM(CASE WHEN UPPER(TRIM(hecho_resuelto)) = 'SI' THEN 1 ELSE 0 END) as resueltos_si,
                SUM(CASE WHEN UPPER(TRIM(hecho_resuelto)) = 'PARCIALMENTE' THEN 1 ELSE 0 END) as resueltos_parcialmente,
                -- Sin identificador válido
                SUM(CASE WHEN 
                    (nro_imagen_sumario IS NULL OR nro_imagen_sumario = '') 
                    AND (id_allanamiento IS NULL OR id_allanamiento = '')
                    THEN 1 ELSE 0 END) as errores_sin_identificador,
                -- Sumario con formato incorrecto
                SUM(CASE WHEN 
                    nro_imagen_sumario IS NOT NULL AND nro_imagen_sumario != '' AND
                    UPPER(nro_imagen_sumario) NOT LIKE 'D-%' 
                    AND UPPER(nro_imagen_sumario) NOT LIKE 'A-%' 
                    AND UPPER(nro_imagen_sumario) NOT LIKE 'EXCEL%' 
                    AND UPPER(nro_imagen_sumario) NOT LIKE 'MEMORANDUM%'
                    AND UPPER(nro_imagen_sumario) NOT LIKE 'IMG.D%'
                    AND UPPER(nro_imagen_sumario) NOT LIKE 'IMG.A%'
                    THEN 1 ELSE 0 END) as errores_formato_sumario,
                -- Sin fecha
                SUM(CASE WHEN 
                    fecha_delito IS NULL OR fecha_delito = ''
                    THEN 1 ELSE 0 END) as errores_sin_fecha
            FROM hechos_qgis 
            WHERE id_comisaria = ? AND activo_en_dbf = 1
            AND (editado_manualmente IS NULL OR editado_manualmente = 0)`,
            [id_comisaria]
        );

        // Ahora obtener registros con delito-modus, franja horaria, elemento sustraído, arma, lugar-detalle, allanamiento y año 2024 inválidos
        const [registrosValidacion] = await db.execute(
            `SELECT delito_cometido, modus_operandi, hora_delito, franja_horaria, elemento_sustraido, descripcion_elemento, arma_utilizada, lugar_hecho, detalle_lugar, id_allanamiento, nro_imagen_sumario
             FROM hechos_qgis 
             WHERE id_comisaria = ? AND activo_en_dbf = 1
             AND (editado_manualmente IS NULL OR editado_manualmente = 0)`,
            [id_comisaria]
        );

        let erroresDelitoModus = 0;
        let erroresFranjaHoraria = 0;
        let erroresElementoSustraido = 0;
        let erroresArmaRoboAgravado = 0;
        let erroresLugarDetalle = 0;
        let erroresAllanamientoIncorrecto = 0;
        let erroresAnio2024 = 0;
        
        registrosValidacion.forEach(reg => {
            // Verificar delito-modus
            if (esDelitoModusInvalido(reg.delito_cometido, reg.modus_operandi)) {
                erroresDelitoModus++;
            }
            
            // Verificar franja horaria
            if (reg.hora_delito && reg.franja_horaria && 
                esFranjaHorariaInvalida(reg.hora_delito, reg.franja_horaria)) {
                erroresFranjaHoraria++;
            }
            
            // Verificar elemento sustraído (incluye faltante por descripción)
            if (
                esElementoSustraidoInvalido(
                    reg.delito_cometido,
                    reg.modus_operandi,
                    reg.elemento_sustraido,
                    reg.descripcion_elemento
                ) || esElementoSustraidoFaltantePorDescripcion(
                    reg.delito_cometido,
                    reg.modus_operandi,
                    reg.elemento_sustraido,
                    reg.descripcion_elemento
                )
            ) {
                erroresElementoSustraido++;
            }
            
            // Verificar arma en robo agravado
            if (esArmaInvalidaEnRoboAgravado(reg.delito_cometido, reg.arma_utilizada)) {
                erroresArmaRoboAgravado++;
            }
            
            // Verificar lugar-detalle
            if (esLugarDetalleLugarInvalido(reg.lugar_hecho, reg.detalle_lugar)) {
                erroresLugarDetalle++;
            }
            
            // Verificar allanamiento incorrecto
            if (reg.id_allanamiento && reg.id_allanamiento.trim() !== '' && 
                reg.id_allanamiento !== reg.nro_imagen_sumario) {
                const allanamientoUpper = reg.id_allanamiento.toUpperCase();
                if (!allanamientoUpper.startsWith('A-') && 
                    !allanamientoUpper.startsWith('EXCEL') && 
                    !allanamientoUpper.startsWith('MEMORANDUM') && 
                    !allanamientoUpper.startsWith('IMG.A')) {
                    erroresAllanamientoIncorrecto++;
                }
            }
            
            // Verificar año 2024
            const tieneAnio2024 = (reg.nro_imagen_sumario && (reg.nro_imagen_sumario.endsWith('/2024') || reg.nro_imagen_sumario.endsWith('-2024'))) ||
                                 (reg.id_allanamiento && (reg.id_allanamiento.endsWith('/2024') || reg.id_allanamiento.endsWith('-2024')));
            if (tieneAnio2024) {
                erroresAnio2024++;
            }
        });

        // Sumar TODOS los errores (un registro puede tener múltiples errores)
        const totalErrores = 
            Number(stats[0].errores_sin_identificador) +
            Number(stats[0].errores_formato_sumario) +
            Number(stats[0].errores_sin_fecha) +
            erroresDelitoModus + 
            erroresFranjaHoraria + 
            erroresElementoSustraido + 
            erroresArmaRoboAgravado + 
            erroresLugarDetalle + 
            erroresAllanamientoIncorrecto +
            erroresAnio2024;
        
        const resultado = {
            ...stats[0],
            errores: totalErrores,
            errores_sin_identificador: Number(stats[0].errores_sin_identificador),
            errores_formato_sumario: Number(stats[0].errores_formato_sumario),
            errores_sin_fecha: Number(stats[0].errores_sin_fecha),
            errores_delito_modus: erroresDelitoModus,
            errores_franja_horaria: erroresFranjaHoraria,
            errores_elemento_sustraido: erroresElementoSustraido,
            errores_arma_robo_agravado: erroresArmaRoboAgravado,
            errores_lugar_detalle: erroresLugarDetalle,
            errores_allanamiento_incorrecto: erroresAllanamientoIncorrecto,
            errores_anio_2024: erroresAnio2024
        };

        res.json(resultado);
    } catch (error) {
        console.error('Error obteniendo estadísticas:', error);
        res.status(500).json({ error: 'Error obteniendo estadísticas' });
    }
});

// Generar PDF de errores por comisaría (solo filtradores y admins)
router.get('/:id_comisaria/errores/pdf', authMiddleware, checkRole('filtrador', 'admin', 'jefe'), async (req, res) => {
    try {
        const { id_comisaria } = req.params;
        const { fecha_desde, fecha_hasta } = req.query;
        const PDFDocument = require('pdfkit');
        
        // Obtener información de la comisaría
        const [comisariaInfo] = await db.execute(
            `SELECT c.nombre, c.region, r.nombre_regional 
             FROM comisarias c 
             LEFT JOIN regionales r ON c.id_regional = r.id_regional 
             WHERE c.id = ?`,
            [id_comisaria]
        );
        
        if (comisariaInfo.length === 0) {
            return res.status(404).json({ error: 'Comisaría no encontrada' });
        }
        
        const comisaria = comisariaInfo[0];

        // --- Filtro de fecha reutilizable ---
        const buildFechaFilter = () => {
            if (!fecha_desde || !fecha_hasta) return { sql: '', params: [] };
            return {
                sql: ` AND (
                    COALESCE(fecha_delito_date, DATE(fecha_registro)) BETWEEN ? AND ?
                    OR nro_imagen_sumario LIKE '%/2024'
                    OR nro_imagen_sumario LIKE '%-2024'
                    OR id_allanamiento LIKE '%/2024'
                    OR id_allanamiento LIKE '%-2024'
                )`,
                params: [fecha_desde, fecha_hasta]
            };
        };
        const fechaFilter = buildFechaFilter();

        // Obtener errores básicos (con filtro de fecha)
        const queryBasicos = `SELECT * FROM hechos_qgis 
             WHERE id_comisaria = ? 
             AND activo_en_dbf = 1
             AND (editado_manualmente IS NULL OR editado_manualmente = 0)
             ${fechaFilter.sql}
             AND (
                (nro_imagen_sumario IS NULL OR nro_imagen_sumario = '') 
                AND (id_allanamiento IS NULL OR id_allanamiento = '')
                OR
                (nro_imagen_sumario IS NOT NULL AND nro_imagen_sumario != '' AND
                    UPPER(nro_imagen_sumario) NOT LIKE 'D-%' 
                    AND UPPER(nro_imagen_sumario) NOT LIKE 'A-%' 
                    AND UPPER(nro_imagen_sumario) NOT LIKE 'EXCEL%' 
                    AND UPPER(nro_imagen_sumario) NOT LIKE 'MEMORANDUM%'
                    AND UPPER(nro_imagen_sumario) NOT LIKE 'IMG.%'
                )
                OR
                (id_allanamiento IS NOT NULL AND id_allanamiento != '' 
                    AND id_allanamiento != nro_imagen_sumario
                    AND UPPER(id_allanamiento) NOT LIKE 'A-%' 
                    AND UPPER(id_allanamiento) NOT LIKE 'EXCEL%' 
                    AND UPPER(id_allanamiento) NOT LIKE 'MEMORANDUM%'
                    AND UPPER(id_allanamiento) NOT LIKE 'IMG.A-%'
                )
                OR
                     fecha_delito IS NULL OR fecha_delito = ''
                     OR
                     nro_imagen_sumario LIKE '%/2024'
                     OR nro_imagen_sumario LIKE '%-2024'
                     OR id_allanamiento LIKE '%/2024'
                     OR id_allanamiento LIKE '%-2024'
             )
             ORDER BY fecha_registro DESC`;
        const [erroresBasicos] = await db.execute(queryBasicos, [id_comisaria, ...fechaFilter.params]);
        
        // Obtener todos los registros para validaciones adicionales (con filtro de fecha)
        const queryTodos = `SELECT * FROM hechos_qgis 
             WHERE id_comisaria = ? AND activo_en_dbf = 1 
             AND (editado_manualmente IS NULL OR editado_manualmente = 0)
             ${fechaFilter.sql}
             ORDER BY fecha_registro DESC`;
        const [todosRegistros] = await db.execute(queryTodos, [id_comisaria, ...fechaFilter.params]);
        
        // Validar errores adicionales
        const erroresAdicionales = todosRegistros.filter(reg => {
            const tieneErrorDelitoModus = esDelitoModusInvalido(reg.delito_cometido, reg.modus_operandi);
            const tieneErrorFranja = reg.hora_delito && reg.franja_horaria && 
                esFranjaHorariaInvalida(reg.hora_delito, reg.franja_horaria);
            const tieneErrorElemento = esElementoSustraidoInvalido(
                reg.delito_cometido,
                reg.modus_operandi,
                reg.elemento_sustraido,
                reg.descripcion_elemento
            );
            const tieneErrorArma = esArmaInvalidaEnRoboAgravado(reg.delito_cometido, reg.arma_utilizada);
            const tieneErrorLugarDetalle = esLugarDetalleLugarInvalido(reg.lugar_hecho, reg.detalle_lugar);
            const tieneErrorAnio2024 = esRegistroAnioAnterior(reg.nro_imagen_sumario, reg.id_allanamiento);
            return tieneErrorDelitoModus || tieneErrorFranja || tieneErrorElemento || tieneErrorArma || tieneErrorLugarDetalle || tieneErrorAnio2024;
        });
        
        // Combinar errores
        const erroresMap = new Map();
        [...erroresBasicos, ...erroresAdicionales].forEach(error => {
            if (!erroresMap.has(error.id)) {
                // Determinar tipos de error
                const tiposError = [];
                
                if ((!error.nro_imagen_sumario || error.nro_imagen_sumario === '') && 
                    (!error.id_allanamiento || error.id_allanamiento === '')) {
                    tiposError.push('Sin identificador');
                } else {
                    if (esSumarioFormatoInvalido(error.nro_imagen_sumario)) {
                        tiposError.push('Formato sumario inválido');
                    }
                    if (esAllanamientoFormatoInvalido(error.id_allanamiento, error.nro_imagen_sumario)) {
                        tiposError.push('Formato allanamiento inválido');
                    }
                }
                
                if (!error.fecha_delito || error.fecha_delito === '') {
                    tiposError.push('Sin fecha');
                }

                if (esRegistroAnioAnterior(error.nro_imagen_sumario, error.id_allanamiento)) {
                    tiposError.push('Registro de año anterior (2024)');
                }
                
                if (esDelitoModusInvalido(error.delito_cometido, error.modus_operandi)) {
                    if (!error.delito_cometido || error.delito_cometido.trim() === '' || error.delito_cometido.toUpperCase().trim() === 'N/A') {
                        tiposError.push('Delito vacío o inválido');
                    } else if (!error.modus_operandi || error.modus_operandi.trim() === '' || error.modus_operandi.toUpperCase().trim() === 'N/A') {
                        tiposError.push('Modus operandi vacío o inválido');
                    } else {
                        tiposError.push('Delito-Modus incompatible');
                    }
                }
                
                if (error.hora_delito && error.franja_horaria && 
                    esFranjaHorariaInvalida(error.hora_delito, error.franja_horaria)) {
                    tiposError.push('Franja horaria incorrecta');
                }
                
                const faltaElemento = esElementoSustraidoFaltantePorDescripcion(
                    error.delito_cometido,
                    error.modus_operandi,
                    error.elemento_sustraido,
                    error.descripcion_elemento
                );
                if (faltaElemento) {
                    tiposError.push('Falta elemento sustraído');
                } else if (esElementoSustraidoInvalido(
                    error.delito_cometido,
                    error.modus_operandi,
                    error.elemento_sustraido,
                    error.descripcion_elemento
                )) {
                    tiposError.push('Elemento sustraído incorrecto');
                }
                
                if (esArmaInvalidaEnRoboAgravado(error.delito_cometido, error.arma_utilizada)) {
                    tiposError.push('Arma no declarada en Robo Agravado');
                }
                
                if (esLugarDetalleLugarInvalido(error.lugar_hecho, error.detalle_lugar)) {
                    if (error.detalle_lugar === '#NO_CONSTA' || error.detalle_lugar === '#OTRO') {
                        tiposError.push(`Detalle del lugar incorrecto: "${error.detalle_lugar}" no permitido`);
                    } else if (error.lugar_hecho === '#NO_CONSTA') {
                        tiposError.push(`Lugar del hecho incorrecto: "${error.lugar_hecho}" no permitido`);
                    } else {
                        tiposError.push(`Clasificación del lugar incorrecta: "${error.detalle_lugar}" no corresponde a "${error.lugar_hecho}"`);
                    }
                }
                
                error.tipo_error = tiposError.join(', ');
                erroresMap.set(error.id, error);
            }
        });
        
        const errores = Array.from(erroresMap.values());
        
        // Crear PDF
        const doc = new PDFDocument({ margin: 50, size: 'A4' });
        
        // Configurar headers para descarga
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', `attachment; filename=Errores_${comisaria.nombre.replace(/\s+/g, '_')}_${new Date().toISOString().split('T')[0]}.pdf`);
        
        doc.pipe(res);
        
        // Título
        doc.fontSize(18).font('Helvetica-Bold').text('REPORTE DE ERRORES DE CARGA', { align: 'center' });
        doc.moveDown(0.5);
        doc.fontSize(12).font('Helvetica').text(`Comisaría: ${comisaria.nombre}`, { align: 'center' });
        doc.text(`Región: ${comisaria.region || ''}`, { align: 'center' });
        if (fecha_desde && fecha_hasta) {
            const fmt = d => new Date(d + 'T00:00:00').toLocaleDateString('es-AR');
            doc.text(`Período: ${fmt(fecha_desde)} al ${fmt(fecha_hasta)}`, { align: 'center' });
        }
        doc.text(`Fecha de generación: ${new Date().toLocaleDateString('es-AR')}`, { align: 'center' });
        doc.text(`Total de errores: ${errores.length}`, { align: 'center' });
        doc.moveDown(2);
        
        if (errores.length === 0) {
            doc.fontSize(14).text('No hay errores registrados en esta comisaría.', { align: 'center' });
        } else {
            // Listar errores
            errores.forEach((error, index) => {
                // Verificar si necesitamos nueva página
                if (doc.y > 700) {
                    doc.addPage();
                }
                
                // Número de error
                doc.fontSize(10).font('Helvetica-Bold');
                doc.text(`${index + 1}.`, { continued: true });
                
                // Sumario si existe
                if (error.nro_imagen_sumario) {
                    doc.text(` ${error.nro_imagen_sumario}`, { continued: false });
                } else if (!error.id_allanamiento) {
                    doc.text(' Sin identificador', { continued: false });
                }
                
                // Allanamiento en negrita debajo (si existe y es diferente al sumario)
                if (error.id_allanamiento && error.id_allanamiento !== error.nro_imagen_sumario) {
                    doc.text(`   ${error.id_allanamiento}`, { continued: false });
                }
                
                doc.fontSize(9).font('Helvetica');
                doc.fillColor('red').text(`   Errores: ${error.tipo_error}`, { continued: false });
                doc.fillColor('black');
            
                if (error.fecha_delito) doc.text(`   Fecha: ${error.fecha_delito}`);
                if (error.hora_delito) doc.text(`   Hora: ${error.hora_delito}`);
                if (error.franja_horaria) doc.text(`   Franja: ${error.franja_horaria}`);
                if (error.delito_cometido) doc.text(`   Delito: ${error.delito_cometido}`);
                if (error.modus_operandi) doc.text(`   Modus: ${error.modus_operandi}`);
                if (error.lugar_hecho) doc.text(`   Lugar: ${error.lugar_hecho}`);
                if (error.arma_utilizada) doc.text(`   Arma: ${error.arma_utilizada}`);
                if (error.elemento_sustraido) doc.text(`   Elemento: ${error.elemento_sustraido}`);
                if (error.descripcion_elemento) doc.text(`   Descripción elemento: ${error.descripcion_elemento}`);
                
                doc.moveDown(0.5);
                doc.strokeColor('#cccccc').moveTo(50, doc.y).lineTo(550, doc.y).stroke();
                doc.moveDown(0.5);
            });
        }
        
        // Footer
        doc.fontSize(8).fillColor('gray');
        doc.text(`Generado el ${new Date().toLocaleString('es-AR')}`, 50, doc.page.height - 50, { align: 'center' });
        
        doc.end();
        
    } catch (error) {
        console.error('Error generando PDF:', error);
        res.status(500).json({ error: 'Error generando PDF de errores' });
    }
});

// Endpoint para emitir notificaciones de nuevos hechos sincronizados
// 🔧 Sin autenticación para permitir que scripts internos notifiquen
router.post('/notificar-nuevos-hechos', async (req, res) => {
    try {
        const { hechos } = req.body;
        
        if (!hechos || !Array.isArray(hechos) || hechos.length === 0) {
            return res.status(400).json({ error: 'Se requieren hechos para notificar' });
        }
        
        // Obtener instancia de Socket.IO
        const io = req.app.get('io');
        
        // Emitir evento a todos los clientes conectados
        io.emit('nuevos-hechos', { hechos });
        
        console.log(`✅ Notificación emitida para ${hechos.length} nuevos hechos`);
        
        res.json({ 
            success: true, 
            message: `Notificación enviada para ${hechos.length} hechos` 
        });
        
    } catch (error) {
        console.error('Error emitiendo notificación:', error);
        res.status(500).json({ error: 'Error interno del servidor' });
    }
});

// Endpoint para obtener notificaciones no leídas (carga inicial)
router.get('/notificaciones-pendientes', async (req, res) => {
    try {
        const conn = await db.getConnection();
        
        // Obtener todos los hechos que NO han sido marcados como leídos
        const [hechos] = await conn.execute(`
            SELECT
                h.id,
                h.id_comisaria,
                h.coord_x,
                h.coord_y,
                h.nro_imagen_sumario,
                h.id_allanamiento,
                h.delito_cometido,
                h.modus_operandi,
                h.fecha_delito,
                h.fecha_registro,
                h.hora_delito,
                h.franja_horaria,
                h.direccion_hecho,
                h.lugar_hecho,
                h.detalle_lugar,
                h.elemento_sustraido,
                h.arma_utilizada,
                h.hecho_resuelto,
                h.resuelto_por,
                h.reseña_hecho,
                h.editado_manualmente,
                h.categoria_especial,
                h.notificacion_leida,
                COALESCE(c.nombre, h.categoria_especial) as comisaria_nombre
            FROM hechos_qgis h
            LEFT JOIN comisarias c ON h.id_comisaria = c.id
            WHERE h.notificacion_leida IS NULL
            AND h.coord_x IS NOT NULL
            AND h.coord_y IS NOT NULL
            AND h.activo_en_dbf = 1
            ORDER BY h.fecha_delito_date DESC, h.hora_delito DESC
            LIMIT 50
        `);
        
        conn.release();
        
        // Convertir a GeoJSON
        const notificacionesGeoJSON = hechos.map(hecho => ({
            type: 'Feature',
            geometry: {
                type: 'Point',
                coordinates: [parseFloat(hecho.coord_x), parseFloat(hecho.coord_y)]
            },
            properties: {
                id: hecho.id,
                id_comisaria: hecho.id_comisaria,
                nro_imagen_sumario: hecho.nro_imagen_sumario,
                id_allanamiento: hecho.id_allanamiento,
                delito_cometido: (hecho.delito_cometido || 'SIN ESPECIFICAR').replace(/^\d+-/, '').trim(),
                modus_operandi: hecho.modus_operandi || 'SIN ESPECIFICAR',
                fecha_delito: hecho.fecha_delito || new Date().toISOString().split('T')[0],
                fecha_registro: hecho.fecha_registro,
                hora_delito: hecho.hora_delito,
                franja_horaria: hecho.franja_horaria,
                direccion_hecho: hecho.direccion_hecho,
                lugar_hecho: hecho.lugar_hecho,
                detalle_lugar: hecho.detalle_lugar,
                elemento_sustraido: hecho.elemento_sustraido,
                arma_utilizada: hecho.arma_utilizada,
                hecho_resuelto: hecho.hecho_resuelto,
                resuelto_por: hecho.resuelto_por,
                reseña_hecho: hecho.reseña_hecho,
                editado_manualmente: hecho.editado_manualmente,
                categoria_especial: hecho.categoria_especial,
                comisaria_nombre: hecho.comisaria_nombre,
                notificacion_leida: hecho.notificacion_leida
            }
        }));
        
        res.json({ hechos: notificacionesGeoJSON });
        
    } catch (error) {
        console.error('Error obteniendo notificaciones pendientes:', error);
        res.status(500).json({ error: 'Error interno del servidor' });
    }
});

// Endpoint para marcar notificaciones como leídas
// Se ejecuta cuando el usuario hace clic en una notificación o la marca como leída
router.post('/marcar-notificacion-leida', async (req, res) => {
    try {
        const { id_hecho, usuario } = req.body;
        
        if (!id_hecho) {
            return res.status(400).json({ error: 'Se requiere id_hecho' });
        }
        
        // Actualizar estado en la BD
        await db.execute(
            'UPDATE hechos_qgis SET notificacion_leida = NOW() WHERE id = ?',
            [id_hecho]
        );
        
        // Registrar en tabla de auditoría
        await db.execute(
            'INSERT INTO hechos_notificaciones_leidas (id_hecho, usuario, fecha_lectura) VALUES (?, ?, NOW())',
            [id_hecho, usuario || 'sistema']
        );
        
        console.log(`✅ Notificación marcada como leída - Hecho: ${id_hecho}`);
        
        res.json({ 
            success: true, 
            message: 'Notificación marcada como leída' 
        });
        
    } catch (error) {
        console.error('Error marcando notificación como leída:', error);
        res.status(500).json({ error: 'Error interno del servidor' });
    }
});

// Endpoint para marcar todas las notificaciones como leídas
router.post('/marcar-todas-notificaciones-leidas', async (req, res) => {
    try {
        const { usuario } = req.body;
        
        // Obtener ids de notificaciones no leídas
        const [rows] = await db.execute(
            'SELECT id FROM hechos_qgis WHERE notificacion_leida IS NULL'
        );
        
        if (rows.length === 0) {
            return res.json({ success: true, message: 'No hay notificaciones no leídas' });
        }
        
        const ids = rows.map(r => r.id);
        
        // Actualizar estado en la BD
        await db.execute(
            'UPDATE hechos_qgis SET notificacion_leida = NOW() WHERE notificacion_leida IS NULL'
        );
        
        // Registrar en tabla de auditoría para cada una
        const values = ids.map(id => `(${id}, '${usuario || 'sistema'}', NOW())`).join(', ');
        await db.execute(
            `INSERT INTO hechos_notificaciones_leidas (id_hecho, usuario, fecha_lectura) VALUES ${values}`
        );
        
        console.log(`✅ ${ids.length} notificaciones marcadas como leídas`);
        
        res.json({ 
            success: true, 
            message: `${ids.length} notificaciones marcadas como leídas` 
        });
        
    } catch (error) {
        console.error('Error marcando todas las notificaciones como leídas:', error);
        res.status(500).json({ error: 'Error interno del servidor' });
    }
});

// Endpoint para marcar cuando se visualiza en el mapa (hace clic en la notificación)
router.post('/registrar-hecho-visto-mapa', async (req, res) => {
    try {
        const { id_hecho } = req.body;
        
        if (!id_hecho) {
            return res.status(400).json({ error: 'Se requiere id_hecho' });
        }
        
        // Registrar en tabla de auditoría con fecha de visualización en mapa
        await db.execute(
            'INSERT INTO hechos_notificaciones_leidas (id_hecho, usuario, fecha_lectura, fecha_visto_mapa) VALUES (?, ?, NOW(), NOW())',
            [id_hecho, 'visualizacion_mapa']
        );
        
        console.log(`📍 Hecho visualizado en mapa - ID: ${id_hecho}`);
        
        res.json({ 
            success: true, 
            message: 'Visualización registrada' 
        });
        
    } catch (error) {
        console.error('Error registrando visualización en mapa:', error);
        res.status(500).json({ error: 'Error interno del servidor' });
    }
});

// Endpoint para buscar nuevos hechos (polling automático cada 30s desde frontend)
router.post('/buscar-nuevos-hechos', async (req, res) => {
    try {
        const conn = await db.getConnection();
        
        // Obtener hechos sin leer (nuevos hechos)
        const [hechos] = await conn.execute(`
            SELECT
                h.id,
                h.id_comisaria,
                h.coord_x,
                h.coord_y,
                h.nro_imagen_sumario,
                h.id_allanamiento,
                h.delito_cometido,
                h.modus_operandi,
                h.fecha_delito,
                h.fecha_registro,
                h.hora_delito,
                h.franja_horaria,
                h.direccion_hecho,
                h.lugar_hecho,
                h.detalle_lugar,
                h.elemento_sustraido,
                h.arma_utilizada,
                h.hecho_resuelto,
                h.resuelto_por,
                h.reseña_hecho,
                h.editado_manualmente,
                h.categoria_especial,
                h.notificacion_leida,
                h.situacion_causante,
                COALESCE(c.nombre, h.categoria_especial) as comisaria_nombre
            FROM hechos_qgis h
            LEFT JOIN comisarias c ON h.id_comisaria = c.id
            WHERE h.notificacion_leida IS NULL
            AND h.coord_x IS NOT NULL
            AND h.coord_y IS NOT NULL
            AND h.activo_en_dbf = 1
            ORDER BY h.fecha_delito_date DESC, h.hora_delito DESC
            LIMIT 50
        `);
        
        conn.release();
        
        // Convertir a GeoJSON
        const notificacionesGeoJSON = hechos.map(hecho => ({
            type: 'Feature',
            geometry: {
                type: 'Point',
                coordinates: [parseFloat(hecho.coord_x), parseFloat(hecho.coord_y)]
            },
            properties: {
                id: hecho.id,
                id_comisaria: hecho.id_comisaria,
                nro_imagen_sumario: hecho.nro_imagen_sumario,
                id_allanamiento: hecho.id_allanamiento,
                delito_cometido: (hecho.delito_cometido || 'SIN ESPECIFICAR').replace(/^\d+-/, '').trim(),
                modus_operandi: hecho.modus_operandi || 'SIN ESPECIFICAR',
                fecha_delito: hecho.fecha_delito || new Date().toISOString().split('T')[0],
                fecha_registro: hecho.fecha_registro,
                hora_delito: hecho.hora_delito,
                franja_horaria: hecho.franja_horaria,
                direccion_hecho: hecho.direccion_hecho,
                lugar_hecho: hecho.lugar_hecho,
                detalle_lugar: hecho.detalle_lugar,
                elemento_sustraido: hecho.elemento_sustraido,
                arma_utilizada: hecho.arma_utilizada,
                hecho_resuelto: hecho.hecho_resuelto,
                resuelto_por: hecho.resuelto_por,
                reseña_hecho: hecho.reseña_hecho,
                editado_manualmente: hecho.editado_manualmente,
                categoria_especial: hecho.categoria_especial,
                situacion_causante: hecho.situacion_causante,
                comisaria_nombre: hecho.comisaria_nombre,
                notificacion_leida: hecho.notificacion_leida
            }
        }));
        
        // Emitir evento a todos los clientes conectados si hay nuevos hechos
        const io = req.app.get('io');
        if (io && notificacionesGeoJSON.length > 0) {
            console.log(`📡 Emitiendo ${notificacionesGeoJSON.length} nuevos hechos por Socket.IO`);
            io.emit('nuevos-hechos', { hechos: notificacionesGeoJSON });
        }
        
        console.log(`✅ Búsqueda de nuevos hechos completada: ${notificacionesGeoJSON.length} encontrados`);
        
        res.json({ 
            hechos: notificacionesGeoJSON,
            count: notificacionesGeoJSON.length
        });
        
    } catch (error) {
        console.error('Error buscando nuevos hechos:', error);
        res.status(500).json({ error: 'Error interno del servidor' });
    }
});

// Endpoint para ejecutar notificaciones.js manualmente
router.post('/ejecutar-notificaciones', async (req, res) => {
    try {
        const { spawn } = require('child_process');
        const path = require('path');
        
        console.log('🔄 Ejecutando notificaciones.js...');
        
        // Ejecutar el script en el directorio backend
        const child = spawn('node', ['notificaciones.js'], {
            cwd: path.join(__dirname, '..'),
            stdio: 'pipe'
        });
        
        let output = '';
        let errorOutput = '';
        
        child.stdout.on('data', (data) => {
            output += data.toString();
            console.log('STDOUT:', data.toString());
        });
        
        child.stderr.on('data', (data) => {
            errorOutput += data.toString();
            console.error('STDERR:', data.toString());
        });
        
        child.on('close', (code) => {
            console.log(`✅ Script terminado con código: ${code}`);
            
            if (code === 0) {
                res.json({ 
                    success: true, 
                    message: 'Notificaciones ejecutadas correctamente',
                    output: output.trim()
                });
            } else {
                res.status(500).json({ 
                    success: false, 
                    message: 'Error ejecutando notificaciones',
                    error: errorOutput.trim(),
                    output: output.trim()
                });
            }
        });
        
        child.on('error', (error) => {
            console.error('❌ Error ejecutando script:', error);
            res.status(500).json({ 
                success: false, 
                message: 'Error ejecutando script',
                error: error.message
            });
        });
        
    } catch (error) {
        console.error('Error en endpoint ejecutar-notificaciones:', error);
        res.status(500).json({ error: 'Error interno del servidor' });
    }
});

// Endpoint para ejecutar detectar_errores.js manualmente
router.post('/ejecutar-detectar-errores', async (req, res) => {
    try {
        const { spawn } = require('child_process');
        const path = require('path');

        console.log('🔍 Ejecutando detectar_errores.js...');

        // Ejecutar el script en el directorio backend
        const child = spawn('node', ['detectar_errores.js'], {
            cwd: path.join(__dirname, '..'),
            stdio: 'pipe'
        });

        let output = '';
        let errorOutput = '';

        child.stdout.on('data', (data) => {
            output += data.toString();
            console.log('STDOUT:', data.toString());
        });

        child.stderr.on('data', (data) => {
            errorOutput += data.toString();
            console.error('STDERR:', data.toString());
        });

        child.on('close', (code) => {
            console.log(`✅ Script de errores terminado con código: ${code}`);

            if (code === 0) {
                // Intentar parsear el resultado JSON del script
                try {
                    // Buscar el JSON en el output (última línea que sea JSON válido)
                    const lines = output.trim().split('\n').filter(line => line.trim());
                    let result = null;
                    
                    // Buscar desde la última línea hacia atrás hasta encontrar JSON válido
                    for (let i = lines.length - 1; i >= 0; i--) {
                        try {
                            result = JSON.parse(lines[i]);
                            console.log('✅ JSON encontrado en línea', i + 1);
                            break;
                        } catch (e) {
                            // No es JSON válido, continuar
                        }
                    }
                    
                    if (!result) {
                        throw new Error('No se encontró JSON válido en la salida del script');
                    }

                    // Si hay errores encontrados, emitir notificación por socket
                    if (result.errores && result.errores.length > 0) {
                        const io = req.app.get('io');
                        if (io) {
                            console.log('🔔 Emitiendo notificaciones de errores encontrados');
                            console.log('🔔 Cantidad de errores a emitir:', result.errores.length);
                            console.log('🔔 Primer error de ejemplo:', result.errores[0]);
                            io.emit('nuevos-errores', { 
                                errores: result.errores, 
                                timestamp: new Date() 
                            });
                            console.log('🔔 Evento "nuevos-errores" emitido exitosamente');
                        } else {
                            console.error('❌ No se pudo obtener instancia de Socket.IO');
                        }
                    } else {
                        console.log('ℹ️ No hay errores para emitir');
                    }

                    res.json({ 
                        success: true, 
                        message: 'Detección de errores ejecutada correctamente',
                        errores_encontrados: result.errores_encontrados || 0,
                        output: output.trim()
                    });
                } catch (parseError) {
                    console.error('Error parseando resultado del script:', parseError);
                    console.error('Output completo:', output);
                    res.json({ 
                        success: true, 
                        message: 'Detección de errores ejecutada correctamente',
                        output: output.trim()
                    });
                }
            } else {
                res.status(500).json({ 
                    success: false, 
                    message: 'Error ejecutando detección de errores',
                    error: errorOutput.trim(),
                    output: output.trim()
                });
            }
        });
        
        child.on('error', (error) => {
            console.error('❌ Error ejecutando script:', error);
            res.status(500).json({ 
                success: false, 
                message: 'Error ejecutando script',
                error: error.message
            });
        });
        
    } catch (error) {
        console.error('Error en endpoint ejecutar-detectar-errores:', error);
        res.status(500).json({ error: 'Error interno del servidor' });
    }
});

// POST /api/registros - Crear nuevo registro de hecho
router.post('/', async (req, res) => {
    console.log('POST /api/registros called');
    try {
        const data = req.body;

        // Validaciones básicas
        if (!data.coord_x || !data.coord_y) {
            return res.status(400).json({ error: 'Coordenadas requeridas' });
        }

        if (!data.delito_cometido || !data.modus_operandi) {
            return res.status(400).json({ error: 'Delito y modus operandi requeridos' });
        }

        if (!data.direccion_hecho) {
            return res.status(400).json({ error: 'Dirección del hecho requerida' });
        }

       const procesarArray = (arr) => {
    if (!arr) return null;               // null o undefined -> null
    if (Array.isArray(arr) && arr.length > 0) return arr.join(';'); // array -> string
    if (Array.isArray(arr) && arr.length === 0) return null;       // array vacío -> null
    if (typeof arr === 'string') return arr;  // string -> string
    return null;                         // cualquier otro tipo -> null
};

       // Buscar id_comisaria de manera flexible
let id_comisaria = null;

if (data.dependencia_interviniente) {
    const depOriginal = data.dependencia_interviniente.trim();
    
    // Función para normalizar nombres de dependencias
    const normalizarDependencia = (dep) => {
        return dep
            .toUpperCase()
            .replace(/^COMISARIA\s+/i, '')   // Quitar "Comisaria"
            .replace(/^CRIA\.?\s+/i, '')    // Quitar "Cria."
            .replace(/^DEP\.?\s+/i, '')     // Quitar "Dep."
            .replace(/^DEPENDENCIA\s+/i, '')// Quitar "Dependencia"
            .trim();
    };

    const depNormalizada = normalizarDependencia(depOriginal);

    // 1️⃣ Intento: Buscar exacto por nombre (sin región)
    let [comisariaResult] = await db.execute(
        `SELECT id, nombre FROM comisarias
         WHERE UPPER(nombre) = ? LIMIT 1`,
        [depNormalizada]
    );

    // 2️⃣ Intento: Búsqueda flexible con LIKE
    if (comisariaResult.length === 0) {
        [comisariaResult] = await db.execute(
            `SELECT id, nombre FROM comisarias
             WHERE UPPER(nombre) LIKE CONCAT('%', ?, '%') LIMIT 1`,
            [depNormalizada]
        );
    }

    // 3️⃣ Intento: Solo por nombre original si falla todo
    if (comisariaResult.length === 0) {
        [comisariaResult] = await db.execute(
            `SELECT id, nombre FROM comisarias
             WHERE UPPER(nombre) LIKE CONCAT('%', ?, '%') LIMIT 1`,
            [depOriginal.toUpperCase()]
        );
    }

    if (comisariaResult.length > 0) {
        id_comisaria = comisariaResult[0].id;
        console.log(`✅ ID de comisaria encontrada: ${id_comisaria} (${comisariaResult[0].nombre})`);
    } else {
        console.log(`⚠️ No se encontró id_comisaria para: "${depOriginal}"`);
    }
}


        // Procesar causantes como array de objetos
        let causantes = [];
        if (data.causantes && Array.isArray(data.causantes)) {
            causantes = data.causantes.filter(c => c.nombre_causante || c.alias_causante); // Filtrar vacíos
        }

        // SQL para hecho (sin campos de causante)
        const sqlHecho = `
            INSERT INTO hechos_qgis (
                id_comisaria, categoria_especial, nro_imagen_sumario, id_allanamiento,
                jurisdiccion_allanamiento, dependencia_allanamiento,
                jurisdiccion, dependencia,
                fecha_delito, fecha_delito_date, mes_delito, dia_delito, hora_delito,
                franja_horaria, es_zona_urbana,
                direccion_hecho, lugar_hecho, detalle_lugar,
                delito_cometido, modus_operandi,
                vehiculos_utilizados, descripcion_vehiculos,
                arma_utilizada, detalle_arma,
                elemento_sustraido, descripcion_elemento,
                reseña_hecho, coord_x, coord_y,
                sexo_victima, edad_victima, nombre_victima, dni_victima, domicilio_victima,
                nombre_denunciante, dni_denunciante, edad_denunciante,
                vinculo_denunciante_victima, sexo_denunciante, domicilio_denunciante,
                mencionado,
                alias_causante, sexo_causante, edad_causante, dni_causante, domicilio_causante, descripcion_causante, nombre_causante,
                hecho_resuelto,
                fecha_allanamiento, hora_allanamiento, mes_allanamiento,
                direccion_allanamiento, detalle_lugar_allanamiento, descripcion_allanamiento,
                dependencia_a_cargo, detalle_elementos_secu, elemento_secuestrado,
                detalle_elemento_secuestrado_1, detalle_elemento_secuestrado_2, detalle_elemento_secuestrado_3,
                situacion_causante, breve_descripcion_allanamiento,
                activo_en_dbf, editado_manualmente,
                fecha_registro, fecha_modificacion,
                resuelto_por, notificacion_leida, fecha_actu,
                cargado_por_id, cargado_por_nombre, es_colaborador
            ) VALUES (
                ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?,
                ?, ?, ?
            )
        `;

        const valuesHecho = [
            id_comisaria,
            null,
            data.nro_imagen_sumario || null,
            data.id_allanamiento || null,
            data.jurisdiccion_allanamiento || null,
            data.dependencia_allanamiento || null,
            data.jurisdiccion_hecho || null,
            data.dependencia_interviniente || null,
            data.fecha_delito || null,
            data.fecha_delito || null,
            data.mes_delito || null,
            data.dia_delito || null,
            data.hora_delito || null,
            data.franja_horaria || null,
            data.es_zona_urbana || null,
            data.direccion_hecho || null,
            data.lugar_hecho || null,
            data.detalle_lugar_hecho || null,
            data.delito_cometido || null,
            data.modus_operandi || null,
            procesarArray(data.vehiculos_utilizados),
            data.descripcion_vehiculos || null,
            procesarArray(data.arma_utilizada),
            data.detalle_arma || null,
            procesarArray(data.elemento_sustraido),
            data.detalle_elemento_sustraido || null,
            data.reseña_hecho || null,
            data.coord_x,
            data.coord_y,
            data.sexo_victima || null,
            data.edad_victima || null,
            data.nombre_victima || null,
            data.dni_victima || null,
            data.direccion_victima || null,
            data.nombre_denunciante || null,
            data.dni_denunciante || null,
            data.edad_denunciante || null,
            data.vinculo_denunciante_victima || null,
            data.sexo_denunciante || null,
            data.direccion_denunciante || null,
            null, // mencionado (ahora en causantes)
            null, // alias_causante
            null, // sexo_causante
            null, // edad_causante
            null, // dni_causante
            null, // domicilio_causante
            null, // descripcion_causante
            null, // nombre_causante
            data.hecho_resuelto || 'NO',
            data.fecha_allanamiento || null,
            data.hora_allanamiento || null,
            data.mes_allanamiento || null,
            data.direccion_allanamiento || null,
            data.detalle_lugar_allanamiento || null,
            data.descripcion_allanamiento || null,
            data.dependencia_a_cargo || null,
            data.detalle_elementos_secu || null,
            procesarArray(data.elemento_secuestrado),
            data.detalle_elemento_secuestrado_1 || null,
            data.detalle_elemento_secuestrado_2 || null,
            data.detalle_elemento_secuestrado_3 || null,
            data.situacion_procesal_causante || null,
            data.breve_descripcion_allanamiento || null,
            1,
            0,
            new Date(),
            new Date(),
            procesarArray(data.resuelto_por),
            null,
            null,
            // Cargador del hecho
            data.cargado_por_id   || null,
            data.cargado_por_nombre || null,
            data.es_colaborador ? 1 : 0
        ];

        // Insertar hecho
        const [result] = await db.execute(sqlHecho, valuesHecho);
        const idHecho = result.insertId;

        // Auto-mérito cuando es colaborador
        if (data.es_colaborador && data.id_operador_colaborador) {
            try {
                const ahora = new Date();
                const fecha = ahora.toISOString().split('T')[0];
                const hora  = ahora.toTimeString().substring(0, 5);
                await db.execute(
                    `INSERT INTO meritos (id_operador, tipo, descripcion, fecha, hora, tokens, cargado_por)
                     VALUES (?, 'CARGA_COLABORACION', ?, ?, ?, 1, ?)`,
                    [
                        data.id_operador_colaborador,
                        `Carga colaborativa en comisaría (hecho #${idHecho})`,
                        fecha,
                        hora,
                        data.cargado_por_id || null
                    ]
                );
                console.log(`✅ Mérito CARGA_COLABORACION auto-generado para operador ${data.id_operador_colaborador}`);
            } catch (meritErr) {
                // No detener el flujo si falla el mérito
                console.error('⚠️ Error auto-generando mérito colaboración:', meritErr.message);
            }
        }

        // Insertar causantes
        console.log('ID HECHO:', idHecho);
        console.log('CAUSANTES A INSERTAR:', causantes);
        if (causantes.length > 0) {
            const sqlCausante = `
                INSERT INTO causantes (id_hecho, mencionado, alias_causante, sexo_causante, edad_causante, dni_causante, domicilio_causante, descripcion_causante, nombre_causante)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            `;
            for (const causante of causantes) {
                await db.execute(sqlCausante, [
                    idHecho,
                    causante.mencionado || null,
                    causante.alias_causante || null,
                    causante.sexo_causante || null,
                    causante.edad_causante || null,
                    causante.dni_causante || null,
                    causante.domicilio_causante || null,
                    causante.descripcion_causante || null,
                    causante.nombre_causante || null
                ]);
            }
        }

        res.status(201).json({
            success: true,
            id: idHecho,
            message: 'Hecho registrado exitosamente'
        });

    } catch (error) {
        console.error('🔥 ERROR REAL:', error);
        return res.status(500).json({
            message: error.message,
            stack: error.stack
        });
    }
});

router.get('/buscar/:term', authMiddleware, async (req, res) => {
    try {
        const { term } = req.params;
        const decodedTerm = decodeURIComponent(term || '');
        const searchTerm = `%${decodedTerm}%`;

        // Columnas a incluir en la búsqueda (cubre la mayoría de campos de hechos_qgis)
        const SEARCH_COLS = [
            'nro_imagen_sumario','id_allanamiento','delito_cometido','modus_operandi','lugar_hecho','direccion_hecho',
            'detalle_lugar','descripcion_elemento','elemento_sustraido','mencionado','nombre_victima','dni_victima','domicilio_victima',
            'nombre_denunciante','dni_denunciante','edad_denunciante','vinculo_denunciante_victima','alias_causante','nombre_causante','descripcion_causante',
            'reseña_hecho','descripcion_vehiculos','vehiculos_utilizados','arma_utilizada','detalle_arma','resuelto_por',
            'dependencia_a_cargo','breve_descripcion_allanamiento','detalle_elementos_secu','elemento_secuestrado','detalle_elemento_secuestrado_1',
            'detalle_elemento_secuestrado_2','detalle_elemento_secuestrado_3','franja_horaria','fecha_delito','fecha_delito_date','fecha_registro',
            'resuelto_por','situacion_causante','categoria_especial','jurisdiccion','dependencia','mencionado'
        ];

        const whereParts = SEARCH_COLS.map(c => `COALESCE(h.${c}, '') LIKE ?`);
        const whereClause = whereParts.join(' OR ');

        const query = `
            SELECT h.id AS id_hecho, h.nro_imagen_sumario AS sumario, h.id_allanamiento, h.delito_cometido AS delito,
                   h.modus_operandi, h.fecha_delito, h.hora_delito, h.lugar_hecho AS lugar_delito,
                   h.descripcion_elemento, h.elemento_sustraido, h.mencionado, c.nombre AS comisaria, r.nombre_regional AS regional
            FROM hechos_qgis h
            LEFT JOIN comisarias c ON h.id_comisaria = c.id
            LEFT JOIN regionales r ON c.id_regional = r.id_regional
            WHERE (` + whereClause + `)
            ORDER BY h.fecha_delito DESC
            LIMIT 200
        `;

        const params = SEARCH_COLS.map(() => searchTerm);
        const [results] = await db.execute(query, params);

        res.json(results);
    } catch (error) {
        console.error('Error buscando registros:', error);
        res.status(500).json({ error: 'Error interno del servidor' });
    }
});

// atributos route moved to the top of the file to avoid matching the param route

router.get('/detalle/:id_hecho', authMiddleware, async (req, res) => {
    try {
        const { id_hecho } = req.params;
        const query = `SELECT * FROM hechos_qgis WHERE id = ?`;
        const [results] = await db.execute(query, [id_hecho]);
        if (results.length === 0) {
            return res.status(404).json({ error: 'Registro no encontrado' });
        }
        res.json(results[0]);
    } catch (error) {
        console.error('Error obteniendo detalle del registro:', error);
        res.status(500).json({ error: 'Error interno del servidor' });
    }
});

// Endpoint para obtener causantes de un hecho
router.get('/:id_hecho/causantes', authMiddleware, async (req, res) => {
    try {
        const { id_hecho } = req.params;
        const query = `SELECT * FROM causantes WHERE id_hecho = ? ORDER BY id`;
        const [results] = await db.execute(query, [id_hecho]);
        res.json(results);
    } catch (error) {
        console.error('Error obteniendo causantes:', error);
        res.status(500).json({ error: 'Error interno del servidor' });
    }
});

// Subir PDF temporal (antes de registrar el hecho)
const path = require('path');
const fs   = require('fs');

router.post('/upload-pdf-temp', authMiddleware, async (req, res) => {
    try {
        if (!req.files || !req.files.pdf) {
            return res.status(400).json({ error: 'No se recibió ningún archivo PDF' });
        }
        const archivo = req.files.pdf;
        if (archivo.mimetype !== 'application/pdf') {
            return res.status(400).json({ error: 'El archivo debe ser un PDF' });
        }
        const nombreArchivo = `denuncia_${Date.now()}_${archivo.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
        const dirUploads = path.join(__dirname, '..', 'public', 'uploads', 'denuncias');
        if (!fs.existsSync(dirUploads)) fs.mkdirSync(dirUploads, { recursive: true });
        await archivo.mv(path.join(dirUploads, nombreArchivo));
        res.json({ success: true, nombre_archivo: nombreArchivo });
    } catch (error) {
        console.error('Error subiendo PDF temporal:', error);
        res.status(500).json({ error: 'Error al subir el PDF' });
    }
});

// Guardar ruta local del PDF de denuncia

router.post('/:id/pdf-ruta', authMiddleware, async (req, res) => {
    try {
        const { id } = req.params;
        const { ruta } = req.body;
        if (!ruta) return res.status(400).json({ error: 'Ruta requerida' });
        await db.execute('UPDATE hechos_qgis SET pdf_denuncia = ? WHERE id = ?', [ruta, id]);
        res.json({ success: true });
    } catch (error) {
        console.error('Error guardando ruta PDF:', error);
        res.status(500).json({ error: 'Error al guardar la ruta del PDF' });
    }
});

// ========== BÚSQUEDA INTELIGENTE (IA LOCAL + LÓGICA) ==========
const OLLAMA_URL_BUSQUEDA = process.env.OLLAMA_URL || 'http://localhost:11434';
const MODELO_OLLAMA_BUSQUEDA = process.env.OLLAMA_MODEL || 'qwen2.5:3b';

const STOPWORDS_BUSQUEDA = new Set([
    'de', 'del', 'la', 'las', 'el', 'los', 'y', 'o', 'en', 'con', 'sin', 'por', 'para', 'un', 'una',
    'unos', 'unas', 'que', 'donde', 'como', 'al', 'a', 'se', 'su', 'sus', 'es', 'son', 'fue', 'fueron',
    'habia', 'habian', 'hecho', 'hechos', 'caso', 'casos'
]);

const CORRECCIONES_TERMINOS_BUSQUEDA = {
    aifone: 'iphone',
    aiphone: 'iphone',
    ifon: 'iphone',
    iphon: 'iphone',
    aipon: 'iphone',
    iPhone: 'iphone',
    sansung: 'samsung',
    samsumg: 'samsung',
    samgung: 'samsung',
    celus: 'celular',
    celu: 'celular',
    celulares: 'celular',
    telefonos: 'celular',
    telefono: 'celular',
    smartphone: 'celular',
    smartphones: 'celular',
    motovehiculos: 'motovehiculo',
    motos: 'moto',
    autos: 'automotor',
    auto: 'automotor',
    automoviles: 'automotor',
    dolar: 'dolar',
    dolares: 'dolar'
};

const MODUS_POR_TERMINOS = [
    { modus: 'PUNGA', terminos: ['punga'] },
    { modus: 'MECHERA', terminos: ['mechera', 'mecheras'] },
    { modus: 'ESCRUCHE', terminos: ['escruche'] },
    { modus: 'ESCALAMIENTO', terminos: ['escalamiento', 'trepando', 'saltando tapia'] },
    { modus: 'ARREBATO', terminos: ['arrebato', 'arrebatos'] },
    { modus: 'ASALTANTE', terminos: ['asaltante', 'asalto'] },
    { modus: 'ENTRADERA', terminos: ['entradera'] },
    { modus: 'BOQUETERO', terminos: ['boquetero', 'boquete'] },
    { modus: 'ROMPE_VIDRIO', terminos: ['rompe vidrio', 'rompevidrio'] },
    { modus: 'CLAVERO_AUTOS', terminos: ['clavero', 'llave maestra'] }
];

const MARCAS_VEHICULO = new Set([
    'honda', 'yamaha', 'suzuki', 'bajaj', 'gilera', 'motomel', 'zanella', 'corven', 'keller', 'ktm',
    'kawasaki', 'ducati', 'fiat', 'ford', 'chevrolet', 'toyota', 'volkswagen', 'peugeot', 'renault',
    'citroen', 'nissan', 'jeep', 'vw'
]);

const MODELOS_VEHICULO = new Set([
    'wave', 'cg', 'titan', 'biz', 'xr', 'ybr', 'fz', '110', '125', '150', '200', 'palio', 'gol',
    'hilux', 'corsa', 'clio', 'sandero', 'onix', 'amarok', 'ranger', 'focus', 'ka', 'fiesta', 'suran'
]);

const PALABRAS_ELEMENTOS = new Set([
    'celular', 'iphone', 'samsung', 'motorola', 'xiaomi', 'huawei', 'dinero', 'billetera', 'cartera',
    'mochila', 'notebook', 'computadora', 'televisor', 'tablet', 'bicicleta', 'motovehiculo', 'moto',
    'automotor', 'llaves', 'reloj', 'joyas', 'documentacion', 'dni', 'tarjetas'
]);

const PALABRAS_DESCRIPCION_CAUSANTE = new Set([
    'remera', 'campera', 'gorra', 'capucha', 'barba', 'bigote', 'tatuaje', 'cicatriz', 'contextura',
    'alto', 'bajo', 'delgado', 'robusto', 'flaco', 'gordo', 'moreno', 'rubio', 'pelado', 'cabello',
    'pelo', 'zapatillas', 'pantalon', 'jean', 'vestimenta', 'tez', 'altura'
]);

const COLORES_COMUNES = new Set([
    'rojo', 'roja', 'negro', 'negra', 'blanco', 'blanca', 'azul', 'verde', 'gris', 'marron', 'bordo'
]);

const VARIANTES_TERMINOS_BUSQUEDA = {
    iphone: ['iphone', 'aifone', 'aiphone', 'ifon', 'iphon', 'aipon'],
    samsung: ['samsung', 'sansung', 'samsumg', 'samgung'],
    celular: ['celular', 'celu', 'celus', 'telefono', 'telefonos', 'smartphone', 'smartphones'],
    motovehiculo: ['motovehiculo', 'motovehiculos', 'moto', 'motos'],
    automotor: ['automotor', 'automoviles', 'auto', 'autos']
};

const TIEMPO_CACHE_CATALOGO_BUSQUEDA_MS = 5 * 60 * 1000;
let cacheCatalogoBusqueda = {
    expiraEn: 0,
    delitos: [],
    modalidades: []
};

function normalizarTextoBusqueda(valor) {
    if (valor === null || valor === undefined) return '';
    return String(valor)
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9\s]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

function tokenizarConsultaBusqueda(valor) {
    const normalizado = normalizarTextoBusqueda(valor);
    if (!normalizado) return [];

    const tokens = normalizado
        .split(' ')
        .map(token => CORRECCIONES_TERMINOS_BUSQUEDA[token] || token)
        .filter(token => token && token.length > 1);

    return Array.from(new Set(tokens));
}

function normalizarFiltroTexto(valor) {
    const normalizado = normalizarTextoBusqueda(valor);
    return normalizado || null;
}

function obtenerPalabrasFiltro(valor, limite = 8, filtrarStopwords = true) {
    const items = Array.isArray(valor) ? valor : [valor];
    const tokens = [];

    items.forEach(item => {
        tokenizarConsultaBusqueda(item).forEach(token => tokens.push(token));
    });

    const unicos = Array.from(new Set(tokens)).filter(token => {
        if (token.length <= 1) return false;
        if (!filtrarStopwords) return true;
        return !STOPWORDS_BUSQUEDA.has(token);
    });

    return unicos.slice(0, limite);
}

function tieneValorFiltro(valor) {
    if (Array.isArray(valor)) return valor.length > 0;
    if (valor === null || valor === undefined) return false;
    return String(valor).trim().length > 0;
}

function expandirTokenConVariantes(token) {
    const base = normalizarTextoBusqueda(token);
    if (!base) return [];

    const variantes = new Set([base]);

    Object.values(VARIANTES_TERMINOS_BUSQUEDA).forEach(grupo => {
        const normalizadas = grupo.map(item => normalizarTextoBusqueda(item)).filter(Boolean);
        if (normalizadas.includes(base)) {
            normalizadas.forEach(item => variantes.add(item));
        }
    });

    return Array.from(variantes);
}

function aplicarBusquedaPalabrasEnColumnas(estado, palabras, columnas) {
    if (!palabras || palabras.length === 0) return;

    palabras.forEach(palabra => {
        const variantes = expandirTokenConVariantes(palabra);
        if (variantes.length === 0) return;

        const condicionesColumnas = columnas.map(col => {
            const condicionesVariantes = variantes.map(() => `UPPER(COALESCE(${col}, '')) LIKE ?`).join(' OR ');
            return `(${condicionesVariantes})`;
        }).join(' OR ');

        estado.query += ` AND (${condicionesColumnas})`;
        columnas.forEach(() => {
            variantes.forEach(variacion => {
                estado.params.push(`%${variacion.toUpperCase()}%`);
            });
        });
    });
}

function normalizarFiltrosInterpretados(filtros = {}) {
    const normalizarCodigo = valor => {
        const txt = normalizarFiltroTexto(valor);
        return txt ? txt.replace(/\s+/g, '_').toUpperCase() : null;
    };

    const delitosMultiples = Array.isArray(filtros.delitos_multiples)
        ? Array.from(new Set(filtros.delitos_multiples.map(normalizarCodigo).filter(Boolean)))
        : [];

    const modosMultiples = Array.isArray(filtros.modos_multiples)
        ? Array.from(new Set(filtros.modos_multiples.map(normalizarCodigo).filter(Boolean)))
        : [];

    const hechoResuelto = (() => {
        const txt = normalizarFiltroTexto(filtros.hecho_resuelto);
        if (!txt) return null;
        if (txt.includes('parcial')) return 'PARCIALMENTE';
        if (txt === 'si' || txt.includes('resuelto') || txt.includes('esclarecido')) return 'SI';
        if (txt === 'no' || txt.includes('sin resolver') || txt.includes('no_resuelto')) return 'NO';
        return txt.toUpperCase();
    })();

    const sexo = (() => {
        const txt = normalizarFiltroTexto(filtros.sexo_causante_like);
        if (!txt) return null;
        if (txt.includes('masc') || txt.includes('hombre') || txt.includes('varon')) return 'MASCULINO';
        if (txt.includes('fem') || txt.includes('mujer')) return 'FEMENINO';
        return txt.toUpperCase();
    })();

    return {
        delitos_multiples: delitosMultiples,
        delito_cometido: normalizarCodigo(filtros.delito_cometido),
        modos_multiples: modosMultiples,
        modus_operandi: normalizarCodigo(filtros.modus_operandi),
        elemento_sustraido_like: normalizarFiltroTexto(filtros.elemento_sustraido_like),
        descripcion_elemento_like: normalizarFiltroTexto(filtros.descripcion_elemento_like),
        arma_utilizada_like: normalizarCodigo(filtros.arma_utilizada_like),
        mencionado_like: normalizarFiltroTexto(filtros.mencionado_like),
        descripcion_causante_like: normalizarFiltroTexto(filtros.descripcion_causante_like),
        sexo_causante_like: sexo,
        lugar_hecho: normalizarFiltroTexto(filtros.lugar_hecho),
        hecho_resuelto: hechoResuelto,
        vehiculo_usado_like: normalizarFiltroTexto(filtros.vehiculo_usado_like),
        dinero_alto_valor: Boolean(filtros.dinero_alto_valor),
        texto_libre_tokens: obtenerPalabrasFiltro(filtros.texto_libre_tokens, 8)
    };
}

function interpretarConsultaLogica(consulta) {
    const consultaNormalizada = normalizarTextoBusqueda(consulta);
    const tokens = tokenizarConsultaBusqueda(consulta);

    const filtros = {
        delitos_multiples: [],
        delito_cometido: null,
        modos_multiples: [],
        modus_operandi: null,
        elemento_sustraido_like: null,
        descripcion_elemento_like: null,
        arma_utilizada_like: null,
        mencionado_like: null,
        descripcion_causante_like: null,
        sexo_causante_like: null,
        lugar_hecho: null,
        hecho_resuelto: null,
        vehiculo_usado_like: null,
        dinero_alto_valor: false,
        texto_libre_tokens: []
    };

    const explicaciones = [];
    const contiene = regex => regex.test(consultaNormalizada);

    const mencionaRobo = contiene(/\brobo(s)?\b/);
    const mencionaHurto = contiene(/\bhurto(s)?\b/);
    const mencionaTentativa = contiene(/\btentativ(a|as|o|os)?\b/);
    const mencionaAgravado = contiene(/\bagravad[oa]s?\b/);
    const mencionaEstafa = contiene(/\bestafa(s)?\b/);

    if (mencionaRobo && mencionaHurto) {
        filtros.delitos_multiples = ['ROBO', 'HURTO'];
        explicaciones.push('delitos de robo y hurto');
    } else if (mencionaTentativa && mencionaRobo) {
        filtros.delitos_multiples = ['TENTATIVA_DE_ROBO', 'TENTATIVAS_DE_ROBO'];
        explicaciones.push('tentativas de robo');
    } else if (mencionaTentativa && mencionaHurto) {
        filtros.delitos_multiples = ['TENTATIVA_DE_HURTO', 'TENTATIVAS_DE_HURTO'];
        explicaciones.push('tentativas de hurto');
    } else if (mencionaAgravado && mencionaRobo) {
        filtros.delito_cometido = 'ROBO_AGRAVADO';
        explicaciones.push('robo agravado');
    } else if (mencionaRobo) {
        filtros.delito_cometido = 'ROBO';
        explicaciones.push('robo');
    } else if (mencionaHurto) {
        filtros.delito_cometido = 'HURTO';
        explicaciones.push('hurto');
    } else if (mencionaEstafa) {
        filtros.delito_cometido = 'ESTAFA';
        explicaciones.push('estafa');
    }

    for (const regla of MODUS_POR_TERMINOS) {
        if (regla.terminos.some(termino => consultaNormalizada.includes(termino))) {
            filtros.modus_operandi = regla.modus;
            filtros.modos_multiples = [regla.modus];
            explicaciones.push(`modalidad ${regla.modus}`);
            break;
        }
    }

    const armaBlanca = contiene(/\barma blanca\b|\bcuchillo\b|\bnavaja\b|\bpunzon\b/);
    const armaFuego = contiene(/\barma de fuego\b|\bpistola\b|\brevolver\b|\bescopeta\b|\bglock\b|\b9mm\b|\bcalibre\b/);
    if (armaBlanca) {
        filtros.arma_utilizada_like = 'ARMA_BLANCA';
        explicaciones.push('uso de arma blanca');
    } else if (armaFuego) {
        filtros.arma_utilizada_like = 'ARMA_DE_FUEGO';
        explicaciones.push('uso de arma de fuego');
    }

    const detallesArma = tokens.filter(token => ['pistola', 'revolver', 'escopeta', 'glock', '9mm', 'calibre', '38'].includes(token));
    if (detallesArma.length > 0) {
        filtros.descripcion_elemento_like = Array.from(new Set(detallesArma)).join(' ');
    }

    const tokensVehiculo = tokens.filter(token =>
        token === 'moto' ||
        token === 'motovehiculo' ||
        token === 'automotor' ||
        token === 'camioneta' ||
        token === 'bicicleta' ||
        MARCAS_VEHICULO.has(token) ||
        MODELOS_VEHICULO.has(token)
    );

    const mencionaUsoVehiculo = contiene(/usaron|escaparon|fugaron|huyeron|movilizaban|llegaron|andaban/);
    const mencionaSustraccionVehiculo = contiene(/robaron|sustrajeron|hurtaron|robo de|hurto de|sustraccion/);

    if (tokensVehiculo.length > 0 && mencionaUsoVehiculo) {
        filtros.vehiculo_usado_like = Array.from(new Set(tokensVehiculo)).slice(0, 6).join(' ');
        explicaciones.push('vehiculo usado por causantes');
    }

    if (tokensVehiculo.length > 0 && mencionaSustraccionVehiculo) {
        filtros.elemento_sustraido_like = Array.from(new Set(tokensVehiculo)).slice(0, 6).join(' ');
        filtros.delitos_multiples = [
            'ROBO', 'HURTO', 'ROBO_AGRAVADO',
            'TENTATIVA_DE_ROBO', 'TENTATIVA_DE_HURTO',
            'TENTATIVAS_DE_ROBO', 'TENTATIVAS_DE_HURTO'
        ];
        explicaciones.push('sustraccion de vehiculo');
    }

    const tokensElemento = tokens.filter(token =>
        PALABRAS_ELEMENTOS.has(token) || MARCAS_VEHICULO.has(token) || MODELOS_VEHICULO.has(token)
    );

    if (!filtros.elemento_sustraido_like && tokensElemento.length > 0) {
        filtros.elemento_sustraido_like = Array.from(new Set(tokensElemento)).slice(0, 8).join(' ');
        explicaciones.push('elementos sustraidos');
    }

    if (contiene(/mucho dinero|grandes cantidades|millon|millones|dolar|usd|mil dolares/)) {
        filtros.dinero_alto_valor = true;
        explicaciones.push('dinero en alto valor');
    }

    const matchNombre = String(consulta).match(/(?:mencionad[oa]|particip[oó]|causante|autor(?:es)?|involucrad[oa])\s+(?:de\s+)?([A-Za-zÁÉÍÓÚÑáéíóúñ]+(?:\s+[A-Za-zÁÉÍÓÚÑáéíóúñ]+){0,3})/i);
    if (matchNombre && matchNombre[1]) {
        const nombre = normalizarFiltroTexto(matchNombre[1]);
        if (nombre && nombre.split(' ').some(part => part.length > 2)) {
            filtros.mencionado_like = nombre;
            explicaciones.push('mencionado/causante por nombre');
        }
    }

    const mencionaDescripcionCausante = contiene(/causante|sujeto|persona|individuo|autor|vestimenta/);
    const tokensDescripcionCausante = tokens.filter(token =>
        PALABRAS_DESCRIPCION_CAUSANTE.has(token) || COLORES_COMUNES.has(token)
    );
    if (tokensDescripcionCausante.length > 0 && mencionaDescripcionCausante) {
        filtros.descripcion_causante_like = Array.from(new Set(tokensDescripcionCausante)).slice(0, 8).join(' ');
        explicaciones.push('descripcion del causante');
    }

    if (contiene(/\bmasculino\b|\bhombre\b|\bvaron\b/)) {
        filtros.sexo_causante_like = 'MASCULINO';
        explicaciones.push('sexo causante masculino');
    } else if (contiene(/\bfemenino\b|\bmujer\b/)) {
        filtros.sexo_causante_like = 'FEMENINO';
        explicaciones.push('sexo causante femenino');
    }

    if (contiene(/via publica|calle|avenida/)) {
        filtros.lugar_hecho = 'via publica';
    } else if (contiene(/domicilio|casa|vivienda/)) {
        filtros.lugar_hecho = 'domicilio';
    } else if (contiene(/comercio|negocio|local/)) {
        filtros.lugar_hecho = 'comercio';
    }

    if (contiene(/no resuelto|sin resolver/)) {
        filtros.hecho_resuelto = 'NO';
    } else if (contiene(/parcial/)) {
        filtros.hecho_resuelto = 'PARCIALMENTE';
    } else if (contiene(/resuelto|esclarecido/)) {
        filtros.hecho_resuelto = 'SI';
    }

    const hayFiltroEspecifico = [
        filtros.delitos_multiples,
        filtros.delito_cometido,
        filtros.modus_operandi,
        filtros.modos_multiples,
        filtros.elemento_sustraido_like,
        filtros.descripcion_elemento_like,
        filtros.arma_utilizada_like,
        filtros.mencionado_like,
        filtros.descripcion_causante_like,
        filtros.sexo_causante_like,
        filtros.lugar_hecho,
        filtros.hecho_resuelto,
        filtros.vehiculo_usado_like,
        filtros.dinero_alto_valor
    ].some(tieneValorFiltro);

    if (!hayFiltroEspecifico) {
        filtros.texto_libre_tokens = obtenerPalabrasFiltro(tokens, 8);
        explicaciones.push('coincidencias de texto libre en campos amplios');
    }

    return {
        filtros,
        explicacion: explicaciones.length > 0
            ? `Busqueda logica aplicada: ${explicaciones.join(', ')}`
            : 'Busqueda logica por coincidencias generales'
    };
}

function normalizarCodigoBusqueda(valor) {
    const limpio = normalizarTextoBusqueda(valor);
    if (!limpio) return '';
    return limpio.replace(/\s+/g, '_').toUpperCase();
}

async function obtenerCatalogoBusqueda() {
    const ahora = Date.now();
    if (cacheCatalogoBusqueda.expiraEn > ahora && cacheCatalogoBusqueda.delitos.length > 0) {
        return cacheCatalogoBusqueda;
    }

    const [rowsDelitos] = await db.query(`
        SELECT DISTINCT UPPER(TRIM(REGEXP_REPLACE(delito_cometido, '^[0-9]+-', ''))) AS valor
        FROM hechos_qgis
        WHERE activo_en_dbf = 1
          AND delito_cometido IS NOT NULL
          AND delito_cometido != ''
          AND UPPER(delito_cometido) != 'NO CONSTA'
    `);

    const [rowsModos] = await db.query(`
        SELECT DISTINCT UPPER(TRIM(modus_operandi)) AS valor
        FROM hechos_qgis
        WHERE activo_en_dbf = 1
          AND modus_operandi IS NOT NULL
          AND modus_operandi != ''
          AND UPPER(modus_operandi) != 'NO CONSTA'
          AND modus_operandi != '{}'
    `);

    const delitos = Array.from(new Set(
        rowsDelitos
            .map(r => normalizarCodigoBusqueda(r.valor))
            .filter(Boolean)
    ));

    const modalidades = Array.from(new Set(
        rowsModos
            .map(r => normalizarCodigoBusqueda(r.valor))
            .filter(Boolean)
    ));

    cacheCatalogoBusqueda = {
        expiraEn: ahora + TIEMPO_CACHE_CATALOGO_BUSQUEDA_MS,
        delitos,
        modalidades
    };

    return cacheCatalogoBusqueda;
}

function detectarCoincidenciasCatalogoEnConsulta(consulta, catalogo = []) {
    const consultaNorm = normalizarTextoBusqueda(consulta);
    const tokensConsulta = new Set(tokenizarConsultaBusqueda(consulta));
    const encontrados = [];

    catalogo.forEach(codigo => {
        const etiqueta = normalizarTextoBusqueda(String(codigo).replace(/_/g, ' '));
        if (!etiqueta) return;

        const palabras = etiqueta
            .split(' ')
            .filter(p => p.length > 2 && !STOPWORDS_BUSQUEDA.has(p));

        const coincideFrase = consultaNorm.includes(etiqueta);
        const coincideTokens = palabras.length > 0 && palabras.every(p => tokensConsulta.has(p) || consultaNorm.includes(p));

        if (coincideFrase || coincideTokens) {
            encontrados.push(codigo);
        }
    });

    return Array.from(new Set(encontrados));
}

function enriquecerFiltrosConCatalogo(consulta, filtros, catalogoBusqueda) {
    const salida = {
        ...filtros,
        delitos_multiples: Array.isArray(filtros.delitos_multiples) ? [...filtros.delitos_multiples] : [],
        modos_multiples: Array.isArray(filtros.modos_multiples) ? [...filtros.modos_multiples] : []
    };

    const delitosDetectados = detectarCoincidenciasCatalogoEnConsulta(consulta, catalogoBusqueda.delitos);
    const modosDetectados = detectarCoincidenciasCatalogoEnConsulta(consulta, catalogoBusqueda.modalidades);

    const setDelitos = new Set(salida.delitos_multiples);
    if (salida.delito_cometido) setDelitos.add(salida.delito_cometido);
    delitosDetectados.forEach(d => setDelitos.add(d));
    const delitosFinales = Array.from(setDelitos);

    if (delitosFinales.length > 1) {
        salida.delitos_multiples = delitosFinales;
        salida.delito_cometido = null;
    } else if (delitosFinales.length === 1) {
        salida.delito_cometido = delitosFinales[0];
        salida.delitos_multiples = [];
    }

    const setModos = new Set(salida.modos_multiples);
    if (salida.modus_operandi) setModos.add(salida.modus_operandi);
    modosDetectados.forEach(m => setModos.add(m));
    const modosFinales = Array.from(setModos);

    if (modosFinales.length > 1) {
        salida.modos_multiples = modosFinales;
        salida.modus_operandi = null;
    } else if (modosFinales.length === 1) {
        salida.modus_operandi = modosFinales[0];
        salida.modos_multiples = [];
    }

    return salida;
}

async function interpretarConsultaConOllama(consulta, catalogoBusqueda) {
    const delitosDisponibles = (catalogoBusqueda?.delitos || []).slice(0, 120).join(', ');
    const modalidadesDisponibles = (catalogoBusqueda?.modalidades || []).slice(0, 120).join(', ');

    const promptSistema = `Eres un asistente que convierte consultas policiales en filtros JSON para MySQL.

INSTRUCCIONES:
- Corrige faltas comunes (iphone/aifone/aiphone, sansung/samsung, etc.).
- Usa los delitos y modalidades disponibles del sistema; evita inventar valores.
- Si la consulta pide vehiculos sustraidos, usa delitos_multiples con robo/hurto/tentativas.
- Si menciona vehiculo usado por delincuentes, usa vehiculo_usado_like.
- Si menciona nombre de causante o mencionado, usa mencionado_like.
- Si menciona descripcion fisica o vestimenta, usa descripcion_causante_like.
- Si menciona sexo del causante, usa sexo_causante_like (MASCULINO/FEMENINO).
- Si detectas mas de una modalidad, usa modos_multiples.
- Si no hay filtro claro, completa texto_libre_tokens con palabras clave utiles.

DELITOS DISPONIBLES (catalogo real): ${delitosDisponibles || 'NO INFORMADO'}
MODALIDADES DISPONIBLES (catalogo real): ${modalidadesDisponibles || 'NO INFORMADO'}

Devuelve SOLO JSON valido, sin markdown, con esta forma exacta:
{
  "filtros": {
    "delitos_multiples": [],
    "delito_cometido": null,
    "modos_multiples": [],
    "modus_operandi": null,
    "elemento_sustraido_like": null,
    "descripcion_elemento_like": null,
    "arma_utilizada_like": null,
    "mencionado_like": null,
    "descripcion_causante_like": null,
    "sexo_causante_like": null,
    "lugar_hecho": null,
    "hecho_resuelto": null,
    "vehiculo_usado_like": null,
    "dinero_alto_valor": false,
    "texto_libre_tokens": []
  },
  "explicacion": "texto breve"
}`;

    const resp = await fetch(`${OLLAMA_URL_BUSQUEDA}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            model: MODELO_OLLAMA_BUSQUEDA,
            messages: [
                { role: 'system', content: promptSistema },
                { role: 'user', content: consulta }
            ],
            stream: false,
            options: {
                temperature: 0.1,
                num_predict: 450,
                num_ctx: 8192,
                top_k: 30,
                top_p: 0.9
            }
        }),
        signal: AbortSignal.timeout(45000)
    });

    if (!resp.ok) {
        const errorText = await resp.text();
        throw new Error(`Error Ollama: ${errorText}`);
    }

    const data = await resp.json();
    const contenido = data?.message?.content || '';
    const jsonMatch = contenido.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
        throw new Error('Ollama no devolvio JSON interpretable');
    }

    return JSON.parse(jsonMatch[0]);
}

function construirConsultaBusquedaInteligente({ filtros, fecha_desde, fecha_hasta, id_comisarias, id_regional }) {
    const estado = {
        query: `
            SELECT h.*, c.nombre AS nombre_comisaria, r.nombre_regional
            FROM hechos_qgis h
            LEFT JOIN comisarias c ON h.id_comisaria = c.id
            LEFT JOIN regionales r ON c.id_regional = r.id_regional
            WHERE h.activo_en_dbf = 1`,
        params: []
    };

    if (id_comisarias && Array.isArray(id_comisarias) && id_comisarias.length > 0) {
        const placeholders = id_comisarias.map(() => '?').join(',');
        estado.query += ` AND h.id_comisaria IN (${placeholders})`;
        estado.params.push(...id_comisarias);
    } else if (id_regional && id_regional !== '' && id_regional !== 'todas') {
        estado.query += ` AND c.id_regional = ?`;
        estado.params.push(id_regional);
    }

    if (fecha_desde) {
        estado.query += ` AND h.fecha_delito_date >= ?`;
        estado.params.push(fecha_desde);
    }
    if (fecha_hasta) {
        estado.query += ` AND h.fecha_delito_date <= ?`;
        estado.params.push(fecha_hasta);
    }

    const exprDelito = `UPPER(REPLACE(REPLACE(COALESCE(h.delito_cometido, ''), ' ', '_'), '-', '_'))`;
    const exprModus = `UPPER(REPLACE(REPLACE(COALESCE(h.modus_operandi, ''), ' ', '_'), '-', '_'))`;
    const exprArma = `UPPER(REPLACE(REPLACE(COALESCE(h.arma_utilizada, ''), ' ', '_'), '-', '_'))`;

    if (filtros.delitos_multiples.length > 0) {
        const conditions = filtros.delitos_multiples.map(() => `${exprDelito} LIKE ?`).join(' OR ');
        estado.query += ` AND (${conditions})`;
        filtros.delitos_multiples.forEach(delito => estado.params.push(`%${delito}%`));
    } else if (filtros.delito_cometido) {
        estado.query += ` AND ${exprDelito} LIKE ?`;
        estado.params.push(`%${filtros.delito_cometido}%`);
    }

    if (Array.isArray(filtros.modos_multiples) && filtros.modos_multiples.length > 0) {
        const conditions = filtros.modos_multiples.map(() => `${exprModus} LIKE ?`).join(' OR ');
        estado.query += ` AND (${conditions})`;
        filtros.modos_multiples.forEach(mod => estado.params.push(`%${mod}%`));
    } else if (filtros.modus_operandi) {
        estado.query += ` AND ${exprModus} LIKE ?`;
        estado.params.push(`%${filtros.modus_operandi}%`);
    }

    if (filtros.arma_utilizada_like) {
        estado.query += ` AND ${exprArma} LIKE ?`;
        estado.params.push(`%${filtros.arma_utilizada_like}%`);
    }

    const palabrasElemento = obtenerPalabrasFiltro(filtros.elemento_sustraido_like, 8);
    aplicarBusquedaPalabrasEnColumnas(estado, palabrasElemento, [
        'h.elemento_sustraido',
        'h.descripcion_elemento',
        'h.reseña_hecho'
    ]);

    const palabrasDescripcionElemento = obtenerPalabrasFiltro(filtros.descripcion_elemento_like, 8);
    aplicarBusquedaPalabrasEnColumnas(estado, palabrasDescripcionElemento, [
        'h.descripcion_elemento',
        'h.detalle_elemento_secuestrado_1',
        'h.detalle_elemento_secuestrado_2',
        'h.detalle_elemento_secuestrado_3',
        'h.reseña_hecho'
    ]);

    const palabrasMencionado = obtenerPalabrasFiltro(filtros.mencionado_like, 6, false);
    aplicarBusquedaPalabrasEnColumnas(estado, palabrasMencionado, [
        'h.mencionado',
        'h.nombre_causante',
        'h.alias_causante',
        'h.descripcion_causante'
    ]);

    const palabrasDescripcionCausante = obtenerPalabrasFiltro(filtros.descripcion_causante_like, 8);
    aplicarBusquedaPalabrasEnColumnas(estado, palabrasDescripcionCausante, [
        'h.descripcion_causante',
        'h.reseña_hecho'
    ]);

    if (filtros.sexo_causante_like === 'MASCULINO') {
        estado.query += ` AND (
            UPPER(COALESCE(h.sexo_causante, '')) LIKE '%MASC%'
            OR UPPER(COALESCE(h.sexo_causante, '')) = 'M'
            OR UPPER(COALESCE(h.sexo_causante, '')) = 'HOMBRE'
        )`;
    } else if (filtros.sexo_causante_like === 'FEMENINO') {
        estado.query += ` AND (
            UPPER(COALESCE(h.sexo_causante, '')) LIKE '%FEM%'
            OR UPPER(COALESCE(h.sexo_causante, '')) = 'F'
            OR UPPER(COALESCE(h.sexo_causante, '')) = 'MUJER'
        )`;
    } else if (filtros.sexo_causante_like) {
        estado.query += ` AND UPPER(COALESCE(h.sexo_causante, '')) LIKE ?`;
        estado.params.push(`%${filtros.sexo_causante_like}%`);
    }

    if (filtros.lugar_hecho) {
        const palabrasLugar = obtenerPalabrasFiltro(filtros.lugar_hecho, 4);
        aplicarBusquedaPalabrasEnColumnas(estado, palabrasLugar, ['h.lugar_hecho', 'h.detalle_lugar']);
    }

    if (filtros.hecho_resuelto) {
        estado.query += ` AND UPPER(TRIM(COALESCE(h.hecho_resuelto, ''))) = ?`;
        estado.params.push(filtros.hecho_resuelto);
    }

    const palabrasVehiculoUsado = obtenerPalabrasFiltro(filtros.vehiculo_usado_like, 8);
    aplicarBusquedaPalabrasEnColumnas(estado, palabrasVehiculoUsado, [
        'h.descripcion_vehiculos',
        'h.vehiculos_utilizados',
        'h.reseña_hecho'
    ]);

    if (filtros.dinero_alto_valor) {
        estado.query += ` AND UPPER(COALESCE(h.elemento_sustraido, '')) LIKE '%DINERO%' AND (
            UPPER(COALESCE(h.descripcion_elemento, '')) LIKE '%MILLON%'
            OR UPPER(COALESCE(h.descripcion_elemento, '')) LIKE '%MILLÓN%'
            OR (
                (
                    UPPER(COALESCE(h.descripcion_elemento, '')) LIKE '%DOLAR%'
                    OR UPPER(COALESCE(h.descripcion_elemento, '')) LIKE '%USD%'
                    OR UPPER(COALESCE(h.descripcion_elemento, '')) LIKE '%DOLLAR%'
                )
                AND (
                    UPPER(COALESCE(h.descripcion_elemento, '')) LIKE '%MIL%'
                    OR UPPER(COALESCE(h.descripcion_elemento, '')) REGEXP '[0-9]{1,3}[.,]?[0-9]{3,}'
                    OR UPPER(COALESCE(h.descripcion_elemento, '')) REGEXP '1[0-9]{3,}'
                )
            )
        )`;
    }

    if (filtros.texto_libre_tokens.length > 0) {
        aplicarBusquedaPalabrasEnColumnas(estado, filtros.texto_libre_tokens, [
            'h.delito_cometido',
            'h.modus_operandi',
            'h.elemento_sustraido',
            'h.descripcion_elemento',
            'h.arma_utilizada',
            'h.descripcion_vehiculos',
            'h.mencionado',
            'h.nombre_causante',
            'h.alias_causante',
            'h.descripcion_causante',
            'h.lugar_hecho',
            'h.detalle_lugar',
            'h.reseña_hecho'
        ]);
    }

    estado.query += ` ORDER BY h.fecha_delito_date DESC LIMIT 500`;
    return estado;
}

router.post('/busqueda-ia', authMiddleware, async (req, res) => {
    try {
        const {
            consulta,
            fecha_desde,
            fecha_hasta,
            id_comisarias,
            id_regional,
            modo_busqueda
        } = req.body;

        if (!consulta || consulta.trim().length === 0) {
            return res.status(400).json({ error: 'La consulta no puede estar vacía' });
        }

        const modoSolicitado = String(modo_busqueda || 'ia').toLowerCase() === 'logica' ? 'logica' : 'ia';
        const inicio = Date.now();

        console.log('🔍 Búsqueda inteligente - Consulta:', consulta);
        console.log('⚙️ Modo solicitado:', modoSolicitado);
        console.log('🗺️ Filtros jurisdicción - Comisarías:', id_comisarias, '| Regional:', id_regional);

        const catalogoBusqueda = await obtenerCatalogoBusqueda();

        let interpretacionCruda;
        let proveedor = 'logica';
        let modoEjecutado = modoSolicitado;

        if (modoSolicitado === 'ia') {
            try {
                interpretacionCruda = await interpretarConsultaConOllama(consulta, catalogoBusqueda);
                proveedor = `ollama:${MODELO_OLLAMA_BUSQUEDA}`;
                modoEjecutado = 'ia';
            } catch (errorIA) {
                console.error('⚠️ Error en IA local, usando fallback lógico:', errorIA.message);
                interpretacionCruda = interpretarConsultaLogica(consulta);
                proveedor = 'logica-fallback';
                modoEjecutado = 'logica';
                interpretacionCruda.explicacion = `${interpretacionCruda.explicacion} (fallback por IA no disponible)`;
            }
        } else {
            interpretacionCruda = interpretarConsultaLogica(consulta);
            proveedor = 'logica';
            modoEjecutado = 'logica';
        }

        const filtrosNormalizados = normalizarFiltrosInterpretados((interpretacionCruda && interpretacionCruda.filtros) || {});
        const filtrosEnriquecidos = enriquecerFiltrosConCatalogo(consulta, filtrosNormalizados, catalogoBusqueda);

        const { query, params } = construirConsultaBusquedaInteligente({
            filtros: filtrosEnriquecidos,
            fecha_desde,
            fecha_hasta,
            id_comisarias,
            id_regional
        });

        console.log('📊 Query SQL:', query);
        console.log('📊 Params:', params);

        const [registros] = await db.execute(query, params);
        const tiempoMs = Date.now() - inicio;

        const delitosAplicados = filtrosEnriquecidos.delitos_multiples.length > 0
            ? filtrosEnriquecidos.delitos_multiples
            : (filtrosEnriquecidos.delito_cometido ? [filtrosEnriquecidos.delito_cometido] : []);

        const modosAplicados = filtrosEnriquecidos.modos_multiples.length > 0
            ? filtrosEnriquecidos.modos_multiples
            : (filtrosEnriquecidos.modus_operandi ? [filtrosEnriquecidos.modus_operandi] : []);

        const partesResumen = [];
        if (delitosAplicados.length > 0) partesResumen.push(`Delitos: ${delitosAplicados.join(', ')}`);
        if (modosAplicados.length > 0) partesResumen.push(`Modalidades: ${modosAplicados.join(', ')}`);

        const interpretacionFinal = [interpretacionCruda?.explicacion || 'Busqueda completada', ...partesResumen]
            .filter(Boolean)
            .join(' | ');

        console.log(`✅ Encontrados ${registros.length} registros en ${tiempoMs}ms`);

        res.json({
            registros,
            interpretacion: interpretacionFinal,
            total: registros.length,
            modo_solicitado: modoSolicitado,
            modo_ejecutado: modoEjecutado,
            proveedor,
            tiempo_ms: tiempoMs
        });
    } catch (error) {
        console.error('❌ Error en búsqueda inteligente:', error);
        res.status(500).json({ error: 'Error al procesar la búsqueda', detalle: error.message });
    }
});

// ========== CONSULTA DE CONOCIMIENTO PROFESIONAL CON IA LOCAL (OLLAMA) ==========
const { CONOCIMIENTO_ANALISIS_DELITO } = require('../utils/conocimiento_analisis_delito');

// URL de Ollama - configurable por variable de entorno
const OLLAMA_URL = process.env.OLLAMA_URL || 'http://localhost:11434';
const MODELO_OLLAMA = process.env.OLLAMA_MODEL || 'qwen2.5:3b';

router.post('/consulta-conocimiento', authMiddleware, async (req, res) => {
    try {
        const { pregunta } = req.body;
        
        if (!pregunta || pregunta.trim().length === 0) {
            return res.status(400).json({ error: 'La pregunta no puede estar vacía' });
        }

        console.log('📚 Consulta Conocimiento (Ollama) - Pregunta:', pregunta);
        
        const promptSistema = `Eres un asistente experto en análisis delictual para la Policía de Tucumán, Argentina. 

Tu función es responder preguntas profesionales sobre metodología de análisis del delito, basándote en el siguiente manual oficial:

${CONOCIMIENTO_ANALISIS_DELITO}

INSTRUCCIONES:
- Responde de forma clara, profesional y concisa
- Usa terminología policial apropiada
- Cita conceptos y teorías del manual cuando sea relevante
- Si la pregunta no está relacionada con análisis delictual, indica amablemente que tu especialidad es análisis del delito
- Contextualiza las respuestas para aplicación práctica en operaciones policiales
- Estructura tus respuestas con viñetas o numeración cuando sea apropiado
- Si la pregunta requiere ejemplos, usa casos hipotéticos realistas de Tucumán

ÁREAS DE CONOCIMIENTO:
- Conceptos y objetivos del análisis delictual
- Fuentes de información y cifra negra
- Teorías criminológicas (ambiental, elección racional, triángulo del delito, patrones, actividades rutinarias)
- Principios de la oportunidad del delito
- Tipos de análisis (táctico, estratégico, de problemas, administrativo, investigativo, inteligencia, operacional)
- Patrones delictivos y zonas calientes
- Método IZE
- Aplicaciones prácticas para la policía`;

        const ollamaResponse = await fetch(`${OLLAMA_URL}/api/chat`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                model: MODELO_OLLAMA,
                messages: [
                    { role: 'system', content: promptSistema },
                    { role: 'user', content: pregunta }
                ],
                stream: false, // No streaming para respuesta completa
                options: {
                    temperature: 0.3,
                    num_predict: 1500,
                    num_ctx: 6144,
                    top_k: 40,
                    top_p: 0.92,
                    repeat_penalty: 1.05
                }
            }),
            signal: AbortSignal.timeout(120000) // 2 minutos
        });

        if (!ollamaResponse.ok) {
            const errorText = await ollamaResponse.text();
            console.error("❌ Error en Ollama:", errorText);
            throw new Error(`Error de Ollama: ${errorText}`);
        }

        const data = await ollamaResponse.json();
        const respuestaIA = data.message?.content || 'No se pudo generar respuesta';
        
        console.log('🤖 Respuesta del asistente:', respuestaIA.substring(0, 100) + '...');
        
        res.json({
            respuesta: respuestaIA,
            pregunta: pregunta,
            modelo: MODELO_OLLAMA
        });

    } catch (error) {
        console.error('❌ Error en consulta de conocimiento:', error);
        
        // Mensaje más útil si Ollama no está disponible
        if (error.message.includes('ECONNREFUSED') || error.message.includes('fetch failed')) {
            return res.status(503).json({ 
                error: 'No se puede conectar con Ollama. Asegurate de que esté instalado y en ejecución.',
                detalle: 'Ejecutá: ollama serve'
            });
        }
        
        res.status(500).json({ error: 'Error al procesar la consulta', detalle: error.message });
    }
});

module.exports = router;
