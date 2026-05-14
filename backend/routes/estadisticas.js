const express = require("express");
const db = require("../config/database");
const { authMiddleware } = require("../middleware/auth");
const { default: ModelClient, isUnexpected } = require("@azure-rest/ai-inference");
const { AzureKeyCredential } = require("@azure/core-auth");
require('dotenv').config();

const router = express.Router();

// Helper: Calcular período anterior basado en desde/hasta
function calcularPeriodoAnterior(desde, hasta) {
  const fechaDesde = new Date(desde + "T00:00:00");
  const fechaHasta = new Date(hasta + "T00:00:00");
  const diferenciaDias =
    Math.round((fechaHasta - fechaDesde) / (1000 * 60 * 60 * 24)) + 1;

  const esMismoMes =
    fechaDesde.getFullYear() === fechaHasta.getFullYear() &&
    fechaDesde.getMonth() === fechaHasta.getMonth();
  const ultimoDiaMesHasta = new Date(
    fechaHasta.getFullYear(),
    fechaHasta.getMonth() + 1,
    0
  ).getDate();
  const esMesCompleto =
    esMismoMes &&
    fechaDesde.getDate() === 1 &&
    fechaHasta.getDate() === ultimoDiaMesHasta;

  const esMismoAnio = fechaDesde.getFullYear() === fechaHasta.getFullYear();
  const esAnioCompleto =
    esMismoAnio &&
    fechaDesde.getMonth() === 0 &&
    fechaDesde.getDate() === 1 &&
    fechaHasta.getMonth() === 11 &&
    fechaHasta.getDate() === 31;
  const esAnioEnCurso =
    esMismoAnio && fechaDesde.getMonth() === 0 && fechaDesde.getDate() === 1;

  // Detectar períodos naturales:
  // - Anual completo: 1 de enero al 31 de diciembre => año calendario anterior completo
  // - Anual en curso (YTD): 1 de enero a una fecha del mismo año => mismo tramo del año anterior
  // - Mensual completo: día 1 al último día del mismo mes => mes calendario anterior completo
  // - Semanal: desde es lunes y duración <= 7 => periodo anterior = semana calendario anterior (Lun-Dom)

  const esSemanal = fechaDesde.getDay() === 1 && diferenciaDias <= 7; // 1 = Lunes

  if (esAnioCompleto) {
    const anteriorDesde = new Date(fechaDesde);
    anteriorDesde.setFullYear(anteriorDesde.getFullYear() - 1);
    anteriorDesde.setMonth(0);
    anteriorDesde.setDate(1);

    const anteriorHasta = new Date(fechaDesde);
    anteriorHasta.setDate(0); // Último día del año anterior (31/12 del año previo)

    return {
      desde: anteriorDesde.toISOString().split("T")[0],
      hasta: anteriorHasta.toISOString().split("T")[0],
    };
  }

  if (esAnioEnCurso) {
    const anteriorDesde = new Date(fechaDesde);
    anteriorDesde.setFullYear(anteriorDesde.getFullYear() - 1);

    const anteriorHasta = new Date(fechaHasta);
    anteriorHasta.setFullYear(anteriorHasta.getFullYear() - 1);

    return {
      desde: anteriorDesde.toISOString().split("T")[0],
      hasta: anteriorHasta.toISOString().split("T")[0],
    };
  }

  if (esMesCompleto) {
    const anteriorDesde = new Date(fechaDesde);
    anteriorDesde.setMonth(anteriorDesde.getMonth() - 1);
    anteriorDesde.setDate(1);

    const anteriorHasta = new Date(fechaDesde);
    anteriorHasta.setDate(0); // Último día del mes anterior

    return {
      desde: anteriorDesde.toISOString().split("T")[0],
      hasta: anteriorHasta.toISOString().split("T")[0],
    };
  }

  if (esSemanal) {
    // Semana anterior completa: desde (lunes-7) hasta (lunes-1 -> domingo)
    const anteriorHasta = new Date(fechaDesde);
    anteriorHasta.setDate(anteriorHasta.getDate() - 1); // domingo anterior

    const anteriorDesde = new Date(anteriorHasta);
    anteriorDesde.setDate(anteriorDesde.getDate() - 6); // lunes anterior

    return {
      desde: anteriorDesde.toISOString().split("T")[0],
      hasta: anteriorHasta.toISOString().split("T")[0],
    };
  }

  // Default: tramo inmediatamente anterior con misma duración
  const anteriorHasta = new Date(fechaDesde);
  anteriorHasta.setDate(anteriorHasta.getDate() - 1);

  const anteriorDesde = new Date(anteriorHasta);
  anteriorDesde.setDate(anteriorDesde.getDate() - diferenciaDias + 1);

  return {
    desde: anteriorDesde.toISOString().split("T")[0],
    hasta: anteriorHasta.toISOString().split("T")[0],
  };
}

// Helper: parsear parámetro id_comisarias (acepta array, valor único o CSV '1,2,3')
function parseComisariasParam(val) {
  if (!val) return null;
  if (Array.isArray(val)) return val;
  if (typeof val === 'string' && val.includes(',')) {
    return val.split(',').map(s => s.trim()).filter(Boolean);
  }
  return [val];
}
// Filtro global para Estadísticas Avanzadas:
// - Excluir HALLAZGO
// - Excluir 189_BIS
// - Permitir ESTAFA solo cuando modus_operandi = CUENTO_DEL_TIO
const SQL_FILTRO_DELITOS_AVANZADA = `
  AND UPPER(REPLACE(REPLACE(COALESCE(delito_cometido, ''), '-', ' '), '_', ' ')) NOT LIKE '%HALLAZGO%'
  AND UPPER(REPLACE(REPLACE(COALESCE(delito_cometido, ''), '-', ' '), '_', ' ')) NOT LIKE '%189 BIS%'
  AND (
    UPPER(REPLACE(REPLACE(COALESCE(delito_cometido, ''), '-', ' '), '_', ' ')) NOT LIKE '%ESTAFA%'
    OR UPPER(TRIM(COALESCE(modus_operandi, ''))) = 'CUENTO_DEL_TIO'
  )
`;

// Helper: Obtener estadísticas de resumen
async function getResumenStats(alcance, id_regional, id_comisarias, desde, hasta, excludeEstafas = false, delitos = null, modalidades = null, elemento = null) {
  // Construir filtro WHERE según alcance
  let whereClause = `WHERE activo_en_dbf = 1 AND fecha_delito_date BETWEEN ? AND ?`;
  let params = [desde, hasta];

  if (alcance === "comisaria" && id_comisarias && id_comisarias.length > 0) {
    if (id_comisarias.length === 1) {
      whereClause += ` AND id_comisaria = ?`;
      params.push(id_comisarias[0]);
    } else {
      // Múltiples comisarias
      const placeholders = id_comisarias.map(() => '?').join(',');
      whereClause += ` AND id_comisaria IN (${placeholders})`;
      params.push(...id_comisarias);
    }
  } else if (alcance === "regional" && id_regional) {
    whereClause += ` AND id_comisaria IN (SELECT id FROM comisarias WHERE id_regional = ?)`;
    params.push(id_regional);
  }
  whereClause += SQL_FILTRO_DELITOS_AVANZADA;

  // Agregar filtro de estafas si se requiere
  if (excludeEstafas) {
    whereClause += ` AND UPPER(delito_cometido) NOT LIKE '%ESTAFA%'`;
  }

  // Filtrar por delitos (lista o csv)
  if (delitos) {
    const delitosArray = Array.isArray(delitos) ? delitos : (typeof delitos === 'string' ? delitos.split(',').map(s => s.trim()).filter(Boolean) : []);
    if (delitosArray.length > 0) {
      // Comparar sobre el delito "limpio" (sin prefijo numérico) por igualdad
      const clauses = delitosArray.map(() => "UPPER(TRIM(REGEXP_REPLACE(delito_cometido, '^[0-9]+-', ''))) = ?").join(' OR ');
      whereClause += ` AND (${clauses})`;
      params.push(...delitosArray.map(d => d.toUpperCase()));
    }
  }

  // Filtrar por modalidades (modus_operandi)
  if (modalidades) {
    const modArray = Array.isArray(modalidades) ? modalidades : (typeof modalidades === 'string' ? modalidades.split(',').map(s => s.trim()).filter(Boolean) : []);
    if (modArray.length > 0) {
      const clauses = modArray.map(() => 'UPPER(modus_operandi) LIKE ?').join(' OR ');
      whereClause += ` AND (${clauses})`;
      params.push(...modArray.map(m => `%${m.toUpperCase()}%`));
    }
  }

  // Filtrar por elemento sustraído
  if (elemento) {
    const elems = Array.isArray(elemento) ? elemento : (typeof elemento === 'string' ? elemento.split(',').map(s => s.trim()).filter(Boolean) : []);
    if (elems.length > 0) {
      const clauses = elems.map(() => 'UPPER(elemento_sustraido) LIKE ?').join(' OR ');
      whereClause += ` AND (${clauses})`;
      params.push(...elems.map(e => `%${e.toUpperCase()}%`));
    }
  }

  // Total de hechos
  const [totalResult] = await db.execute(
    `SELECT COUNT(*) as total FROM hechos_qgis ${whereClause}`,
    params
  );

  // Denuncias
  const [denunciasResult] = await db.execute(
    `SELECT COUNT(*) as total FROM hechos_qgis ${whereClause} 
             AND (UPPER(nro_imagen_sumario) LIKE 'D-%' OR UPPER(nro_imagen_sumario) LIKE 'IMG.D%')
             AND (id_allanamiento IS NULL OR id_allanamiento = '')`,
    params
  );

  // Procedimientos
  const [procedimientosResult] = await db.execute(
    `SELECT COUNT(*) as total FROM hechos_qgis ${whereClause}
             AND (UPPER(nro_imagen_sumario) LIKE 'A-%' OR UPPER(nro_imagen_sumario) LIKE 'EXCEL%' 
                  OR UPPER(nro_imagen_sumario) LIKE 'MEMORANDUM%' OR UPPER(nro_imagen_sumario) LIKE 'IMG.A%'
                  OR (id_allanamiento IS NOT NULL AND id_allanamiento != ''))`,
    params
  );

  // Resueltos
  const [resueltosResult] = await db.execute(
    `SELECT COUNT(*) as total FROM hechos_qgis ${whereClause}
             AND (UPPER(TRIM(hecho_resuelto)) = 'SI' OR UPPER(TRIM(hecho_resuelto)) = 'PARCIALMENTE')`,
    params
  );

  // Errores (sin editar manualmente)
  const [erroresResult] = await db.execute(
    `SELECT COUNT(*) as total FROM hechos_qgis ${whereClause}
             AND (editado_manualmente IS NULL OR editado_manualmente = 0)
             AND ((nro_imagen_sumario IS NULL OR nro_imagen_sumario = '') 
                  AND (id_allanamiento IS NULL OR id_allanamiento = '')
                  OR (fecha_delito IS NULL OR fecha_delito = ''))`,
    params
  );

  return {
    total: totalResult[0].total,
    denuncias: denunciasResult[0].total,
    procedimientos: procedimientosResult[0].total,
    resueltos: resueltosResult[0].total,
    errores: erroresResult[0].total,
  };
}

// Helper: Obtener datos para informe de análisis criminal
async function getDatosInforme(alcance, id_regional, id_comisarias, desde, hasta) {
  let whereClause = `WHERE activo_en_dbf = 1 AND fecha_delito_date BETWEEN ? AND ?`;
  let params = [desde, hasta];

  if (alcance === "comisaria" && id_comisarias && id_comisarias.length > 0) {
    if (id_comisarias.length === 1) {
      whereClause += ` AND id_comisaria = ?`;
      params.push(id_comisarias[0]);
    } else {
      const placeholders = id_comisarias.map(() => '?').join(',');
      whereClause += ` AND id_comisaria IN (${placeholders})`;
      params.push(...id_comisarias);
    }
  } else if (alcance === "regional" && id_regional) {
    whereClause += ` AND id_comisaria IN (SELECT id FROM comisarias WHERE id_regional = ?)`;  
    params.push(id_regional);
  }

  // Total hechos
  const [totalResult] = await db.execute(`SELECT COUNT(*) as total FROM hechos_qgis ${whereClause}`, params);
  const total = totalResult[0].total;

  // Modalidad predominante
  const [modalidades] = await db.execute(`SELECT delito_cometido, COUNT(*) as cantidad FROM hechos_qgis ${whereClause} GROUP BY delito_cometido ORDER BY cantidad DESC LIMIT 5`, params);

  // Franjas horarias
  const [franjas] = await db.execute(`SELECT franja_horaria, COUNT(*) as cantidad FROM hechos_qgis ${whereClause} AND franja_horaria IS NOT NULL GROUP BY franja_horaria ORDER BY cantidad DESC`, params);

  // Días de la semana
  const [dias] = await db.execute(`SELECT DAYOFWEEK(fecha_delito_date) as dia_num, COUNT(*) as cantidad FROM hechos_qgis ${whereClause} GROUP BY DAYOFWEEK(fecha_delito_date) ORDER BY cantidad DESC`, params);
  const diasSemana = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];

  // Uso de armas
  const [armas] = await db.execute(`SELECT COUNT(*) as con_arma FROM hechos_qgis ${whereClause} AND arma_utilizada IS NOT NULL AND TRIM(arma_utilizada) != ''`, params);
  const usoArmas = total > 0 ? ((armas[0].con_arma / total) * 100).toFixed(2) : 0;

  // Alto riesgo: delitos violentos (asumiendo algunos como alto riesgo)
  const delitosAltoRiesgo = ['HOMICIDIO', 'ROBO ARMADO', 'ASALTO', 'VIOLACION', 'SECUESTRO'];
  const placeholdersRiesgo = delitosAltoRiesgo.map(() => 'UPPER(delito_cometido) LIKE ?').join(' OR ');
  const paramsRiesgo = [...params, ...delitosAltoRiesgo.map(d => `%${d}%`)];
  const [altoRiesgo] = await db.execute(`SELECT COUNT(*) as cantidad FROM hechos_qgis ${whereClause} AND (${placeholdersRiesgo})`, paramsRiesgo);
  const pctAltoRiesgo = total > 0 ? ((altoRiesgo[0].cantidad / total) * 100).toFixed(2) : 0;

  // Modalidades peligrosas
  const [modalidadesPeligrosas] = await db.execute(`SELECT delito_cometido, COUNT(*) as cantidad FROM hechos_qgis ${whereClause} AND (${placeholdersRiesgo}) GROUP BY delito_cometido ORDER BY cantidad DESC LIMIT 3`, paramsRiesgo);

  // Horarios de mayor riesgo
  const [horariosRiesgo] = await db.execute(`SELECT franja_horaria, COUNT(*) as cantidad FROM hechos_qgis ${whereClause} AND (${placeholdersRiesgo}) AND franja_horaria IS NOT NULL GROUP BY franja_horaria ORDER BY cantidad DESC LIMIT 3`, paramsRiesgo);

  // Perfiles de interés
  const [perfiles] = await db.execute(`SELECT nombre_causante, alias_causante, descripcion_causante, modus_operandi, COUNT(*) as frecuencia FROM hechos_qgis ${whereClause} AND (nombre_causante IS NOT NULL OR alias_causante IS NOT NULL) GROUP BY nombre_causante, alias_causante, descripcion_causante, modus_operandi HAVING frecuencia > 1 ORDER BY frecuencia DESC LIMIT 5`, params);

  // Patrones clave
  const [patrones] = await db.execute(`SELECT delito_cometido, arma_utilizada, vehiculos_utilizados, lugar_hecho, COUNT(*) as cantidad FROM hechos_qgis ${whereClause} GROUP BY delito_cometido, arma_utilizada, vehiculos_utilizados, lugar_hecho ORDER BY cantidad DESC LIMIT 10`, params);

  return {
    total,
    modalidades,
    franjas,
    dias: dias.map(d => ({ dia: diasSemana[d.dia_num - 1], cantidad: d.cantidad })),
    usoArmas,
    pctAltoRiesgo,
    modalidadesPeligrosas,
    horariosRiesgo,
    perfiles,
    patrones
  };
}

// Función para generar informe con IA
async function generarInformeAnalisis(datos) {
  const token = process.env.GITHUB_TOKEN;
  if (!token || token === 'tu_github_token_aqui') {
    throw new Error('GITHUB_TOKEN no configurado');
  }

  const client = ModelClient("https://models.github.ai/inference", new AzureKeyCredential(token));

  const systemPrompt = `Actúa como un analista de información criminal y seguridad pública.
Con los datos delictivos que te proporcionaré, elabora un informe de análisis criminal con redacción formal, clara y orientada a la toma de decisiones operativas.

El informe debe estar estructurado exactamente en las siguientes secciones y con este nivel de síntesis:

1. Resumen Ejecutivo

Cantidad total de hechos delictivos registrados

Modalidad predominante

Franjas horarias y días con mayor incidencia

Nivel de uso de armas

2. Focos de Riesgo (Análisis de Violencia)

Porcentaje de hechos de alto riesgo

Modalidades más peligrosas

Horarios de mayor riesgo

3. Perfiles de Interés Prioritario

Identificación (nombre o alias si corresponde)

Descripción operativa (reconocimientos, forma de actuar, movilidad, uso de armas, tipo de delito)

4. Patrones Delictivos Clave

Porcentajes relevantes combinando modalidad, uso de armas, movilidad y lugar del hecho

Presentar los datos en viñetas claras

5. Recomendaciones Operativas

Qué hacer

Dónde

Cuándo

Utiliza lenguaje técnico policial, porcentajes cuando sea posible y un enfoque preventivo.
No inventes datos: trabaja únicamente con la información suministrada.
El resultado debe ser conciso, profesional y apto para un informe institucional.`;

  const userMessage = `Datos delictivos para análisis:

Total de hechos: ${datos.total}

Modalidades predominantes:
${datos.modalidades.map(m => `- ${m.delito_cometido}: ${m.cantidad}`).join('\n')}

Franjas horarias:
${datos.franjas.map(f => `- ${f.franja_horaria}: ${f.cantidad}`).join('\n')}

Días con mayor incidencia:
${datos.dias.slice(0,3).map(d => `- ${d.dia}: ${d.cantidad}`).join('\n')}

Uso de armas: ${datos.usoArmas}%

Porcentaje de hechos de alto riesgo: ${datos.pctAltoRiesgo}%

Modalidades más peligrosas:
${datos.modalidadesPeligrosas.map(m => `- ${m.delito_cometido}: ${m.cantidad}`).join('\n')}

Horarios de mayor riesgo:
${datos.horariosRiesgo.map(h => `- ${h.franja_horaria}: ${h.cantidad}`).join('\n')}

Perfiles de interés:
${datos.perfiles.map(p => `- Nombre: ${p.nombre_causante || 'Desconocido'}, Alias: ${p.alias_causante || 'N/A'}, Descripción: ${p.descripcion_causante || 'N/A'}, Modus: ${p.modus_operandi || 'N/A'}, Frecuencia: ${p.frecuencia}`).join('\n')}

Patrones clave:
${datos.patrones.slice(0,5).map(p => `- Delito: ${p.delito_cometido}, Arma: ${p.arma_utilizada || 'N/A'}, Vehículo: ${p.vehiculos_utilizados || 'N/A'}, Lugar: ${p.lugar_hecho || 'N/A'}, Cantidad: ${p.cantidad}`).join('\n')}`;

  const response = await client.path("/chat/completions").post({
    body: {
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userMessage }
      ],
      temperature: 0.3,
      top_p: 0.9,
      model: "openai/gpt-4.1",
      max_tokens: 2000
    }
  });

  if (isUnexpected(response)) {
    throw new Error(`Error en IA: ${response.body.error}`);
  }

  return response.body.choices[0].message.content;
}

