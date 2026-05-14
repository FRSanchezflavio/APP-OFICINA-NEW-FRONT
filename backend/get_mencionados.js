const mysql = require('mysql2/promise');

async function getData() {
  const conn = await mysql.createConnection({
    host: '192.168.1.85',
    user: 'appuser',
    password: '7895123654',
    database: 'estadistica_delitos',
    port: 3306
  });
  const query = `SELECT mencionado FROM hechos_qgis WHERE id_comisaria = 56 AND NOT (UPPER(REPLACE(mencionado, '.', '')) REGEXP '.*(SUJ|SJ|AUT|AUTORES|AUTOR|MASC|FEM).*(DES|DESC|DESCONOCID|CONSTA).*|.*(DES|DESC|DESCONOCID|CONSTA).*(SUJ|SJ|AUT|AUTORES|AUTOR|MASC|FEM).*|^UN[[:space:]]+TAL\$' AND UPPER(REPLACE(mencionado, '.', '')) NOT REGEXP '^(UN[[:space:]]+TAL[[:space:]]+)?([A-ZÁÉÍÓÚÑ]{3,},[[:space:]]*[A-ZÁÉÍÓÚÑ]{3,}([[:space:]]+[A-ZÁÉÍÓÚÑ]{3,})*|[A-ZÁÉÍÓÚÑ]{3,}[[:space:]]+[A-ZÁÉÍÓÚÑ]{3,})') AND UPPER(REPLACE(mencionado, '.', '')) REGEXP '^(UN[[:space:]]+TAL[[:space:]]+)?([A-ZÁÉÍÓÚÑ]{3,},[[:space:]]*[A-ZÁÉÍÓÚÑ]{3,}([[:space:]]+[A-ZÁÉÍÓÚÑ]{3,})*|[A-ZÁÉÍÓÚÑ]{3,}[[:space:]]+[A-ZÁÉÍÓÚÑ]{3,})'`;
  const [rows] = await conn.execute(query);
  console.log('Total registros:', rows.length);
  // Filtrar para remover aquellos con palabras de desconocido
  const cleanRows = rows.filter(r => !/(SUJ|SJ|AUT|AUTORES|AUTOR|MASC|FEM|DES|DESC|DESCONOCID|CONSTA)/i.test(r.mencionado));
  console.log('Registros limpios:', cleanRows.length);
  // Contar frecuencias
  const counts = {};
  cleanRows.forEach(row => {
    const m = row.mencionado.toUpperCase().replace(/\./g, '').trim();
    counts[m] = (counts[m] || 0) + 1;
  });
  const sorted = Object.entries(counts).sort((a,b) => b[1] - a[1]).slice(0, 50); // Top 50
  console.log('Top mencionados limpios:', sorted.slice(0, 10));
  await conn.end();
  return sorted;
}

getData().then(data => {
  // Prompt reducido
  const prompt = `Analiza esta lista de nombres mencionados en delitos (ya filtrados, solo nombres reales, con conteos). Genera una lista de máximo 10 nombres únicos, agrupando variaciones similares (ej. "JUAN PEREZ" y "UN TAL JUAN PEREZ" son el mismo). Incluye contador total. Ordena por frecuencia.

Datos (top 50): ${JSON.stringify(data)}

Respuesta: Lista numerada, ej. 1. Nombre Completo (contador)`;
  console.log('Prompt para IA (truncado):', prompt.substring(0, 1000));
  // Usar subagent
}).catch(console.error);