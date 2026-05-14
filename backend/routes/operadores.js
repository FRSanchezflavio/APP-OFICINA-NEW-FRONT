const express = require('express');
const db = require('../config/database');
const { authMiddleware, checkRole } = require('../middleware/auth');

const router = express.Router();

const {
    esFranjaHorariaInvalida,
    esDelitoModusInvalido,
    esLugarDetalleLugarInvalido,
    esElementoSustraidoInvalido,
    esArmaInvalidaEnRoboAgravado,
    esSumarioFormatoInvalido,
    esAllanamientoFormatoInvalido,
    esRegistroAnioAnterior,
} = require('../utils/validaciones');

// Obtener todos los operadores con sus comisarías y errores (admin, jefe u oficial; filtrador solo lectura)
router.get('/', authMiddleware, checkRole('admin', 'jefe', 'oficial', 'filtrador'), async (req, res) => {
    try {
        // Obtener operadores con datos de usuario vinculado
        const [operadores] = await db.execute(
            `SELECT o.*,
                    u.email AS usuario_email,
                    u.rol   AS usuario_rol,
                    CONCAT(u.nombre,' ',u.apellido) AS usuario_nombre
             FROM operadores o
             LEFT JOIN usuarios u ON o.id_usuario = u.id_usuario
             WHERE o.activo = 1
             ORDER BY o.numero_orden, o.nombre_completo`
        );

        // Para cada operador, obtener sus comisarías con errores
        for (let operador of operadores) {
            const [comisarias] = await db.execute(
                `SELECT c.id, c.nombre, c.region
                 FROM comisarias c
                 INNER JOIN operador_comisaria oc ON c.id = oc.id_comisaria
                 WHERE oc.id_operador = ?
                 ORDER BY c.nombre`,
                [operador.id]
            );
            
            // Para cada comisaría, contar errores con todas las validaciones
            for (let comisaria of comisarias) {
                // Obtener TODOS los registros activos (sin filtrar por tipo de error en SQL)
                const [todosRegistros] = await db.execute(
                    `SELECT * FROM hechos_qgis 
                     WHERE id_comisaria = ? 
                     AND activo_en_dbf = 1 
                     AND (editado_manualmente IS NULL OR editado_manualmente = 0)
                     ORDER BY fecha_delito_date DESC, fecha_registro DESC`,
                    [comisaria.id]
                );
                
                // Contar cada tipo de error
                let erroresSinIdentificador = 0;
                let erroresFormatoSumario = 0;
                let erroresSinFecha = 0;
                let erroresDelitoModus = 0;
                let erroresFranjaHoraria = 0;
                let erroresElementoSustraido = 0;
                let erroresArmaRoboAgravado = 0;
                let erroresLugarDetalle = 0;
                let erroresAllanamientoIncorrecto = 0;
                let erroresAnio2024 = 0;
                
                todosRegistros.forEach(reg => {
                    // Sin identificador
                    if ((reg.nro_imagen_sumario == null || reg.nro_imagen_sumario === '') &&
                        (reg.id_allanamiento == null || reg.id_allanamiento === '')) {
                        erroresSinIdentificador++;
                    }

                    // Formato sumario inválido (usa helper compartido: acepta IMG. + cualquier sufijo)
                    if (esSumarioFormatoInvalido(reg.nro_imagen_sumario)) {
                        erroresFormatoSumario++;
                    }

                    // Allanamiento incorrecto (usa helper compartido: acepta IMG.A + cualquier sufijo)
                    if (esAllanamientoFormatoInvalido(reg.id_allanamiento, reg.nro_imagen_sumario)) {
                        erroresAllanamientoIncorrecto++;
                    }

                    // Sin fecha
                    if (!reg.fecha_delito || reg.fecha_delito === '') {
                        erroresSinFecha++;
                    }

                    // Año 2024 (usa helper compartido)
                    if (esRegistroAnioAnterior(reg.nro_imagen_sumario, reg.id_allanamiento)) {
                        erroresAnio2024++;
                    }

                    // Delito-Modus (la función ya maneja vacíos/N/A internamente)
                    if (esDelitoModusInvalido(reg.delito_cometido, reg.modus_operandi)) {
                        erroresDelitoModus++;
                    }

                    // Franja horaria
                    if (esFranjaHorariaInvalida(reg.hora_delito, reg.franja_horaria)) {
                        erroresFranjaHoraria++;
                    }

                    // Elemento sustraído
                    if (esElementoSustraidoInvalido(
                        reg.delito_cometido,
                        reg.modus_operandi,
                        reg.elemento_sustraido,
                        reg.descripcion_elemento
                    )) {
                        erroresElementoSustraido++;
                    }

                    // Arma en robo agravado
                    if (esArmaInvalidaEnRoboAgravado(reg.delito_cometido, reg.arma_utilizada)) {
                        erroresArmaRoboAgravado++;
                    }

                    // Lugar-Detalle
                    if (esLugarDetalleLugarInvalido(reg.lugar_hecho, reg.detalle_lugar)) {
                        erroresLugarDetalle++;
                    }
                });
                
                // Guardar desglose de errores
                comisaria.errores_sin_identificador = erroresSinIdentificador;
                comisaria.errores_formato_sumario = erroresFormatoSumario;
                comisaria.errores_sin_fecha = erroresSinFecha;
                comisaria.errores_delito_modus = erroresDelitoModus;
                comisaria.errores_franja_horaria = erroresFranjaHoraria;
                comisaria.errores_elemento_sustraido = erroresElementoSustraido;
                comisaria.errores_arma_robo_agravado = erroresArmaRoboAgravado;
                comisaria.errores_lugar_detalle = erroresLugarDetalle;
                comisaria.errores_allanamiento_incorrecto = erroresAllanamientoIncorrecto;
                comisaria.errores_anio_2024 = erroresAnio2024;
                
                // Total de errores = SUMA de todos los tipos de errores
                comisaria.errores = erroresSinIdentificador + erroresFormatoSumario + erroresSinFecha +
                                   erroresDelitoModus + erroresFranjaHoraria + erroresElementoSustraido +
                                   erroresArmaRoboAgravado + erroresLugarDetalle + erroresAllanamientoIncorrecto +
                                   erroresAnio2024;
            }
            
            operador.comisarias = comisarias;
        }

        res.json(operadores);
    } catch (error) {
        console.error('Error obteniendo operadores:', error);
        res.status(500).json({ error: 'Error obteniendo operadores' });
    }
});