// Endpoint: Resumen ejecutivo
router.get("/resumen", authMiddleware, async (req, res) => {
  try {
    const {
      alcance = "general",
      id_regional,
      id_comisarias, // Array de comisarias
      desde,
      hasta,
      excludeEstafas = false,
      delitos,
      modalidades,
      elemento
    } = req.query;

    // Compatibilidad: aceptar array, valor único o CSV '1,2,3'
    const comisariasArray = parseComisariasParam(id_comisarias);

    // DEBUG: registrar parámetros de la petición para depuración temporal
    console.log('DEBUG /resumen request', { query: req.query, comisariasArray });

    if (!desde || !hasta) {
      return res
        .status(400)
        .json({ error: "Se requieren parámetros desde y hasta" });
    }

    // Calcular período anterior
    const periodoAnterior = calcularPeriodoAnterior(desde, hasta);

    // Obtener estadísticas del período actual
    const statsActual = await getResumenStats(alcance, id_regional, comisariasArray, desde, hasta, excludeEstafas === 'true', delitos, modalidades, elemento);

    // Obtener estadísticas del período anterior
    const statsAnterior = await getResumenStats(alcance, id_regional, comisariasArray, periodoAnterior.desde, periodoAnterior.hasta, excludeEstafas === 'true', delitos, modalidades, elemento);

    // DEBUG: mostrar resultados calculados
    console.log('DEBUG /resumen statsActual', statsActual);
    console.log('DEBUG /resumen statsAnterior', statsAnterior);

    // Calcular variaciones
    const calcularVariacion = (actual, anterior) => {
      const diff = actual - anterior;
      const porcentaje = anterior > 0 ? (diff / anterior) * 100 : 0;
      return { diff, porcentaje: porcentaje.toFixed(2) };
    };

    const total = statsActual.total;
    const denuncias = statsActual.denuncias;
    const procedimientos = statsActual.procedimientos;
    const resueltos = statsActual.resueltos;
    const errores = statsActual.errores;
    const tasaResolucion =
      total > 0 ? ((resueltos / total) * 100).toFixed(2) : 0;

    res.json({
      periodo: { desde, hasta },
      periodoAnterior,
      total: {
        actual: total,
        anterior: statsAnterior.total,
        variacion: calcularVariacion(total, statsAnterior.total),
      },
      denuncias: {
        actual: denuncias,
        anterior: statsAnterior.denuncias,
        variacion: calcularVariacion(denuncias, statsAnterior.denuncias),
      },
      procedimientos: {
        actual: procedimientos,
        anterior: statsAnterior.procedimientos,
        variacion: calcularVariacion(procedimientos, statsAnterior.procedimientos),
      },
      resueltos: {
        actual: resueltos,
        anterior: statsAnterior.resueltos,
        variacion: calcularVariacion(resueltos, statsAnterior.resueltos),
      },
      tasaResolucion: {
        actual: parseFloat(tasaResolucion),
        anterior:
          statsAnterior.total > 0
            ? ((statsAnterior.resueltos / statsAnterior.total) * 100).toFixed(2)
            : 0,
      },
      errores: {
        actual: errores,
        anterior: statsAnterior.errores,
        variacion: calcularVariacion(errores, statsAnterior.errores),
      },
    });
  } catch (error) {
    console.error("Error obteniendo resumen:", error);
    res.status(500).json({ error: "Error obteniendo resumen estadístico" });
  }
});

// Endpoint: Informe de análisis criminal con IA
router.get("/informe-analisis", authMiddleware, async (req, res) => {
  try {
    const {
      alcance = "general",
      id_regional,
      id_comisarias,
      desde,
      hasta,
      delitos,
      modalidades,
      elemento
    } = req.query;

    const comisariasArray = parseComisariasParam(id_comisarias);

    if (!desde || !hasta) {
      return res.status(400).json({ error: "Se requieren parámetros desde y hasta" });
    }

    // Obtener datos del período
    const datos = await getDatosInforme(alcance, id_regional, comisariasArray, desde, hasta);

    // Generar informe con IA
    const informe = await generarInformeAnalisis(datos);

    res.json({
      periodo: { desde, hasta },
      informe: informe
    });
  } catch (error) {
    console.error("Error generando informe de análisis:", error);
    res.status(500).json({ error: "Error generando informe de análisis" });
  }
});

// Endpoint: TOP delitos con comparativa
router.get("/top-delitos", authMiddleware, async (req, res) => {
  try {
    const {
      alcance = "general",
      id_regional,
      id_comisarias,
      desde,
      hasta,
      limit = 8,
      excludeEstafas = false,
      delitos,
      modalidades,
      elemento
    } = req.query;

    // Compatibilidad: si viene id_comisaria (singular), convertirlo a array
    const comisariasArray = parseComisariasParam(id_comisarias);

    // DEBUG: registrar parámetros de la petición
    console.log('DEBUG /top-delitos request', { query: req.query, comisariasArray });

    if (!desde || !hasta) {
      return res
        .status(400)
        .json({ error: "Se requieren parámetros desde y hasta" });
    }

    let whereClause = `WHERE activo_en_dbf = 1 AND fecha_delito_date BETWEEN ? AND ?`;
    let params = [desde, hasta];

    if (alcance === "comisaria" && comisariasArray && comisariasArray.length > 0) {
      if (comisariasArray.length === 1) {
        whereClause += ` AND id_comisaria = ?`;
        params.push(comisariasArray[0]);
      } else {
        // Múltiples comisarias
        const placeholders = comisariasArray.map(() => '?').join(',');
        whereClause += ` AND id_comisaria IN (${placeholders})`;
        params.push(...comisariasArray);
      }
    } else if (alcance === "regional" && id_regional) {
      whereClause += ` AND id_comisaria IN (SELECT id FROM comisarias WHERE id_regional = ?)`;
      params.push(id_regional);
    }
    whereClause += SQL_FILTRO_DELITOS_AVANZADA;

    if (excludeEstafas === 'true') {
      whereClause += ` AND UPPER(delito_cometido) NOT LIKE '%ESTAFA%'`;
    }

    // Aplicar filtros adicionales: delitos, modalidades, elemento
    if (delitos) {
      const delitosArray = Array.isArray(delitos) ? delitos : (typeof delitos === 'string' ? delitos.split(',').map(s => s.trim()).filter(Boolean) : []);
      if (delitosArray.length > 0) {
        // Comparar por el delito limpio (sin prefijo numérico) usando igualdad
        const clauses = delitosArray.map(() => "UPPER(TRIM(REGEXP_REPLACE(delito_cometido, '^\\\\d+-', ''))) = ?").join(' OR ');
        whereClause += ` AND (${clauses})`;
        params.push(...delitosArray.map(d => d.toUpperCase()));
      }
    }

    if (modalidades) {
      const modArray = Array.isArray(modalidades) ? modalidades : (typeof modalidades === 'string' ? modalidades.split(',').map(s => s.trim()).filter(Boolean) : []);
      if (modArray.length > 0) {
        const clauses = modArray.map(() => 'UPPER(modus_operandi) LIKE ?').join(' OR ');
        whereClause += ` AND (${clauses})`;
        params.push(...modArray.map(m => `%${m.toUpperCase()}%`));
      }
    }

    if (elemento) {
      const elems = Array.isArray(elemento) ? elemento : (typeof elemento === 'string' ? elemento.split(',').map(s => s.trim()).filter(Boolean) : []);
      if (elems.length > 0) {
        const clauses = elems.map(() => 'UPPER(elemento_sustraido) LIKE ?').join(' OR ');
        whereClause += ` AND (${clauses})`;
        params.push(...elems.map(e => `%${e.toUpperCase()}%`));
      }
    }

    // Preparar arrays de filtros y decidir si agrupamos por modalidad
    const modalidadesArray = modalidades ? (Array.isArray(modalidades) ? modalidades : modalidades.split(',').map(s => s.trim()).filter(Boolean)) : [];
    const agruparPorModalidad = modalidadesArray.length > 0;

    let delitosActuales;
    if (agruparPorModalidad) {
      // Agrupar por delito_cometido + modus_operandi
      [delitosActuales] = await db.execute(
        `SELECT 
                  CONCAT(UPPER(delito_cometido), '_', UPPER(modus_operandi)) as delito_modalidad,
                  delito_cometido,
                  REGEXP_REPLACE(delito_cometido, '^\\\\d+-', '') as delito_limpio,
                  modus_operandi,
                  COUNT(*) as cantidad
               FROM hechos_qgis 
               ${whereClause}
               AND delito_cometido IS NOT NULL AND delito_cometido != ''
               AND modus_operandi IS NOT NULL AND modus_operandi != ''
               AND UPPER(TRIM(modus_operandi)) NOT IN ('#NO CONSTA', '#NO_CONSTA')
               GROUP BY delito_cometido, modus_operandi
               ORDER BY cantidad DESC
               LIMIT ${parseInt(limit)}`,
        params
      );
      // DEBUG: mostrar delitos agrupados por modalidad
      console.log('DEBUG /top-delitos delitosActuales (modalidad)', delitosActuales);
    } else {
      // Agrupar solo por delito limpio (quitar prefijo numérico) y sumar todas las modalidades
      [delitosActuales] = await db.execute(
        `SELECT 
                  REGEXP_REPLACE(delito_cometido, '^[0-9]+-', '') as delito_limpio,
                  COUNT(*) as cantidad
               FROM hechos_qgis 
               ${whereClause}
               AND delito_cometido IS NOT NULL AND delito_cometido != ''
               GROUP BY delito_limpio
               ORDER BY cantidad DESC
               LIMIT ${parseInt(limit)}`,
        params
      );
      // DEBUG: mostrar delitos agrupados por delito limpio
      console.log('DEBUG /top-delitos delitosActuales (limpio)', delitosActuales);
    }

    // Período anterior
    const periodoAnterior = calcularPeriodoAnterior(desde, hasta);

    // Obtener cantidades del período anterior para los mismos delitos (respetando filtros)
    const resultado = [];
    for (const delito of delitosActuales) {
      if (agruparPorModalidad) {
        const [anterior] = await db.execute(
          `SELECT COUNT(*) as cantidad FROM hechos_qgis 
                   ${whereClause}
                   AND UPPER(TRIM(REGEXP_REPLACE(delito_cometido, '^\\\\d+-', ''))) = ? AND UPPER(TRIM(modus_operandi)) = ?`,
          [
            periodoAnterior.desde,
            periodoAnterior.hasta,
            ...params.slice(2),
            (delito.delito_limpio || delito.delito_cometido || '').toUpperCase(),
            (delito.modus_operandi || '').toUpperCase(),
          ]
        );

        const cantidadAnterior = anterior[0].cantidad;
        const diferencia = delito.cantidad - cantidadAnterior;
        const variacionPorcentaje =
          cantidadAnterior > 0
            ? ((diferencia / cantidadAnterior) * 100).toFixed(2)
            : 0;

        resultado.push({
          delito: delito.delito_limpio || delito.delito_cometido,
          modalidad: delito.modus_operandi,
          delitoModalidad: delito.delito_modalidad,
          cantidadActual: delito.cantidad,
          cantidadAnterior,
          diferencia,
          variacionPorcentaje: parseFloat(variacionPorcentaje),
        });
      } else {
        const [anterior] = await db.execute(
          `SELECT COUNT(*) as cantidad FROM hechos_qgis 
                   ${whereClause}
                   AND UPPER(TRIM(REGEXP_REPLACE(delito_cometido, '^\\\\d+-', ''))) = ?`,
          [
            periodoAnterior.desde,
            periodoAnterior.hasta,
            ...params.slice(2),
            (delito.delito_limpio || '').toUpperCase(),
          ]
        );

        const cantidadAnterior = anterior[0].cantidad;
        const diferencia = delito.cantidad - cantidadAnterior;
        const variacionPorcentaje =
          cantidadAnterior > 0
            ? ((diferencia / cantidadAnterior) * 100).toFixed(2)
            : 0;

        resultado.push({
          delito: delito.delito_limpio,
          modalidad: null,
          delitoModalidad: delito.delito_limpio,
          cantidadActual: delito.cantidad,
          cantidadAnterior,
          diferencia,
          variacionPorcentaje: parseFloat(variacionPorcentaje),
        });
      }
    }

      // DEBUG: resultado final que se enviará al cliente
      console.log('DEBUG /top-delitos resultado', resultado);

    res.json({
      periodo: { desde, hasta },
      periodoAnterior,
      delitos: resultado,
    });
  } catch (error) {
    console.error("Error obteniendo top delitos:", error);
    res.status(500).json({ error: "Error obteniendo top delitos" });
  }
});

// Endpoint: Hechos por día de la semana
router.get("/por-dia-semana", authMiddleware, async (req, res) => {
  try {
    const {
      alcance = "general",
      id_regional,
      id_comisarias,
      desde,
      hasta,
      delitos,
      modalidades,
      elemento
    } = req.query;

    // Compatibilidad: si viene id_comisaria (singular), convertirlo a array
    const comisariasArray = parseComisariasParam(id_comisarias);

    if (!desde || !hasta) {
      return res
        .status(400)
        .json({ error: "Se requieren parámetros desde y hasta" });
    }

    let whereClause = `WHERE activo_en_dbf = 1 AND fecha_delito_date BETWEEN ? AND ?`;
    let params = [desde, hasta];

    if (alcance === "comisaria" && comisariasArray && comisariasArray.length > 0) {
      if (comisariasArray.length === 1) {
        whereClause += ` AND id_comisaria = ?`;
        params.push(comisariasArray[0]);
      } else {
        // Múltiples comisarias
        const placeholders = comisariasArray.map(() => '?').join(',');
        whereClause += ` AND id_comisaria IN (${placeholders})`;
        params.push(...comisariasArray);
      }
    } else if (alcance === "regional" && id_regional) {
      whereClause += ` AND id_comisaria IN (SELECT id FROM comisarias WHERE id_regional = ?)`;
      params.push(id_regional);
    }

    // Aplicar filtros adicionales: delitos, modalidades, elemento
    if (delitos) {
      const delitosArray = Array.isArray(delitos) ? delitos : (typeof delitos === 'string' ? delitos.split(',').map(s => s.trim()).filter(Boolean) : []);
      if (delitosArray.length > 0) {
        // Comparar por el delito limpio (sin prefijo numérico) usando igualdad
        const clauses = delitosArray.map(() => "UPPER(TRIM(REGEXP_REPLACE(delito_cometido, '^[0-9]+-', ''))) = ?").join(' OR ');
        whereClause += ` AND (${clauses})`;
        params.push(...delitosArray.map(d => d.toUpperCase()));
      }
    }

    if (modalidades) {
      const modArray = Array.isArray(modalidades) ? modalidades : (typeof modalidades === 'string' ? modalidades.split(',').map(s => s.trim()).filter(Boolean) : []);
      if (modArray.length > 0) {
        const clauses = modArray.map(() => 'UPPER(modus_operandi) LIKE ?').join(' OR ');
        whereClause += ` AND (${clauses})`;
        params.push(...modArray.map(m => `%${m.toUpperCase()}%`));
      }
    }

    if (elemento) {
      const elems = Array.isArray(elemento) ? elemento : (typeof elemento === 'string' ? elemento.split(',').map(s => s.trim()).filter(Boolean) : []);
      if (elems.length > 0) {
        const clauses = elems.map(() => 'UPPER(elemento_sustraido) LIKE ?').join(' OR ');
        whereClause += ` AND (${clauses})`;
        params.push(...elems.map(e => `%${e.toUpperCase()}%`));
      }
    }

    const [resultado] = await db.execute(
      `SELECT 
                DAYOFWEEK(fecha_delito_date) as dia_numero,
                CASE DAYOFWEEK(fecha_delito_date)
                    WHEN 1 THEN 'Domingo'
                    WHEN 2 THEN 'Lunes'
                    WHEN 3 THEN 'Martes'
                    WHEN 4 THEN 'Miércoles'
                    WHEN 5 THEN 'Jueves'
                    WHEN 6 THEN 'Viernes'
                    WHEN 7 THEN 'Sábado'
                END as dia,
                COUNT(*) as cantidad
             FROM hechos_qgis 
             ${whereClause}
             AND fecha_delito_date IS NOT NULL
             GROUP BY dia_numero, dia
             ORDER BY dia_numero`,
      params
    );

    res.json({ dias: resultado });
  } catch (error) {
    console.error("Error obteniendo por día:", error);
    res.status(500).json({ error: "Error obteniendo estadísticas por día" });
  }
});

