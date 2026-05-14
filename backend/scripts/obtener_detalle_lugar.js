const db = require('../config/database');

async function obtenerDetallesLugar() {
    try {
        const [rows] = await db.query(`
            SELECT DISTINCT detalle_lugar 
            FROM hechos_qgis 
            WHERE detalle_lugar IS NOT NULL 
              AND detalle_lugar != ''
            ORDER BY detalle_lugar
        `);

        console.log('\n=== VALORES ÚNICOS DE DETALLE_LUGAR ===\n');
        console.log('Total valores únicos:', rows.length);
        console.log('\nListado:');
        
        const valores = rows.map(r => r.detalle_lugar);
        valores.forEach(v => console.log(v));
        
        console.log('\n=== ARRAY PARA CÓDIGO ===\n');
        console.log(JSON.stringify(valores, null, 2));
        
        process.exit(0);
    } catch (error) {
        console.error('Error:', error);
        process.exit(1);
    }
}

obtenerDetallesLugar();
