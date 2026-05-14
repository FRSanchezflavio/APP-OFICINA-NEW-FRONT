require('dotenv').config({ path: require('path').join(__dirname, '../.env') });
const db = require('../config/database');

async function run() {
    await db.execute(`
        CREATE TABLE IF NOT EXISTS notificaciones_operadores (
            id                   INT AUTO_INCREMENT PRIMARY KEY,
            id_operador          INT NOT NULL,
            id_usuario_remitente INT DEFAULT NULL,
            tipo                 ENUM('ERRORES_CARGA','DENUNCIAS_SIN_CARGAR','HECHOS_DELICTIVOS','OTRO') NOT NULL,
            titulo               VARCHAR(255) NOT NULL,
            mensaje              TEXT DEFAULT NULL,
            datos_json           JSON DEFAULT NULL,
            estado               ENUM('pendiente','vista','confirmada','desestimada') DEFAULT 'pendiente',
            razon_respuesta      TEXT DEFAULT NULL,
            created_at           TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at           TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            INDEX idx_operador (id_operador),
            INDEX idx_estado   (estado)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    `);
    console.log('✅ Tabla notificaciones_operadores creada OK');
    process.exit(0);
}
run().catch(e => { console.error('❌', e.message); process.exit(1); });