// GET errores por período para un operador (para exportar PDF)
router.get('/:id/errores-por-periodo', authMiddleware, checkRole('admin', 'jefe', 'oficial'), async (req, res) => {
    try {
        const { id } = req.params;
        const { fecha_desde, fecha_hasta } = req.query;
        const fechaDesde = fecha_desde || '2025-01-01';
        const fechaHasta = fecha_hasta || new Date().toISOString().split('T')[0];

        // Verificar que el operador existe
        const [ops] = await db.execute(
            `SELECT o.id, o.nombre_completo FROM operadores o WHERE o.id = ? AND o.activo = 1`, [id]
        );
        if (ops.length === 0) return res.status(404).json({ error: 'Operador no encontrado' });
        const operador = ops[0];

        // Comisarías del operador
        const [comisarias] = await db.execute(
            `SELECT c.id, c.nombre, c.region
             FROM comisarias c
             INNER JOIN operador_comisaria oc ON c.id = oc.id_comisaria
             WHERE oc.id_operador = ?
             ORDER BY c.nombre`,
            [id]
        );

        const resultado = [];
        for (let comisaria of comisarias) {
            // Registros del período (usa fecha_delito_date y, si falta, fecha_registro como respaldo)
            const [registros] = await db.execute(
                `SELECT * FROM hechos_qgis
                 WHERE id_comisaria = ?
                 AND activo_en_dbf = 1
                 AND (editado_manualmente IS NULL OR editado_manualmente = 0)
                 AND (
                     COALESCE(fecha_delito_date, DATE(fecha_registro)) BETWEEN ? AND ?
                     OR nro_imagen_sumario LIKE '%/2024'
                     OR nro_imagen_sumario LIKE '%-2024'
                     OR id_allanamiento LIKE '%/2024'
                     OR id_allanamiento LIKE '%-2024'
                 )
                 ORDER BY fecha_delito_date DESC`,
                [comisaria.id, fechaDesde, fechaHasta]
            );

            let erroresSinIdentificador = 0, erroresFormatoSumario = 0, erroresSinFecha = 0;
            let erroresDelitoModus = 0, erroresFranjaHoraria = 0, erroresElementoSustraido = 0;
            let erroresArmaRoboAgravado = 0, erroresLugarDetalle = 0;
            let erroresAllanamientoIncorrecto = 0, erroresAnio2024 = 0;

            registros.forEach(reg => {
                if ((reg.nro_imagen_sumario == null || reg.nro_imagen_sumario === '') &&
                    (reg.id_allanamiento == null || reg.id_allanamiento === '')) {
                    erroresSinIdentificador++;
                }
                if (esSumarioFormatoInvalido(reg.nro_imagen_sumario)) erroresFormatoSumario++;
                if (esAllanamientoFormatoInvalido(reg.id_allanamiento, reg.nro_imagen_sumario)) erroresAllanamientoIncorrecto++;
                if (!reg.fecha_delito || reg.fecha_delito === '') erroresSinFecha++;
                if (esRegistroAnioAnterior(reg.nro_imagen_sumario, reg.id_allanamiento)) erroresAnio2024++;
                if (esDelitoModusInvalido(reg.delito_cometido, reg.modus_operandi)) erroresDelitoModus++;
                if (esFranjaHorariaInvalida(reg.hora_delito, reg.franja_horaria)) erroresFranjaHoraria++;
                if (esElementoSustraidoInvalido(
                    reg.delito_cometido,
                    reg.modus_operandi,
                    reg.elemento_sustraido,
                    reg.descripcion_elemento
                )) erroresElementoSustraido++;
                if (esArmaInvalidaEnRoboAgravado(reg.delito_cometido, reg.arma_utilizada)) erroresArmaRoboAgravado++;
                if (esLugarDetalleLugarInvalido(reg.lugar_hecho, reg.detalle_lugar)) erroresLugarDetalle++;
            });

            const total = erroresSinIdentificador + erroresFormatoSumario + erroresSinFecha +
                erroresDelitoModus + erroresFranjaHoraria + erroresElementoSustraido +
                erroresArmaRoboAgravado + erroresLugarDetalle + erroresAllanamientoIncorrecto + erroresAnio2024;

            if (total > 0) {
                resultado.push({
                    id: comisaria.id,
                    nombre: comisaria.nombre,
                    region: comisaria.region,
                    total_registros: registros.length,
                    errores: total,
                    errores_sin_identificador: erroresSinIdentificador,
                    errores_formato_sumario: erroresFormatoSumario,
                    errores_sin_fecha: erroresSinFecha,
                    errores_delito_modus: erroresDelitoModus,
                    errores_franja_horaria: erroresFranjaHoraria,
                    errores_elemento_sustraido: erroresElementoSustraido,
                    errores_arma_robo_agravado: erroresArmaRoboAgravado,
                    errores_lugar_detalle: erroresLugarDetalle,
                    errores_allanamiento_incorrecto: erroresAllanamientoIncorrecto,
                    errores_anio_2024: erroresAnio2024,
                });
            }
        }

        res.json({ operador, fecha_desde: fechaDesde, fecha_hasta: fechaHasta, comisarias: resultado });
    } catch (error) {
        console.error('Error obteniendo errores por período:', error);
        res.status(500).json({ error: 'Error obteniendo errores por período' });
    }
});

