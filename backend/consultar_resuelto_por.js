const mysql = require('mysql2/promise');

const dbConfig = {
  host: '192.168.1.85',
  user: 'appuser',
  password: '7895123654',
  database: 'estadistica_delitos',
  port: 3306,
};

async function consultarResueltoPor() {
  const conn = await mysql.createConnection(dbConfig);
  
  console.log('\n=== VALORES ÚNICOS DE resuelto_por ===\n');
  
  // Obtener valores únicos
  const [rows] = await conn.execute(`
    SELECT DISTINCT resuelto_por, COUNT(*) as cantidad
    FROM hechos_qgis 
    WHERE resuelto_por IS NOT NULL 
    AND resuelto_por != ''
    AND activo_en_dbf = 1
    GROUP BY resuelto_por
    ORDER BY cantidad DESC
  `);
  
  console.log('Valores encontrados:');
  rows.forEach(row => {
    console.log(`  "${row.resuelto_por}" -> ${row.cantidad} registros`);
  });
  
  console.log('\n=== EJEMPLOS DE REGISTROS CON hecho_resuelto Y resuelto_por ===\n');
  
  // Obtener algunos ejemplos
  const [ejemplos] = await conn.execute(`
    SELECT 
      nro_imagen_sumario,
      hecho_resuelto,
      resuelto_por
    FROM hechos_qgis 
    WHERE resuelto_por IS NOT NULL 
    AND resuelto_por != ''
    AND activo_en_dbf = 1
    LIMIT 20
  `);
  
  console.log('Ejemplos de registros:');
  ejemplos.forEach(ej => {
    console.log(`  Sumario: ${ej.nro_imagen_sumario || 'N/A'}`);
    console.log(`    hecho_resuelto: "${ej.hecho_resuelto || 'NULL'}"`);
    console.log(`    resuelto_por:   "${ej.resuelto_por || 'NULL'}"`);
    console.log('');
  });
  
  await conn.end();
}

consultarResueltoPor().catch(err => {
  console.error('Error:', err);
  process.exit(1);
});