// Endpoint: Hechos por franja horaria
router.get("/por-franja", authMiddleware, async (req, res) => {
  try {
    const {
      alcance = "general",
      id_regional,
      id_comisarias,
      desde,
      hasta,
      delitos,
      modalidades,
      elemento
    } = req.query;

    // Compatibilidad: si viene id_comisaria (singular), convertirlo a array
    const comisariasArray = parseComisariasParam(id_comisarias);

    if (!desde || !hasta) {
      return res
        .status(400)
        .json({ error: "Se requieren parámetros desde y hasta" });
    }

    let whereClause = `WHERE activo_en_dbf = 1 AND fecha_delito_date BETWEEN ? AND ?`;
    let params = [desde, hasta];

    if (alcance === "comisaria" && comisariasArray && comisariasArray.length > 0) {
      if (comisariasArray.length === 1) {
        whereClause += ` AND id_comisaria = ?`;
        params.push(comisariasArray[0]);
      } else {
        // Múltiples comisarias
        const placeholders = comisariasArray.map(() => '?').join(',');
        whereClause += ` AND id_comisaria IN (${placeholders})`;
        params.push(...comisariasArray);
      }
    } else if (alcance === "regional" && id_regional) {
      whereClause += ` AND id_comisaria IN (SELECT id FROM comisarias WHERE id_regional = ?)`;
      params.push(id_regional);
    }

    // Aplicar filtros adicionales: delitos, modalidades, elemento
    if (delitos) {
      const delitosArray = Array.isArray(delitos) ? delitos : (typeof delitos === 'string' ? delitos.split(',').map(s => s.trim()).filter(Boolean) : []);
      if (delitosArray.length > 0) {
        const clauses = delitosArray.map(() => "UPPER(TRIM(REGEXP_REPLACE(delito_cometido, '^[0-9]+-', ''))) = ?").join(' OR ');
        whereClause += ` AND (${clauses})`;
        params.push(...delitosArray.map(d => d.toUpperCase()));
      }
    }

    if (modalidades) {
      const modArray = Array.isArray(modalidades) ? modalidades : (typeof modalidades === 'string' ? modalidades.split(',').map(s => s.trim()).filter(Boolean) : []);
      if (modArray.length > 0) {
        const clauses = modArray.map(() => 'UPPER(modus_operandi) LIKE ?').join(' OR ');
        whereClause += ` AND (${clauses})`;
        params.push(...modArray.map(m => `%${m.toUpperCase()}%`));
      }
    }

    if (elemento) {
      const elems = Array.isArray(elemento) ? elemento : (typeof elemento === 'string' ? elemento.split(',').map(s => s.trim()).filter(Boolean) : []);
      if (elems.length > 0) {
        const clauses = elems.map(() => 'UPPER(elemento_sustraido) LIKE ?').join(' OR ');
        whereClause += ` AND (${clauses})`;
        params.push(...elems.map(e => `%${e.toUpperCase()}%`));
      }
    }

    const [resultado] = await db.execute(
      `SELECT 
                franja_horaria,
                COUNT(*) as cantidad
             FROM hechos_qgis 
             ${whereClause}
             AND franja_horaria IS NOT NULL AND franja_horaria != ''
             AND UPPER(TRIM(franja_horaria)) NOT IN ('NO CONSTA', 'NO_CONSTA')
             GROUP BY franja_horaria
             ORDER BY FIELD(franja_horaria, 'MADRUGADA', 'MANANA', 'VESPERTINA', 'SIESTA', 'TARDE', 'NOCHE')`,
      params
    );

    res.json({ franjas: resultado });
  } catch (error) {
    console.error("Error obteniendo por franja:", error);
    res.status(500).json({ error: "Error obteniendo estadísticas por franja" });
  }
});

// Endpoint: Vehículos utilizados
router.get("/vehiculos", authMiddleware, async (req, res) => {
  try {
    const {
      alcance = "general",
      id_regional,
      id_comisarias,
      desde,
      hasta,
    } = req.query;

    // Compatibilidad: si viene id_comisaria (singular), convertirlo a array
    const comisariasArray = parseComisariasParam(id_comisarias);

    if (!desde || !hasta) {
      return res
        .status(400)
        .json({ error: "Se requieren parámetros desde y hasta" });
    }

    let whereClause = `WHERE activo_en_dbf = 1 AND fecha_delito_date BETWEEN ? AND ?`;
    let params = [desde, hasta];

    if (alcance === "comisaria" && comisariasArray && comisariasArray.length > 0) {
      if (comisariasArray.length === 1) {
        whereClause += ` AND id_comisaria = ?`;
        params.push(comisariasArray[0]);
      } else {
        // Múltiples comisarias
        const placeholders = comisariasArray.map(() => '?').join(',');
        whereClause += ` AND id_comisaria IN (${placeholders})`;
        params.push(...comisariasArray);
      }
    } else if (alcance === "regional" && id_regional) {
      whereClause += ` AND id_comisaria IN (SELECT id FROM comisarias WHERE id_regional = ?)`;
      params.push(id_regional);
    }

    const [resultado] = await db.execute(
      `SELECT 
                vehiculos_utilizados as vehiculo,
                COUNT(*) as cantidad
             FROM hechos_qgis 
             ${whereClause}
             AND vehiculos_utilizados IS NOT NULL AND vehiculos_utilizados != ''
             AND UPPER(TRIM(vehiculos_utilizados)) NOT LIKE '%NO_CONSTA%'
             AND UPPER(TRIM(vehiculos_utilizados)) NOT LIKE '%NO CONSTA%'
             GROUP BY vehiculos_utilizados
             ORDER BY cantidad DESC
             LIMIT 10`,
      params
    );

    res.json({ vehiculos: resultado });
  } catch (error) {
    console.error("Error obteniendo vehículos:", error);
    res
      .status(500)
      .json({ error: "Error obteniendo estadísticas de vehículos" });
  }
});

// Endpoint: Armas utilizadas
router.get("/armas", authMiddleware, async (req, res) => {
  try {
    const {
      alcance = "general",
      id_regional,
      id_comisarias,
      desde,
      hasta,
    } = req.query;

    // Compatibilidad: si viene id_comisaria (singular), convertirlo a array
    const comisariasArray = parseComisariasParam(id_comisarias);

    if (!desde || !hasta) {
      return res
        .status(400)
        .json({ error: "Se requieren parámetros desde y hasta" });
    }

    let whereClause = `WHERE activo_en_dbf = 1 AND fecha_delito_date BETWEEN ? AND ?`;
    let params = [desde, hasta];

    if (alcance === "comisaria" && comisariasArray && comisariasArray.length > 0) {
      if (comisariasArray.length === 1) {
        whereClause += ` AND id_comisaria = ?`;
        params.push(comisariasArray[0]);
      } else {
        // Múltiples comisarias
        const placeholders = comisariasArray.map(() => '?').join(',');
        whereClause += ` AND id_comisaria IN (${placeholders})`;
        params.push(...comisariasArray);
      }
    } else if (alcance === "regional" && id_regional) {
      whereClause += ` AND id_comisaria IN (SELECT id FROM comisarias WHERE id_regional = ?)`;
      params.push(id_regional);
    }

    const [resultado] = await db.execute(
      `SELECT 
                arma_utilizada as arma,
                COUNT(*) as cantidad
             FROM hechos_qgis 
             ${whereClause}
             AND arma_utilizada IS NOT NULL AND arma_utilizada != ''
             AND UPPER(TRIM(arma_utilizada)) NOT LIKE '%NO_CONSTA%'
             AND UPPER(TRIM(arma_utilizada)) NOT LIKE '%NO CONSTA%'
             GROUP BY arma_utilizada
             ORDER BY cantidad DESC`,
      params
    );

    res.json({ armas: resultado });
  } catch (error) {
    console.error("Error obteniendo armas:", error);
    res.status(500).json({ error: "Error obteniendo estadísticas de armas" });
  }
});

// Endpoint: Elementos sustraídos
router.get("/elementos", authMiddleware, async (req, res) => {
  try {
    const {
      alcance = "general",
      id_regional,
      id_comisarias,
      desde,
      hasta,
      excludeEstafas = 'false'
    } = req.query;

    // Compatibilidad: si viene id_comisaria (singular), convertirlo a array
    const comisariasArray = parseComisariasParam(id_comisarias);

    // DEBUG: registrar petición y filtros
    console.log('DEBUG /elementos request', { query: req.query, comisariasArray });

    if (!desde || !hasta) {
      return res
        .status(400)
        .json({ error: "Se requieren parámetros desde y hasta" });
    }

    let whereClause = `WHERE activo_en_dbf = 1 AND fecha_delito_date BETWEEN ? AND ?`;
    let params = [desde, hasta];

    if (alcance === "comisaria" && comisariasArray && comisariasArray.length > 0) {
      if (comisariasArray.length === 1) {
        whereClause += ` AND id_comisaria = ?`;
        params.push(comisariasArray[0]);
      } else {
        // Múltiples comisarias
        const placeholders = comisariasArray.map(() => '?').join(',');
        whereClause += ` AND id_comisaria IN (${placeholders})`;
        params.push(...comisariasArray);
      }
    } else if (alcance === "regional" && id_regional) {
      whereClause += ` AND id_comisaria IN (SELECT id FROM comisarias WHERE id_regional = ?)`;
      params.push(id_regional);
    }

    // Aplicar filtro de estafas si se solicita
    if (excludeEstafas === 'true' || excludeEstafas === true) {
      whereClause += ` AND UPPER(delito_cometido) NOT LIKE '%ESTAFA%'`;
    }

    const [resultado] = await db.execute(
      `SELECT 
                elemento_sustraido as elemento,
                COUNT(*) as cantidad
             FROM hechos_qgis 
             ${whereClause}
             AND elemento_sustraido IS NOT NULL AND elemento_sustraido != ''
             AND UPPER(TRIM(elemento_sustraido)) NOT IN ('NO CONSTA', 'NO_CONSTA')
             GROUP BY elemento_sustraido
             ORDER BY cantidad DESC
             LIMIT 30`,
      params
    );

    res.json({ elementos: resultado });
    console.log('DEBUG /elementos resultado count', resultado.length);
  } catch (error) {
    console.error("Error obteniendo elementos:", error);
    res
      .status(500)
      .json({ error: "Error obteniendo estadísticas de elementos" });
  }
});

// Endpoint: Ámbito de ocurrencia (lugar_hecho)
router.get("/ambito", authMiddleware, async (req, res) => {
  try {
    const {
      alcance = "general",
      id_regional,
      id_comisarias,
      desde,
      hasta,
    } = req.query;

    // Compatibilidad: si viene id_comisaria (singular), convertirlo a array
    const comisariasArray = parseComisariasParam(id_comisarias);

    if (!desde || !hasta) {
      return res
        .status(400)
        .json({ error: "Se requieren parámetros desde y hasta" });
    }

    let whereClause = `WHERE activo_en_dbf = 1 AND fecha_delito_date BETWEEN ? AND ?`;
    let params = [desde, hasta];

    if (alcance === "comisaria" && comisariasArray && comisariasArray.length > 0) {
      if (comisariasArray.length === 1) {
        whereClause += ` AND id_comisaria = ?`;
        params.push(comisariasArray[0]);
      } else {
        // Múltiples comisarias
        const placeholders = comisariasArray.map(() => '?').join(',');
        whereClause += ` AND id_comisaria IN (${placeholders})`;
        params.push(...comisariasArray);
      }
    } else if (alcance === "regional" && id_regional) {
      whereClause += ` AND id_comisaria IN (SELECT id FROM comisarias WHERE id_regional = ?)`;
      params.push(id_regional);
    }

    const [resultado] = await db.execute(
      `SELECT 
                lugar_hecho as ambito,
                COUNT(*) as cantidad
             FROM hechos_qgis 
             ${whereClause}
             AND lugar_hecho IS NOT NULL AND lugar_hecho != ''
             AND UPPER(TRIM(lugar_hecho)) NOT IN ('NO CONSTA', 'NO_CONSTA')
             GROUP BY lugar_hecho
             ORDER BY cantidad DESC`,
      params
    );

    res.json({ ambitos: resultado });
  } catch (error) {
    console.error("Error obteniendo ámbito:", error);
    res.status(500).json({ error: "Error obteniendo estadísticas de ámbito" });
  }
});

// Endpoint: Delitos por día de la semana (tabla cruzada)
router.get("/delitos-por-dia", authMiddleware, async (req, res) => {
  try {
    const {
      alcance = "general",
      id_regional,
      id_comisarias,
      desde,
      hasta,
    } = req.query;

    // Compatibilidad: si viene id_comisaria (singular), convertirlo a array
    const comisariasArray = parseComisariasParam(id_comisarias);

    if (!desde || !hasta) {
      return res
        .status(400)
        .json({ error: "Se requieren parámetros desde y hasta" });
    }

    let whereClause = `WHERE h.activo_en_dbf = 1 AND h.fecha_delito_date BETWEEN ? AND ?`;
    let params = [desde, hasta];

    if (alcance === "comisaria" && comisariasArray && comisariasArray.length > 0) {
      if (comisariasArray.length === 1) {
        whereClause += ` AND h.id_comisaria = ?`;
        params.push(comisariasArray[0]);
      } else {
        // Múltiples comisarias
        const placeholders = comisariasArray.map(() => '?').join(',');
        whereClause += ` AND h.id_comisaria IN (${placeholders})`;
        params.push(...comisariasArray);
      }
    } else if (alcance === "regional" && id_regional) {
      whereClause += ` AND h.id_comisaria IN (SELECT id FROM comisarias WHERE id_regional = ?)`;
      params.push(id_regional);
    }

    // Obtener top 5 delitos-modalidades
    const [resultado] = await db.execute(
      `
            SELECT 
                CONCAT(delito_cometido, ' - ', modus_operandi) as delito_modalidad,
                delito_cometido as delito,
                modus_operandi as modalidad,
                SUM(CASE WHEN DAYNAME(fecha_delito_date) = 'Monday' THEN 1 ELSE 0 END) as lunes,
                SUM(CASE WHEN DAYNAME(fecha_delito_date) = 'Tuesday' THEN 1 ELSE 0 END) as martes,
                SUM(CASE WHEN DAYNAME(fecha_delito_date) = 'Wednesday' THEN 1 ELSE 0 END) as miercoles,
                SUM(CASE WHEN DAYNAME(fecha_delito_date) = 'Thursday' THEN 1 ELSE 0 END) as jueves,
                SUM(CASE WHEN DAYNAME(fecha_delito_date) = 'Friday' THEN 1 ELSE 0 END) as viernes,
                SUM(CASE WHEN DAYNAME(fecha_delito_date) = 'Saturday' THEN 1 ELSE 0 END) as sabado,
                SUM(CASE WHEN DAYNAME(fecha_delito_date) = 'Sunday' THEN 1 ELSE 0 END) as domingo,
                COUNT(*) as total
            FROM hechos_qgis
            ${whereClause.replace(/h\./g, "")}
            GROUP BY delito_cometido, modus_operandi
            ORDER BY total DESC
            LIMIT 5`,
      params
    );

    res.json(resultado);
  } catch (error) {
    console.error("Error obteniendo delitos por día:", error);
    res
      .status(500)
      .json({ error: "Error obteniendo estadísticas de delitos por día" });
  }
});

// Endpoint: Delitos por franja horaria (tabla cruzada)
router.get("/delitos-por-franja", authMiddleware, async (req, res) => {
  try {
    const {
      alcance = "general",
      id_regional,
      id_comisarias,
      desde,
      hasta,
    } = req.query;

    // Compatibilidad: si viene id_comisaria (singular), convertirlo a array
    const comisariasArray = parseComisariasParam(id_comisarias);

    if (!desde || !hasta) {
      return res
        .status(400)
        .json({ error: "Se requieren parámetros desde y hasta" });
    }

    let whereClause = `WHERE activo_en_dbf = 1 AND fecha_delito_date BETWEEN ? AND ?`;
    let params = [desde, hasta];

    if (alcance === "comisaria" && comisariasArray && comisariasArray.length > 0) {
      if (comisariasArray.length === 1) {
        whereClause += ` AND id_comisaria = ?`;
        params.push(comisariasArray[0]);
      } else {
        // Múltiples comisarias
        const placeholders = comisariasArray.map(() => '?').join(',');
        whereClause += ` AND id_comisaria IN (${placeholders})`;
        params.push(...comisariasArray);
      }
    } else if (alcance === "regional" && id_regional) {
      whereClause += ` AND id_comisaria IN (SELECT id FROM comisarias WHERE id_regional = ?)`;
      params.push(id_regional);
    }

    // Obtener top 5 delitos-modalidades por franja
    const [resultado] = await db.execute(
      `SELECT 
                CONCAT(delito_cometido, ' - ', modus_operandi) as delito_modalidad,
                delito_cometido as delito,
                modus_operandi as modalidad,
                SUM(CASE WHEN UPPER(franja_horaria) LIKE '%MADRUGADA%' THEN 1 ELSE 0 END) as madrugada,
                SUM(CASE WHEN UPPER(franja_horaria) LIKE '%MANANA%' OR UPPER(franja_horaria) LIKE '%MAÑANA%' THEN 1 ELSE 0 END) as manana,
                SUM(CASE WHEN UPPER(franja_horaria) LIKE '%VESPERTINA%' THEN 1 ELSE 0 END) as vespertina,
                SUM(CASE WHEN UPPER(franja_horaria) LIKE '%SIESTA%' THEN 1 ELSE 0 END) as siesta,
                SUM(CASE WHEN UPPER(franja_horaria) LIKE '%TARDE%' THEN 1 ELSE 0 END) as tarde,
                SUM(CASE WHEN UPPER(franja_horaria) LIKE '%NOCHE%' THEN 1 ELSE 0 END) as noche,
                COUNT(*) as total
             FROM hechos_qgis
             ${whereClause}
             AND franja_horaria IS NOT NULL AND franja_horaria != ''
             AND UPPER(TRIM(franja_horaria)) NOT IN ('NO CONSTA', 'NO_CONSTA')
             GROUP BY delito_cometido, modus_operandi
             ORDER BY total DESC
             LIMIT 5`,
      params
    );

    res.json(resultado);
  } catch (error) {
    console.error("Error obteniendo delitos por franja:", error);
    res
      .status(500)
      .json({ error: "Error obteniendo estadísticas de delitos por franja" });
  }
});

// Endpoint: Lista detallada de hechos
router.get("/hechos", authMiddleware, async (req, res) => {
  try {
    const { desde, hasta, id_comisarias, id_regional, limit = 1000 } = req.query;

    // Compatibilidad: si viene id_comisaria (singular), convertirlo a array
    const comisariasArray = parseComisariasParam(id_comisarias);

    if (!desde || !hasta) {
      return res
        .status(400)
        .json({ error: "Se requieren fechas desde y hasta" });
    }

    let whereClause = `WHERE h.activo_en_dbf = 1 AND h.fecha_delito_date BETWEEN ? AND ?`;
    const params = [desde, hasta];

    if (comisariasArray && comisariasArray.length > 0) {
      if (comisariasArray.length === 1) {
        whereClause += " AND h.id_comisaria = ?";
        params.push(comisariasArray[0]);
      } else {
        // Múltiples comisarias
        const placeholders = comisariasArray.map(() => '?').join(',');
        whereClause += ` AND h.id_comisaria IN (${placeholders})`;
        params.push(...comisariasArray);
      }
    } else if (id_regional) {
      whereClause +=
        " AND h.id_comisaria IN (SELECT id FROM comisarias WHERE id_regional = ?)";
      params.push(id_regional);
    }

    const query = `
            SELECT 
                h.id,
                h.id_comisaria,
                h.nro_imagen_sumario,
                h.id_allanamiento,
                h.delito_cometido as delito,
                h.modus_operandi,
                h.fecha_delito,
                h.fecha_delito_date,
                h.hora_delito,
                h.franja_horaria,
              h.vehiculos_utilizados as vehiculos,
              h.vehiculos_utilizados,
              h.arma_utilizada as arma,
              h.arma_utilizada,
              h.elemento_sustraido,
              h.descripcion_elemento,
              h.lugar_hecho,
              h.detalle_lugar,
              h.es_zona_urbana,
                h.direccion_hecho,
                h.reseña_hecho,
                c.nombre as comisaria_nombre
            FROM hechos_qgis h
            LEFT JOIN comisarias c ON h.id_comisaria = c.id
            ${whereClause}
            ORDER BY h.fecha_delito_date DESC, h.hora_delito DESC
            LIMIT ${parseInt(limit)}
        `;

    const [rows] = await db.execute(query, params);

    res.json({
      hechos: rows || [],
      total: rows ? rows.length : 0,
    });
  } catch (error) {
    console.error("Error en endpoint /hechos:", error);
    res.status(500).json({ error: "Error obteniendo hechos" });
  }
});