// GET perfil completo de un operador (admin/jefe)
router.get('/:id/perfil', authMiddleware, checkRole('admin', 'jefe', 'oficial'), async (req, res) => {
    try {
        const { id } = req.params;

        // Datos del operador
        const [ops] = await db.execute(
            `SELECT o.*,
                    u.email AS usuario_email,
                    u.rol   AS usuario_rol,
                    CONCAT(u.nombre,' ',u.apellido) AS usuario_nombre
             FROM operadores o
             LEFT JOIN usuarios u ON o.id_usuario = u.id_usuario
             WHERE o.id = ?`,
            [id]
        );
        if (ops.length === 0) return res.status(404).json({ error: 'Operador no encontrado' });
        const operador = ops[0];

        // Comisarías con conteo de hechos del mes actual y errores
        const [comisariasBase] = await db.execute(
            `SELECT c.id, c.nombre, c.region, 0 AS es_colaboracion, NULL AS operador_destino_nombre,
                    (SELECT COUNT(*) FROM hechos_qgis h WHERE h.id_comisaria = c.id AND h.activo_en_dbf = 1) AS total_hechos,
                    (SELECT COUNT(*) FROM hechos_qgis h WHERE h.id_comisaria = c.id AND h.activo_en_dbf = 1
                       AND YEAR(h.fecha_delito_date) = YEAR(CURDATE()) AND MONTH(h.fecha_delito_date) = MONTH(CURDATE())) AS hechos_mes_actual
             FROM comisarias c
             INNER JOIN operador_comisaria oc ON c.id = oc.id_comisaria
             WHERE oc.id_operador = ?
             ORDER BY c.nombre`,
            [id]
        );

        const [comisariasColab] = await db.execute(
            `SELECT c.id, c.nombre, c.region, 1 AS es_colaboracion,
                    colOp.nombre_completo AS operador_destino_nombre,
                    (SELECT COUNT(*) FROM hechos_qgis h WHERE h.id_comisaria = c.id AND h.activo_en_dbf = 1) AS total_hechos,
                    (SELECT COUNT(*) FROM hechos_qgis h WHERE h.id_comisaria = c.id AND h.activo_en_dbf = 1
                       AND YEAR(h.fecha_delito_date) = YEAR(CURDATE()) AND MONTH(h.fecha_delito_date) = MONTH(CURDATE())) AS hechos_mes_actual
             FROM comisarias c
             INNER JOIN operador_comisaria oc ON c.id = oc.id_comisaria
             INNER JOIN operador_colaboraciones ocol ON oc.id_operador = ocol.id_destino
             INNER JOIN operadores colOp ON colOp.id = ocol.id_destino
             WHERE ocol.id_colaborador = ? AND ocol.activo = 1
             ORDER BY c.nombre`,
            [id]
        );
        const propiosIds = new Set(comisariasBase.map(c => c.id));
        const comisarias = [...comisariasBase, ...comisariasColab.filter(c => !propiosIds.has(c.id))];

        // Resumen de méritos
        const [meritosResumen] = await db.execute(
            `SELECT tipo, COUNT(*) AS cantidad
             FROM meritos
             WHERE id_operador = ?
             GROUP BY tipo
             ORDER BY cantidad DESC`,
            [id]
        );
        const [totalMeritos] = await db.execute(
            `SELECT COUNT(*) AS total FROM meritos WHERE id_operador = ?`,
            [id]
        );

        res.json({
            ...operador,
            comisarias,
            total_tokens: totalMeritos[0].total,
            meritos_resumen: meritosResumen
        });
    } catch (error) {
        console.error('Error obteniendo perfil:', error);
        res.status(500).json({ error: 'Error obteniendo perfil' });
    }
});

