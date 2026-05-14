const express = require('express');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const db = require('../config/database');

const router = express.Router();

// Login
router.post('/login', async (req, res) => {
    try {
        const { email, contraseña } = req.body;

        if (!email || !contraseña) {
            return res.status(400).json({ error: 'Email y contraseña son requeridos' });
        }

        const [usuarios] = await db.execute(
            `SELECT u.*,
                    o.id   AS id_operador,
                    o.nombre_completo AS operador_nombre
             FROM usuarios u
             LEFT JOIN operadores o ON o.id_usuario = u.id_usuario AND o.activo = 1
             WHERE u.email = ? AND u.activo = 1`,
            [email]
        );

        if (usuarios.length === 0) {
            return res.status(401).json({ error: 'Credenciales inválidas' });
        }

        const usuario = usuarios[0];
        const passwordValido = await bcrypt.compare(contraseña, usuario.contraseña);

        if (!passwordValido) {
            return res.status(401).json({ error: 'Credenciales inválidas' });
        }

        const token = jwt.sign(
            {
                id_usuario:  usuario.id_usuario,
                email:       usuario.email,
                rol:         usuario.rol,
                nombre:      usuario.nombre,
                apellido:    usuario.apellido,
                id_operador: usuario.id_operador || null
            },
            process.env.JWT_SECRET,
            { expiresIn: '8h' }
        );

        let permisos = null;
        try {
            permisos = usuario.permisos ? JSON.parse(usuario.permisos) : null;
        } catch (parseError) {
            console.warn('Error parseando permisos del usuario:', parseError);
            permisos = null;
        }

        res.json({
            token,
            usuario: {
                id_usuario:      usuario.id_usuario,
                nombre:          usuario.nombre,
                apellido:        usuario.apellido,
                email:           usuario.email,
                rol:             usuario.rol,
                id_operador:     usuario.id_operador || null,
                operador_nombre: usuario.operador_nombre || null,
                permisos:        permisos
            }
        });
    } catch (error) {
        console.error('Error en login:', error);
        res.status(500).json({ error: 'Error en el servidor' });
    }
});

// 🔧 ENDPOINT TEMPORAL PARA DESARROLLO - Obtener token admin sin contraseña
// ⚠️  REMOVER EN PRODUCCIÓN ⚠️
router.get('/dev-token', async (req, res) => {
    try {
        // Buscar el primer usuario admin activo
        const [usuarios] = await db.execute(
            'SELECT * FROM usuarios WHERE rol = "admin" AND activo = 1 LIMIT 1'
        );

        if (usuarios.length === 0) {
            return res.status(404).json({ error: 'No hay usuarios admin activos' });
        }

        const usuario = usuarios[0];

        const token = jwt.sign(
            {
                id_usuario: usuario.id_usuario,
                email: usuario.email,
                rol: usuario.rol,
                nombre: usuario.nombre,
                apellido: usuario.apellido
            },
            process.env.JWT_SECRET,
            { expiresIn: '24h' } // Token válido por 24 horas para desarrollo
        );

        res.json({
            token,
            usuario: {
                id_usuario: usuario.id_usuario,
                nombre: usuario.nombre,
                apellido: usuario.apellido,
                email: usuario.email,
                rol: usuario.rol
            },
            mensaje: '🔧 Token de desarrollo - REMOVER este endpoint en producción'
        });
    } catch (error) {
        console.error('Error obteniendo token de desarrollo:', error);
        res.status(500).json({ error: 'Error en el servidor' });
    }
});

module.exports = router;
