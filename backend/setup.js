#!/usr/bin/env node

// Script de setup automático - Genera token y configura todo
const fs = require('fs');
const path = require('path');
const jwt = require('jsonwebtoken');
require('dotenv').config();

async function setupCompleto() {
    console.log('🚀 Setup automático de notificaciones...\n');

    try {
        // 1. Generar token válido
        console.log('1️⃣ Generando token de admin...');
        const token = jwt.sign(
            {
                id_usuario: 1,
                email: 'admin@admin.com',
                rol: 'admin',
                nombre: 'Admin',
                apellido: 'Sistema'
            },
            process.env.JWT_SECRET,
            { expiresIn: '24h' }
        );
        console.log('   ✅ Token generado\n');

        // 2. Actualizar scripts con el token
        console.log('2️⃣ Actualizando scripts...');
        const archivos = [
            'probar_notificaciones.js',
            'detectar_nuevos_hechos.js',
            'test_notificaciones.js'
        ];

        for (const archivo of archivos) {
            const ruta = path.join(__dirname, archivo);
            if (!fs.existsSync(ruta)) {
                console.log(`   ⚠️  ${archivo} no encontrado, saltando...`);
                continue;
            }

            let contenido = fs.readFileSync(ruta, 'utf8');
            const tokenPattern = /Bearer [A-Za-z0-9._-]+/g;
            contenido = contenido.replace(tokenPattern, `Bearer ${token}`);
            fs.writeFileSync(ruta, contenido);
            console.log(`   ✅ ${archivo}`);
        }

        console.log('\n✅ Setup completado exitosamente!\n');
        console.log('🧪 Ahora puedes probar:');
        console.log('   node probar_notificaciones.js\n');

    } catch (error) {
        console.error('❌ Error en setup:', error.message);
        process.exit(1);
    }
}

setupCompleto();