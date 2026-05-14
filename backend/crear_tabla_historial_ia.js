const mysql = require('mysql2/promise');
const fs = require('fs');
require('dotenv').config();

async function crearTabla() {
    let connection;

    try {
        connection = await mysql.createConnection({
            host: process.env.DB_HOST,
            user: process.env.DB_USER,
            password: process.env.DB_PASSWORD,
            database: process.env.DB_NAME,
            port: process.env.DB_PORT
        });

        console.log('Conectado a la base de datos...');

        const sql = fs.readFileSync('./sql/crear_historial_analisis_ia.sql', 'utf8');
        console.log('Ejecutando SQL...');

        // Ejecutar cada statement por separado
        const statements = sql.split(';').filter(stmt => stmt.trim().length > 0);

        for (const statement of statements) {
            if (statement.trim()) {
                await connection.execute(statement);
                console.log('Statement ejecutado:', statement.substring(0, 50) + '...');
            }
        }

        console.log('✅ Tabla historial_analisis_ia creada exitosamente!');

    } catch (error) {
        console.error('❌ Error creando tabla:', error);
    } finally {
        if (connection) {
            await connection.end();
        }
    }
}

crearTabla();