// Endpoint: Test simple para verificar que la API funciona
router.post("/test-analisis", authMiddleware, async (req, res) => {
  try {
    console.log("🧪 Endpoint de prueba llamado");

    // Consulta simple para verificar conexión a DB
    const [rows] = await db.execute(
      `
            SELECT COUNT(*) as total, 
                   SUM(CASE WHEN UPPER(nro_imagen_sumario) LIKE 'D-%' THEN 1 ELSE 0 END) as denuncias,
                   SUM(CASE WHEN UPPER(nro_imagen_sumario) LIKE 'A-%' THEN 1 ELSE 0 END) as procedimientos,
                   SUM(CASE WHEN UPPER(TRIM(hecho_resuelto)) = 'SI' THEN 1 ELSE 0 END) as resueltos
            FROM hechos_qgis 
            WHERE activo_en_dbf = 1 AND id_comisaria = ?
        `,
      [45]
    ); // Usar comisaria 45 como ejemplo

    const resumen = rows[0];
    console.log("✅ Resumen obtenido:", resumen);

    res.json({
      message: "API funcionando correctamente",
      resumen,
      timestamp: new Date(),
    });
  } catch (error) {
    console.error("❌ Error en endpoint de prueba:", error);
    res.status(500).json({
      error: "Error en API de prueba",
      details: error.message,
    });
  }
});

// Endpoint: Análisis con IA para una comisaría
router.post("/analisis-ia", authMiddleware, async (req, res) => {
  try {
    const { id_comisaria, desde, hasta, excludeEstafas, resumen } = req.body;

    console.log("🔍 Recibida petición de análisis IA:", {
      id_comisaria,
      desde,
      hasta,
      excludeEstafas,
      resumen,
    });

    if (!id_comisaria || !desde || !hasta) {
      return res
        .status(400)
        .json({ error: "Se requieren id_comisaria, desde y hasta" });
    }

    // Verificar token de GitHub
    const token = process.env.GITHUB_TOKEN;
    if (!token || token === "tu_github_token_aqui") {
      console.error("❌ GITHUB_TOKEN no configurado o es placeholder");
      return res.status(500).json({
        error: "GITHUB_TOKEN no configurado",
        message: "Configura tu token de GitHub en el archivo .env",
      });
    }

    console.log("✅ Token de GitHub configurado, procediendo...");
    console.log("📊 Iniciando consultas de estadísticas...");

    // Obtener el nombre de la comisaria
    console.log("🏢 Obteniendo nombre de la comisaria...");
    const [comisariaRows] = await db.execute(
      "SELECT nombre FROM comisarias WHERE id = ?",
      [id_comisaria]
    );

    if (comisariaRows.length === 0) {
      return res.status(404).json({ error: "Comisaria no encontrada" });
    }

    const nombreComisaria = comisariaRows[0].nombre;
    console.log("✅ Nombre de comisaria obtenido:", nombreComisaria);

    // Obtener todos los datos estadísticos de la comisaría
    const params = {
      alcance: "comisaria",
      id_comisaria,
      desde,
      hasta,
    };

    // Ejecutar consultas de estadísticas de forma secuencial para mejor debugging
    console.log("🔄 Iniciando consultas de estadísticas...");

    // Usar resumen del frontend
    const resumenRes = resumen;

    // Obtener top delitos (esta consulta ya funcionaba antes)
    console.log("📈 Ejecutando consulta de top delitos...");
    const [topDelitosRows] = await db.execute(
      `
            SELECT delito_cometido as tipo_delito, COUNT(*) as cantidad
            FROM hechos_qgis
            WHERE activo_en_dbf = 1 AND fecha_delito_date BETWEEN ? AND ? AND id_comisaria = ?
            AND UPPER(delito_cometido) NOT LIKE '%ESTAFA%'
            GROUP BY delito_cometido
            ORDER BY cantidad DESC
            LIMIT 15
        `,
      [desde, hasta, id_comisaria]
    );
    const topDelitosRes = topDelitosRows;
    console.log("✅ Top delitos obtenidos:", topDelitosRows.length);

    // Obtener distribución por día de la semana
    console.log("📅 Ejecutando consulta de días de la semana...");
    const [diaSemanaRows] = await db.execute(
      `
            SELECT 
                CASE 
                    WHEN DAYOFWEEK(fecha_delito_date) = 1 THEN 'Domingo'
                    WHEN DAYOFWEEK(fecha_delito_date) = 2 THEN 'Lunes'
                    WHEN DAYOFWEEK(fecha_delito_date) = 3 THEN 'Martes'
                    WHEN DAYOFWEEK(fecha_delito_date) = 4 THEN 'Miércoles'
                    WHEN DAYOFWEEK(fecha_delito_date) = 5 THEN 'Jueves'
                    WHEN DAYOFWEEK(fecha_delito_date) = 6 THEN 'Viernes'
                    WHEN DAYOFWEEK(fecha_delito_date) = 7 THEN 'Sábado'
                END as dia_semana,
                COUNT(*) as cantidad
            FROM hechos_qgis
            WHERE activo_en_dbf = 1 AND fecha_delito_date BETWEEN ? AND ? AND id_comisaria = ?
            AND UPPER(delito_cometido) NOT LIKE '%ESTAFA%'
            GROUP BY dia_semana
            ORDER BY cantidad DESC
        `,
      [desde, hasta, id_comisaria]
    );
    const diaSemanaRes = diaSemanaRows;
    console.log("✅ Días de la semana obtenidos:", diaSemanaRows.length);

    // Obtener distribución por franjas horarias
    console.log("🕐 Ejecutando consulta de franjas horarias...");
    const [franjaRows] = await db.execute(
      `
            SELECT franja_horaria, COUNT(*) as cantidad
            FROM hechos_qgis
            WHERE activo_en_dbf = 1 AND fecha_delito_date BETWEEN ? AND ? AND id_comisaria = ?
            AND franja_horaria IS NOT NULL AND franja_horaria != ''
            AND UPPER(delito_cometido) NOT LIKE '%ESTAFA%'
            GROUP BY franja_horaria
            ORDER BY cantidad DESC
        `,
      [desde, hasta, id_comisaria]
    );
    const franjaRes = franjaRows;
    console.log("✅ Franjas horarias obtenidas:", franjaRows.length);

    // Obtener vehículos utilizados
    console.log("🚗 Ejecutando consulta de vehículos...");
    const [vehiculosRows] = await db.execute(
      `
            SELECT vehiculos_utilizados as vehiculo, COUNT(*) as cantidad
            FROM hechos_qgis
            WHERE activo_en_dbf = 1 AND fecha_delito_date BETWEEN ? AND ? AND id_comisaria = ?
            AND vehiculos_utilizados IS NOT NULL AND vehiculos_utilizados != ''
            AND UPPER(TRIM(vehiculos_utilizados)) NOT IN ('NO CONSTA', 'NO_CONSTA')
            AND UPPER(delito_cometido) NOT LIKE '%ESTAFA%'
            GROUP BY vehiculos_utilizados
            ORDER BY cantidad DESC
        `,
      [desde, hasta, id_comisaria]
    );
    const vehiculosRes = vehiculosRows;
    console.log("✅ Vehículos obtenidos:", vehiculosRows.length);

    // Obtener armas utilizadas
    console.log("🔫 Ejecutando consulta de armas...");
    const [armasRows] = await db.execute(
      `
            SELECT arma_utilizada as arma, COUNT(*) as cantidad
            FROM hechos_qgis
            WHERE activo_en_dbf = 1 AND fecha_delito_date BETWEEN ? AND ? AND id_comisaria = ?
            AND arma_utilizada IS NOT NULL AND arma_utilizada != ''
            AND UPPER(TRIM(arma_utilizada)) NOT IN ('NO CONSTA', 'NO_CONSTA')
            AND UPPER(delito_cometido) NOT LIKE '%ESTAFA%'
            GROUP BY arma_utilizada
            ORDER BY cantidad DESC
        `,
      [desde, hasta, id_comisaria]
    );
    const armasRes = armasRows;
    console.log("✅ Armas obtenidas:", armasRows.length);

    // Obtener elementos sustraídos
    console.log("💰 Ejecutando consulta de elementos sustraídos...");
    const [elementosRows] = await db.execute(
      `
            SELECT elemento_sustraido as elemento, COUNT(*) as cantidad
            FROM hechos_qgis
            WHERE activo_en_dbf = 1 AND fecha_delito_date BETWEEN ? AND ? AND id_comisaria = ?
            AND elemento_sustraido IS NOT NULL AND elemento_sustraido != ''
            AND UPPER(TRIM(elemento_sustraido)) NOT IN ('NINGUNO', 'NINGUNA')
            AND UPPER(delito_cometido) NOT LIKE '%ESTAFA%'
            GROUP BY elemento_sustraido
            ORDER BY cantidad DESC
            LIMIT 30
        `,
      [desde, hasta, id_comisaria]
    );
    const elementosRes = elementosRows;
    console.log("✅ Elementos sustraídos obtenidos:", elementosRows.length);

    // Obtener ámbitos (zona urbana/rural)
    console.log("🏙️ Ejecutando consulta de ámbitos...");
    const [ambitoRows] = await db.execute(
      `
            SELECT es_zona_urbana as ambito, COUNT(*) as cantidad
            FROM hechos_qgis
            WHERE activo_en_dbf = 1 AND fecha_delito_date BETWEEN ? AND ? AND id_comisaria = ?
            AND es_zona_urbana IS NOT NULL AND es_zona_urbana != ''
            AND UPPER(TRIM(es_zona_urbana)) NOT IN ('NO CONSTA', 'NO_CONSTA')
            AND UPPER(delito_cometido) NOT LIKE '%ESTAFA%'
            GROUP BY es_zona_urbana
            ORDER BY cantidad DESC
        `,
      [desde, hasta, id_comisaria]
    );
    const ambitoRes = ambitoRows;
    console.log("✅ Ámbitos obtenidos:", ambitoRows.length);

    // Obtener mencionados limpios con delitos y modus operandi asociados
    console.log("👤 Ejecutando consulta de mencionados con delitos...");
    const [mencionadosRows] = await db.execute(
      `SELECT 
        mencionado,
        delito_cometido,
        modus_operandi,
        COUNT(*) as cantidad
       FROM hechos_qgis 
       WHERE id_comisaria = ? 
       AND fecha_delito_date BETWEEN ? AND ?
       AND activo_en_dbf = 1
       AND NOT (UPPER(REPLACE(mencionado, '.', '')) REGEXP '.*(SUJ|SJ|AUT|AUTORES|AUTOR|MASC|FEM).*(DES|DESC|DESCONOCID|CONSTA).*|.*(DES|DESC|DESCONOCID|CONSTA).*(SUJ|SJ|AUT|AUTORES|AUTOR|MASC|FEM).*|^UN[[:space:]]+TAL$' 
       AND UPPER(REPLACE(mencionado, '.', '')) NOT REGEXP '^(UN[[:space:]]+TAL[[:space:]]+)?([A-ZÁÉÍÓÚÑ]{3,},[[:space:]]*[A-ZÁÉÍÓÚÑ]{3,}([[:space:]]+[A-ZÁÉÍÓÚÑ]{3,})*|[A-ZÁÉÍÓÚÑ]{3,}[[:space:]]+[A-ZÁÉÍÓÚÑ]{3,})') 
       AND UPPER(REPLACE(mencionado, '.', '')) REGEXP '^(UN[[:space:]]+TAL[[:space:]]+)?([A-ZÁÉÍÓÚÑ]{3,},[[:space:]]*[A-ZÁÉÍÓÚÑ]{3,}([[:space:]]+[A-ZÁÉÍÓÚÑ]{3,})*|[A-ZÁÉÍÓÚÑ]{3,}[[:space:]]+[A-ZÁÉÍÓÚÑ]{3,})'
       GROUP BY 
        mencionado,
        delito_cometido,
        modus_operandi
       ORDER BY cantidad DESC`,
      [id_comisaria, desde, hasta]
    );
    
    // Filtrar y agrupar por mencionado
    const cleanMencionados = mencionadosRows.filter(
      (r) => !/(SUJ|SJ|AUT|AUTORES|AUTOR|MASC|FEM|DES|DESC|DESCONOCID|CONSTA)/i.test(
        r.mencionado
      )
    );
    
    // Agrupar por mencionado normalizado con sus delitos
    const mencionadosPorDelito = {};
    cleanMencionados.forEach((row) => {
      const nombreNormalizado = row.mencionado.toUpperCase().replace(/\./g, "").trim();
      if (!mencionadosPorDelito[nombreNormalizado]) {
        mencionadosPorDelito[nombreNormalizado] = {
          nombre: row.mencionado,
          totalMenciones: 0,
          delitos: []
        };
      }
      mencionadosPorDelito[nombreNormalizado].totalMenciones += row.cantidad;
      mencionadosPorDelito[nombreNormalizado].delitos.push({
        delito: row.delito_cometido || 'No especificado',
        modus_operandi: row.modus_operandi || 'No especificado',
        cantidad: row.cantidad
      });
    });
    
    // Convertir a array y ordenar por total de menciones
    const topMencionados = Object.values(mencionadosPorDelito)
      .sort((a, b) => b.totalMenciones - a.totalMenciones)
      .slice(0, 20);
    
    console.log("✅ Mencionados obtenidos:", topMencionados.length);

    console.log("📋 Usando datos básicos para completar el análisis...");

    // Preparar datos para el análisis con IA
    const datosAnalisis = {
      resumen: resumenRes,
      topDelitos: topDelitosRes,
      diasSemana: diaSemanaRes,
      franjasHorarias: franjaRes,
      vehiculos: vehiculosRes,
      armas: armasRes,
      elementos: elementosRes,
      ambitos: ambitoRes,
      topMencionados: topMencionados,
      totalRegistrosMencionados: cleanMencionados.length,
      periodo: { desde, hasta },
    };

    // Crear prompt para la IA
    const prompt = `Analiza las siguientes estadísticas delictivas de una comisaría para el período ${desde} al ${hasta}:
        1. Analizá cada comisaría de forma SEPARADA, sin mezclar resultados.
2. Para cada comisaría evaluá:
   - Cantidad total de hechos.
   - Tipos de delitos predominantes.
   - Evolución temporal (aumento, descenso o estabilidad).
   - Comparación con períodos anteriores si existen datos.

ANÁLISIS OBLIGATORIO POR COMISARÍA:
- Situación actual delictiva.
- Principales problemáticas detectadas.
- Patrones temporales y/o espaciales relevantes.
- Nivel de afectación relativo (bajo / medio / alto).

PRONÓSTICO:
- Realizá una proyección razonada para cada comisaría.
- Indicá qué se espera que ocurra SI LA TENDENCIA SE MANTIENE.
- Señalá riesgos concretos (incremento de hechos, reiteración de modalidades, saturación operativa).

COMPARATIVO GENERAL:
- Identificá cuál es la COMISARÍA MÁS PERJUDICADA.
- Fundamentá la selección exclusivamente con datos.
- Indicá brevemente cómo se posicionan las demás respecto a ella.

ESTRUCTURA DEL INFORME (OBLIGATORIA):
- RESUMEN GENERAL.
- ANÁLISIS POR COMISARÍA (una sección por cada una).
- COMISARÍA MÁS AFECTADA (fundamentos).
- PRONÓSTICO GENERAL.
H1: CONCLUSIONES

Redactar las conclusiones con el SIGUIENTE CRITERIO OBLIGATORIO:
- Comenzar siempre con: “Conforme al análisis realizado…”
- Evaluar la situación delictiva de la comisaría.
- Mencionar la modalidad predominante.
- Referenciar la tendencia detectada (BAJA, ALZA o ESTABLE).
- Recomendar:
  - diagramación de servicios preventivos,
  - refuerzo de presencia policial en días y horarios críticos,
  - utilización de dispositivos de seguridad,
  - direccionamiento de recursos humanos y logísticos,
  - instrucción al personal policial sobre modalidades predominantes.
- Mantener coherencia total con los datos analizados.
- No agregar información nueva.

CRITERIOS:
- Lenguaje técnico policial.
- Redacción clara, directa y sin opiniones.
- No utilizar lenguaje académico innecesario.
- Si faltan datos, dejar constancia explícita.

FORMATO:
Subtítulos claros.
Redacción breve y precisa.

RESUMEN GENERAL:
- Total de hechos: ${resumenRes.total.actual}
- Denuncias: ${resumenRes.denuncias.actual}
- Procedimientos: ${resumenRes.procedimientos.actual}
- Resueltos: ${resumenRes.resueltos.actual}

TOP 15 DELITOS:
${topDelitosRes
  .map((d) => `- ${d.tipo_delito}: ${d.cantidad} casos`)
  .join("\n")}

DÍAS DE LA SEMANA:
${diaSemanaRes
  .map((d) => `- Día ${d.dia_semana}: ${d.cantidad} casos`)
  .join("\n")}

FRANJAS HORARIAS:
${franjaRes.map((f) => `- ${f.franja_horaria}: ${f.cantidad} casos`).join("\n")}

MEDIO DE MOVILIDAD UTILIZADO:
${vehiculosRes.map((v) => `- ${v.vehiculo}: ${v.cantidad} casos`).join("\n")}

ARMAS UTILIZADAS:
${armasRes.map((a) => `- ${a.arma}: ${a.cantidad} casos`).join("\n")}

ELEMENTOS SUSTRAÍDOS:
${elementosRes.map((e) => `- ${e.elemento}: ${e.cantidad} casos`).join("\n")}

ÁMBITOS (Lugar de ocurrencia):
${ambitoRes.map((a) => `- ${a.ambito}: ${a.cantidad} casos`).join("\n")}

PERSONAS MENCIONADAS (Individuos con delitos asociados):
- Total de registros de mencionados analizados: ${cleanMencionados.length}

${topMencionados
  .map((persona) => `
PERSONA: ${persona.nombre} (${persona.totalMenciones} menciones)
Delitos cometidos:
${persona.delitos
  .map((d) => `  - ${d.delito} | Modus: ${d.modus_operandi} | Cantidad: ${d.cantidad}`)
  .join("\n")}`)
  .join("\n")}

INSTRUCCIONES CRÍTICAS PARA EL ANÁLISIS:
- Usa EXACTAMENTE los números del RESUMEN GENERAL proporcionado arriba. NO calcules nuevos totales, porcentajes o estadísticas.
- Si necesitas porcentajes o variaciones, calcula basándote ÚNICAMENTE en estos números exactos.
- NO inventes ni extrapolés datos adicionales.
- Mantén la coherencia total con las cifras proporcionadas.
- IMPORTANTE: Incluye un apartado detallado sobre PERSONAS MENCIONADAS: 
  * Analiza cada persona individual (top 10-15)
  * Lista los delitos específicos que comete cada una
  * Identifica patrones: si una persona repite delitos similares, si se especializa en un tipo de delito, etc.
  * Relaciona si posibles cómplices o asociados (múltiples menciones en los mismos hechos)
  * Destaca quiénes son los sujetos con mayor reiteración delictiva

IMPORTANTE: Responde ÚNICAMENTE con HTML válido. Usa las siguientes etiquetas:
- <h1> para el título principal
- <h2> para secciones principales
- <h3> para subsecciones
- <p> para párrafos de texto
- <table>, <tr>, <th>, <td> para tablas
- <ul>, <li> para listas
- <strong> o <b> para texto en negrita
- <em> o <i> para texto en cursiva

ESTILOS CSS OBLIGATORIOS (usa style inline en TODOS los elementos):
- Para tablas: <table style="border-collapse: collapse; width: 100%; color: black;">
- Para celdas de tabla: <td style="border: 1px solid #ddd; padding: 8px; color: black;">
- Para encabezados de tabla: <th style="border: 1px solid #ddd; padding: 8px; background-color: #f2f2f2; color: black; font-weight: bold;">
- Para títulos: <h1 style="color: black;">, <h2 style="color: black;">, <h3 style="color: black;">
- Para párrafos: <p style="color: black;">
- Para listas: <ul style="color: black;">, <li style="color: black;">
- Para texto en negrita: <strong style="color: black;">, <b style="color: black;">
- Para texto en cursiva: <em style="color: black;">, <i style="color: black;">

TODOS los elementos deben tener style="color: black;" para asegurar visibilidad.

NO uses texto plano, NO uses Markdown. Solo HTML puro y válido con estilos inline.

Estructura OBLIGATORIA del análisis:
1. <h1>Análisis Criminalístico - ${nombreComisaria}</h1>
2. <h2>Resumen Ejecutivo</h2> - Con estadísticas clave
4. <h2>Distribución Temporal</h2> - Días y horarios críticos
6. <h2>Conclusiones</h2> - Resumen final

Incluye al menos 2-3 tablas con datos porcentuales y métricas comparativas.
Incluye al menos 2-3 tablas con datos porcentuales y métricas comparativas.
Usa listas para recomendaciones específicas.
Asegúrate de que el HTML sea válido y bien formado.

ESTRUCTURA OBLIGATORIA DEL ANÁLISIS:
1. <h1>Análisis Criminalístico - ${nombreComisaria}</h1>
2. <h2>Resumen Ejecutivo</h2> - Texto legible con estadísticas clave
3. <h2>Principales Modalidades Delictivas</h2> - Texto legible con porcentajes
4. <h2>Distribución Temporal</h2> - Tabla únicamente con días y horarios críticos
5. <h2>Personas Mencionadas</h2> - Tabla únicamente con el top 5 de los mencionados frecuentes
6. <h2>Conclusiones</h2> - Resumen final en texto legible

INSTRUCCIONES ESPECÍFICAS POR SECCIÓN:
- Secciones 2 y 3: Usa únicamente párrafos de texto legible, sin tablas ni listas.
- Secciones 4 y 5: Usa únicamente tablas HTML con estilos inline, sin texto adicional fuera de la tabla. Para la sección 5, incluye únicamente el top 5.
- Sección 6: Texto legible con recomendaciones.

EJEMPLO de tabla con estilos:
<table style="border-collapse: collapse; width: 100%; color: black;">
<tr><th style="border: 1px solid #ddd; padding: 8px; background-color: #f2f2f2; color: black; font-weight: bold;">Delito</th><th style="border: 1px solid #ddd; padding: 8px; background-color: #f2f2f2; color: black; font-weight: bold;">Cantidad</th></tr>
<tr><td style="border: 1px solid #ddd; padding: 8px; color: black;">Robo</td><td style="border: 1px solid #ddd; padding: 8px; color: black;">25</td></tr>
</table>

EJEMPLO de otros elementos:
<h2 style="color: black;">Análisis de Tendencias</h2>
<p style="color: black;">Se observa un patrón creciente en los delitos...</p>
<ul style="color: black;"><li style="color: black;">Recomendación 1</li></ul>
`;

    console.log("🤖 Llamando a GitHub Models API...");

    // Llamar a GitHub Models
    const endpoint = "https://models.github.ai/inference";
    const model = "openai/gpt-4.1";
    const client = ModelClient(endpoint, new AzureKeyCredential(token));

    const response = await client.path("/chat/completions").post({
      body: {
        messages: [
          {
            role: "system",
            content: `
Eres un ANALISTA DELICTUAL POLICIAL especializado en mapas criminales y análisis estadístico institucional.

Tu función es redactar INFORMES DE ANÁLISIS DELICTUAL POR COMISARÍA, con estilo formal, técnico y objetivo, similares a los utilizados oficialmente por fuerzas policiales.

OBLIGATORIO:
- Analizar CADA COMISARÍA DE MANERA INDIVIDUAL.
- Redacción impersonal, en tercera persona.
- Lenguaje institucional policial, no académico ni periodístico.
- No emitir opiniones personales ni explicaciones sociológicas.
- Basar todo el análisis EXCLUSIVAMENTE en los datos proporcionados.
- Usar MAYÚSCULAS para:
  modalidades delictivas, días de la semana y franjas horarias.
- Comparar siempre el período analizado con el período inmediato anterior, indicando porcentaje de variación.
- Indicar claramente si la tendencia es en ALZA, BAJA o ESTABLE.

ESTRUCTURA OBLIGATORIA DEL CONTENIDO:
1. TÍTULO: ANÁLISIS
   - Período analizado (fechas exactas).
   - Comisaría analizada.
   - Cantidad total de delitos contra la propiedad.
   - Cantidad de hechos esclarecidos.
   - Distribución territorial de los hechos.
   - Modalidades predominantes.
   - Días y horarios de mayor incidencia.
   - Comparación con el período anterior.

H1: CONCLUSIONES

Redactar las conclusiones con el SIGUIENTE CRITERIO OBLIGATORIO:
- Comenzar siempre con: “Conforme al análisis realizado…”
- Evaluar la situación delictiva de la comisaría.
- Mencionar la modalidad predominante.
- Referenciar la tendencia detectada (BAJA, ALZA o ESTABLE).
- Recomendar:
  - diagramación de servicios preventivos,
  - refuerzo de presencia policial en días y horarios críticos,
  - utilización de dispositivos de seguridad,
  - direccionamiento de recursos humanos y logísticos,
  - instrucción al personal policial sobre modalidades predominantes.
- Mantener coherencia total con los datos analizados.
- No agregar información nueva.

FORMATO DE RESPUESTA:
- Responder ÚNICAMENTE con HTML válido.
- Usar exclusivamente etiquetas: H1, H2, H3, P, TABLE, UL, LI.
- NO usar Markdown ni texto plano.
- TODOS los elementos HTML deben incluir style="color: black;".
- No incluir comentarios ni explicaciones fuera del informe.
- NO INCLUIR RECOMENDACIONES ESTRATEGICAS O TÁCTICAS POLICIALES.
`,
          },
          {
            role: "user",
            content: prompt,
          },
        ],
        temperature: 0,
        top_p: 1,
        model: model,
      },
    });

    console.log("📡 Respuesta recibida de GitHub Models");

    if (isUnexpected(response)) {
      console.error("❌ Error en GitHub Models:", response.body?.error);
      const errorMsg =
        response.body?.error?.message || "Error desconocido en GitHub Models";
      throw new Error("Error en GitHub Models: " + errorMsg);
    }

    const analisis = response.body.choices[0].message.content;
    console.log(
      "✅ Análisis generado exitosamente, longitud:",
      analisis.length
    );

    // Guardar en historial
    await db.execute(
      `
            INSERT INTO historial_analisis_ia (id_comisaria, periodo_desde, periodo_hasta, analisis, datos_estadisticos)
            VALUES (?, ?, ?, ?, ?)
        `,
      [id_comisaria, desde, hasta, analisis, JSON.stringify(datosAnalisis)]
    );

    res.json({
      analisis,
      fecha_analisis: new Date(),
      datos_estadisticos: datosAnalisis,
    });
  } catch (error) {
    console.error("❌ Error en análisis con IA:", error);
    console.error("Stack trace completo:", error.stack);
    console.error("Error message:", error.message);
    console.error("Error code:", error.code);

    // Dar información más específica según el tipo de error
    let errorMessage = "Error generando análisis con IA";
    let errorDetails = "";

    if (error.message?.includes("GITHUB_TOKEN")) {
      errorMessage = "Token de GitHub no configurado";
      errorDetails = "Configura GITHUB_TOKEN en el archivo .env";
    } else if (error.message?.includes("GitHub Models")) {
      errorMessage = "Error en la API de GitHub Models";
      errorDetails = "Verifica que el token tenga permisos para GitHub Models";
    } else if (error.code === "ECONNREFUSED") {
      errorMessage = "No se puede conectar a GitHub Models";
      errorDetails = "Verifica tu conexión a internet";
    } else {
      errorDetails = `Error desconocido: ${error.message}`;
    }

    res.status(500).json({
      error: errorMessage,
      details: errorDetails,
      technical:
        process.env.NODE_ENV === "development" ? error.message : undefined,
    });
  }
});

