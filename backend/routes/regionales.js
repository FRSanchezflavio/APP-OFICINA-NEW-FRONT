const express = require('express');
const db = require('../config/database');
const { authMiddleware } = require('../middleware/auth');

const router = express.Router();

// Obtener todas las regionales
router.get('/', authMiddleware, async (req, res) => {
    try {
        const [regionales] = await db.execute(
            'SELECT * FROM regionales ORDER BY id_regional'
        );
        res.json(regionales);
    } catch (error) {
        console.error('Error obteniendo regionales:', error);
        res.status(500).json({ error: 'Error obteniendo regionales' });
    }
});

// Obtener todas las comisarías activas
router.get('/comisarias', async (req, res) => {
    try {
        const [comisarias] = await db.execute(
            'SELECT * FROM comisarias WHERE activa = 1 ORDER BY nombre'
        );
        res.json(comisarias);
    } catch (error) {
        console.error('Error obteniendo comisarías:', error);
        res.status(500).json({ error: 'Error obteniendo comisarías' });
    }
});

// Obtener comisarías por regional
router.get('/:id_regional/comisarias', authMiddleware, async (req, res) => {
    try {
        const { id_regional } = req.params;
        const [comisarias] = await db.execute(
            'SELECT * FROM comisarias WHERE id_regional = ? AND activa = 1 ORDER BY nombre',
            [id_regional]
        );
        res.json(comisarias);
    } catch (error) {
        console.error('Error obteniendo comisarías:', error);
        res.status(500).json({ error: 'Error obteniendo comisarías' });
    }
});

module.exports = router;