// GET perfil propio (cualquier usuario autenticado que tenga operador vinculado)
router.get('/mi-perfil', authMiddleware, async (req, res) => {
    try {
        const { id_usuario } = req.user;
        const [ops] = await db.execute(
            `SELECT o.*,
                    u.email AS usuario_email,
                    u.rol   AS usuario_rol,
                    CONCAT(u.nombre,' ',u.apellido) AS usuario_nombre
             FROM operadores o
             LEFT JOIN usuarios u ON o.id_usuario = u.id_usuario
             WHERE o.id_usuario = ? AND o.activo = 1`,
            [id_usuario]
        );
        if (ops.length === 0) return res.status(404).json({ error: 'No tenés un perfil de operador vinculado' });
        const operador = ops[0];

        // Comisarías propias
        const [comisariasPropias] = await db.execute(
            `SELECT c.id, c.nombre, c.region, 0 AS es_colaboracion,
                    (SELECT COUNT(*) FROM hechos_qgis h WHERE h.id_comisaria = c.id AND h.activo_en_dbf = 1
                       AND YEAR(h.fecha_delito_date) = YEAR(CURDATE()) AND MONTH(h.fecha_delito_date) = MONTH(CURDATE())) AS hechos_mes_actual,
                    (SELECT COUNT(*) FROM hechos_qgis h WHERE h.id_comisaria = c.id AND h.activo_en_dbf = 1) AS total_hechos
             FROM comisarias c
             INNER JOIN operador_comisaria oc ON c.id = oc.id_comisaria
             WHERE oc.id_operador = ?
             ORDER BY c.nombre`,
            [operador.id]
        );

        // Comisarías de los operadores a los que colaboro
        const [comisariasColaboracion] = await db.execute(
            `SELECT c.id, c.nombre, c.region, 1 AS es_colaboracion,
                    colOp.nombre_completo AS operador_destino_nombre,
                    (SELECT COUNT(*) FROM hechos_qgis h WHERE h.id_comisaria = c.id AND h.activo_en_dbf = 1
                       AND YEAR(h.fecha_delito_date) = YEAR(CURDATE()) AND MONTH(h.fecha_delito_date) = MONTH(CURDATE())) AS hechos_mes_actual,
                    (SELECT COUNT(*) FROM hechos_qgis h WHERE h.id_comisaria = c.id AND h.activo_en_dbf = 1) AS total_hechos
             FROM comisarias c
             INNER JOIN operador_comisaria oc ON c.id = oc.id_comisaria
             INNER JOIN operador_colaboraciones ocol ON oc.id_operador = ocol.id_destino
             INNER JOIN operadores colOp ON colOp.id = ocol.id_destino
             WHERE ocol.id_colaborador = ? AND ocol.activo = 1
             ORDER BY c.nombre`,
            [operador.id]
        );

        // Eliminar duplicados: si una comisaria propia coincide con colaboración, no duplicar
        const propiosIds = new Set(comisariasPropias.map(c => c.id));
        const colaboracionSinDuplicados = comisariasColaboracion.filter(c => !propiosIds.has(c.id));
        const comisarias = [...comisariasPropias, ...colaboracionSinDuplicados];

        const [meritosResumen] = await db.execute(
            `SELECT tipo, COUNT(*) AS cantidad FROM meritos WHERE id_operador = ? GROUP BY tipo ORDER BY cantidad DESC`,
            [operador.id]
        );
        const [totalMeritos] = await db.execute(
            `SELECT COUNT(*) AS total FROM meritos WHERE id_operador = ?`,
            [operador.id]
        );

        res.json({
            ...operador,
            comisarias,
            total_tokens: totalMeritos[0].total,
            meritos_resumen: meritosResumen
        });
    } catch (error) {
        console.error('Error obteniendo mi perfil:', error);
        res.status(500).json({ error: 'Error obteniendo perfil' });
    }
});