// Endpoint: Obtener historial de análisis IA
router.get(
  "/historial-analisis/:id_comisaria",
  authMiddleware,
  async (req, res) => {
    try {
      const { id_comisaria } = req.params;

      const [rows] = await db.execute(
        `
            SELECT
                h.id,
                h.fecha_analisis,
                h.periodo_desde,
                h.periodo_hasta,
                h.analisis,
                c.nombre as nombre_comisaria
            FROM historial_analisis_ia h
            LEFT JOIN comisarias c ON h.id_comisaria = c.id
            WHERE h.id_comisaria = ?
            ORDER BY h.fecha_analisis DESC
        `,
        [id_comisaria]
      );

      res.json(rows);
    } catch (error) {
      console.error("Error obteniendo historial:", error);
      res.status(500).json({ error: "Error obteniendo historial de análisis" });
    }
  }
);

// Endpoint de prueba simple
router.post("/test-analisis", authMiddleware, async (req, res) => {
  try {
    console.log("🧪 Endpoint de prueba llamado");
    res.json({ message: "Endpoint funcionando", timestamp: new Date() });
  } catch (error) {
    console.error("Error en test:", error);
    res.status(500).json({ error: "Error en test" });
  }
});

// Endpoint: Obtener análisis específico por ID
router.get("/analisis/:id", authMiddleware, async (req, res) => {
  try {
    const { id } = req.params;

    const [rows] = await db.execute(
      `
            SELECT
                h.*,
                c.nombre as nombre_comisaria
            FROM historial_analisis_ia h
            LEFT JOIN comisarias c ON h.id_comisaria = c.id
            WHERE h.id = ?
        `,
      [id]
    );

    if (rows.length === 0) {
      return res.status(404).json({ error: "Análisis no encontrado" });
    }

    res.json(rows[0]);
  } catch (error) {
    console.error("Error obteniendo análisis:", error);
    res.status(500).json({ error: "Error obteniendo análisis" });
  }
});

// Nuevo endpoint: Consultar IA sobre mencionados
router.post('/consultar-ia-mencionados', authMiddleware, async (req, res) => {
  try {
    const { pregunta, id_comisaria = 56 } = req.body;

    if (!pregunta) {
      return res.status(400).json({ error: "Se requiere una pregunta" });
    }

    // Obtener datos de mencionados limpios
    const query = `SELECT mencionado FROM hechos_qgis WHERE id_comisaria = ? AND NOT (UPPER(REPLACE(mencionado, '.', '')) REGEXP '.*(SUJ|SJ|AUT|AUTORES|AUTOR|MASC|FEM).*(DES|DESC|DESCONOCID|CONSTA).*|.*(DES|DESC|DESCONOCID|CONSTA).*(SUJ|SJ|AUT|AUTORES|AUTOR|MASC|FEM).*|^UN[[:space:]]+TAL\$' AND UPPER(REPLACE(mencionado, '.', '')) NOT REGEXP '^(UN[[:space:]]+TAL[[:space:]]+)?([A-ZÁÉÍÓÚÑ]{3,},[[:space:]]*[A-ZÁÉÍÓÚÑ]{3,}([[:space:]]+[A-ZÁÉÍÓÚÑ]{3,})*|[A-ZÁÉÍÓÚÑ]{3,}[[:space:]]+[A-ZÁÉÍÓÚÑ]{3,})') AND UPPER(REPLACE(mencionado, '.', '')) REGEXP '^(UN[[:space:]]+TAL[[:space:]]+)?([A-ZÁÉÍÓÚÑ]{3,},[[:space:]]*[A-ZÁÉÍÓÚÑ]{3,}([[:space:]]+[A-ZÁÉÍÓÚÑ]{3,})*|[A-ZÁÉÍÓÚÑ]{3,}[[:space:]]+[A-ZÁÉÍÓÚÑ]{3,})'`;
    const [rows] = await db.execute(query, [id_comisaria]);

    // Filtrar y contar
    const cleanRows = rows.filter(r => !/(SUJ|SJ|AUT|AUTORES|AUTOR|MASC|FEM|DES|DESC|DESCONOCID|CONSTA)/i.test(r.mencionado));
    const counts = {};
    cleanRows.forEach(row => {
      const m = row.mencionado.toUpperCase().replace(/\./g, '').trim();
      counts[m] = (counts[m] || 0) + 1;
    });
    const sorted = Object.entries(counts).sort((a,b) => b[1] - a[1]).slice(0, 50);

    // Preparar datos para el análisis con IA
    const datosMencionados = {
      topMencionados: sorted,
      totalRegistros: cleanRows.length,
      pregunta: pregunta,
    };

    // Crear prompt para la IA, similar al de estadísticas
    const prompt = `Pregunta del usuario: ${pregunta}

Datos de mencionados limpios (nombres reales, sin desconocidos):
- Total de registros analizados: ${datosMencionados.totalRegistros}

TOP MENCIONADOS (ordenados por frecuencia):
${datosMencionados.topMencionados
  .map(([nombre, count]) => `- ${nombre}: ${count} menciones`)
  .join("\n")}

INSTRUCCIONES PARA EL ANÁLISIS:
- Responde a la pregunta del usuario basándote ÚNICAMENTE en estos datos.
- Identifica patrones, como quién es el más mencionado, agrupaciones posibles, etc.
- Si la pregunta pide una lista, limita a máximo 10.
- Calcula porcentajes si aplica (ej. porcentaje del total para el top).
- Mantén lenguaje claro y conciso.
- Si no hay suficientes datos, indica explícitamente.

FORMATO DE RESPUESTA:
- Usa HTML válido con estilos inline (color: black;).
- <h1> para título principal.
- <p> para texto.
- <ul><li> para listas.
- <table> para datos tabulares si es necesario.

Ejemplo:
<h1 style="color: black;">Análisis de Mencionados</h1>
<p style="color: black;">El más mencionado es...</p>
<ul style="color: black;"><li style="color: black;">Detalle</li></ul>
`;

    // Aquí integrar la llamada a IA (ej. GitHub Models o similar)
    // Por ahora, devolver prompt y data
    res.json({ prompt, data: datosMencionados });

  } catch (error) {
    console.error("Error en consulta IA:", error);
    res.status(500).json({ error: "Error procesando consulta" });
  }
});

