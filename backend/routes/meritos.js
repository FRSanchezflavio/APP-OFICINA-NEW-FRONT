const express = require('express');
const db = require('../config/database');
const { authMiddleware, checkRole } = require('../middleware/auth');

const router = express.Router();

const TIPOS_MERITO = [
    'COLABORACION_DENUNCIA',
    'COLABORACION_ALLANAMIENTO',
    'CHOFER',
    'TRASLADO_DETENIDOS',
    'CUARTELERO',
    'COBERTURA_GUARDIA',
    'ORDEN_SERVICIO',
    'LOGISTICA',
    'CAPACITACION',
    'CARGA_COLABORACION',
    'OTRO'
];

const LABEL_TIPO = {
    COLABORACION_DENUNCIA:    'Colaboración en denuncias',
    COLABORACION_ALLANAMIENTO:'Colaboración en allanamientos',
    CHOFER:                   'Chofer',
    TRASLADO_DETENIDOS:       'Traslado de detenidos',
    CUARTELERO:               'Cuartelero',
    COBERTURA_GUARDIA:        'Cobertura de guardia',
    ORDEN_SERVICIO:           'Orden de servicio',
    LOGISTICA:                'Logística',
    CAPACITACION:             'Capacitación',
    CARGA_COLABORACION:       'Carga como colaborador',
    OTRO:                     'Otro'
};

// GET /api/meritos/tipos — lista de tipos disponibles
router.get('/tipos', authMiddleware, (req, res) => {
    res.json(Object.entries(LABEL_TIPO).map(([value, label]) => ({ value, label })));
});

// POST /api/meritos — cargar un nuevo mérito (jefe, oficial, admin)
router.post('/', authMiddleware, checkRole('admin', 'jefe', 'oficial'), async (req, res) => {
    try {
        const { id_operador, tipo, descripcion, fecha, hora } = req.body;

        if (!id_operador || !tipo || !fecha || !hora) {
            return res.status(400).json({ error: 'id_operador, tipo, fecha y hora son requeridos' });
        }
        if (!TIPOS_MERITO.includes(tipo)) {
            return res.status(400).json({ error: 'Tipo de mérito inválido' });
        }

        const [result] = await db.execute(
            `INSERT INTO meritos (id_operador, tipo, descripcion, fecha, hora, tokens, cargado_por)
             VALUES (?, ?, ?, ?, ?, 1, ?)`,
            [id_operador, tipo, descripcion || null, fecha, hora, req.user.id_usuario]
        );

        res.json({ success: true, id: result.insertId });
    } catch (error) {
        console.error('Error cargando mérito:', error);
        res.status(500).json({ error: 'Error cargando mérito' });
    }
});

// GET /api/meritos/operador/:id — méritos de un operador
// Admin/jefe: puede ver cualquiera. Operador: solo los suyos.
router.get('/operador/:id', authMiddleware, async (req, res) => {
    try {
        const { id } = req.params;
        const { rol, id_usuario } = req.user;

        if (!['admin', 'jefe'].includes(rol)) {
            // Verificar que el operador le pertenezca
            const [op] = await db.execute(
                `SELECT id FROM operadores WHERE id = ? AND id_usuario = ?`,
                [id, id_usuario]
            );
            if (op.length === 0) {
                return res.status(403).json({ error: 'Acceso denegado' });
            }
        }

        const [meritos] = await db.execute(
            `SELECT m.*,
                    CONCAT(u.nombre, ' ', u.apellido) AS cargado_por_nombre
             FROM meritos m
             LEFT JOIN usuarios u ON m.cargado_por = u.id_usuario
             WHERE m.id_operador = ?
             ORDER BY m.fecha DESC, m.hora DESC`,
            [id]
        );

        meritos.forEach(m => { m.tipo_label = LABEL_TIPO[m.tipo] || m.tipo; });

        // Resumen por tipo
        const resumenTipo = {};
        TIPOS_MERITO.forEach(t => { resumenTipo[t] = 0; });
        meritos.forEach(m => {
            if (resumenTipo[m.tipo] !== undefined) resumenTipo[m.tipo]++;
            else resumenTipo.OTRO = (resumenTipo.OTRO || 0) + 1;
        });

        res.json({
            meritos,
            total_tokens: meritos.length,
            resumen_tipo: Object.entries(resumenTipo)
                .filter(([, v]) => v > 0)
                .map(([tipo, cantidad]) => ({ tipo, label: LABEL_TIPO[tipo], cantidad }))
                .sort((a, b) => b.cantidad - a.cantidad)
        });
    } catch (error) {
        console.error('Error obteniendo méritos:', error);
        res.status(500).json({ error: 'Error obteniendo méritos' });
    }
});

// DELETE /api/meritos/:id — eliminar un mérito (solo admin/jefe)
router.delete('/:id', authMiddleware, checkRole('admin', 'jefe'), async (req, res) => {
    try {
        await db.execute(`DELETE FROM meritos WHERE id = ?`, [req.params.id]);
        res.json({ success: true });
    } catch (error) {
        console.error('Error eliminando mérito:', error);
        res.status(500).json({ error: 'Error eliminando mérito' });
    }
});

module.exports = router;