// POST /:id/crear-usuario — crea usuario y lo vincula al operador (admin/jefe)
router.post('/:id/crear-usuario', authMiddleware, checkRole('admin', 'jefe'), async (req, res) => {
    try {
        const { id } = req.params;
        const bcrypt = require('bcrypt');
        const { nombre, apellido, email, contraseña, rol } = req.body;

        if (!nombre || !apellido || !email || !contraseña) {
            return res.status(400).json({ error: 'nombre, apellido, email y contraseña son requeridos' });
        }
        const rolFinal = ['operador','oficial','jefe','descarga','filtrador','analisis'].includes(rol) ? rol : 'operador';
        const hash = await bcrypt.hash(contraseña, 10);

        console.log('🔧 Creando usuario:', { nombre, apellido, email, rol: rolFinal });

        const [result] = await db.execute(
            `INSERT INTO usuarios (nombre, apellido, email, contraseña, rol, activo) VALUES (?, ?, ?, ?, ?, 1)`,
            [nombre, apellido, email, hash, rolFinal]
        );
        const nuevoIdUsuario = result.insertId;

        await db.execute(`UPDATE operadores SET id_usuario = ? WHERE id = ?`, [nuevoIdUsuario, id]);

        res.json({ success: true, id_usuario: nuevoIdUsuario });
    } catch (error) {
        if (error.code === 'ER_DUP_ENTRY') {
            return res.status(409).json({ error: 'Ese email ya está en uso' });
        }
        console.error('Error creando usuario:', error);
        res.status(500).json({ error: 'Error creando usuario' });
    }
});

// PUT /:id/vincular-usuario — vincula usuario existente a un operador (admin/jefe)
router.put('/:id/vincular-usuario', authMiddleware, checkRole('admin', 'jefe'), async (req, res) => {
    try {
        const { id } = req.params;
        const { id_usuario } = req.body;
        await db.execute(`UPDATE operadores SET id_usuario = ? WHERE id = ?`, [id_usuario || null, id]);
        res.json({ success: true });
    } catch (error) {
        console.error('Error vinculando usuario:', error);
        res.status(500).json({ error: 'Error vinculando usuario' });
    }
});
// PUT /:id/meshcentral — vincula el deviceId de MeshCentral a un operador (admin/jefe)
router.put('/:id/meshcentral', authMiddleware, checkRole('admin', 'jefe'), async (req, res) => {
    try {
        const { id } = req.params;
        const { meshcentral_device_id } = req.body;
        const deviceIdRaw = typeof meshcentral_device_id === 'string' ? meshcentral_device_id.trim() : '';
        const deviceId = deviceIdRaw.length > 0 ? deviceIdRaw : null;

        const [ops] = await db.execute(
            `SELECT id FROM operadores WHERE id = ? AND activo = 1`,
            [id]
        );
        if (ops.length === 0) return res.status(404).json({ error: 'Operador no encontrado' });

        await db.execute(
            `UPDATE operadores SET meshcentral_device_id = ? WHERE id = ?`,
            [deviceId, id]
        );

        res.json({ success: true, meshcentral_device_id: deviceId });
    } catch (error) {
        console.error('Error actualizando meshcentral_device_id:', error);
        res.status(500).json({ error: 'Error actualizando MeshCentral' });
    }
});