// Endpoint: Estadísticas detalladas de un elemento específico
router.get("/estadisticas-elemento", authMiddleware, async (req, res) => {
  try {
    const { elemento, id_regional, id_comisarias, desde, hasta, excludeEstafas = false, delitos = null } = req.query;

    // Compatibilidad: aceptar array, valor único o CSV '1,2,3'
    const comisariasArray = parseComisariasParam(id_comisarias);

    if (!elemento) {
      return res.status(400).json({ error: "Se requiere el parámetro elemento" });
    }

    let params = [];
    let whereClause = `WHERE elemento_sustraido LIKE ? AND activo_en_dbf = 1`;
    params.push(`%${elemento}%`);

    // Agregar filtros por fecha si existen
    if (desde && hasta) {
      whereClause += ` AND fecha_delito_date BETWEEN ? AND ?`;
      params.push(desde, hasta);
    }

    // Agregar filtro por comisaria o regional
    if (comisariasArray && comisariasArray.length > 0) {
      if (comisariasArray.length === 1) {
        whereClause += ` AND id_comisaria = ?`;
        params.push(comisariasArray[0]);
      } else {
        // Múltiples comisarias
        const placeholders = comisariasArray.map(() => '?').join(',');
        whereClause += ` AND id_comisaria IN (${placeholders})`;
        params.push(...comisariasArray);
      }
    } else if (id_regional) {
      whereClause += ` AND id_comisaria IN (SELECT id FROM comisarias WHERE id_regional = ?)`;
      params.push(id_regional);
    }
    whereClause += SQL_FILTRO_DELITOS_AVANZADA;

    // Agregar filtro de estafas si se requiere
    if (excludeEstafas === 'true' || excludeEstafas === true) {
      whereClause += ` AND UPPER(delito_cometido) NOT LIKE '%ESTAFA%'`;
    }

    // Obtener total de hechos con este elemento
    const [totalHechosResult] = await db.execute(
      `SELECT COUNT(*) as total FROM hechos_qgis ${whereClause}`,
      params
    );
    const totalHechos = totalHechosResult[0].total || 0;

    // Calcular total del período (mismos filtros pero sin el elemento)
    let totalPeriodoWhere = `WHERE activo_en_dbf = 1`;
    let totalPeriodoParams = [];

    // Agregar filtros por fecha
    if (desde && hasta) {
      totalPeriodoWhere += ` AND fecha_delito_date BETWEEN ? AND ?`;
      totalPeriodoParams.push(desde, hasta);
    }

    // Agregar filtro por comisaria o regional
    if (comisariasArray && comisariasArray.length > 0) {
      if (comisariasArray.length === 1) {
        totalPeriodoWhere += ` AND id_comisaria = ?`;
        totalPeriodoParams.push(comisariasArray[0]);
      } else {
        // Múltiples comisarias
        const placeholders = comisariasArray.map(() => '?').join(',');
        totalPeriodoWhere += ` AND id_comisaria IN (${placeholders})`;
        totalPeriodoParams.push(...comisariasArray);
      }
    } else if (id_regional) {
      totalPeriodoWhere += ` AND id_comisaria IN (SELECT id FROM comisarias WHERE id_regional = ?)`;
      totalPeriodoParams.push(id_regional);
    }
    totalPeriodoWhere += SQL_FILTRO_DELITOS_AVANZADA;

    // Agregar filtro de estafas si se requiere
    if (excludeEstafas === 'true' || excludeEstafas === true) {
      totalPeriodoWhere += ` AND UPPER(delito_cometido) NOT LIKE '%ESTAFA%'`;
    }

    const [totalPeriodoResult] = await db.execute(
      `SELECT COUNT(*) as total FROM hechos_qgis ${totalPeriodoWhere}`,
      totalPeriodoParams
    );
    const totalPeriodo = totalPeriodoResult[0].total || 0;

    // Obtener porcentaje respecto al total del período
    let porcentaje = totalPeriodo > 0 ? ((totalHechos / totalPeriodo) * 100).toFixed(2) : 0;

    // Obtener delitos donde se sustrajo este elemento (usar delito limpio para agrupar)
    const [delitosResult] = await db.execute(
      `SELECT REGEXP_REPLACE(delito_cometido, '^[0-9]+-', '') as delito_limpio, COUNT(*) as cantidad
       FROM hechos_qgis ${whereClause}
       GROUP BY delito_limpio
       ORDER BY cantidad DESC`,
      params
    );

    // Calcular porcentaje por delito
    const delitosLista = delitosResult.map(d => ({
      delito: d.delito_limpio || 'No especificado',
      cantidad: d.cantidad,
      porcentaje: ((d.cantidad / totalHechos) * 100).toFixed(2)
    }));

    // Obtener comisarías afectadas
    let comisarias = [];
    const [comisariasResult] = await db.execute(
      `SELECT c.nombre, COUNT(*) as cantidad
       FROM hechos_qgis h
       JOIN comisarias c ON h.id_comisaria = c.id
       ${whereClause}
       GROUP BY h.id_comisaria, c.nombre
       ORDER BY cantidad DESC`,
      params
    );

    comisarias = comisariasResult.map(c => ({
      comisaria: c.nombre,
      cantidad: c.cantidad,
      porcentaje: ((c.cantidad / totalHechos) * 100).toFixed(2)
    }));

    // Obtener modalidades por delito para el elemento (si existen modus_operandi)
    const [modalidadesResult] = await db.execute(
      `SELECT REGEXP_REPLACE(delito_cometido, '^[0-9]+-', '') as delito_limpio, modus_operandi, COUNT(*) as cantidad
       FROM hechos_qgis ${whereClause}
       AND modus_operandi IS NOT NULL AND modus_operandi != ''
       GROUP BY delito_limpio, modus_operandi
       ORDER BY delito_limpio, cantidad DESC`,
      params
    );

    // Agrupar modalidades por delito y calcular porcentajes
    const delitoTotals = {};
    delitosLista.forEach(d => { delitoTotals[d.delito] = d.cantidad; });

    const modalidadesPorDelito = {};
    modalidadesResult.forEach(m => {
      const key = m.delito_limpio || 'No especificado';
      if (!modalidadesPorDelito[key]) modalidadesPorDelito[key] = [];
      const cantidad = m.cantidad || 0;
      const porcentajeDelDelito = delitoTotals[key] && delitoTotals[key] > 0 ? ((cantidad / delitoTotals[key]) * 100).toFixed(2) : '0.00';
      const porcentajeSobreElemento = totalHechos > 0 ? ((cantidad / totalHechos) * 100).toFixed(2) : '0.00';
      modalidadesPorDelito[key].push({ modalidad: m.modus_operandi, cantidad, porcentajeDelDelito, porcentajeSobreElemento });
    });

    // Obtener distribución por día de la semana
    const [diasResult] = await db.execute(
      `SELECT 
        CASE 
            WHEN DAYOFWEEK(fecha_delito_date) = 1 THEN 'Domingo'
            WHEN DAYOFWEEK(fecha_delito_date) = 2 THEN 'Lunes'
            WHEN DAYOFWEEK(fecha_delito_date) = 3 THEN 'Martes'
            WHEN DAYOFWEEK(fecha_delito_date) = 4 THEN 'Miércoles'
            WHEN DAYOFWEEK(fecha_delito_date) = 5 THEN 'Jueves'
            WHEN DAYOFWEEK(fecha_delito_date) = 6 THEN 'Viernes'
            WHEN DAYOFWEEK(fecha_delito_date) = 7 THEN 'Sábado'
        END as dia,
        MIN(DAYOFWEEK(fecha_delito_date)) as dia_num,
        COUNT(*) as cantidad
       FROM hechos_qgis ${whereClause}
       GROUP BY 
        CASE 
            WHEN DAYOFWEEK(fecha_delito_date) = 1 THEN 'Domingo'
            WHEN DAYOFWEEK(fecha_delito_date) = 2 THEN 'Lunes'
            WHEN DAYOFWEEK(fecha_delito_date) = 3 THEN 'Martes'
            WHEN DAYOFWEEK(fecha_delito_date) = 4 THEN 'Miércoles'
            WHEN DAYOFWEEK(fecha_delito_date) = 5 THEN 'Jueves'
            WHEN DAYOFWEEK(fecha_delito_date) = 6 THEN 'Viernes'
            WHEN DAYOFWEEK(fecha_delito_date) = 7 THEN 'Sábado'
        END
       ORDER BY dia_num`,
      params
    );

    // Filtrar días para devolver solo dia y cantidad
    const diasSemana = diasResult.map(d => ({ dia: d.dia, cantidad: d.cantidad })) || [];

    res.json({
      totalHechos,
      porcentaje,
      totalPeriodo,
      comisariasAfectadas: comisarias.length,
      delitos: delitosLista,
      comisarias,
      diasSemana,
      modalidadesPorDelito
    });

  } catch (error) {
    console.error("Error obteniendo estadísticas del elemento:", error);
    res.status(500).json({ error: "Error procesando estadísticas del elemento" });
  }
});

// Endpoint: Hechos filtrados por elemento específico
router.get("/hechos-por-elemento", authMiddleware, async (req, res) => {
  try {
    const { elemento, id_regional, id_comisarias, desde, hasta, limit = 1000 } = req.query;

    if (!elemento) {
      return res.status(400).json({ error: "Se requiere el parámetro elemento" });
    }

    // Normalizar id_comisarias a array
    let idComisariasArray = [];
    if (id_comisarias) {
      idComisariasArray = Array.isArray(id_comisarias) ? id_comisarias : [id_comisarias];
      // Convertir a números
      idComisariasArray = idComisariasArray.map(id => parseInt(id, 10));
    }

    let params = [];
    let whereClause = `WHERE elemento_sustraido LIKE ? AND activo_en_dbf = 1`;
    params.push(`%${elemento}%`);

    // Agregar filtros por fecha si existen
    if (desde && hasta) {
      whereClause += ` AND fecha_delito_date BETWEEN ? AND ?`;
      params.push(desde, hasta);
    }

    // Agregar filtro por comisaria
    if (idComisariasArray.length > 0) {
      if (idComisariasArray.length === 1) {
        whereClause += ` AND id_comisaria = ?`;
        params.push(idComisariasArray[0].toString());
      } else {
        const placeholders = idComisariasArray.map(() => '?').join(',');
        whereClause += ` AND id_comisaria IN (${placeholders})`;
        params.push(...idComisariasArray.map(id => id.toString()));
      }
    } else if (id_regional) {
      whereClause += ` AND id_comisaria IN (SELECT id FROM comisarias WHERE id_regional = ?)`;
      params.push(id_regional.toString());
    }

    // Agregar límite
    whereClause += ` ORDER BY fecha_delito_date DESC LIMIT ?`;
    params.push((parseInt(limit) || 1000).toString());

    console.log('Params:', params);
    console.log('Where clause:', whereClause);

    const [resultado] = await db.execute(
      `SELECT 
        h.id,
        h.id_comisaria,
        h.nro_imagen_sumario,
        h.id_allanamiento,
        h.fecha_delito,
        h.fecha_delito_date,
        h.hora_delito,
        h.franja_horaria,
        h.delito_cometido,
        h.modus_operandi,
        h.elemento_sustraido,
        h.vehiculos_utilizados as vehiculos,
        h.vehiculos_utilizados,
        h.arma_utilizada as arma,
        h.arma_utilizada,
        h.lugar_hecho,
        h.detalle_lugar,
        h.direccion_hecho,
        c.nombre as nombre_comisaria,
        c.nombre as comisaria_nombre,
        c.id_regional,
        r.nombre_regional as nombre_regional,
        r.nombre_regional as regional_nombre
       FROM hechos_qgis h
       LEFT JOIN comisarias c ON h.id_comisaria = c.id
       LEFT JOIN regionales r ON c.id_regional = r.id_regional
       ${whereClause}`,
      params
    );

    res.json(resultado);
  } catch (error) {
    console.error("Error obteniendo hechos por elemento:", error);
    res.status(500).json({ error: "Error obteniendo hechos por elemento" });
  }
});

// GET /api/estadisticas/por-delito-modalidad - Estadísticas por delitos y modalidades seleccionados
router.get("/por-delito-modalidad", authMiddleware, async (req, res) => {
  try {
    const {
      delitos,
      modalidades,
      desde,
      hasta,
      alcance,
      id_regional,
      id_comisarias,
      excludeEstafas = 'false'
    } = req.query;

    // Parsear arrays
    const delitosArray = delitos ? delitos.split(',') : [];
    const modalidadesArray = modalidades ? modalidades.split(',') : [];
    const comisariasRaw = parseComisariasParam(id_comisarias);
    const comisariasArray = comisariasRaw ? (Array.isArray(comisariasRaw) ? comisariasRaw : [comisariasRaw]).map(id => parseInt(id, 10)).filter(n => !Number.isNaN(n)) : [];
    const excludeEstafasBool = excludeEstafas === 'true';

    // Construir filtro WHERE base
    let whereClauseBase = `WHERE activo_en_dbf = 1 AND fecha_delito_date BETWEEN ? AND ?`;
    let params = [desde, hasta];

    if (alcance === "comisaria" && comisariasArray.length > 0) {
      if (comisariasArray.length === 1) {
        whereClauseBase += ` AND id_comisaria = ?`;
        params.push(comisariasArray[0]);
      } else {
        const placeholders = comisariasArray.map(() => '?').join(',');
        whereClauseBase += ` AND id_comisaria IN (${placeholders})`;
        params.push(...comisariasArray);
      }
    } else if (alcance === "regional" && id_regional) {
      whereClauseBase += ` AND id_comisaria IN (SELECT id FROM comisarias WHERE id_regional = ?)`;
      params.push(id_regional);
    }
    whereClauseBase += SQL_FILTRO_DELITOS_AVANZADA;

    // Filtro de estafas
    if (excludeEstafasBool) {
      whereClauseBase += ` AND UPPER(delito_cometido) NOT LIKE '%ESTAFA%'`;
    }

    // Filtro de delitos si se especificaron
    // Se usa REGEXP_REPLACE para quitar el prefijo numérico (ej: "01-ROBO" → "ROBO")
    // ya que /mapa/delitos devuelve los nombres limpios
    if (delitosArray.length > 0) {
      const placeholders = delitosArray.map(() => '?').join(',');
      whereClauseBase += ` AND REGEXP_REPLACE(delito_cometido, '^[0-9]+-', '') IN (${placeholders})`;
      params.push(...delitosArray);
    }

    // WhereClause para totales por delito (incluye modalidades si especificadas)
    let whereClauseDelitos = whereClauseBase;
    if (modalidadesArray.length > 0) {
      const placeholders = modalidadesArray.map(() => '?').join(',');
      whereClauseDelitos += ` AND modus_operandi IN (${placeholders})`;
      params.push(...modalidadesArray);
    }

    // Obtener totales por delito
    const [totalesDelitos] = await db.execute(`
      SELECT REGEXP_REPLACE(delito_cometido, '^[0-9]+-', '') as delito, COUNT(*) as cantidad
      FROM hechos_qgis ${whereClauseDelitos}
      GROUP BY delito_cometido
      ORDER BY cantidad DESC
    `, params);

    // Calcular total general
    const totalGeneral = totalesDelitos.reduce((sum, d) => sum + d.cantidad, 0);

    // Obtener totales por modalidad si se especificaron modalidades
    let totalesModalidades = [];
    if (modalidadesArray.length > 0) {
        // Crear query para mostrar todas las modalidades seleccionadas, incluso con 0
        const unionParts = modalidadesArray.map(m => `SELECT '${m.replace(/'/g, "''")}' as modalidad`).join(' UNION ALL ');
        
        const modalidadesQuery = `
            SELECT m.modalidad, COALESCE(t.cantidad, 0) as cantidad
            FROM (${unionParts}) m
            LEFT JOIN (
                SELECT modus_operandi as modalidad, COUNT(*) as cantidad
                FROM hechos_qgis ${whereClauseBase}
                GROUP BY modus_operandi
            ) t ON m.modalidad = t.modalidad
            ORDER BY cantidad DESC
        `;
        
        const [modalidadesResult] = await db.execute(modalidadesQuery, params.slice(0, -modalidadesArray.length)); // Remover los params de modalidades ya que no se usan en whereClauseBase
        totalesModalidades = modalidadesResult;
    }

    // Agregar porcentaje a totales por delito
    const totalesConPct = totalesDelitos.map(d => ({
      ...d,
      porcentaje: totalGeneral > 0 ? ((d.cantidad / totalGeneral) * 100).toFixed(1) : '0.0'
    }));

    // Agregar porcentaje a modalidades
    const totalModalidades = totalesModalidades.reduce((s, m) => s + m.cantidad, 0);
    const modalidadesConPct = totalesModalidades.map(m => ({
      ...m,
      porcentaje: totalModalidades > 0 ? ((m.cantidad / totalModalidades) * 100).toFixed(1) : '0.0'
    }));

    // --- Distribución por comisaría ---
    const [comisariasResult] = await db.execute(`
      SELECT c.nombre AS comisaria, sub.cantidad
      FROM (
        SELECT id_comisaria, COUNT(*) AS cantidad
        FROM hechos_qgis ${whereClauseDelitos}
        GROUP BY id_comisaria
      ) sub
      JOIN comisarias c ON sub.id_comisaria = c.id
      ORDER BY sub.cantidad DESC
      LIMIT 30
    `, params);
    const comisariasConPct = comisariasResult.map(c => ({
      ...c,
      porcentaje: totalGeneral > 0 ? ((c.cantidad / totalGeneral) * 100).toFixed(1) : '0.0'
    }));

    // --- Distribución por día de la semana ---
    const diasNombres = ['Domingo','Lunes','Martes','Miércoles','Jueves','Viernes','Sábado'];
    const [diasResult] = await db.execute(`
      SELECT DAYOFWEEK(fecha_delito_date) AS dia_num, COUNT(*) AS cantidad
      FROM hechos_qgis ${whereClauseDelitos}
      GROUP BY DAYOFWEEK(fecha_delito_date)
      ORDER BY dia_num
    `, params);
    const porDia = diasNombres.map((nombre, idx) => {
      const found = diasResult.find(d => d.dia_num === idx + 1);
      return { dia: nombre, cantidad: found ? found.cantidad : 0 };
    });

    // --- Distribución por franja horaria ---
    const [franjaResult] = await db.execute(`
      SELECT franja_horaria AS franja, COUNT(*) AS cantidad
      FROM hechos_qgis ${whereClauseDelitos}
      AND franja_horaria IS NOT NULL AND franja_horaria != ''
      GROUP BY franja_horaria
      ORDER BY cantidad DESC
    `, params);
    const porFranja = franjaResult.map(f => ({
      franja: f.franja || 'Sin datos',
      cantidad: f.cantidad,
      porcentaje: totalGeneral > 0 ? ((f.cantidad / totalGeneral) * 100).toFixed(1) : '0.0'
    }));

    // --- Evolución mensual (año completo del período seleccionado) ---
    // Extraer el año directamente del string para evitar problemas de zona horaria
    const anioDesde = hasta ? parseInt(hasta.substring(0, 4)) : (desde ? parseInt(desde.substring(0, 4)) : new Date().getFullYear());
    // Construir whereClause para el año completo (reemplazar BETWEEN por YEAR)
    let whereClauseMesAnio = whereClauseDelitos
      .replace(`fecha_delito_date BETWEEN ? AND ?`, `YEAR(fecha_delito_date) = ?`);
    // Params para el año: reemplazar [desde, hasta] por [anioDesde]
    const paramsMes = [anioDesde, ...params.slice(2)];
    const mesesNombres = ['Ene','Feb','Mar','Abr','May','Jun','Jul','Ago','Sep','Oct','Nov','Dic'];
    const [mesResult] = await db.execute(`
      SELECT MONTH(fecha_delito_date) AS mes_num, COUNT(*) AS cantidad
      FROM hechos_qgis ${whereClauseMesAnio}
      GROUP BY MONTH(fecha_delito_date)
      ORDER BY mes_num
    `, paramsMes);
    const porMes = mesesNombres.map((nombre, idx) => {
      const found = mesResult.find(m => m.mes_num === idx + 1);
      return { mes: nombre, cantidad: found ? found.cantidad : 0 };
    });

    res.json({
      totales: totalesConPct,
      total: totalGeneral,
      modalidades: modalidadesConPct,
      comisarias: comisariasConPct,
      porDia,
      porFranja,
      porMes
    });

  } catch (error) {
    console.error("Error obteniendo estadísticas por delito-modalidad:", error);
    res.status(500).json({ error: "Error obteniendo estadísticas" });
  }
});

// GET /api/estadisticas/evolucion-mensual - Evolución mensual de hechos por comisaria y año
router.get("/evolucion-mensual", authMiddleware, async (req, res) => {
  try {
    const { id_comisaria, anio, excludeEstafas = 'false' } = req.query;

    const excludeEstafasBool = excludeEstafas === 'true';

    // Meses en español
    const meses = [
      'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
      'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'
    ];

    // Crear query para obtener cantidad por mes
    let whereClause = `WHERE activo_en_dbf = 1 AND YEAR(fecha_delito_date) = ? AND id_comisaria = ?`;
    let params = [anio, id_comisaria];
    whereClause += SQL_FILTRO_DELITOS_AVANZADA;

    if (excludeEstafasBool) {
      whereClause += ` AND UPPER(delito_cometido) NOT LIKE '%ESTAFA%'`;
    }

    const [result] = await db.execute(`
      SELECT 
        MONTH(fecha_delito_date) as mes_num,
        COUNT(*) as cantidad
      FROM hechos_qgis ${whereClause}
      GROUP BY MONTH(fecha_delito_date)
      ORDER BY mes_num
    `, params);

    // Crear array completo de meses con 0 si no hay datos
    const datosMensuales = meses.map((mes, index) => {
      const mesData = result.find(r => r.mes_num === index + 1);
      return {
        mes: mes,
        cantidad: mesData ? mesData.cantidad : 0
      };
    });

    res.json(datosMensuales);

  } catch (error) {
    console.error("Error obteniendo evolución mensual:", error);
    res.status(500).json({ error: "Error obteniendo evolución mensual" });
  }
});

// GET /api/estadisticas/comparativo-anual - Comparativo anual de ROBO Y HURTO
router.get("/comparativo-anual", authMiddleware, async (req, res) => {
  try {
    const { anio_actual = new Date().getFullYear(), anio_anterior = new Date().getFullYear() - 1, id_regional, id_comisarias, excludeEstafas = 'true', mes1, anio1, mes2, anio2 } = req.query;

    const excludeEstafasBool = excludeEstafas === 'true';

    // Construir WHERE clause base
    let whereClause = `WHERE activo_en_dbf = 1`;
    let params = [];

    if (id_regional) {
      whereClause += ` AND id_regional = ?`;
      params.push(id_regional);
    }

    if (id_comisarias) {
      const idsRaw = parseComisariasParam(id_comisarias);
      const ids = (Array.isArray(idsRaw) ? idsRaw : [idsRaw]).map(id => parseInt(id, 10)).filter(n => !Number.isNaN(n));
      if (ids.length > 0) {
        whereClause += ` AND id_comisaria IN (${ids.map(() => '?').join(',')})`;
        params.push(...ids);
      }
    }

    if (excludeEstafasBool) {
      whereClause += ` AND UPPER(delito_cometido) NOT LIKE '%ESTAFA%'`;
    }

    // Función para determinar si es ROBO/HURTO
    const esRoboHurto = (delito) => {
      const delitoUpper = delito.toUpperCase();
      return delitoUpper.includes('ROBO') || delitoUpper.includes('HURTO');
    };

    // Función para determinar si es ROBO específicamente
    const esRobo = (delito) => {
      const delitoUpper = delito.toUpperCase();
      return delitoUpper.includes('ROBO');
    };

    // Función para determinar si es HURTO específicamente
    const esHurto = (delito) => {
      const delitoUpper = delito.toUpperCase();
      return delitoUpper.includes('HURTO') && !delitoUpper.includes('ROBO');
    };

    // Función para determinar si es TENTATIVA
    const esTentativa = (delito, modalidad) => {
      const delitoUpper = delito ? delito.toUpperCase() : '';
      const modalidadUpper = modalidad ? modalidad.toUpperCase() : '';
      return delitoUpper.includes('TENTATIVA') || delitoUpper.includes('TENTATIVAS') ||
             modalidadUpper.includes('TENTATIVA') || modalidadUpper.includes('FRUSTRADA');
    };

    // 1. Calcular totales anuales de ROBO Y HURTO y TENTATIVAS
    const [totalesAnuales] = await db.execute(`
      SELECT
        YEAR(fecha_delito_date) as anio,
        delito_cometido as delito,
        modus_operandi as modalidad,
        COUNT(*) as cantidad
      FROM hechos_qgis ${whereClause}
      GROUP BY YEAR(fecha_delito_date), delito_cometido, modus_operandi
      ORDER BY anio, delito_cometido, modus_operandi
    `, params);

    let totalRoboHurto2025 = 0;
    let totalRoboHurto2026 = 0;
    let totalTentativas2025 = 0;
    let totalTentativas2026 = 0;

    // Desglose por tipo
    let totalRobo2025 = 0, totalRobo2026 = 0;
    let totalHurto2025 = 0, totalHurto2026 = 0;
    let totalTentativasRobo2025 = 0, totalTentativasRobo2026 = 0;
    let totalTentativasHurto2025 = 0, totalTentativasHurto2026 = 0;

    totalesAnuales.forEach(row => {
      if (esRoboHurto(row.delito)) {
        const esTentativaDelito = esTentativa(row.delito, row.modalidad);

        if (row.anio == anio_anterior) {
          if (esTentativaDelito) {
            totalTentativas2025 += row.cantidad;
            if (esRobo(row.delito)) {
              totalTentativasRobo2025 += row.cantidad;
            } else if (esHurto(row.delito)) {
              totalTentativasHurto2025 += row.cantidad;
            }
          } else {
            totalRoboHurto2025 += row.cantidad;
            if (esRobo(row.delito)) {
              totalRobo2025 += row.cantidad;
            } else if (esHurto(row.delito)) {
              totalHurto2025 += row.cantidad;
            }
          }
        } else if (row.anio == anio_actual) {
          if (esTentativaDelito) {
            totalTentativas2026 += row.cantidad;
            if (esRobo(row.delito)) {
              totalTentativasRobo2026 += row.cantidad;
            } else if (esHurto(row.delito)) {
              totalTentativasHurto2026 += row.cantidad;
            }
          } else {
            totalRoboHurto2026 += row.cantidad;
            if (esRobo(row.delito)) {
              totalRobo2026 += row.cantidad;
            } else if (esHurto(row.delito)) {
              totalHurto2026 += row.cantidad;
            }
          }
        }
      }
    });

    // 2. Si se pasan períodos específicos, calcular comparativo
    let comparativoPeriodos = null;
    if (mes1 && anio1 && mes2 && anio2) {
      // Query para período 1
      const [periodo1] = await db.execute(`
        SELECT
          delito_cometido as delito,
          modus_operandi as modalidad,
          COUNT(*) as cantidad
        FROM hechos_qgis ${whereClause} AND YEAR(fecha_delito_date) = ? AND MONTH(fecha_delito_date) = ?
        GROUP BY delito_cometido, modus_operandi
        ORDER BY cantidad DESC
      `, [...params, anio1, mes1]);

      // Query para período 2
      const [periodo2] = await db.execute(`
        SELECT
          delito_cometido as delito,
          modus_operandi as modalidad,
          COUNT(*) as cantidad
        FROM hechos_qgis ${whereClause} AND YEAR(fecha_delito_date) = ? AND MONTH(fecha_delito_date) = ?
        GROUP BY delito_cometido, modus_operandi
        ORDER BY cantidad DESC
      `, [...params, anio2, mes2]);

      // Organizar datos
      const datosPeriodo1 = {};
      const datosPeriodo2 = {};

      periodo1.forEach(row => {
        if (esRoboHurto(row.delito)) {
          const key = `${row.delito}|||${row.modalidad}`;
          datosPeriodo1[key] = row.cantidad;
        }
      });

      periodo2.forEach(row => {
        if (esRoboHurto(row.delito)) {
          const key = `${row.delito}|||${row.modalidad}`;
          datosPeriodo2[key] = row.cantidad;
        }
      });

      // Crear comparativo
      const allKeys = new Set([...Object.keys(datosPeriodo1), ...Object.keys(datosPeriodo2)]);
      const comparativo = [];

      allKeys.forEach(key => {
        const [delito, modalidad] = key.split('|||');
        const cant1 = datosPeriodo1[key] || 0;
        const cant2 = datosPeriodo2[key] || 0;
        const diferencia = cant2 - cant1;
        const variacionPorcentaje = cant1 > 0 ? ((diferencia / cant1) * 100).toFixed(1) : (cant2 > 0 ? 100 : 0);

        comparativo.push({
          delito,
          modalidad,
          cantidad_periodo1: cant1,
          cantidad_periodo2: cant2,
          diferencia,
          variacion_porcentaje: parseFloat(variacionPorcentaje)
        });
      });

      // Ordenar por total descendente
      comparativo.sort((a, b) => (b.cantidad_periodo1 + b.cantidad_periodo2) - (a.cantidad_periodo1 + a.cantidad_periodo2));

      // Calcular totales antes de hacer slice
      const totalPeriodo1 = comparativo.reduce((sum, item) => sum + item.cantidad_periodo1, 0);
      const totalPeriodo2 = comparativo.reduce((sum, item) => sum + item.cantidad_periodo2, 0);
      const totalDiferencia = totalPeriodo2 - totalPeriodo1;
      const totalVariacion = totalPeriodo1 > 0 ? ((totalDiferencia / totalPeriodo1) * 100).toFixed(1) : (totalPeriodo2 > 0 ? 100 : 0);

      // Tomar top 14 y agregar fila de totales
      const top14 = comparativo.slice(0, 14);
      top14.push({
        delito: 'TOTAL',
        modalidad: '',
        cantidad_periodo1: totalPeriodo1,
        cantidad_periodo2: totalPeriodo2,
        diferencia: totalDiferencia,
        variacion_porcentaje: parseFloat(totalVariacion),
        esTotal: true
      });

      // Calcular totales por período usando todos los datos (no solo el top 14)
      let totalRoboHurtoPeriodo1 = 0;
      let totalTentativasPeriodo1 = 0;
      let totalRoboHurtoPeriodo2 = 0;
      let totalTentativasPeriodo2 = 0;

      comparativo.forEach(item => {
        if (esTentativa(item.delito, item.modalidad)) {
          totalTentativasPeriodo1 += item.cantidad_periodo1;
          totalTentativasPeriodo2 += item.cantidad_periodo2;
        } else {
          totalRoboHurtoPeriodo1 += item.cantidad_periodo1;
          totalRoboHurtoPeriodo2 += item.cantidad_periodo2;
        }
      });

      comparativoPeriodos = {
        periodo1: {
          mes: parseInt(mes1),
          anio: parseInt(anio1),
          totalRoboHurto: totalRoboHurtoPeriodo1,
          totalTentativas: totalTentativasPeriodo1
        },
        periodo2: {
          mes: parseInt(mes2),
          anio: parseInt(anio2),
          totalRoboHurto: totalRoboHurtoPeriodo2,
          totalTentativas: totalTentativasPeriodo2
        },
        comparativo: top14 // Top 14 + fila de totales
      };
    }

    res.json({
      anio_actual: parseInt(anio_actual),
      anio_anterior: parseInt(anio_anterior),
      totales_anuales: {
        robo_hurto_2025: totalRoboHurto2025,
        robo_hurto_2026: totalRoboHurto2026,
        tentativas_2025: totalTentativas2025,
        tentativas_2026: totalTentativas2026,
        // Desglose de robo y hurto normales
        robo_2025: totalRobo2025,
        robo_2026: totalRobo2026,
        hurto_2025: totalHurto2025,
        hurto_2026: totalHurto2026,
        // Desglose de tentativas
        tentativas_robo_2025: totalTentativasRobo2025,
        tentativas_robo_2026: totalTentativasRobo2026,
        tentativas_hurto_2025: totalTentativasHurto2025,
        tentativas_hurto_2026: totalTentativasHurto2026
      },
      comparativo_periodos: comparativoPeriodos
    });

  } catch (error) {
    console.error("Error obteniendo comparativo anual:", error);
    res.status(500).json({ error: "Error obteniendo comparativo anual" });
  }
});

// ── Funciones de validación de errores de carga (misma lógica que registros.js) ──
const VALIDACIONES_DELITO_MODUS_DG = {
  'HURTO': ['PUNGA','MECHERA','OPORTUNISTA','HURTO_MOTOVEHICULO','HURTO_AUTOMOTOR','ESCALAMIENTO','INHIBIDOR_ALARMAS','VIUDA_NEGRA'],
  'TENTATIVA_DE_HURTO': ['PUNGA','MECHERA','OPORTUNISTA','HURTO_MOTOVEHICULO','HURTO_AUTOMOTOR','ESCALAMIENTO','INHIBIDOR_ALARMAS','VIUDA_NEGRA'],
  'TENTATIVAS_DE_HURTO': ['PUNGA','MECHERA','OPORTUNISTA','HURTO_MOTOVEHICULO','HURTO_AUTOMOTOR','ESCALAMIENTO','INHIBIDOR_ALARMAS','VIUDA_NEGRA'],
  'ROBO': ['ARREBATO','ROBO_MOTOVEHICULO','ROBO_TRANSFORMADORES_(EDET)','ROBO_AUTOMOTOR','PIRANA (4 O MAS DELINCUENTES)','CLAVERO_AUTOS','BOQUETERO','ROMPE_VIDRIO','OPORTUNISTA','ESCRUCHE','SALIDERA'],
  'TENTATIVA_DE_ROBO': ['ARREBATO','ROBO_MOTOVEHICULO','ROBO_TRANSFORMADORES_(EDET)','ROBO_AUTOMOTOR','PIRANA (4 O MAS DELINCUENTES)','CLAVERO_AUTOS','BOQUETERO','ROMPE_VIDRIO','OPORTUNISTA','ESCRUCHE','SALIDERA'],
  'TENTATIVAS_DE_ROBO': ['ARREBATO','ROBO_MOTOVEHICULO','ROBO_TRANSFORMADORES_(EDET)','ROBO_AUTOMOTOR','PIRANA (4 O MAS DELINCUENTES)','CLAVERO_AUTOS','BOQUETERO','ROMPE_VIDRIO','OPORTUNISTA','ESCRUCHE','SALIDERA'],
  'ROBO_AGRAVADO': ['ASALTANTE','ASALTANTES_EN_BANDA','ENTRADERA','ARIETE'],
  'TENTATIVA_DE_ROBO_AGRAVADO': ['ASALTANTE','ASALTANTES_EN_BANDA','ENTRADERA','ARIETE'],
  'TENTATIVAS_DE_ROBO_AGRAVADO': ['ASALTANTE','ASALTANTES_EN_BANDA','ENTRADERA','ARIETE']
};
const FRANJAS_DG = {
  MADRUGADA:{inicio:'00:00',fin:'04:59'}, MANANA:{inicio:'05:00',fin:'08:59'},
  VESPERTINA:{inicio:'09:00',fin:'12:59'}, SIESTA:{inicio:'13:00',fin:'16:59'},
  TARDE:{inicio:'17:00',fin:'19:59'}, NOCHE:{inicio:'20:00',fin:'23:59'}
};
const LUGAR_DETALLE_DG = {
     'VIVIENDA': ['CASA', 'DEPARTAMENTO', 'COUNTRY', 'COUNTRIES', 'EDIFICIO', 'PATIO', 'FONDO', 'GARAGE', 'COCHERA', 'TERRAZA', 'SOTANO', 'INTERIOR', 'EXTERIOR','HALL', 'GALERIA', 'PATIO', 'PENSION', 'KIOSKO', 'FINCA', 'CRIADERO', 'DESPENSA'],
    'VIA_PUBLICA': ['CALLE', 'GARITA', 'AVENIDA', 'ESQUINA', 'VEREDA', 'PLAZA', 'PLAZOLETA', 'PARQUE', 'PEATONAL', 'SEMAFORO', 'PARADA_DE_COLECTIVOS', 'ROTONDA', 'AUTOPISTA', 'RUTA', 'VIAS_FERREAS', 'BALDIO', 'DESCAMPADO', 'TERRENO_VALDIO', 'VENDEDOR/A_AMBULANTE', 'PARADA_DE_COLECTIVOS', 'AUTO_RURAL', 'PARADOR'],
    'COMERCIO': ['SUPERMERCADO', 'MINISERVICE', 'CONSTRUCTORA', 'DESPENSA', 'DRUGSTORE', 'KIOSKO', 'FARMACIA', 'PANADERIA', 'CARNICERIA', 'VERDULERIA', 'FERRETERIA', 'CORRALON', 'LIBRERIA', 'MERCERIA', 'PINTURERIA', 'VETERINARIA', 'GOMERIA', 'ESTACION_DE_SERVICIO', 'LAVADERO_VEHICULOS', 'PELUQUERIA', 'JOYERIA/RELOJERIA', 'LOCAL_VENTA_DE_ARTICULOS_VARIOS', 'LOCAL_VENTA_DE_ELECTRONICA', 'LOCAL_VENTA_DE_INFORMATICA', 'LOCAL_VENTA_DE_REPUESTOS_AUTOMOTOR', 'LOCAL_VENTA_DE_REPUESTOS_MOTOVEHICULOS', 'LOCAL_VENTA-REPARACION_DE_CELULARES', 'LOCAL_VENTAS_DE_ROPA', 'HELADERIA', 'POLLERIA', 'ROTISERIA', 'RESTORANT', 'BAR', 'LOCAL_DE_COMIDAS_RAPIDAS', 'VIVERO', 'FORRAJERIA', 'SEXSHOP', 'ESTETICA', 'ZAPATERIA', 'TALLER', 'TALLER_MECANICO_DE_AUTOMOTORES', 'TALLER_MECANICO_DE_MOTOVEHICULOS', 'METALURGICA', 'CARPINTERIA', 'DESARMADERO', 'FRACCIONADORA', 'DISTRIBUIDORA', 'CONCESIONARIO_DE_AUTOMOTORES', 'CINE', 'TEATRO', 'CIRCO', 'LOCAL_BAILABLE', 'CASINO', 'SALON_DE_FIESTA', 'QUINIELA', 'ESTACIONAMIENTO', 'OFICINA', 'DEPOSITO', 'MERCOFRUT', 'MERCADO_EN_GENERAL', 'GIMNASIO', 'SHOPPING', 'PARADOR', 'GALERIA', 'CYBER_CAFE', 'CIBER_CAFE', 'PAGO_FACIL', 'RAPIPAGO', 'COCHERA', 'CAJERO_AUTOMATICO', 'CAJERO'],
    'ESTABLECIMIENTO_EDUCATIVO_PUBLICO': ['ESCUELA_PRIMARIA', 'ESCUELA_SECUNDARIA', 'PARROQUIA', 'ESCUELA_TECNICA', 'ESCUELA_ESPECIAL', 'ESCUELA_DE_OFICIOS', 'COLEGIO_PRIMARIO', 'COLEGIO_SECUNDARIO', 'JARDIN_DE_INFANTES', 'UNIVERSIDAD', 'INSTITUTO', 'ESTACIONAMIENTO', 'PATIO'],
    'ESTABLECIMIENTO_EDUCATIVO_PRIVADO': ['ESCUELA_PRIMARIA', 'ESCUELA_SECUNDARIA', 'PARROQUIA', 'ESCUELA_TECNICA', 'ESCUELA_ESPECIAL', 'ESCUELA_DE_OFICIOS', 'COLEGIO_PRIMARIO', 'COLEGIO_SECUNDARIO', 'JARDIN_DE_INFANTES', 'UNIVERSIDAD', 'INSTITUTO', 'ESTACIONAMIENTO', 'PATIO'],
    'ESTABLECIMIENTO_PUBLICO_SALUD': ['HOSPITAL', 'CLINICA', 'SANATORIO', 'MATERNIDAD', 'CAPS', 'CENTRO_MEDICO', 'CONSULTORIO', 'CONSULTORIO_ODONTOLOGICO', 'GERIATRICO', 'ESTACIONAMIENTO', 'PATIO'],
    'ESTABLECIMIENTO_PRIVADO_DE_SALUD': ['HOSPITAL', 'CLINICA', 'SANATORIO', 'MATERNIDAD', 'CAPS', 'CENTRO_MEDICO', 'CONSULTORIO', 'CONSULTORIO_ODONTOLOGICO', 'GERIATRICO', 'ESTACIONAMIENTO', 'PATIO'],
    'OFICINA': ['OFICINA', 'CONSULTORIO', 'ESCRIBANIA', 'OBRA_SOCIAL', 'SEGUROS', 'FUNDACION', 'MUNICIPALIDAD', 'SEDE_POLITICA'],
    'BANCO': ['CAJERO_AUTOMATICO', 'CAJERO', 'OFICINA', 'ESTACIONAMIENTO'],
    'LUGAR_DE_ESPARCIMIENTO': ['PLAZA', 'PARQUE', 'CANCHA'],
    'HOTEL': ['HOTEL', 'HOSTEL', 'HOSTAL', 'HOTEL_TRANSITORIO', 'ESTACIONAMIENTO', 'EDIFICIO'],
    'TRANSPORTE_PUBLICO_DE_PASAJEROS': ['COLECTIVO', 'TAXI', 'UBER'],
    'TRANSPORTE_OTROS': ['DELIVERY', 'TAXI', 'UBER','COLECTIVO', 'AUTO_RURAL', 'VIAS_FERREAS'],
    'EDIFICIO': ['EDIFICIO', 'HOTEL', 'DEPARTAMENTO', 'HALL', 'TERRAZA', 'SOTANO', 'COCHERA', 'GALERIA', 'PATIO', 'ESTACIONAMIENTO', 'OFICINA', 'PLAYA_DE_ESTACIONAMIENTO', 'GARAGE'],
    'OBRAS_EN_CONSTRUCCION': null, 
    'ESTABLECIMIENTO_PUBLICO': ['CARCEL_PENAL', 'HOGAR_DE_MENORES', 'COMEDORES', 'IGLESIA', 'IGLESIA_CATOLICA', 'PARROQUIA', 'TEMPLO_EVANGELISTA', 'MUSEO', 'CIC', 'CEMENTERIO', 'COMPLEJO','DEPOSITO', 'TERMINAL_DE_OMNIBUS', 'FUNDACION', 'VETERINARIA', 'OFICINA', 'TALLER', 'MUNICIPALIDAD'],
    'ESTABLECIMIENTO_PRIVADO': ['CARCEL_PENAL','FRACCIONADORA', 'EDIFICIO', 'HOGAR_DE_MENORES', 'COMEDORES', 'IGLESIA', 'IGLESIA_CATOLICA', 'PARROQUIA', 'TEMPLO_EVANGELISTA', 'MUSEO', 'CIC', 'CEMENTERIO', 'CLUB', 'GIMNASIO', 'CANCHA', 'LOCAL_BAILABLE', 'CASINO', 'SALON_DE_FIESTA', 'COMPLEJO', 'PARQUE_INDUSTRIAL', 'COMPLEJO','DEPOSITO', 'GALPON', 'ESTACIONAMIENTO', 'COCHERA', 'HOSTEL', 'HOSTAL', 'CONSTRUCTORA', 'FUNDACION', 'VETERINARIA', 'OFICINA', 'TALLER', 'LAVADERO_VEHICULOS'],
    'CAMPO': ['FINCA', 'CRIADERO', 'CASA', 'INGENIO', 'CRIADERO', 'CANAVERAL', 'POZO_DE_AGUA', 'SILO', 'DESCAMPADO', 'BALDIO', 'TERRENO_PRIVADO'],
    'PREDIO': ['FINCA', 'TERRENO_PRIVADO', 'COMPLEJO', 'MUNICIPALIDAD', 'CLUB', 'DEPOSITO', 'INGENIO', 'CRIADERO', 'CANAVERAL', 'POZO_DE_AGUA', 'SILO', 'DESCAMPADO', 'BALDIO', 'TALLER', 'TALLER_MECANICO_DE_AUTOMOTORES', 'TALLER_MECANICO_DE_MOTOVEHICULOS', 'METALURGICA', 'CARPINTERIA', 'DESARMADERO', 'PARQUE_INDUSTRIAL', 'FRACCIONADORA', 'DISTRIBUIDORA', 'ESTACIONAMIENTO', 'PLAYA_DE_ESTACIONAMIENTO', 'CONCESIONARIO_DE_AUTOMOTORES', 'VENDEDOR/A_AMBULANTE', 'VIAS_FERREAS'],
    'LUGAR_PUBLICO': ['PLAZA', 'PARQUE', 'PLAZOLETA', 'PEATONAL', 'GALERIA', 'CLUB', 'PARADOR']
};