// Obtener comisarías sin asignar (admin/jefe)
router.get('/comisarias-disponibles', authMiddleware, checkRole('admin', 'jefe'), async (req, res) => {
    try {
        const [comisarias] = await db.execute(
            `SELECT c.*
             FROM comisarias c
             WHERE NOT EXISTS (
                 SELECT 1
                 FROM operador_comisaria oc
                 INNER JOIN operadores o ON o.id = oc.id_operador
                 WHERE oc.id_comisaria = c.id AND o.activo = 1
             )
             ORDER BY c.nombre`
        );
        
        res.json(comisarias);
    } catch (error) {
        console.error('Error obteniendo comisarías disponibles:', error);
        res.status(500).json({ error: 'Error obteniendo comisarías disponibles' });
    }
});

// Reordenar operadores (admin/jefe)
router.put('/reordenar', authMiddleware, checkRole('admin', 'jefe'), async (req, res) => {
    const { orden } = req.body;

    if (!Array.isArray(orden) || orden.length === 0) {
        return res.status(400).json({ error: 'Orden inválido' });
    }

    const normalizado = orden.map((item, idx) => ({
        id: Number(item?.id),
        numero_orden: Number(item?.numero_orden ?? (idx + 1))
    }));

    const invalido = normalizado.some(item =>
        !Number.isInteger(item.id) || item.id <= 0 ||
        !Number.isInteger(item.numero_orden) || item.numero_orden <= 0
    );

    if (invalido) {
        return res.status(400).json({ error: 'Orden inválido' });
    }

    let conn;
    try {
        conn = await db.getConnection();
        await conn.beginTransaction();

        for (const item of normalizado) {
            await conn.execute(
                `UPDATE operadores SET numero_orden = ? WHERE id = ?`,
                [item.numero_orden, item.id]
            );
        }

        await conn.commit();
        res.json({ success: true });
    } catch (error) {
        if (conn) await conn.rollback();
        console.error('Error reordenando operadores:', error);
        res.status(500).json({ error: 'Error reordenando operadores' });
    } finally {
        if (conn) conn.release();
    }
});

// Crear operador (admin/jefe)
router.post('/', authMiddleware, checkRole('admin', 'jefe'), async (req, res) => {
    try {
        const { nombre_completo, numero_orden } = req.body;

        const [result] = await db.execute(
            `INSERT INTO operadores (nombre_completo, numero_orden) VALUES (?, ?)`,
            [nombre_completo, numero_orden || null]
        );

        res.json({ success: true, id: result.insertId });
    } catch (error) {
        console.error('Error creando operador:', error);
        res.status(500).json({ error: 'Error creando operador' });
    }
});

// Actualizar operador (admin/jefe)
router.put('/:id', authMiddleware, checkRole('admin', 'jefe'), async (req, res) => {
    try {
        const { id } = req.params;
        const { nombre_completo, numero_orden } = req.body;

        await db.execute(
            `UPDATE operadores SET nombre_completo = ?, numero_orden = ? WHERE id = ?`,
            [nombre_completo, numero_orden || null, id]
        );

        res.json({ success: true });
    } catch (error) {
        console.error('Error actualizando operador:', error);
        res.status(500).json({ error: 'Error actualizando operador' });
    }
});

// Eliminar operador (admin/jefe)
router.delete('/:id', authMiddleware, checkRole('admin', 'jefe'), async (req, res) => {
    try {
        const { id } = req.params;

        await db.execute(`UPDATE operadores SET activo = 0 WHERE id = ?`, [id]);
        await db.execute(`DELETE FROM operador_comisaria WHERE id_operador = ?`, [id]);

        res.json({ success: true });
    } catch (error) {
        console.error('Error eliminando operador:', error);
        res.status(500).json({ error: 'Error eliminando operador' });
    }
});

// Asignar comisaría a operador (admin/jefe)
router.post('/:id/comisarias', authMiddleware, checkRole('admin', 'jefe'), async (req, res) => {
    try {
        const { id } = req.params;
        const { id_comisaria } = req.body;

        await db.execute(
            `DELETE FROM operador_comisaria
             WHERE id_comisaria = ?
             AND id_operador IN (SELECT id FROM operadores WHERE activo = 0)`,
            [id_comisaria]
        );
        await db.execute(
            `INSERT INTO operador_comisaria (id_operador, id_comisaria) VALUES (?, ?)`,
            [id, id_comisaria]
        );

        res.json({ success: true });
    } catch (error) {
        console.error('Error asignando comisaría:', error);
        res.status(500).json({ error: 'Error asignando comisaría' });
    }
});