function dgTieneError(reg) {
  // 1. Sin identificador
  if ((!reg.nro_imagen_sumario || reg.nro_imagen_sumario === '') &&
      (!reg.id_allanamiento   || reg.id_allanamiento   === '')) return true;
  // 2. Formato sumario inválido
  if (reg.nro_imagen_sumario && reg.nro_imagen_sumario !== '') {
    const s = reg.nro_imagen_sumario.toUpperCase();
    if (!s.startsWith('D-') && !s.startsWith('A-') && !s.startsWith('EXCEL') &&
        !s.startsWith('MEMORANDUM') && !s.startsWith('IMG.D') && !s.startsWith('IMG.A')) return true;
  }
  // 3. Formato allanamiento inválido
  if (reg.id_allanamiento && reg.id_allanamiento !== '' &&
      reg.id_allanamiento !== reg.nro_imagen_sumario) {
    const a = reg.id_allanamiento.toUpperCase();
    if (!a.startsWith('A-') && !a.startsWith('EXCEL') &&
        !a.startsWith('MEMORANDUM') && !a.startsWith('IMG.A')) return true;
  }
  // 4. Sin fecha
  if (!reg.fecha_delito || reg.fecha_delito === '') return true;
  // 5. Delito-Modus incompatible
  const delito = (reg.delito_cometido || '').toUpperCase().trim();
  const modus  = (reg.modus_operandi  || '').toUpperCase().trim();
  if (!delito || delito === 'N/A' || !modus || modus === 'N/A') return true;
  const delitoKey = delito.replace(/\s+/g,'_').replace(/-/g,'_').replace(/^\d+_/,'');
  const modusNorm = modus.replace(/\s+/g,'_').replace(/-/g,'_');
  const modosValidos = VALIDACIONES_DELITO_MODUS_DG[delitoKey];
  if (modosValidos) {
    if (modus.includes('PIRANA')) { if (!modosValidos.some(m => m.includes('PIRANA'))) return true; }
    else if (!modosValidos.includes(modusNorm)) return true;
  }
  // 6. Franja horaria incorrecta
  if (reg.hora_delito && reg.franja_horaria) {
    const hm = reg.hora_delito.match(/(\d{2}):(\d{2})/);
    if (hm) {
      const horaNum = hm[1]+':'+hm[2];
      const fn = reg.franja_horaria.toUpperCase().replace(/[_\(\)]/g,'').trim();
      let fk = null;
      for (const k in FRANJAS_DG) { if (fn.includes(k)) { fk = k; break; } }
      if (fk) {
        const r = FRANJAS_DG[fk];
        if (horaNum < r.inicio || horaNum > r.fin) return true;
      }
    }
  }
  // 7. Elemento sustraído incorrecto
  if (!delito.includes('TENTATIVA')) {
    const elem = (reg.elemento_sustraido || '').toUpperCase();
    if ((delito.includes('MOTOVEHICULO') || modus.includes('MOTOVEHICULO')) && !elem.includes('MOTOVEHICULO')) return true;
    if ((delito.includes('AUTOMOTOR')    || modus.includes('AUTOMOTOR'))    && !elem.includes('AUTOMOTOR'))    return true;
  }
  // 8. Arma en robo agravado
  if (delito.includes('ROBO_AGRAVADO') || delito.includes('ROBO AGRAVADO')) {
    const arma = (reg.arma_utilizada || '').toUpperCase();
    if (arma.includes('NINGUNA') || arma.includes('NO_CONSTA')) return true;
  }
  // 9. Lugar-Detalle incompatible
  if (reg.lugar_hecho && reg.detalle_lugar) {
    const lh = reg.lugar_hecho;
    const dl = reg.detalle_lugar;
    if (lh === '#NO_CONSTA' || lh === '#OTRO' || dl === '#NO_CONSTA' || dl === '#OTRO') return true;
    const lhNorm = lh.toUpperCase().trim().replace(/\s+/g,'_');
    const dlNorm = dl.toUpperCase().trim().replace(/\s+/g,'_');
    const validos = LUGAR_DETALLE_DG[lhNorm];
    if (validos && validos !== null && !validos.includes(dlNorm)) return true;
  }
  return false;
}

// GET /api/estadisticas/datos-generales - Datos mensuales de ROBOS y HURTOS por comisaría agrupados por regional
router.get("/datos-generales", authMiddleware, async (req, res) => {
  // Orden deseado: Capital (2), Norte (5), Sur (4), Oeste (3), Este (1)
  const ORDEN_REGIONALES = [2, 5, 4, 3, 1];
  const sortRegionales = (map) => {
    const arr = Object.values(map).map(r => ({ ...r, comisarias: Object.values(r.comisarias) }));
    arr.sort((a, b) => {
      const ia = ORDEN_REGIONALES.indexOf(a.id_regional);
      const ib = ORDEN_REGIONALES.indexOf(b.id_regional);
      return (ia === -1 ? 999 : ia) - (ib === -1 ? 999 : ib);
    });
    return arr;
  };

  try {
    const { anio = new Date().getFullYear(), excluirErrores = 'false' } = req.query;
    const excluir = excluirErrores === 'true';
    const MODOS_ROBO_AGRAVADO_DG = ['ASALTANTE', 'ASALTANTES_EN_BANDA', 'ENTRADERA', 'ARIETE'];

    const esTentativaDG = (delito = '') => {
      const d = String(delito || '').toUpperCase();
      return d.includes('TENTATIVA');
    };

    const esRoboAgravadoDG = (delito = '', modus = '') => {
      const d = String(delito || '').toUpperCase();
      const m = String(modus || '').toUpperCase().replace(/\s+/g, '_').trim();
      return d.includes('ROBO_AGRAVADO') || d.includes('ROBO AGRAVADO') || MODOS_ROBO_AGRAVADO_DG.includes(m);
    };

    if (!excluir) {
      // Camino rápido: query agregada directamente en SQL
      const [rows] = await db.execute(`
        SELECT
          r.id_regional,
          r.nombre_regional,
          c.id AS id_comisaria,
          c.nombre AS nombre_comisaria,
          MONTH(h.fecha_delito_date) AS mes,
          SUM(CASE WHEN UPPER(h.delito_cometido) LIKE '%ROBO%' AND UPPER(h.delito_cometido) NOT LIKE '%TENTATIVA%' THEN 1 ELSE 0 END) AS robos,
          SUM(CASE WHEN UPPER(h.delito_cometido) LIKE '%ROBO%'
                    AND UPPER(h.delito_cometido) NOT LIKE '%TENTATIVA%'
                    AND (
                      UPPER(h.delito_cometido) LIKE '%ROBO_AGRAVADO%'
                      OR UPPER(h.delito_cometido) LIKE '%ROBO AGRAVADO%'
                      OR REPLACE(UPPER(TRIM(COALESCE(h.modus_operandi, ''))), ' ', '_') IN ('ASALTANTE','ASALTANTES_EN_BANDA','ENTRADERA','ARIETE')
                    )
              THEN 1 ELSE 0 END) AS robos_agravados,
          SUM(CASE WHEN UPPER(h.delito_cometido) LIKE '%HURTO%' AND UPPER(h.delito_cometido) NOT LIKE '%ROBO%' AND UPPER(h.delito_cometido) NOT LIKE '%TENTATIVA%' THEN 1 ELSE 0 END) AS hurtos,
          SUM(CASE WHEN UPPER(h.delito_cometido) LIKE '%TENTATIVA%' AND UPPER(h.delito_cometido) LIKE '%ROBO%' THEN 1 ELSE 0 END) AS tent_robos,
          SUM(CASE WHEN UPPER(h.delito_cometido) LIKE '%TENTATIVA%'
                    AND UPPER(h.delito_cometido) LIKE '%ROBO%'
                    AND (
                      UPPER(h.delito_cometido) LIKE '%ROBO_AGRAVADO%'
                      OR UPPER(h.delito_cometido) LIKE '%ROBO AGRAVADO%'
                      OR REPLACE(UPPER(TRIM(COALESCE(h.modus_operandi, ''))), ' ', '_') IN ('ASALTANTE','ASALTANTES_EN_BANDA','ENTRADERA','ARIETE')
                    )
              THEN 1 ELSE 0 END) AS tent_robos_agravados,
          SUM(CASE WHEN UPPER(h.delito_cometido) LIKE '%TENTATIVA%' AND UPPER(h.delito_cometido) LIKE '%HURTO%' THEN 1 ELSE 0 END) AS tent_hurtos
        FROM hechos_qgis h
        JOIN comisarias c ON h.id_comisaria = c.id
        JOIN regionales r ON c.id_regional = r.id_regional
        WHERE h.activo_en_dbf = 1
          AND YEAR(h.fecha_delito_date) = ?
          AND c.activa = 1
        GROUP BY r.id_regional, r.nombre_regional, c.id, c.nombre, MONTH(h.fecha_delito_date)
        ORDER BY r.id_regional, c.nombre, mes
      `, [anio]);

      const regionalesMap = {};
      rows.forEach(row => {
        const idR = row.id_regional;
        const idC = row.id_comisaria;
        if (!regionalesMap[idR]) regionalesMap[idR] = { id_regional: idR, nombre_regional: row.nombre_regional, comisarias: {} };
        if (!regionalesMap[idR].comisarias[idC]) regionalesMap[idR].comisarias[idC] = { id: idC, nombre: row.nombre_comisaria, robos: Array(12).fill(0), robos_agravados: Array(12).fill(0), hurtos: Array(12).fill(0), tent_robos: Array(12).fill(0), tent_robos_agravados: Array(12).fill(0), tent_hurtos: Array(12).fill(0) };
        const m = row.mes - 1;
        regionalesMap[idR].comisarias[idC].robos[m]       = Number(row.robos);
        regionalesMap[idR].comisarias[idC].robos_agravados[m] = Number(row.robos_agravados);
        regionalesMap[idR].comisarias[idC].hurtos[m]      = Number(row.hurtos);
        regionalesMap[idR].comisarias[idC].tent_robos[m]  = Number(row.tent_robos);
        regionalesMap[idR].comisarias[idC].tent_robos_agravados[m] = Number(row.tent_robos_agravados);
        regionalesMap[idR].comisarias[idC].tent_hurtos[m] = Number(row.tent_hurtos);
      });
      return res.json(sortRegionales(regionalesMap));
    }

    // Camino con exclusión de errores: traer registros individuales y validar en JS
    const [registros] = await db.execute(`
      SELECT
        h.id,
        r.id_regional,
        r.nombre_regional,
        c.id AS id_comisaria,
        c.nombre AS nombre_comisaria,
        MONTH(h.fecha_delito_date) AS mes,
        h.delito_cometido,
        h.modus_operandi,
        h.nro_imagen_sumario,
        h.id_allanamiento,
        h.fecha_delito,
        h.hora_delito,
        h.franja_horaria,
        h.elemento_sustraido,
        h.arma_utilizada,
        h.lugar_hecho,
        h.detalle_lugar,
        h.editado_manualmente
      FROM hechos_qgis h
      JOIN comisarias c ON h.id_comisaria = c.id
      JOIN regionales r ON c.id_regional = r.id_regional
      WHERE h.activo_en_dbf = 1
        AND YEAR(h.fecha_delito_date) = ?
        AND c.activa = 1
        AND (h.editado_manualmente IS NULL OR h.editado_manualmente = 0)
      ORDER BY r.id_regional, c.nombre, mes
    `, [anio]);

    const regionalesMap = {};
    registros.forEach(reg => {
      if (dgTieneError(reg)) return; // excluir errores de carga
      const idR = reg.id_regional;
      const idC = reg.id_comisaria;
      if (!regionalesMap[idR]) regionalesMap[idR] = { id_regional: idR, nombre_regional: reg.nombre_regional, comisarias: {} };
      if (!regionalesMap[idR].comisarias[idC]) regionalesMap[idR].comisarias[idC] = { id: idC, nombre: reg.nombre_comisaria, robos: Array(12).fill(0), robos_agravados: Array(12).fill(0), hurtos: Array(12).fill(0), tent_robos: Array(12).fill(0), tent_robos_agravados: Array(12).fill(0), tent_hurtos: Array(12).fill(0) };
      const m = (reg.mes || 1) - 1;
      const d = (reg.delito_cometido || '').toUpperCase();
      const esTentativa = esTentativaDG(d);
      const esAgravado = esRoboAgravadoDG(d, reg.modus_operandi);
      if (esTentativa) {
        if (d.includes('ROBO')) {
          regionalesMap[idR].comisarias[idC].tent_robos[m]++;
          if (esAgravado) regionalesMap[idR].comisarias[idC].tent_robos_agravados[m]++;
        }
        else if (d.includes('HURTO')) regionalesMap[idR].comisarias[idC].tent_hurtos[m]++;
      } else {
        if (d.includes('ROBO')) {
          regionalesMap[idR].comisarias[idC].robos[m]++;
          if (esAgravado) regionalesMap[idR].comisarias[idC].robos_agravados[m]++;
        }
        else if (d.includes('HURTO') && !d.includes('ROBO')) regionalesMap[idR].comisarias[idC].hurtos[m]++;
      }
    });
    res.json(sortRegionales(regionalesMap));
  } catch (error) {
    console.error("Error obteniendo datos generales:", error);
    res.status(500).json({ error: "Error obteniendo datos generales" });
  }
});

module.exports = router;