// Quitar comisaría de operador (admin/jefe)
router.delete('/:id/comisarias/:id_comisaria', authMiddleware, checkRole('admin', 'jefe'), async (req, res) => {
    try {
        const { id, id_comisaria } = req.params;

        await db.execute(
            `DELETE FROM operador_comisaria WHERE id_operador = ? AND id_comisaria = ?`,
            [id, id_comisaria]
        );

        res.json({ success: true });
    } catch (error) {
        console.error('Error quitando comisaría:', error);
        res.status(500).json({ error: 'Error quitando comisaría' });
    }
});

// PUT /:id/editar-usuario  — admin puede cambiar nombre, apellido, email y/o contraseña
router.put('/:id/editar-usuario', authMiddleware, checkRole('admin', 'jefe'), async (req, res) => {
    try {
        const { id } = req.params;
        const { nombre, apellido, email, contraseña, rol } = req.body;

        // Buscar el id_usuario vinculado a este operador
        const [ops] = await db.execute(
            `SELECT id_usuario FROM operadores WHERE id = ?`, [id]
        );
        if (ops.length === 0 || !ops[0].id_usuario) {
            return res.status(404).json({ error: 'Operador no tiene cuenta de usuario vinculada' });
        }
        const id_usuario = ops[0].id_usuario;

        // Construir la query de UPDATE dinámicamente
        const setClauses = [];
        const params     = [];

        if (nombre)   { setClauses.push('nombre = ?');   params.push(nombre); }
        if (apellido) { setClauses.push('apellido = ?'); params.push(apellido); }
        if (email)    { setClauses.push('email = ?');    params.push(email); }
        if (rol && ['operador','oficial','jefe','descarga','filtrador','analisis'].includes(rol)) {
            setClauses.push('rol = ?');
            params.push(rol);
        }
        if (contraseña && contraseña.trim().length >= 6) {
            const bcrypt = require('bcrypt');
            const hash = await bcrypt.hash(contraseña, 10);
            setClauses.push('contraseña = ?');
            params.push(hash);
        }

        if (setClauses.length === 0) {
            return res.status(400).json({ error: 'No hay campos para actualizar' });
        }

        params.push(id_usuario);
        await db.execute(
            `UPDATE usuarios SET ${setClauses.join(', ')} WHERE id_usuario = ?`,
            params
        );

        res.json({ success: true });
    } catch (error) {
        if (error.code === 'ER_DUP_ENTRY') {
            return res.status(409).json({ error: 'Ese email ya está en uso' });
        }
        console.error('Error editando usuario:', error);
        res.status(500).json({ error: 'Error editando usuario' });
    }
});

// ─── Todos los operadores con comisarías (para el modal de colaboración) ────
// GET /operadores/todos-con-comisarias — accesible por cualquier usuario autenticado
router.get('/todos-con-comisarias', authMiddleware, async (req, res) => {
    try {
        const [operadores] = await db.execute(
            `SELECT o.id, o.nombre_completo,
                    CONCAT(u.nombre,' ',u.apellido) AS usuario_nombre
             FROM operadores o
             LEFT JOIN usuarios u ON o.id_usuario = u.id_usuario
             WHERE o.activo = 1
             ORDER BY o.nombre_completo`
        );

        for (const op of operadores) {
            const [comisarias] = await db.execute(
                `SELECT c.id, c.nombre
                 FROM comisarias c
                 INNER JOIN operador_comisaria oc ON c.id = oc.id_comisaria
                 WHERE oc.id_operador = ?
                 ORDER BY c.nombre`,
                [op.id]
            );
            op.comisarias = comisarias;
        }

        res.json(operadores);
    } catch (error) {
        console.error('Error obteniendo todos los operadores con comisarías:', error);
        res.status(500).json({ error: 'Error obteniendo datos' });
    }
});

// ─── Obtener colaboraciones activas de un operador ───────────────────────────
// GET /:id/colaboraciones  (el operador ve las suyas, admin/jefe ven cualquiera)
router.get('/:id/colaboraciones', authMiddleware, async (req, res) => {
    try {
        const { id } = req.params;
        const [rows] = await db.execute(
            `SELECT oc.id, oc.id_colaborador, oc.id_destino, oc.fecha_inicio,
                    o.nombre_completo AS nombre_destino
             FROM operador_colaboraciones oc
             INNER JOIN operadores o ON oc.id_destino = o.id
             WHERE oc.id_colaborador = ? AND oc.activo = 1
             ORDER BY o.nombre_completo`,
            [id]
        );
        res.json(rows);
    } catch (error) {
        console.error('Error obteniendo colaboraciones:', error);
        res.status(500).json({ error: 'Error obteniendo colaboraciones' });
    }
});

// ─── Agregar colaboración ────────────────────────────────────────────────────
// POST /:id/colaboraciones  — el propio operador activa colaboración
router.post('/:id/colaboraciones', authMiddleware, async (req, res) => {
    try {
        const { id } = req.params;          // id_colaborador (yo)
        const { id_destino } = req.body;    // id del operador al que colaboro

        if (!id_destino) {
            return res.status(400).json({ error: 'id_destino es requerido' });
        }
        if (String(id) === String(id_destino)) {
            return res.status(400).json({ error: 'No podés colaborarte a vos mismo' });
        }

        // Verificar que el destino existe
        const [ops] = await db.execute(
            `SELECT id FROM operadores WHERE id = ? AND activo = 1`, [id_destino]
        );
        if (ops.length === 0) return res.status(404).json({ error: 'Operador destino no encontrado' });

        await db.execute(
            `INSERT INTO operador_colaboraciones (id_colaborador, id_destino, activo)
             VALUES (?, ?, 1)
             ON DUPLICATE KEY UPDATE activo = 1`,
            [id, id_destino]
        );

        res.json({ success: true });
    } catch (error) {
        console.error('Error agregando colaboración:', error);
        res.status(500).json({ error: 'Error agregando colaboración' });
    }
});

// ─── Eliminar colaboración ───────────────────────────────────────────────────
// DELETE /:id/colaboraciones/:id_destino
router.delete('/:id/colaboraciones/:id_destino', authMiddleware, async (req, res) => {
    try {
        const { id, id_destino } = req.params;
        await db.execute(
            `UPDATE operador_colaboraciones SET activo = 0
             WHERE id_colaborador = ? AND id_destino = ?`,
            [id, id_destino]
        );
        res.json({ success: true });
    } catch (error) {
        console.error('Error eliminando colaboración:', error);
        res.status(500).json({ error: 'Error eliminando colaboración' });
    }
});

// POST /ejecutar-downloader — Ejecutar MPF Downloader (analisis, descarga, jefe, admin, oficial)
router.post('/ejecutar-downloader', authMiddleware, checkRole('admin', 'jefe', 'oficial', 'analisis', 'descarga'), (req, res) => {
    try {
        const { exec } = require('child_process');
        const programPath = 'Z:\\PROGRAMA DE DESCARGAS DE DENUNCIAS\\MPF Downloader\\MPF Downloader V.2.0.exe';
        
        // Ejecutar el programa en background
        exec(`"${programPath}"`, { windowsHide: false }, (error, stdout, stderr) => {
            if (error) {
                console.error('Error ejecutando MPF Downloader:', error);
                return res.status(500).json({ error: 'Error ejecutando el programa', details: error.message });
            }
            console.log('✅ MPF Downloader ejecutado por usuario:', req.user.id_usuario);
        });
        
        // Responder inmediatamente sin esperar
        res.json({ success: true, message: 'Programa iniciado' });
    } catch (error) {
        console.error('Error en ejecutar-downloader:', error);
        res.status(500).json({ error: 'Error interno del servidor' });
    }
});

// DEBUG: GET /debug-permisos/:id_usuario — Ver permisos guardados para un usuario
router.get('/debug-permisos/:id_usuario', authMiddleware, async (req, res) => {
    try {
        const { id_usuario } = req.params;
        const [usuarios] = await db.execute(
            `SELECT id_usuario, nombre, apellido, rol, permisos FROM usuarios WHERE id_usuario = ?`,
            [id_usuario]
        );
        if (usuarios.length === 0) {
            return res.status(404).json({ error: 'Usuario no encontrado' });
        }
        const usuario = usuarios[0];
        res.json({
            id_usuario: usuario.id_usuario,
            nombre: usuario.nombre,
            apellido: usuario.apellido,
            rol: usuario.rol,
            permisos_raw: usuario.permisos,
            permisos_parsed: usuario.permisos ? JSON.parse(usuario.permisos) : null
        });
    } catch (error) {
        console.error('Error en debug-permisos:', error);
        res.status(500).json({ error: 'Error interno' });
    }
});

module.exports = router;
