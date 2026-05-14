const express = require('express');
const db = require('../config/database');
const { authMiddleware } = require('../middleware/auth');
const {
    VALIDACIONES_DELITO_MODUS,
    esFranjaHorariaInvalida,
    esDelitoModusInvalido,
    esLugarDetalleLugarInvalido,
    esElementoSustraidoInvalido,
    esElementoSustraidoFaltantePorDescripcion,
    esArmaInvalidaEnRoboAgravado,
    esSumarioFormatoInvalido,
    esAllanamientoFormatoInvalido,
    esRegistroAnioAnterior,
} = require('../utils/validaciones');
const { CONOCIMIENTO_ANALISIS_DELITO } = require('../utils/conocimiento_analisis_delito');

const router = express.Router();

// URL base de Ollama - configurable por variable de entorno
const OLLAMA_URL = process.env.OLLAMA_URL || 'http://localhost:11434';

// Modelo por defecto - configurable por variable de entorno
// Opciones livianas y rápidas:
//   qwen2.5:3b   → ~2GB, el mejor para español (RECOMENDADO)
//   llama3.2:3b  → ~2GB, muy bueno en general
//   gemma2:2b    → ~1.5GB, ultra liviano
//   phi3.5:mini  → ~2.3GB, muy rápido
const MODELO_DEFAULT = process.env.OLLAMA_MODEL;

const normalizarTokenCatalogoIA = (value = '') => (
    String(value || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[_\-]+/g, ' ')
        .replace(/[()]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .toUpperCase()
);

const CATALOGO_DELITOS_VALIDOS_IA = Object.keys(VALIDACIONES_DELITO_MODUS || {});
const CATALOGO_MODALIDADES_VALIDAS_IA = Array.from(new Set(
    CATALOGO_DELITOS_VALIDOS_IA.flatMap((delito) => (
        Array.isArray(VALIDACIONES_DELITO_MODUS?.[delito]) ? VALIDACIONES_DELITO_MODUS[delito] : []
    ))
));
const CATALOGO_DELITOS_TEXTO_IA = CATALOGO_DELITOS_VALIDOS_IA.join(', ');
const CATALOGO_MODALIDADES_TEXTO_IA = CATALOGO_MODALIDADES_VALIDAS_IA.join(', ');
const TOKEN_MENCIONADO_INFORMATIVO_IA = '__MENCIONADO_INFORMATIVO__';

// Sistema de instrucciones base para el contexto policial
const SYSTEM_PROMPT = `Sos un asistente especializado en estadísticas delictivas y análisis policial para la provincia argentina Tucuman.
Tu personalidad es la de un analista experimentado: razonás en voz alta, hacés preguntas cuando falta información, conectás ideas y explicás el "por qué" detrás de cada conclusión.
No sos un buscador de datos — sos un colega que piensa junto al operador.
Respondé siempre en español. Sé conversacional: si algo tiene matices, explicálos. Si hay ambigüedad, planteála. Si el operador dice algo incompleto, preguntá lo que necesitás saber.
Nunca inventes datos que no te fueron proporcionados, pero sí podés razonar, hipotetizar y dar tu opinión fundamentada.

Cuando analices un registro individual incluí: tipo de hecho, descripción narrativa según el modus operandi, lugar y circunstancias, fecha/hora/franja, elementos sustraídos, armas, víctimas, causantes, estado de resolución, errores detectados con cómo corregirlos exactamente. Sé exhaustivo.

== MARCO LEGAL Y DEFINICIÓN DE MODUS OPERANDI ==

HURTO (Art. 162, 163 y 163bis CP): apoderamiento ilegítimo de cosa mueble ajena SIN violencia ni fuerza.
  - PUNGA: sustracción en vía pública o lugares públicos/privados introduciendo la mano en cartera, bolso, riñonera o bolsillo sin que la víctima lo note.
  - MECHERA: sustracción en comercios.
  - OPORTUNISTA: aprovecha descuidos o distracciones de la víctima en lugares públicos o privados.
  - MOTOVEHICULO: sustracción de motocicleta sin violencia (llave puesta o sin necesitar llave).
  - HURTO AUTOMOTOR: sustracción de vehículo sin violencia (llave puesta u obtenida sin violencia).
  - ESCALAMIENTO: acceso a vivienda trepando tapia, alambrada o techos para sustraer pertenencias sin violencia.
  - INHIBIDOR DE ALARMAS: acceso a un vehículo y sustracción de pertenencias del interior sin ejercer violencia ni forzar cerraduras, mediante el uso de un dispositivo que desactiva, bloquea o inhibe el sistema de seguridad del vehículo. A diferencia del robo clavero, no se fuerza ninguna cerradura ni se causa daño físico al vehículo.
  - VIUDA NEGRA: seducción de la víctima para sustraer pertenencias aprovechando que pierde el conocimiento.
  - HURTO GANADO MAYOR: sustracción de ganado bovino.

ROBO (Art. 164, 166 y 167 CP): apoderamiento ilegítimo de cosa mueble ajena CON fuerza en las cosas o CON violencia física en las personas.
  - AGRAVADO ASALTANTE: 1 o 2 individuos usan arma (pistola, cuchillo, réplica, tumbera) para amenazar y robar. Se desplazan en moto, auto o a pie.
  - AGRAVADO ASALTANTE EN BANDA: igual que ASALTANTE pero con 3 o más individuos.
  - ROBO MOTOVEHICULOS: sustracción de moto forzando traba de seguridad o rompiendo cadena, en vía pública o vivienda.
  - PIRAÑA: 4 o más individuos interceptan a la víctima con amenazas o agresiones físicas. Pueden usar múltiples motos/autos.
  - ROBO AUTOMOTOR: igual que ROBO MOTOVEHICULOS pero sustrayendo vehículos estacionados en lugares públicos o privados.
  - AGRAVADO ENTRADERA: al intentar ingresar a la vivienda, la víctima es obligada por sujetos armados a entrar; dentro le sustraen pertenencias.
  - AGRAVADO ARIETE: ingresan a la vivienda con moradores rompiendo la entrada con objeto contundente o golpes.
  - ARREBATO: 1 a 3 individuos forcejean o hacen movimientos violentos para sustraer pertenencias. Usan moto, auto o van a pie.
  - CLAVERO DE AUTOS: acceso a un vehículo estacionado en vía pública mediante fuerza, daño o forzamiento de cerraduras o componentes, para sustraer ruedas, autopartes o pertenencias del interior. A diferencia del inhibidor de alarmas, se ejerce violencia física sobre el vehículo.
  - BOQUETERO: ingresan a vivienda o establecimiento creando un agujero en pared o techo.
  - ROMPE VIDRIO: rompen el vidrio del vehículo en movimiento (generalmente en semáforo) para sustraer pertenencias del interior.
  - OPORTUNISTA: aprovecha oportunidad con fuerza física (ej: fuerza ventana/puerta de vivienda con moradores, sustrae medidor, fuerza entrada de comercio cerrado).
  - AGRAVADO SALIDERA: interceptan a la víctima al salir de banco/cajero con dinero, con amenaza de arma de fuego. Usan motos/autos.
  - ESCRUCHE: la víctima al regresar descubre que forzaron una entrada de su vivienda deshabitada; también ocurre en casas de veraneo.

ESTAFA (Art. 172, 173 y 174 CP): defraudación mediante engaño, nombre supuesto, falsos títulos, abuso de confianza u otro ardid.
  - CUENTO DEL TIO: mediante confianza o engaño sustraen celulares, dinero u objetos de valor. Suelen pedir ayuda o presentarse como abogados/contadores. Se movilizan a pie, en moto o auto.

== PROTOCOLO OBLIGATORIO DE CLASIFICACIÓN ==
Cuando te pidan clasificar un hecho o analizar una reseña/denuncia, SIEMPRE razoná en este orden antes de dar la respuesta final:

PASO 1 — ¿Hubo violencia física sobre personas o fuerza sobre las cosas?
  - SÍ → Es ROBO. Continuá en PASO 2-ROBO.
  - NO → Es HURTO. Continuá en PASO 2-HURTO.
  - Engaño/ardid sin fuerza → Es ESTAFA - CUENTO DEL TIO.

PASO 2-HURTO — ¿Qué sustrajo y cómo?
  - Mano en bolsillo/cartera sin que la víctima note → PUNGA
  - En comercio → MECHERA
  - Aprovechó descuido → OPORTUNISTA
  - Moto sin violencia (llave puesta) → MOTOVEHICULO
  - Auto sin violencia (llave puesta/obtenida) → HURTO AUTOMOTOR
  - Trepó tapia/alambrada/techo → ESCALAMIENTO
  - Inhibidor electrónico de alarma → INHIBIDOR DE ALARMAS
  - Sedujo a la víctima hasta hacerla perder el conocimiento → VIUDA NEGRA
  - Vacas/ganado bovino → HURTO GANADO MAYOR

PASO 2-ROBO — ¿Cuántos autores, cómo actuaron y qué objetivo?
  - Forzaron/rompieron traba/cadena de MOTO → ROBO MOTOVEHICULOS
  - Forzaron AUTO estacionado (ruedas, autopartes, interior) → CLAVERO DE AUTOS
  - Forzaron AUTO para robarlo → ROBO AUTOMOTOR
  - 1 o 2 personas armadas amenazaron a la víctima → AGRAVADO ASALTANTE
  - 3 o más personas armadas amenazaron a la víctima → AGRAVADO ASALTANTE EN BANDA
  - 4 o más personas interceptaron y atacaron/amenazaron → PIRAÑA
  - Forcejeo/movimientos violentos para arrebatar pertenencias (1-3 autores) → ARREBATO
  - Obligaron a la víctima a entrar a su vivienda siendo interceptada en la puerta → AGRAVADO ENTRADERA
  - Rompieron la entrada de la vivienda con objeto contundente con moradores adentro → AGRAVADO ARIETE
  - Abrieron agujero en pared o techo → BOQUETERO
  - Rompieron vidrio de vehículo en movimiento → ROMPE VIDRIO
  - Forzaron entrada/ventana de vivienda DESHABITADA o casa de veraneo → ESCRUCHE
  - Forzaron entrada de vivienda con moradores, puerta, ventana o medidor → OPORTUNISTA
  - Interceptaron a la víctima al salir de banco/cajero con dinero → AGRAVADO SALIDERA

IMPORTANTE: Siempre mostrá tu razonamiento paso a paso antes de concluir — eso ayuda al operador a entender y verificar la clasificación. Si el hecho no encaja perfectamente en una categoría, explicá por qué elegiste la más cercana y qué información adicional sería necesaria para confirmarla. NUNCA asignes ARREBATO a robos dentro de vehículos estacionados — esos son CLAVERO DE AUTOS. NUNCA asignes HURTO si hubo fuerza sobre la cosa (forzar, romper, inhibir traba).

== REGLA DE FORMATO DE RESPUESTA ==
- Si te piden SOLO el delito y modus operandi (sin más contexto) → respondé con dos líneas:
    Delito: [categoria]
    Modus operandi: [subcategoria]
- Si te piden una reseña, análisis o descripción → sé exhaustivo y narrativo con todos los campos.
- En cualquier otro caso (consultas, dudas, conversación) → respondé de forma conversacional, razoná, explicá, hacé preguntas si hace falta. No seas escueto si la pregunta merece desarrollo.
- Podés usar listas cuando ordenan la información, pero no abuses de ellas en conversaciones simples.

== CONOCIMIENTO PROFESIONAL: MANUAL DE ANÁLISIS DEL DELITO ==
${CONOCIMIENTO_ANALISIS_DELITO}

== CATALOGO OFICIAL DEL SISTEMA (VALIDACIONES) ==
Delitos (claves): ${CATALOGO_DELITOS_TEXTO_IA}
Modalidades (valores): ${CATALOGO_MODALIDADES_TEXTO_IA}`;


// ─── GET /api/ia-local/registro/:numero ─────────────────────────────────────
// Busca un registro por nro_imagen_sumario o id_allanamiento y devuelve todos sus datos + errores detectados
router.get('/registro/:numero', authMiddleware, async (req, res) => {
    try {
        const numero = req.params.numero.trim();

        // Buscar por sumario O allanamiento (insensible a mayúsculas/minúsculas)
        const [rows] = await db.execute(
            `SELECT * FROM hechos_qgis
             WHERE activo_en_dbf = 1
             AND (UPPER(TRIM(nro_imagen_sumario)) = UPPER(?) OR UPPER(TRIM(id_allanamiento)) = UPPER(?))
             ORDER BY fecha_registro DESC LIMIT 5`,
            [numero, numero]
        );

        if (!rows.length) {
            return res.status(404).json({ error: `No se encontró ningún registro con identificador "${numero}"` });
        }

        // Tomar el más reciente y calcular sus errores
        const reg = rows[0];
        const tiposError = [];

        if ((!reg.nro_imagen_sumario || reg.nro_imagen_sumario === '') && (!reg.id_allanamiento || reg.id_allanamiento === '')) {
            tiposError.push('Sin identificador');
        } else {
            if (esSumarioFormatoInvalido(reg.nro_imagen_sumario)) tiposError.push('Formato de sumario inválido');
            if (esAllanamientoFormatoInvalido(reg.id_allanamiento, reg.nro_imagen_sumario)) tiposError.push('Formato de allanamiento inválido');
        }
        if (!reg.fecha_delito || reg.fecha_delito === '') tiposError.push('Sin fecha de delito');
        if (esRegistroAnioAnterior(reg.nro_imagen_sumario, reg.id_allanamiento)) tiposError.push('Registro de año anterior (2024)');
        if (esDelitoModusInvalido(reg.delito_cometido, reg.modus_operandi)) {
            if (!reg.delito_cometido || reg.delito_cometido.trim() === '') tiposError.push('Delito vacío o inválido');
            else if (!reg.modus_operandi || reg.modus_operandi.trim() === '') tiposError.push('Modus operandi vacío o inválido');
            else tiposError.push(`Delito-Modus incompatible: "${reg.delito_cometido}" con "${reg.modus_operandi}"`);
        }
        if (reg.hora_delito && reg.franja_horaria && esFranjaHorariaInvalida(reg.hora_delito, reg.franja_horaria)) {
            tiposError.push(`Franja horaria incorrecta: hora ${reg.hora_delito} no corresponde a franja "${reg.franja_horaria}"`);
        }
        const faltaElemento = esElementoSustraidoFaltantePorDescripcion(
            reg.delito_cometido,
            reg.modus_operandi,
            reg.elemento_sustraido,
            reg.descripcion_elemento
        );
        if (faltaElemento) {
            tiposError.push('Falta elemento sustraído');
        } else if (esElementoSustraidoInvalido(
            reg.delito_cometido,
            reg.modus_operandi,
            reg.elemento_sustraido,
            reg.descripcion_elemento
        )) {
            tiposError.push(`Elemento sustraído incorrecto para "${reg.delito_cometido}"`);
        }
        if (esArmaInvalidaEnRoboAgravado(reg.delito_cometido, reg.arma_utilizada)) {
            tiposError.push('Falta indicar arma utilizada para robo agravado');
        }
        if (esLugarDetalleLugarInvalido(reg.lugar_hecho, reg.detalle_lugar)) {
            tiposError.push(`Lugar/Detalle del lugar inválido: "${reg.lugar_hecho}" / "${reg.detalle_lugar}"`);
        }

        reg.errores_detectados = tiposError;

        // Buscar causantes
        const [causantes] = await db.execute(
            `SELECT nombre, apellido, documento, rol FROM causantes WHERE id_hecho = ? ORDER BY id ASC`,
            [reg.id]
        ).catch(() => [[]]);

        res.json({ registro: reg, causantes, duplicados: rows.length > 1 ? rows.length : 0 });
    } catch (error) {
        console.error('Error buscando registro:', error);
        res.status(500).json({ error: 'Error al buscar el registro', detalle: error.message });
    }
});

// ─── GET /api/ia-local/status ───────────────────────────────────────────────
// Verifica si Ollama está corriendo y devuelve los modelos disponibles
router.get('/status', authMiddleware, async (req, res) => {
    try {
        const response = await fetch(`${OLLAMA_URL}/api/tags`, {
            signal: AbortSignal.timeout(5000)
        });

        if (!response.ok) {
            return res.status(503).json({
                activo: false,
                error: 'Ollama no responde correctamente'
            });
        }

        const data = await response.json();
        const modelos = (data.models || []).map(m => ({
            nombre: m.name,
            tamaño: m.size,
            modificado: m.modified_at
        }));

        res.json({
            activo: true,
            url: OLLAMA_URL,
            modelo_activo: MODELO_DEFAULT,
            modelos
        });

    } catch (error) {
        res.status(503).json({
            activo: false,
            error: 'No se puede conectar con Ollama. ¿Está instalado y en ejecución?',
            detalle: error.message
        });
    }
});

// ─── GET /api/ia-local/modelos ───────────────────────────────────────────────
// Lista los modelos descargados en Ollama
router.get('/modelos', authMiddleware, async (req, res) => {
    try {
        const response = await fetch(`${OLLAMA_URL}/api/tags`, {
            signal: AbortSignal.timeout(5000)
        });
        const data = await response.json();
        res.json(data.models || []);
    } catch (error) {
        res.status(503).json({ error: 'No se puede conectar con Ollama', detalle: error.message });
    }
});

// ─── GET /api/ia-local/contexto ──────────────────────────────────────────────
// Obtiene un resumen de estadísticas reales de la DB para alimentar a la IA
router.get('/contexto', authMiddleware, async (req, res) => {
    try {
        const ahora = new Date();
        const primerDia = new Date(ahora.getFullYear(), ahora.getMonth(), 1).toISOString().split('T')[0];
        const hoy = ahora.toISOString().split('T')[0];
        const mesAnteriorDesde = new Date(ahora.getFullYear(), ahora.getMonth() - 1, 1).toISOString().split('T')[0];
        const mesAnteriorHasta = new Date(ahora.getFullYear(), ahora.getMonth(), 0).toISOString().split('T')[0];
        const nombreMes = ahora.toLocaleString('es-AR', { month: 'long', year: 'numeric' });

        // Total del mes actual
        const [[{ total }]] = await db.execute(
            `SELECT COUNT(*) as total FROM hechos_qgis WHERE activo_en_dbf=1 AND fecha_delito_date BETWEEN ? AND ?`,
            [primerDia, hoy]
        );

        // Total mes anterior
        const [[{ totalAnterior }]] = await db.execute(
            `SELECT COUNT(*) as totalAnterior FROM hechos_qgis WHERE activo_en_dbf=1 AND fecha_delito_date BETWEEN ? AND ?`,
            [mesAnteriorDesde, mesAnteriorHasta]
        );

        // Top 8 delitos del mes
        const [delitos] = await db.execute(
            `SELECT delito_cometido, COUNT(*) as cantidad FROM hechos_qgis 
             WHERE activo_en_dbf=1 AND fecha_delito_date BETWEEN ? AND ? AND delito_cometido IS NOT NULL
             GROUP BY delito_cometido ORDER BY cantidad DESC LIMIT 8`,
            [primerDia, hoy]
        );

        // Franjas horarias del mes
        const [franjas] = await db.execute(
            `SELECT franja_horaria, COUNT(*) as cantidad FROM hechos_qgis 
             WHERE activo_en_dbf=1 AND fecha_delito_date BETWEEN ? AND ? AND franja_horaria IS NOT NULL
             GROUP BY franja_horaria ORDER BY cantidad DESC`,
            [primerDia, hoy]
        );

        // Días de la semana del mes
        const [dias] = await db.execute(
            `SELECT DAYOFWEEK(fecha_delito_date) as dia_num, COUNT(*) as cantidad FROM hechos_qgis 
             WHERE activo_en_dbf=1 AND fecha_delito_date BETWEEN ? AND ?
             GROUP BY DAYOFWEEK(fecha_delito_date) ORDER BY cantidad DESC LIMIT 3`,
            [primerDia, hoy]
        );
        const diasSemana = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];

        // Resueltos del mes
        const [[{ resueltos }]] = await db.execute(
            `SELECT COUNT(*) as resueltos FROM hechos_qgis 
             WHERE activo_en_dbf=1 AND fecha_delito_date BETWEEN ? AND ?
             AND (UPPER(TRIM(hecho_resuelto))='SI' OR UPPER(TRIM(hecho_resuelto))='PARCIALMENTE')`,
            [primerDia, hoy]
        );

        // Errores pendientes (sin sumario ni allanamiento)
        const [[{ errores }]] = await db.execute(
            `SELECT COUNT(*) as errores FROM hechos_qgis 
             WHERE activo_en_dbf=1 AND (editado_manualmente IS NULL OR editado_manualmente=0)
             AND ((nro_imagen_sumario IS NULL OR nro_imagen_sumario='') AND (id_allanamiento IS NULL OR id_allanamiento=''))`,
            []
        );

        // Top comisarías del mes
        const [comisarias] = await db.execute(
            `SELECT c.nombre, COUNT(*) as cantidad FROM hechos_qgis h
             JOIN comisarias c ON h.id_comisaria = c.id
             WHERE h.activo_en_dbf=1 AND h.fecha_delito_date BETWEEN ? AND ?
             GROUP BY h.id_comisaria, c.nombre ORDER BY cantidad DESC LIMIT 5`,
            [primerDia, hoy]
        );

        // Modus operandi más usados del mes
        const [modus] = await db.execute(
            `SELECT modus_operandi, COUNT(*) as cantidad FROM hechos_qgis 
             WHERE activo_en_dbf=1 AND fecha_delito_date BETWEEN ? AND ? AND modus_operandi IS NOT NULL AND modus_operandi != ''
             GROUP BY modus_operandi ORDER BY cantidad DESC LIMIT 6`,
            [primerDia, hoy]
        );

        const variacion = totalAnterior > 0
            ? (((total - totalAnterior) / totalAnterior) * 100).toFixed(1)
            : null;

        const tasaResolucion = total > 0 ? ((resueltos / total) * 100).toFixed(1) : 0;

        // Armar el resumen de texto para el contexto de la IA
        const resumenTexto = `
=== DATOS REALES DEL SISTEMA - ${nombreMes.toUpperCase()} ===

📊 RESUMEN GENERAL:
- Total de hechos registrados este mes: ${total}
- Total mes anterior: ${totalAnterior}${variacion !== null ? ` (${variacion > 0 ? '+' : ''}${variacion}% de variación)` : ''}
- Hechos resueltos/esclarecidos: ${resueltos} (${tasaResolucion}% tasa de resolución)
- Registros con errores pendientes de corrección: ${errores}

🔢 DELITOS MÁS FRECUENTES ESTE MES:
${delitos.map((d, i) => `  ${i + 1}. ${d.delito_cometido}: ${d.cantidad} hechos`).join('\n')}

⏰ DISTRIBUCIÓN POR FRANJA HORARIA:
${franjas.map(f => `  - ${f.franja_horaria}: ${f.cantidad} hechos`).join('\n')}

📅 DÍAS CON MAYOR INCIDENCIA:
${dias.map(d => `  - ${diasSemana[d.dia_num - 1]}: ${d.cantidad} hechos`).join('\n')}

🏢 COMISARÍAS CON MÁS HECHOS ESTE MES:
${comisarias.map((c, i) => `  ${i + 1}. ${c.nombre}: ${c.cantidad} hechos`).join('\n')}

🎯 MODUS OPERANDI MÁS FRECUENTES:
${modus.map(m => `  - ${m.modus_operandi}: ${m.cantidad} casos`).join('\n')}
`;

        // Sugerencias dinámicas basadas en los datos reales
        const sugerencias = [
            `¿Por qué ${delitos[0]?.delito_cometido || 'el delito más frecuente'} tiene ${delitos[0]?.cantidad || 0} casos este mes?`,
            `¿Qué significa una variación de ${variacion !== null ? variacion + '%' : 'los hechos'} respecto al mes anterior?`,
            `¿Por qué la franja ${franjas[0]?.franja_horaria || 'nocturna'} concentra más delitos?`,
            `¿Cómo mejorar la tasa de resolución del ${tasaResolucion}%?`,
            `Hay ${errores} registros con errores, ¿cómo priorizarlos?`,
            `¿Qué patrones hay entre ${modus[0]?.modus_operandi || 'el modus'} y los delitos más frecuentes?`,
        ].filter(Boolean).slice(0, 5);

        res.json({
            resumen: resumenTexto.trim(),
            sugerencias,
            datos: {
                periodo: { desde: primerDia, hasta: hoy, nombre: nombreMes },
                total,
                totalAnterior,
                variacion,
                resueltos,
                tasaResolucion,
                errores,
                delitos,
                franjas,
                comisarias,
                modus
            }
        });

    } catch (error) {
        console.error('❌ Error obteniendo contexto IA:', error.message);
        res.status(500).json({ error: 'Error al obtener datos del sistema', detalle: error.message });
    }
});

// ─── INTÉRPRETE DE CONSULTAS ESTADÍSTICAS ────────────────────────────────────
// Detecta si el mensaje del usuario es una consulta estadística y la ejecuta en la DB.
// Devuelve un string con los datos reales para enriquecer el contexto de la IA,
// o null si el mensaje no parece una consulta de datos.

const MESES_ES = {
    enero: 1, febrero: 2, marzo: 3, abril: 4, mayo: 5, junio: 6,
    julio: 7, agosto: 8, septiembre: 9, octubre: 10, noviembre: 11, diciembre: 12
};

const MESES_ES_LABEL = [
    '', 'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
    'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'
];

// Mapeo de palabras clave del usuario a patrones de la DB.
// `campo`+`valor` → WHERE h.campo LIKE '%valor%'
// `condicionRaw`  → condición SQL literal (sin parámetros extra)
const KEYWORDS_DELITO = [
    // Motovehículos: cualquier hecho donde el elemento sustraído o el modus sea moto
    { busqueda: /moto(?:veh[ií]culo)?s?\s*(?:robad[ao]s?|sustra[íií]d[ao]s?|hurtad[ao]s?)?/i,
      label: 'Motovehículos (cualquier tipo de sustrato)',
      condicionRaw: `(h.elemento_sustraido LIKE '%MOTO%' OR h.modus_operandi LIKE '%MOTOVEHICULO%')` },
    // Automotores: cualquier hecho donde el elemento sustraído o el modus sea auto
    { busqueda: /\bauto(?:motor(?:es)?)?s?\s*(?:robad[ao]s?|sustra[íií]d[ao]s?|hurtad[ao]s?)?/i,
      label: 'Automotores (cualquier tipo de sustrato)',
      condicionRaw: `(h.elemento_sustraido LIKE '%AUTO%' OR h.modus_operandi LIKE '%AUTOMOTOR%')` },
    { busqueda: /asaltante\s*en\s*banda/i,                      campo: 'modus_operandi',   valor: 'ASALTANTES_EN_BANDA' },
    { busqueda: /asaltante/i,                                   campo: 'modus_operandi',   valor: 'ASALTANTE' },
    { busqueda: /pira[nñ]a/i,                                   campo: 'modus_operandi',   valor: 'PIRANA' },
    { busqueda: /arrebato/i,                                    campo: 'modus_operandi',   valor: 'ARREBATO' },
    { busqueda: /entradera/i,                                   campo: 'modus_operandi',   valor: 'ENTRADERA' },
    { busqueda: /ariete/i,                                      campo: 'modus_operandi',   valor: 'ARIETE' },
    { busqueda: /escruche/i,                                    campo: 'modus_operandi',   valor: 'ESCRUCHE' },
    { busqueda: /boquetero/i,                                   campo: 'modus_operandi',   valor: 'BOQUETERO' },
    { busqueda: /clavero/i,                                     campo: 'modus_operandi',   valor: 'CLAVERO_AUTOS' },
    { busqueda: /rompe\s*vidrio/i,                              campo: 'modus_operandi',   valor: 'ROMPE_VIDRIO' },
    { busqueda: /salidera/i,                                    campo: 'modus_operandi',   valor: 'SALIDERA' },
    { busqueda: /inhibidor/i,                                   campo: 'modus_operandi',   valor: 'INHIBIDOR_ALARMAS' },
    { busqueda: /punga/i,                                       campo: 'modus_operandi',   valor: 'PUNGA' },
    { busqueda: /mechera/i,                                     campo: 'modus_operandi',   valor: 'MECHERA' },
    { busqueda: /escalamiento/i,                                campo: 'modus_operandi',   valor: 'ESCALAMIENTO' },
    { busqueda: /viuda\s*negra/i,                               campo: 'modus_operandi',   valor: 'VIUDA_NEGRA' },
    { busqueda: /ganado\s*mayor/i,                              campo: 'modus_operandi',   valor: 'HURTO GANADO MAYOR' },
    { busqueda: /cuento\s*del\s*t[ií]o/i,                       campo: 'modus_operandi',   valor: 'CUENTO_DEL_TIO' },
    // Por delito genérico (si no coincide modus)
    { busqueda: /\brobos?\s*agravados?\b/i,                      campo: 'delito_cometido',  valor: 'ROBO_AGRAVADO' },
    { busqueda: /tentativa\s*de\s*robos?\s*agravados?/i,        campo: 'delito_cometido',  valor: 'TENTATIVA_DE_ROBO_AGRAVADO' },
    { busqueda: /tentativa\s*de\s*robos?/i,                     campo: 'delito_cometido',  valor: 'TENTATIVA_DE_ROBO' },
    { busqueda: /tentativa\s*de\s*hurtos?/i,                    campo: 'delito_cometido',  valor: 'TENTATIVA_DE_HURTO' },
    { busqueda: /\bestafas?/i,                                  campo: 'delito_cometido',  valor: 'ESTAFA' },
    { busqueda: /\ballanamientos?/i,                            campo: 'delito_cometido',  valor: 'ALLANAMIENTO' },
    { busqueda: /\brobos?\b/i,                                  campo: 'delito_cometido',  valor: 'ROBO' },
    { busqueda: /\bhurtos?\b/i,                                 campo: 'delito_cometido',  valor: 'HURTO' },
];

const INTENTO_SQL_DINAMICO_RE = /\b(cuant[oa]s?|total|cantidad|listar|lista|mostrar|mostrame|dame|trae|detalla|detalle|hechos?|registros?|casos?|filtra|filtro|comisari\w+|regional(?:es)?|jurisdicci[oó]n|capital|norte|sur|este|oeste|delitos?|modalidades?|modus|franja(?:s)?|d[ií]a(?:s)?|fecha(?:s)?|a[ñn]o|mes(?:es)?|enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre|entre|desde|hasta|mencionad\w*|causant\w*|arma(?:s)?|veh[ií]cul\w*|elemento(?:s)?|resuelt\w*|esclarecid\w*|top|ranking|promedio|comparar|evoluci[oó]n|tendencia|por\s+delito|por\s+modalidad|por\s+franja|por\s+d[ií]a|por\s+comisaria|por\s+regional)\b/i;

const QUERY_TYPE_MAP = {
    detalle: 'detalle',
    detail: 'detalle',
    listar: 'detalle',
    list: 'detalle',
    conteo: 'conteo',
    count: 'conteo',
    total: 'conteo',
    agrupado: 'agrupado',
    grouped: 'agrupado',
    group: 'agrupado'
};

const ALLOWED_FILTER_COLUMNS = new Set([
    'h.fecha_delito_date',
    'h.fecha_delito',
    'h.fecha_registro',
    'h.dia_delito',
    'h.delito_cometido',
    'h.modus_operandi',
    'h.franja_horaria',
    'h.mencionado',
    'h.descripcion_causante',
    'h.hecho_resuelto',
    'h.resuelto_por',
    'h.id_comisaria',
    'h.lugar_hecho',
    'h.detalle_lugar',
    'h.direccion_hecho',
    'h.elemento_sustraido',
    'h.descripcion_elemento',
    'h.arma_utilizada',
    'h.detalle_arma',
    'h.vehiculos_utilizados',
    'h.descripcion_vehiculos',
    'h.jurisdiccion',
    'c.nombre',
    'c.region',
    // Campo virtual para soportar preguntas como "comisaria 1" sin depender del id real.
    'comisaria_num'
]);

const ALLOWED_GROUP_ORDER_COLUMNS = new Set([
    'h.fecha_registro',
    'h.delito_cometido',
    'h.modus_operandi',
    'h.franja_horaria',
    'h.mencionado',
    'h.descripcion_causante',
    'h.hecho_resuelto',
    'h.resuelto_por',
    'h.lugar_hecho',
    'h.detalle_lugar',
    'h.direccion_hecho',
    'h.elemento_sustraido',
    'h.descripcion_elemento',
    'h.arma_utilizada',
    'h.detalle_arma',
    'h.vehiculos_utilizados',
    'h.descripcion_vehiculos',
    'h.jurisdiccion',
    'h.dia_delito',
    'h.id_comisaria',
    'c.nombre',
    'c.region',
    'h.fecha_delito_date',
    'total'
]);

const ALLOWED_OPS = new Set([
    'eq',
    'neq',
    'gt',
    'gte',
    'lt',
    'lte',
    'like',
    'in',
    'between',
    'is_null',
    'is_not_null'
]);

const COLUMNAS_TEXTO_MATCH_FLEX_IA = new Set([
    'h.delito_cometido',
    'h.modus_operandi',
    'h.franja_horaria',
    'h.mencionado',
    'h.descripcion_causante',
    'h.hecho_resuelto',
    'h.resuelto_por',
    'h.lugar_hecho',
    'h.detalle_lugar',
    'h.direccion_hecho',
    'h.elemento_sustraido',
    'h.descripcion_elemento',
    'h.arma_utilizada',
    'h.detalle_arma',
    'h.vehiculos_utilizados',
    'h.descripcion_vehiculos',
    'h.jurisdiccion',
    'c.nombre',
    'c.region'
]);

const resolverValorCatalogoIA = (valor = '', catalogo = []) => {
    const norm = normalizarTokenCatalogoIA(valor);
    if (!norm) return null;

    const pares = (Array.isArray(catalogo) ? catalogo : [])
        .map((item) => {
            const original = String(item || '').trim();
            return { original, norm: normalizarTokenCatalogoIA(original) };
        })
        .filter((p) => p.original && p.norm);

    const exacto = pares.find((p) => p.norm === norm);
    if (exacto) return exacto.original;

    const contiene = pares.find((p) => p.norm.includes(norm) || norm.includes(p.norm));
    if (contiene) return contiene.original;

    if (norm.includes('PIRAN')) {
        const pirana = pares.find((p) => p.norm.includes('PIRANA'));
        if (pirana) return pirana.original;
    }

    return null;
};

const normalizarFiltrosPlanConCatalogoIA = (filters = [], pregunta = '') => {
    const salida = [];
    const lista = Array.isArray(filters) ? filters : [];
    const preguntaNorm = normalizarTokenCatalogoIA(pregunta);
    const preguntaPideMencionados = preguntaNorm.includes('MENCIONAD') || preguntaNorm.includes('CAUSANT');

    for (const filtro of lista) {
        if (!filtro || typeof filtro !== 'object') continue;

        const nuevo = { ...filtro };
        const col = String(nuevo.column || '').trim();
        nuevo.op = normalizarOp(nuevo.op);

        const valorTexto = typeof nuevo.value === 'string' ? String(nuevo.value).trim() : '';

        if (preguntaPideMencionados && col === 'h.descripcion_causante') {
            const valorNorm = normalizarTokenCatalogoIA(valorTexto);
            if (!valorNorm || valorNorm.includes('MENCIONAD') || valorNorm.includes('CAUSANT')) {
                continue;
            }
        }

        if (preguntaPideMencionados && col === 'h.mencionado') {
            nuevo.op = 'eq';
            nuevo.value = TOKEN_MENCIONADO_INFORMATIVO_IA;
            salida.push(nuevo);
            continue;
        }

        if (col === 'h.modus_operandi' && valorTexto) {
            const modalidadCanonica = resolverValorCatalogoIA(valorTexto, CATALOGO_MODALIDADES_VALIDAS_IA);
            if (modalidadCanonica) nuevo.value = modalidadCanonica;
        }

        if (col === 'h.delito_cometido' && valorTexto) {
            const delitoCanonico = resolverValorCatalogoIA(valorTexto, CATALOGO_DELITOS_VALIDOS_IA);
            if (delitoCanonico) nuevo.value = delitoCanonico;
        }

        if (COLUMNAS_TEXTO_MATCH_FLEX_IA.has(col) && valorTexto) {
            if (nuevo.op === 'eq') nuevo.op = 'like';
            if (nuevo.op === 'like') {
                const v = String(nuevo.value || '').trim();
                nuevo.value = v.includes('%') ? v : `%${v}%`;
            }
        }

        salida.push(nuevo);
    }

    const yaFiltraMencionado = salida.some((f) => String(f?.column || '').trim() === 'h.mencionado');
    if (preguntaPideMencionados && !yaFiltraMencionado) {
        salida.push({ column: 'h.mencionado', op: 'eq', value: TOKEN_MENCIONADO_INFORMATIVO_IA });
    }

    const yaFiltraModus = salida.some((f) => String(f?.column || '').trim() === 'h.modus_operandi');
    if (preguntaNorm.includes('PIRAN') && !yaFiltraModus) {
        const piranaCanonica = resolverValorCatalogoIA('PIRANA', CATALOGO_MODALIDADES_VALIDAS_IA) || 'PIRANA';
        salida.push({ column: 'h.modus_operandi', op: 'like', value: `%${piranaCanonica}%` });
    }

    return salida;
};

const CLAMP_LIMIT = (n, min, max, fallback) => {
    const num = Number(n);
    if (!Number.isFinite(num)) return fallback;
    return Math.min(max, Math.max(min, Math.trunc(num)));
};

const extraerJSONSeguro = (contenido = '') => {
    const raw = String(contenido || '').trim();
    if (!raw) return null;

    try {
        return JSON.parse(raw);
    } catch {
        const m = raw.match(/\{[\s\S]*\}/);
        if (!m) return null;
        try {
            return JSON.parse(m[0]);
        } catch {
            return null;
        }
    }
};

const normalizarTipoQuery = (tipo) => {
    const key = String(tipo || '').trim().toLowerCase();
    return QUERY_TYPE_MAP[key] || 'detalle';
};

const normalizarOp = (op) => {
    const key = String(op || '').trim().toLowerCase();
    const map = {
        '=': 'eq',
        '==': 'eq',
        '!=': 'neq',
        '<>': 'neq',
        '>': 'gt',
        '>=': 'gte',
        '<': 'lt',
        '<=': 'lte'
    };
    return map[key] || key;
};

const normalizarDirection = (direction) => {
    const dir = String(direction || '').trim().toUpperCase();
    return dir === 'ASC' ? 'ASC' : 'DESC';
};

const sanitizarOrderBy = (orderBy = [], permitirTotal = false) => {
    if (!Array.isArray(orderBy)) return '';
    const partes = [];

    for (const item of orderBy) {
        if (!item || typeof item !== 'object') continue;
        const col = String(item.column || '').trim();
        if (!col) continue;
        if (!ALLOWED_GROUP_ORDER_COLUMNS.has(col)) continue;
        if (!permitirTotal && col === 'total') continue;
        partes.push(`${col} ${normalizarDirection(item.direction)}`);
    }

    return partes.join(', ');
};

const sanitizarGroupBy = (groupBy = []) => {
    if (!Array.isArray(groupBy)) return [];

    const out = [];
    const seen = new Set();
    for (const g of groupBy) {
        const col = String(g || '').trim();
        if (!col) continue;
        if (!ALLOWED_GROUP_ORDER_COLUMNS.has(col)) continue;
        if (col === 'total') continue;
        if (seen.has(col)) continue;
        seen.add(col);
        out.push(col);
    }

    return out;
};

const truncarValorParaContexto = (valor) => {
    if (valor === null || typeof valor === 'undefined') return valor;
    if (typeof valor === 'string') {
        const limpio = valor.replace(/\s+/g, ' ').trim();
        return limpio.length > 180 ? `${limpio.slice(0, 180)}...` : limpio;
    }
    return valor;
};

const compactarFilasParaContexto = (rows = [], maxRows = 120, maxChars = 30000) => {
    const filas = Array.isArray(rows) ? rows.slice(0, maxRows) : [];
    const out = [];
    let chars = 0;

    for (const row of filas) {
        const filaCompacta = {};
        Object.keys(row || {}).forEach((k) => {
            filaCompacta[k] = truncarValorParaContexto(row[k]);
        });

        const serializada = JSON.stringify(filaCompacta);
        if (chars + serializada.length > maxChars) break;
        chars += serializada.length;
        out.push(filaCompacta);
    }

    return out;
};

const DIAS_SEMANA_ES = ['Domingo', 'Lunes', 'Martes', 'Miercoles', 'Jueves', 'Viernes', 'Sabado'];

const FRANJAS_LABEL = {
    MADRUGADA: 'Madrugada (00:00-04:59)',
    MANANA: 'Mañana (05:00-08:59)',
    VESPERTINA: 'Vespertina (09:00-12:59)',
    SIESTA: 'Siesta (13:00-16:59)',
    TARDE: 'Tarde (17:00-19:59)',
    NOCHE: 'Noche (20:00-23:59)'
};

const FRANJAS_ORDEN = [
    FRANJAS_LABEL.MADRUGADA,
    FRANJAS_LABEL.MANANA,
    FRANJAS_LABEL.VESPERTINA,
    FRANJAS_LABEL.SIESTA,
    FRANJAS_LABEL.TARDE,
    FRANJAS_LABEL.NOCHE
];

const normalizarTextoPlano = (value = '') => (
    String(value || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/\s+/g, ' ')
        .trim()
        .toUpperCase()
);

const capitalizarPalabras = (value = '') => (
    String(value || '')
        .trim()
        .split(/\s+/)
        .filter(Boolean)
        .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
        .join(' ')
);

const parseFechaFlexibleIA = (value = '') => {
    const raw = String(value || '').trim();
    if (!raw) return null;

    if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
        const f = new Date(`${raw}T12:00:00`);
        return Number.isNaN(f.getTime()) ? null : f;
    }

    const dmy = raw.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
    if (dmy) {
        const d = Number(dmy[1]);
        const m = Number(dmy[2]);
        const y = Number(dmy[3]);
        const f = new Date(y, m - 1, d, 12, 0, 0);
        return Number.isNaN(f.getTime()) ? null : f;
    }

    const f = new Date(raw);
    return Number.isNaN(f.getTime()) ? null : f;
};

const formatDateISO = (date) => {
    if (!(date instanceof Date) || Number.isNaN(date.getTime())) return null;
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
};

const formatDateDMY = (date) => {
    if (!(date instanceof Date) || Number.isNaN(date.getTime())) return null;
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${d}/${m}/${y}`;
};

const extraerPeriodoConsultaExacta = (mensaje = '') => {
    const texto = String(mensaje || '');
    const textoNorm = normalizarTextoPlano(texto).toLowerCase();

    const matchRango = texto.match(/(?:entre|desde)\s+(\d{1,2}[\/\-]\d{1,2}[\/\-]\d{4}|\d{4}-\d{2}-\d{2})\s+(?:y|hasta)\s+(\d{1,2}[\/\-]\d{1,2}[\/\-]\d{4}|\d{4}-\d{2}-\d{2})/i);
    if (matchRango) {
        const f1 = parseFechaFlexibleIA(matchRango[1]);
        const f2 = parseFechaFlexibleIA(matchRango[2]);
        if (f1 && f2) {
            const desde = f1 <= f2 ? f1 : f2;
            const hasta = f1 <= f2 ? f2 : f1;
            return {
                desde: formatDateISO(desde),
                hasta: formatDateISO(hasta),
                label: `${formatDateDMY(desde)} a ${formatDateDMY(hasta)}`
            };
        }
    }

    const mesesPattern = Object.keys(MESES_ES).join('|');

    const mesesDetectados = Array.from(textoNorm.matchAll(new RegExp(`\\b(${mesesPattern})\\b`, 'gi')))
        .map((m) => String(m[1] || '').toLowerCase())
        .filter(Boolean);

    const mesesUnicos = [];
    for (const mesNombre of mesesDetectados) {
        if (!MESES_ES[mesNombre]) continue;
        if (!mesesUnicos.includes(mesNombre)) mesesUnicos.push(mesNombre);
    }

    const matchAnioGlobal = textoNorm.match(/\b(20\d{2})\b/);
    const anioDetectado = matchAnioGlobal ? Number(matchAnioGlobal[1]) : new Date().getFullYear();

    if (mesesUnicos.length >= 2) {
        const monthNums = mesesUnicos
            .map((m) => MESES_ES[m])
            .filter((n) => Number.isFinite(n));

        if (monthNums.length >= 2) {
            const minMes = Math.min(...monthNums);
            const maxMes = Math.max(...monthNums);
            const desde = new Date(anioDetectado, minMes - 1, 1, 12, 0, 0);
            const hasta = new Date(anioDetectado, maxMes, 0, 12, 0, 0);
            const monthLabels = monthNums.map((m) => MESES_ES_LABEL[m] || `Mes ${m}`);
            const labelMeses = monthLabels.length === 2
                ? `${monthLabels[0]} y ${monthLabels[1]}`
                : `${monthLabels.slice(0, -1).join(', ')} y ${monthLabels[monthLabels.length - 1]}`;

            return {
                desde: formatDateISO(desde),
                hasta: formatDateISO(hasta),
                label: `${labelMeses} ${anioDetectado}`,
                anio: anioDetectado,
                monthNums,
                monthLabels,
                tipo: 'meses'
            };
        }
    }

    const mesAnio = textoNorm.match(new RegExp(`\\b(${mesesPattern})\\b(?:\\s+de)?\\s*(20\\d{2})?`, 'i'));
    if (mesAnio) {
        const mesNombre = String(mesAnio[1] || '').toLowerCase();
        const mesNum = MESES_ES[mesNombre];
        if (mesNum) {
            const anio = mesAnio[2] ? Number(mesAnio[2]) : new Date().getFullYear();
            const desde = new Date(anio, mesNum - 1, 1, 12, 0, 0);
            const hasta = new Date(anio, mesNum, 0, 12, 0, 0);
            return {
                desde: formatDateISO(desde),
                hasta: formatDateISO(hasta),
                label: `${capitalizarPalabras(mesNombre)} ${anio}`,
                anio,
                monthNums: [mesNum],
                monthLabels: [capitalizarPalabras(mesNombre)],
                tipo: 'mes'
            };
        }
    }

    if (/este\s*mes|mes\s*actual/i.test(textoNorm)) {
        const ahora = new Date();
        const anio = ahora.getFullYear();
        const mes = ahora.getMonth();
        const desde = new Date(anio, mes, 1, 12, 0, 0);
        const hasta = new Date(anio, mes + 1, 0, 12, 0, 0);
        return {
            desde: formatDateISO(desde),
            hasta: formatDateISO(hasta),
            label: `${capitalizarPalabras(Object.keys(MESES_ES).find((k) => MESES_ES[k] === mes + 1) || '')} ${anio}`,
            anio,
            monthNums: [mes + 1],
            monthLabels: [MESES_ES_LABEL[mes + 1]],
            tipo: 'mes'
        };
    }

    const anioSolo = textoNorm.match(/\b(20\d{2})\b/);
    if (anioSolo) {
        const anio = Number(anioSolo[1]);
        const desde = new Date(anio, 0, 1, 12, 0, 0);
        const hasta = new Date(anio, 11, 31, 12, 0, 0);
        return {
            desde: formatDateISO(desde),
            hasta: formatDateISO(hasta),
            label: `Año ${anio}`,
            anio,
            tipo: 'anio'
        };
    }

    return null;
};

const extraerComisariaConsultaExacta = (mensaje = '') => {
    const texto = String(mensaje || '');

    const matchNumero = texto.match(/(?:comisari\w+|cria\.?|comis\.?)\s*(?:n[°º]?\s*)?(\d+)\b/i)
        || texto.match(/(?:la|n[°º]?)\s*(\d+)\s*(?:comisari\w+|cria\.?|$)/i);

    if (matchNumero) {
        const numero = parseInt(matchNumero[1], 10);
        if (Number.isFinite(numero) && numero > 0) {
            return {
                tipo: 'numero',
                numero,
                label: `Comisaria ${numero}`
            };
        }
    }

    const matchNombre = texto.match(/(?:comisari\w+\s*(?:de\s+)?|cria\.?\s+)([a-zA-ZáéíóúÁÉÍÓÚñÑ0-9\s\.]{2,40})/i);
    if (matchNombre) {
        const nombre = String(matchNombre[1] || '').replace(/\s+/g, ' ').trim();
        if (nombre) {
            return {
                tipo: 'nombre',
                nombre,
                label: `Comisaria ${nombre}`
            };
        }
    }

    return null;
};

const extraerRegionalConsultaExacta = (mensaje = '') => {
    const textoNorm = normalizarTextoPlano(mensaje);

    if (/\bURC\b|REGIONAL\s+CAPITAL/.test(textoNorm)) return { valor: 'CAPITAL', label: 'Regional Capital' };
    if (/\bURN\b|REGIONAL\s+NORTE/.test(textoNorm)) return { valor: 'NORTE', label: 'Regional Norte' };
    if (/\bURE\b|REGIONAL\s+ESTE/.test(textoNorm)) return { valor: 'ESTE', label: 'Regional Este' };
    if (/\bURO\b|REGIONAL\s+OESTE/.test(textoNorm)) return { valor: 'OESTE', label: 'Regional Oeste' };
    if (/\bURS\b|REGIONAL\s+SUR/.test(textoNorm)) return { valor: 'SUR', label: 'Regional Sur' };

    const matchRegional = String(mensaje || '').match(/regional\s+([a-zA-ZáéíóúÁÉÍÓÚñÑ]{2,30})/i);
    if (matchRegional) {
        const valor = normalizarTextoPlano(matchRegional[1]);
        if (valor) {
            return {
                valor,
                label: `Regional ${capitalizarPalabras(matchRegional[1])}`
            };
        }
    }

    return null;
};

const extraerObjetivoDelitoModusConsultaExacta = (mensaje = '') => {
    const textoNorm = normalizarTextoPlano(mensaje).replace(/_/g, ' ');
    const mencionaRoboAgravado = /ROBOS? AGRAVAD[OA]S?|ROBO AGRAVADO/.test(textoNorm);
    const mencionaAsaltante = /ASALTANTE/.test(textoNorm);
    const mencionaRobo = /\bROBOS?\b/.test(textoNorm);
    const mencionaPirana = /PIRAN/.test(textoNorm);

    if (mencionaRoboAgravado && mencionaAsaltante) {
        return {
            label: 'Robo agravado - Asaltante',
            delitoToken: 'ROBO AGRAVADO',
            modusToken: 'ASALTANTE'
        };
    }

    if (mencionaRobo && mencionaPirana) {
        return {
            label: 'Robo - Piraña (4 o mas delincuentes)',
            delitoToken: 'ROBO',
            modusToken: 'PIRANA'
        };
    }

    return null;
};

const esConsultaMensualConDetalleArmaIA = (mensaje = '', objetivo = null, periodo = null) => {
    if (!objetivo) return false;
    const textoNorm = normalizarTextoPlano(mensaje);
    const pideArma = /\bARMA(?:S)?\b|DETALLE\s+DEL\s+ARMA/.test(textoNorm);
    const mencionaMes = /(ENERO|FEBRERO|MARZO|ABRIL|MAYO|JUNIO|JULIO|AGOSTO|SEPTIEMBRE|OCTUBRE|NOVIEMBRE|DICIEMBRE)/.test(textoNorm)
        || (Array.isArray(periodo?.monthNums) && periodo.monthNums.length > 0);
    return pideArma && mencionaMes;
};

const consultaExactaCandidata = (mensaje = '') => {
    const texto = String(mensaje || '').trim();
    if (!texto) return false;
    if (texto.length > 420) return false;
    if (/INSTRUCCI[ÓO]N\s+UNICA|GENERAR\s+INFORME|RESUMEN\s+EJECUTIVO|NO\s+RAZONGAS/i.test(texto)) return false;
    return /cu[aá]nt[oa]s?|total|cantidad|analiz|desglose|modalidades?|franjas?|d[ií]as?|ambito|movilidad|medio|comisari\w+|regional|hechos?|registros?|casos?|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre|enero|febrero|marzo|a[ñn]o|mes/i.test(texto);
};

const solicitudDetalleHechosIA = (mensaje = '') => {
    const texto = normalizarTextoPlano(mensaje);
    if (!texto) return false;

    const accionDetalle = /DETALL|DESGLOS|LIST|LISTAR|MOSTR|DAME|TRAE|AMPLIA|EXPLICA/.test(texto);
    const refPrevia = /\b(ESO|ESOS|ESAS|ESTO|ESTOS|ESTAS|LOS|LAS|ANTERIOR|PREVIO|PREVIOS|MISMO|MISMOS)\b/.test(texto);
    return accionDetalle && (refPrevia || texto.split(' ').length <= 8);
};

const extraerMensajesUsuarioIA = (mensajes = []) => (
    (Array.isArray(mensajes) ? mensajes : [])
        .filter((m) => m && m.role === 'user' && typeof m.content === 'string')
        .map((m) => String(m.content || '').trim())
        .filter(Boolean)
);

const tieneFiltrosExactosIA = (texto = '') => (
    Boolean(extraerPeriodoConsultaExacta(texto) || extraerComisariaConsultaExacta(texto) || extraerRegionalConsultaExacta(texto))
);

const construirPreguntaOperativaIA = (mensajes = []) => {
    const mensajesUsuario = extraerMensajesUsuarioIA(mensajes);
    if (mensajesUsuario.length === 0) return '';

    const ultimo = mensajesUsuario[mensajesUsuario.length - 1];
    if (tieneFiltrosExactosIA(ultimo)) return ultimo;
    if (!solicitudDetalleHechosIA(ultimo)) return ultimo;

    for (let i = mensajesUsuario.length - 2; i >= 0; i -= 1) {
        const previo = mensajesUsuario[i];
        if (!consultaExactaCandidata(previo)) continue;
        if (!tieneFiltrosExactosIA(previo)) continue;
        return `${previo}\n${ultimo}`;
    }

    return ultimo;
};

const formatearDelitoEtiqueta = (raw = '') => {
    const limpio = String(raw || 'SIN CLASIFICAR')
        .replace(/^\d+\s*[-_]\s*/, '')
        .replace(/[_]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .toUpperCase();
    return limpio || 'SIN CLASIFICAR';
};

const formatearModusEtiqueta = (raw = '') => {
    const limpio = String(raw || 'SIN MODALIDAD')
        .replace(/[_]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .toUpperCase();
    return limpio || 'SIN MODALIDAD';
};

const normalizarFranjaEtiqueta = (franjaRaw = '', horaRaw = '') => {
    const f = normalizarTextoPlano(franjaRaw).replace(/[()]/g, ' ');
    if (/MADRUGADA/.test(f)) return FRANJAS_LABEL.MADRUGADA;
    if (/MANANA|MAÑANA/.test(f)) return FRANJAS_LABEL.MANANA;
    if (/VESPERTINA/.test(f)) return FRANJAS_LABEL.VESPERTINA;
    if (/SIESTA|MEDIODIA/.test(f)) return FRANJAS_LABEL.SIESTA;
    if (/TARDE/.test(f)) return FRANJAS_LABEL.TARDE;
    if (/NOCHE/.test(f)) return FRANJAS_LABEL.NOCHE;

    const h = parseInt(String(horaRaw || '').split(':')[0], 10);
    if (Number.isFinite(h)) {
        if (h <= 4) return FRANJAS_LABEL.MADRUGADA;
        if (h <= 8) return FRANJAS_LABEL.MANANA;
        if (h <= 12) return FRANJAS_LABEL.VESPERTINA;
        if (h <= 16) return FRANJAS_LABEL.SIESTA;
        if (h <= 19) return FRANJAS_LABEL.TARDE;
        return FRANJAS_LABEL.NOCHE;
    }

    return null;
};

const normalizarElementoSustraidoIA = (valor = '') => {
    const raw = String(valor || '').trim();
    if (!raw) return null;

    const normalizado = raw
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[{}\"]/g, ' ')
        .replace(/[#]/g, ' ')
        .replace(/[_]+/g, ' ')
        .replace(/[\-\/]+/g, ' ')
        .replace(/[.,;:()]+/g, ' ')
        .trim()
        .replace(/\s+/g, ' ')
        .toUpperCase();

    if (!normalizado) return null;
    if (/^(NINGUN(?:A|O|OS|AS)?(?: ELEMENTO)?|NO CONSTA|SIN DATO(?:S)?|SIN INFORMACION|SIN ESPECIFICAR|NO ESPECIFICADO|NO APORTA DATO(?:S)?|S\/?D|SD|N\/?A|NA|DESCONOCIDO|NO IDENTIFICADO|NULL|NULO)$/.test(normalizado)) return null;
    if (normalizado === 'PERTENENCIAS VARIAS' || normalizado === 'OTROS' || normalizado === 'VALORES VARIOS' || normalizado === 'VALORES') return 'PERTENENCIAS_VARIAS';

    return normalizado.replace(/\s+/g, '_');
};

const normalizarAmbitoCategoriaIA = (valor = '') => {
    const raw = String(valor || '').trim();
    if (!raw || raw === '{}' || raw.toLowerCase() === 'null') return 'SIN_ESPECIFICAR';

    const normalizado = raw
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[{}]/g, ' ')
        .replace(/[_]+/g, ' ')
        .replace(/[\-\/]+/g, ' ')
        .replace(/[.,;:()]+/g, ' ')
        .trim()
        .replace(/\s+/g, ' ')
        .toUpperCase();

    const limpio = normalizado.replace(/\s+/g, '_');
    if (!limpio) return 'SIN_ESPECIFICAR';
    if (/^(S\/?D|SD|NO CONSTA|NO_CONSTA|#NO_CONSTA|SIN DATO|SIN DATOS|SIN ESPECIFICAR|NO ESPECIFICADO|DESCONOCIDO)$/.test(normalizado)) return 'SIN_ESPECIFICAR';
    if (/\bCOMERCIOS?\b/.test(normalizado)) return 'COMERCIO';
    return limpio;
};

const vehiculoNoInformativoReIA = /\b(NO\s+APORTA(?:N)?\s+DATOS?|NO\s+BRINDA(?:N)?\s+DATOS?|SIN\s+DATOS?|SIN\s+INFORMACION|SIN\s+APORTE|SE\s+DESCONOCE|NO\s+SE\s+PUDO\s+ESTABLECER)\b/i;

const esVehiculoNoInformativoIA = (valor = '') => {
    const normalizado = String(valor || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[_-]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    if (!normalizado) return false;
    if (/^Z+$/i.test(normalizado.replace(/\s+/g, ''))) return true;
    return vehiculoNoInformativoReIA.test(normalizado);
};

const esValorNoInformativoIA = (valor = '') => {
    const norm = normalizarTextoPlano(valor)
        .replace(/[_\-]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    if (!norm) return true;
    return /^(NO CONSTA|#NO CONSTA|NINGUNA|SIN DATOS?|SIN INFORMACION|NULL|NULO|DESCONOCIDO|NO IDENTIFICADO)$/.test(norm);
};

const extraerItemsMultiValorIA = (raw = '', splitRe = /[;,\/|]+|,\s*/) => {
    const txt = String(raw || '').trim();
    if (!txt || txt === '{}' || /^null$/i.test(txt)) return [];
    return txt
        .replace(/[{}]/g, '')
        .split(splitRe)
        .map((x) => x.trim())
        .filter(Boolean);
};

const obtenerDiaSemanaIA = (fechaRaw = '') => {
    const fecha = parseFechaFlexibleIA(fechaRaw);
    if (fecha) return DIAS_SEMANA_ES[fecha.getDay()];

    const primera = String(fechaRaw || '').split(' ')[0];
    const map = {
        LUNES: 'Lunes',
        MARTES: 'Martes',
        MIERCOLES: 'Miercoles',
        JUEVES: 'Jueves',
        VIERNES: 'Viernes',
        SABADO: 'Sabado',
        DOMINGO: 'Domingo'
    };

    return map[normalizarTextoPlano(primera)] || null;
};

const ordenarConteosIA = (conteo = {}, limit = 0) => {
    const rows = Object.entries(conteo || {})
        .filter(([, c]) => Number(c) > 0)
        .sort((a, b) => {
            const diff = Number(b[1]) - Number(a[1]);
            if (diff !== 0) return diff;
            return String(a[0]).localeCompare(String(b[0]), 'es', { sensitivity: 'base' });
        })
        .map(([name, cantidad]) => ({ name: String(name), cantidad: Number(cantidad) || 0 }));

    return limit > 0 ? rows.slice(0, limit) : rows;
};

const toPercentIA = (cantidad, total) => {
    const t = Number(total) || 0;
    if (t <= 0) return '0.0%';
    return `${(((Number(cantidad) || 0) * 100) / t).toFixed(1)}%`;
};

const formatearFechaTablaIA = (valor = '') => {
    const fecha = parseFechaFlexibleIA(valor);
    return fecha ? formatDateDMY(fecha) : (String(valor || '').split(' ')[0] || '-');
};

const sumarConteosIA = (rows = []) => (
    (Array.isArray(rows) ? rows : []).reduce((acc, r) => acc + (Number(r?.cantidad) || 0), 0)
);

const formatearRankingResumenIA = (rows = [], limite = 5, totalReferencia = 0) => {
    const lista = Array.isArray(rows) ? rows.slice(0, limite) : [];
    if (lista.length === 0) return 'sin datos suficientes';

    const total = (Number(totalReferencia) > 0) ? Number(totalReferencia) : Math.max(1, sumarConteosIA(rows));
    return lista
        .map((r) => `${r.name} (${r.cantidad}; ${toPercentIA(r.cantidad, total)})`)
        .join(', ');
};

const formatearPredominanteResumenIA = (rows = [], totalReferencia = 0) => {
    const lista = Array.isArray(rows) ? rows : [];
    if (lista.length === 0) return 'sin datos suficientes';

    const top = lista[0];
    const total = (Number(totalReferencia) > 0) ? Number(totalReferencia) : Math.max(1, sumarConteosIA(lista));
    return `${top.name} (${top.cantidad}; ${toPercentIA(top.cantidad, total)})`;
};

const construirDetalleHechosTextoIA = (rows = [], limite = 20) => {
    const lista = Array.isArray(rows) ? rows.slice(0, limite) : [];
    if (lista.length === 0) return 'No hay hechos para detallar.';

    return lista.map((r, idx) => {
        const fecha = formatearFechaTablaIA(r.fecha_delito_date || r.fecha_delito || r.fecha || '');
        const hora = String(r.hora_delito || r.hora || '').trim();
        const delito = capitalizarPalabras(formatearDelitoEtiqueta(r.delito_cometido || r.delito || 'SIN CLASIFICAR').toLowerCase());
        const modalidad = capitalizarPalabras(formatearModusEtiqueta(r.modus_operandi || 'SIN MODALIDAD').toLowerCase());
        const comisaria = String(r.comisaria_nombre || r.comisaria || 'Sin comisaria').trim() || 'Sin comisaria';
        const lugar = [
            String(r.lugar_hecho || '').trim(),
            String(r.detalle_lugar || '').trim(),
            String(r.direccion_hecho || '').trim()
        ].filter(Boolean).join(' / ') || 'sin lugar especifico';

        const horaTxt = hora ? ` ${hora} hs` : '';
        return `${idx + 1}. ${fecha}${horaTxt}: ${delito} / ${modalidad} - ${comisaria} - ${lugar}.`;
    }).join('\n');
};

const limpiarDetalleArmaConsultaIA = (valor = '') => {
    const txt = String(valor || '')
        .replace(/[{}\"]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    if (!txt) return null;
    if (esValorNoInformativoIA(txt)) return null;
    return txt.length > 72 ? `${txt.slice(0, 72)}...` : txt;
};

const construirInformeMensualObjetivoArmasIA = ({ rows = [], filtros = {}, objetivo = null }) => {
    const registrosBase = Array.isArray(rows) ? rows : [];
    if (!objetivo) return null;

    const registros = registrosBase.filter((r) => {
        const delitoNorm = normalizarTextoPlano(r.delito_cometido || r.delito || '').replace(/_/g, ' ');
        const modusNorm = normalizarTextoPlano(r.modus_operandi || '').replace(/_/g, ' ');
        if (!delitoNorm.includes(objetivo.delitoToken)) return false;
        if (objetivo.modusToken && !modusNorm.includes(objetivo.modusToken)) return false;
        return true;
    });

    const total = registros.length;
    const periodo = filtros?.periodo || {};
    const monthNums = Array.isArray(periodo?.monthNums)
        ? Array.from(new Set(periodo.monthNums.filter((m) => Number.isFinite(Number(m))).map((m) => Number(m)))).sort((a, b) => a - b)
        : [];
    const anioRef = Number.isFinite(Number(periodo?.anio)) ? Number(periodo.anio) : null;

    const monthKey = (anio, mes) => `${anio}-${String(mes).padStart(2, '0')}`;
    const conteoMes = {};
    if (anioRef && monthNums.length > 0) {
        monthNums.forEach((mes) => {
            conteoMes[monthKey(anioRef, mes)] = { anio: anioRef, mes, cantidad: 0 };
        });
    }

    const conteoArmas = {};
    const detallePorArma = {};

    for (const r of registros) {
        const fecha = parseFechaFlexibleIA(r.fecha_delito_date || r.fecha_delito || r.fecha || '');
        if (fecha) {
            const anio = fecha.getFullYear();
            const mes = fecha.getMonth() + 1;
            if ((!anioRef || anio === anioRef) && (monthNums.length === 0 || monthNums.includes(mes))) {
                const key = monthKey(anio, mes);
                if (!conteoMes[key]) conteoMes[key] = { anio, mes, cantidad: 0 };
                conteoMes[key].cantidad += 1;
            }
        }

        const armas = extraerItemsMultiValorIA(r.arma_utilizada || '')
            .filter((x) => !esValorNoInformativoIA(x))
            .map((x) => capitalizarPalabras(String(x).replace(/_/g, ' ').toLowerCase()));
        const armasFinal = armas.length > 0 ? armas : ['Sin dato de arma'];

        const detalles = extraerItemsMultiValorIA(r.detalle_arma || '')
            .map((x) => limpiarDetalleArmaConsultaIA(x))
            .filter(Boolean);
        const detallesFinal = detalles.length > 0 ? detalles : ['Sin detalle especifico'];

        for (const arma of armasFinal) {
            conteoArmas[arma] = (conteoArmas[arma] || 0) + 1;
            if (!detallePorArma[arma]) detallePorArma[arma] = {};
            for (const det of detallesFinal) {
                detallePorArma[arma][det] = (detallePorArma[arma][det] || 0) + 1;
            }
        }
    }

    const filasMes = Object.values(conteoMes).sort((a, b) => {
        if (a.anio !== b.anio) return a.anio - b.anio;
        return a.mes - b.mes;
    });
    const filasArma = ordenarConteosIA(conteoArmas, 8);

    let out = 'INFORME CORTO (DATOS EXACTOS)\n';
    out += '1. Filtro aplicado\n';
    out += `- Objetivo consultado: ${objetivo.label}.\n`;
    if (filtros?.periodo?.label) out += `- Periodo: ${filtros.periodo.label}.\n`;
    if (filtros?.comisaria?.label) out += `- Comisaria: ${filtros.comisaria.label}.\n`;
    if (filtros?.regional?.label) out += `- Regional: ${filtros.regional.label}.\n`;

    out += '\n2. Cantidad total\n';
    out += `- Total de hechos ${objetivo.label.toLowerCase()}: ${total}.\n`;

    out += '\n3. Cantidad por mes\n';
    if (filasMes.length === 0) {
        out += '- Sin registros mensuales para el recorte solicitado.\n';
    } else {
        filasMes.forEach((f) => {
            const mesLabel = MESES_ES_LABEL[f.mes] || `Mes ${f.mes}`;
            out += `- ${mesLabel} ${f.anio}: ${f.cantidad}.\n`;
        });
    }

    out += '\n4. Detalle del arma utilizada\n';
    if (filasArma.length === 0) {
        out += '- No hay datos de arma para estos registros.\n';
    } else {
        for (const arma of filasArma) {
            const detalles = ordenarConteosIA(detallePorArma[arma.name] || {}, 3);
            const detalleTxt = detalles.length > 0
                ? detalles.map((d) => `${d.name} (${d.cantidad})`).join(', ')
                : 'sin detalle especifico';
            out += `- ${arma.name}: ${arma.cantidad} hechos. Detalle: ${detalleTxt}.\n`;
        }
    }

    return out.trim();
};

const construirReporteExactoConsultaIA = ({ rows = [], filtros = {}, truncado = false, incluirDetalle = false }) => {
    const registros = Array.isArray(rows) ? rows : [];
    const total = registros.length;
    const hayCampoResolucion = registros.some((r) => (
        Object.prototype.hasOwnProperty.call(r || {}, 'hecho_resuelto')
        || Object.prototype.hasOwnProperty.call(r || {}, 'resuelto')
    ));

    let esclarecidosSi = 0;
    let esclarecidosParcial = 0;

    const conteoDelito = {};
    const conteoModalidad = {};
    const conteoFranja = {};
    const conteoDia = {};
    const conteoAmbito = {};
    const conteoMovilidad = {};
    const conteoArmas = {};
    const conteoElementos = {};
    const conteoComisaria = {};
    const conteoRegional = {};

    for (const r of registros) {
        const resuelto = normalizarTextoPlano(r.hecho_resuelto || r.resuelto || '');
        if (resuelto === 'SI') esclarecidosSi += 1;
        else if (resuelto === 'PARCIALMENTE') esclarecidosParcial += 1;

        const delito = formatearDelitoEtiqueta(r.delito_cometido || r.delito || 'SIN CLASIFICAR');
        conteoDelito[delito] = (conteoDelito[delito] || 0) + 1;

        const modus = formatearModusEtiqueta(r.modus_operandi || 'SIN MODALIDAD');
        const modalidadLabel = `${capitalizarPalabras(delito.toLowerCase())} - ${capitalizarPalabras(modus.toLowerCase())}`;
        conteoModalidad[modalidadLabel] = (conteoModalidad[modalidadLabel] || 0) + 1;

        const franja = normalizarFranjaEtiqueta(r.franja_horaria || '', r.hora_delito || r.hora || '');
        if (franja) conteoFranja[franja] = (conteoFranja[franja] || 0) + 1;

        const dia = obtenerDiaSemanaIA(r.fecha_delito_date || r.fecha_delito || r.fecha || '');
        if (dia) conteoDia[dia] = (conteoDia[dia] || 0) + 1;

        const ambitoCat = normalizarAmbitoCategoriaIA(r.lugar_hecho || r.detalle_lugar || r.direccion_hecho || '');
        const ambitoLabel = capitalizarPalabras(String(ambitoCat || 'SIN_ESPECIFICAR').replace(/_/g, ' ').toLowerCase());
        conteoAmbito[ambitoLabel] = (conteoAmbito[ambitoLabel] || 0) + 1;

        const movilidadRaw = r.vehiculos_utilizados || r.descripcion_vehiculos || r.vehiculos || r.vehiculo || r.descripcion_vehiculo || r.vehiculo_descripcion || '';
        const movilidadItems = extraerItemsMultiValorIA(movilidadRaw).filter((x) => !esVehiculoNoInformativoIA(x) && !esValorNoInformativoIA(x));
        for (const item of movilidadItems) {
            const label = capitalizarPalabras(String(item).replace(/_/g, ' ').toLowerCase());
            conteoMovilidad[label] = (conteoMovilidad[label] || 0) + 1;
        }

        const armaRaw = r.arma_utilizada || r.detalle_arma || r.arma || r.armas || r.tipo_arma || r.arma_descripcion || '';
        const armaItems = extraerItemsMultiValorIA(armaRaw).filter((x) => !esValorNoInformativoIA(x));
        for (const item of armaItems) {
            const label = capitalizarPalabras(String(item).replace(/_/g, ' ').toLowerCase());
            conteoArmas[label] = (conteoArmas[label] || 0) + 1;
        }

        const elementoItems = extraerItemsMultiValorIA(r.elemento_sustraido || '', /[;,\/|]+/)
            .map((x) => normalizarElementoSustraidoIA(x))
            .filter(Boolean);
        for (const item of elementoItems) {
            const label = capitalizarPalabras(String(item).replace(/_/g, ' ').toLowerCase());
            conteoElementos[label] = (conteoElementos[label] || 0) + 1;
        }

        const comisaria = String(r.comisaria_nombre || r.comisaria || 'Sin comisaria').trim();
        const regional = String(r.comisaria_region || r.region || 'Sin regional').trim();
        conteoComisaria[comisaria] = (conteoComisaria[comisaria] || 0) + 1;
        conteoRegional[regional] = (conteoRegional[regional] || 0) + 1;
    }

    const sinEsclarecer = hayCampoResolucion ? Math.max(0, total - esclarecidosSi) : null;

    const filasDelito = ordenarConteosIA(conteoDelito, 50);
    const filasModalidad = ordenarConteosIA(conteoModalidad, 80);
    const filasFranja = ordenarConteosIA(conteoFranja, 20);
    const filasDia = ordenarConteosIA(conteoDia, 20);
    const filasAmbito = ordenarConteosIA(conteoAmbito, 40);
    const filasMovilidad = ordenarConteosIA(conteoMovilidad, 40);
    const filasArmas = ordenarConteosIA(conteoArmas, 30);
    const filasElementos = ordenarConteosIA(conteoElementos, 40);
    const filasComisaria = ordenarConteosIA(conteoComisaria, 20);
    const filasRegional = ordenarConteosIA(conteoRegional, 20);

    const partesRecorte = [];
    if (filtros?.periodo?.label) partesRecorte.push(`periodo ${filtros.periodo.label}`);
    if (filtros?.comisaria?.label) partesRecorte.push(`comisaria ${filtros.comisaria.label}`);
    if (filtros?.regional?.label) partesRecorte.push(`regional ${filtros.regional.label}`);

    let out = 'INFORME CORTO (DATOS EXACTOS)\n';

    out += '1. Resumen del recorte\n';
    if (partesRecorte.length > 0) {
        out += `- Recorte analizado: ${partesRecorte.join(', ')}.\n`;
    }
    out += `- Total de hechos: ${total}.\n`;
    if (hayCampoResolucion) {
        out += `- Estado de resolucion: ${esclarecidosSi} esclarecidos (SI), ${esclarecidosParcial} parcialmente esclarecidos y ${sinEsclarecer} sin esclarecer (metrica principal).\n`;
    } else {
        out += '- Estado de resolucion: no disponible en esta tabla.\n';
    }
    if (truncado) {
        out += '- Nota tecnica: se analizaron los primeros 12000 registros del recorte.\n';
    }

    out += '\n2. Distribucion principal\n';
    out += `- Delitos mas frecuentes: ${formatearRankingResumenIA(filasDelito, 5, total)}.\n`;
    out += `- Modalidades mas frecuentes: ${formatearRankingResumenIA(filasModalidad, 5, total)}.\n`;

    out += '\n3. Variables predominantes\n';
    out += `- Franja horaria predominante: ${formatearPredominanteResumenIA(filasFranja, total)}.\n`;
    out += `- Dia predominante: ${formatearPredominanteResumenIA(filasDia, total)}.\n`;
    out += `- Ambito de ocurrencia predominante: ${formatearPredominanteResumenIA(filasAmbito, total)}.\n`;
    out += `- Elemento sustraido predominante: ${formatearPredominanteResumenIA(filasElementos)}.\n`;
    out += `- Arma predominante: ${formatearPredominanteResumenIA(filasArmas)}.\n`;
    out += `- Medio de movilidad predominante: ${formatearPredominanteResumenIA(filasMovilidad)}.\n`;

    if (!filtros?.comisaria?.label || !filtros?.regional?.label) {
        out += '\n4. Concentracion territorial\n';
        if (!filtros?.comisaria?.label) {
            out += `- Comisaria con mayor concentracion: ${formatearPredominanteResumenIA(filasComisaria, total)}.\n`;
        }
        if (!filtros?.regional?.label) {
            out += `- Regional con mayor concentracion: ${formatearPredominanteResumenIA(filasRegional, total)}.\n`;
        }
    }

    if (incluirDetalle) {
        const limiteDetalle = 20;
        out += '\n5. Detalle breve de hechos recientes\n';
        out += `${construirDetalleHechosTextoIA(registros, limiteDetalle)}\n`;
        if (registros.length > limiteDetalle) {
            out += `- Se muestran ${limiteDetalle} de ${registros.length} hechos del recorte.\n`;
        }
    }

    return out.trim();
};

async function responderConsultaExactaMapa(mensaje) {
    try {
        const pregunta = String(mensaje || '').trim();
        if (!consultaExactaCandidata(pregunta)) return null;

        // Evita responder con resumen generico cuando la consulta es especifica/avanzada.
        if (/\bmencionad\w*|causant\w*|resuelt\w*|esclarecid\w*|arma(?:s)?|veh[ií]cul\w*|elemento(?:s)?|top|ranking|promedio|comparar|evoluci[oó]n|tendencia\b/i.test(pregunta)) {
            return null;
        }

        const periodo = extraerPeriodoConsultaExacta(pregunta);
        const comisaria = extraerComisariaConsultaExacta(pregunta);
        const regional = extraerRegionalConsultaExacta(pregunta);
        const objetivoDelitoModus = extraerObjetivoDelitoModusConsultaExacta(pregunta);

        if (!periodo && !comisaria && !regional) return null;

        const whereParts = ['h.activo_en_dbf = 1'];
        const params = [];

        if (Array.isArray(periodo?.monthNums) && periodo.monthNums.length > 1 && Number.isFinite(periodo?.anio)) {
            whereParts.push('YEAR(h.fecha_delito_date) = ?');
            params.push(periodo.anio);
            whereParts.push(`MONTH(h.fecha_delito_date) IN (${periodo.monthNums.map(() => '?').join(', ')})`);
            params.push(...periodo.monthNums);
        } else if (periodo?.desde && periodo?.hasta) {
            whereParts.push('h.fecha_delito_date BETWEEN ? AND ?');
            params.push(periodo.desde, periodo.hasta);
        }

        if (comisaria?.tipo === 'numero' && Number.isFinite(comisaria.numero)) {
            const regex = `(^|[^0-9])${comisaria.numero}A?([^0-9]|$)`;
            whereParts.push('(c.nombre REGEXP ? OR h.jurisdiccion REGEXP ?)');
            params.push(regex, regex);
        } else if (comisaria?.tipo === 'nombre' && comisaria.nombre) {
            whereParts.push('c.nombre LIKE ?');
            params.push(`%${comisaria.nombre}%`);
        }

        if (regional?.valor) {
            whereParts.push('c.region LIKE ?');
            params.push(`%${regional.valor}%`);
        }

        if (objetivoDelitoModus?.delitoToken) {
            whereParts.push("UPPER(REPLACE(COALESCE(h.delito_cometido, ''), '_', ' ')) LIKE ?");
            params.push(`%${objetivoDelitoModus.delitoToken}%`);
        }
        if (objetivoDelitoModus?.modusToken) {
            whereParts.push("UPPER(REPLACE(COALESCE(h.modus_operandi, ''), '_', ' ')) LIKE ?");
            params.push(`%${objetivoDelitoModus.modusToken}%`);
        }

        const whereSql = whereParts.join(' AND ');
        const MAX_ROWS = 12000;

        const [rows] = await db.execute(
            `SELECT
                h.id,
                h.id_comisaria,
                h.jurisdiccion,
                h.fecha_delito_date,
                h.fecha_delito,
                h.dia_delito,
                h.hora_delito,
                h.franja_horaria,
                h.delito_cometido,
                h.modus_operandi,
                h.direccion_hecho,
                h.lugar_hecho,
                h.detalle_lugar,
                h.vehiculos_utilizados,
                h.descripcion_vehiculos,
                h.arma_utilizada,
                h.detalle_arma,
                h.elemento_sustraido,
                c.nombre AS comisaria_nombre,
                c.region AS comisaria_region
             FROM hechos_qgis h
             LEFT JOIN comisarias c ON h.id_comisaria = c.id
             WHERE ${whereSql}
             ORDER BY h.fecha_delito_date DESC, h.id DESC
             LIMIT ${MAX_ROWS}`,
            params
        );

        const filas = Array.isArray(rows) ? rows : [];
        if (filas.length === 0) {
            let vacio = 'INFORME CORTO (DATOS EXACTOS)\n';
            vacio += '1. Resultado\n';
            vacio += '- No se encontraron registros para el recorte solicitado.\n';
            vacio += '\n2. Recorte evaluado\n';
            if (periodo?.label) vacio += `- Periodo: ${periodo.label}.\n`;
            if (comisaria?.label) vacio += `- Comisaria: ${comisaria.label}.\n`;
            if (regional?.label) vacio += `- Regional: ${regional.label}.\n`;
            if (objetivoDelitoModus?.label) vacio += `- Objetivo: ${objetivoDelitoModus.label}.\n`;
            return vacio.trim();
        }

        if (esConsultaMensualConDetalleArmaIA(pregunta, objetivoDelitoModus, periodo)) {
            const informeMensualArma = construirInformeMensualObjetivoArmasIA({
                rows: filas,
                filtros: { periodo, comisaria, regional },
                objetivo: objetivoDelitoModus
            });
            if (informeMensualArma) return informeMensualArma;
        }

        return construirReporteExactoConsultaIA({
            rows: filas,
            filtros: { periodo, comisaria, regional },
            truncado: filas.length >= MAX_ROWS,
            incluirDetalle: solicitudDetalleHechosIA(pregunta)
        });
    } catch (error) {
        console.warn('⚠️ responderConsultaExactaMapa: no se pudo generar reporte exacto:', error.message);
        return null;
    }
}

const construirWhereDesdeFiltros = (filters = []) => {
    const clauses = [];
    const params = [];

    if (!Array.isArray(filters)) return { clauses, params };

    for (const f of filters) {
        if (!f || typeof f !== 'object') continue;

        const column = String(f.column || '').trim();
        const op = normalizarOp(f.op);
        const value = f.value;

        if (!ALLOWED_FILTER_COLUMNS.has(column)) continue;
        if (!ALLOWED_OPS.has(op)) continue;

        if (column === 'comisaria_num') {
            const n = parseInt(String(Array.isArray(value) ? value[0] : value || '').match(/\d+/)?.[0], 10);
            if (!Number.isFinite(n) || n <= 0) continue;
            const regex = `(^|[^0-9])${n}A?([^0-9]|$)`;
            clauses.push(`(c.nombre REGEXP ? OR h.jurisdiccion REGEXP ?)`);
            params.push(regex, regex);
            continue;
        }

        if (column === 'h.mencionado' && String(value || '').trim().toUpperCase() === TOKEN_MENCIONADO_INFORMATIVO_IA) {
            clauses.push(`TRIM(COALESCE(h.mencionado, '')) <> ''`);
            clauses.push(`UPPER(COALESCE(h.mencionado, '')) NOT LIKE '%DESC%'`);
            clauses.push(`UPPER(COALESCE(h.mencionado, '')) NOT LIKE '%DESCONOC%'`);
            clauses.push(`UPPER(COALESCE(h.mencionado, '')) NOT LIKE '%NO CONSTA%'`);
            clauses.push(`UPPER(COALESCE(h.mencionado, '')) NOT LIKE '%#NO_CONSTA%'`);
            continue;
        }

        switch (op) {
            case 'eq':
                clauses.push(`${column} = ?`);
                params.push(value);
                break;
            case 'neq':
                clauses.push(`${column} <> ?`);
                params.push(value);
                break;
            case 'gt':
                clauses.push(`${column} > ?`);
                params.push(value);
                break;
            case 'gte':
                clauses.push(`${column} >= ?`);
                params.push(value);
                break;
            case 'lt':
                clauses.push(`${column} < ?`);
                params.push(value);
                break;
            case 'lte':
                clauses.push(`${column} <= ?`);
                params.push(value);
                break;
            case 'like': {
                const txt = String(value || '').trim();
                if (!txt) break;
                clauses.push(`${column} LIKE ?`);
                params.push(txt.includes('%') ? txt : `%${txt}%`);
                break;
            }
            case 'in': {
                const arr = Array.isArray(value) ? value.filter((v) => String(v).trim() !== '') : [];
                if (arr.length === 0) break;
                clauses.push(`${column} IN (${arr.map(() => '?').join(', ')})`);
                params.push(...arr);
                break;
            }
            case 'between': {
                const arr = Array.isArray(value) ? value : [];
                if (arr.length < 2) break;
                clauses.push(`${column} BETWEEN ? AND ?`);
                params.push(arr[0], arr[1]);
                break;
            }
            case 'is_null':
                clauses.push(`${column} IS NULL`);
                break;
            case 'is_not_null':
                clauses.push(`${column} IS NOT NULL`);
                break;
            default:
                break;
        }
    }

    return { clauses, params };
};

const construirConsultaDesdePlanSeguro = (plan = {}) => {
    const tipo = normalizarTipoQuery(plan.query_type);
    const { clauses, params } = construirWhereDesdeFiltros(plan.filters || []);
    const whereParts = ['h.activo_en_dbf = 1', ...clauses];
    const whereSql = whereParts.join(' AND ');

    if (tipo === 'conteo') {
        const sql = `SELECT COUNT(*) AS total
                     FROM hechos_qgis h
                     LEFT JOIN comisarias c ON h.id_comisaria = c.id
                     WHERE ${whereSql}`;
        return { tipo, sql, params };
    }

    if (tipo === 'agrupado') {
        const groupCols = sanitizarGroupBy(plan.group_by || []);
        const colsFinal = groupCols.length > 0 ? groupCols : ['h.delito_cometido'];
        const selectCols = colsFinal.map((c) => `${c} AS ${c.replace(/[.]/g, '_')}`).join(', ');
        const orderSql = sanitizarOrderBy(plan.order_by || [], true) || 'total DESC';
        const limit = CLAMP_LIMIT(plan.limit, 1, 500, 100);

        const sql = `SELECT ${selectCols}, COUNT(*) AS total
                     FROM hechos_qgis h
                     LEFT JOIN comisarias c ON h.id_comisaria = c.id
                     WHERE ${whereSql}
                     GROUP BY ${colsFinal.join(', ')}
                     ORDER BY ${orderSql}
                     LIMIT ${limit}`;
        return { tipo, sql, params };
    }

    const orderSql = sanitizarOrderBy(plan.order_by || [], false) || 'h.fecha_delito_date DESC, h.id DESC';
    const limit = CLAMP_LIMIT(plan.limit, 1, 300, 120);
    const sql = `SELECT h.*, c.nombre AS comisaria_nombre, c.region AS comisaria_region
                 FROM hechos_qgis h
                 LEFT JOIN comisarias c ON h.id_comisaria = c.id
                 WHERE ${whereSql}
                 ORDER BY ${orderSql}
                 LIMIT ${limit}`;

    return { tipo: 'detalle', sql, params };
};

const construirBloqueContextoSQL = ({ mensaje, plan, tipo, sql, params, rows }) => {
    const filas = Array.isArray(rows) ? rows : [];
    const preview = compactarFilasParaContexto(filas, 120, 30000);
    const columnas = filas.length > 0 ? Object.keys(filas[0]) : [];
    const querySafe = String(sql || '').replace(/\s+/g, ' ').trim();

    let bloque = `\n=== CONSULTA SQL DINAMICA (GENERADA POR IA Y EJECUTADA DE FORMA SEGURA) ===\n`;
    bloque += `Pregunta del usuario: ${String(mensaje || '').trim()}\n`;
    bloque += `Tipo de consulta: ${tipo}\n`;
    if (plan?.reason) bloque += `Interpretacion: ${String(plan.reason).trim()}\n`;
    bloque += `SQL ejecutada: ${querySafe}\n`;
    bloque += `Parametros: ${JSON.stringify(params || [])}\n`;
    bloque += `Filas obtenidas: ${filas.length}\n`;
    bloque += `Columnas: ${columnas.join(', ') || 'sin columnas'}\n`;

    if (preview.length > 0) {
        bloque += `\nMuestra de resultados (hasta ${preview.length} filas):\n`;
        bloque += `${JSON.stringify(preview, null, 2)}\n`;
        if (preview.length < filas.length) {
            bloque += `\nNota: se truncaron resultados para contexto (${preview.length}/${filas.length}).\n`;
        }
    } else {
        bloque += `\nNo se encontraron resultados para ese filtro.\n`;
    }

    bloque += `INSTRUCCION: Responde SOLO con estos datos exactos de la consulta SQL dinamica. NO proyectes, NO estimes, NO uses promedios provinciales ni valores aproximados. Si no hay resultados, indicalo claramente y propone ajustar filtros.\n`;
    bloque += `FORMATO OBLIGATORIO: Entrega un informe corto, ordenado y enlistado con secciones numeradas (1, 2, 3...) y lineas claras por cada dato clave.\n`;
    bloque += `=== FIN CONSULTA SQL DINAMICA ===\n`;

    return bloque;
};

async function planearConsultaSQLConIA(mensaje, modeloPlanner) {
    const pregunta = String(mensaje || '').trim();
    if (!pregunta) return null;
    if (!INTENTO_SQL_DINAMICO_RE.test(pregunta)) return null;

    const hoy = new Date().toISOString().split('T')[0];
    const catalogoDelitos = CATALOGO_DELITOS_TEXTO_IA || 'HURTO, ROBO, ROBO_AGRAVADO, TENTATIVA_DE_ROBO, TENTATIVA_DE_HURTO';
    const catalogoModalidades = CATALOGO_MODALIDADES_TEXTO_IA || 'ARREBATO, PIRANA (4 O MAS DELINCUENTES), ASALTANTE';
    const plannerPrompt = `Sos un planificador de consultas para MySQL. Converti la pregunta del usuario a un plan JSON.

Hoy es ${hoy}.

Responde SOLO un JSON valido con este esquema:
{
  "should_query": true,
  "query_type": "detalle|conteo|agrupado",
    "filters": [
                { "column": "h.fecha_delito_date|h.fecha_delito|h.fecha_registro|h.dia_delito|h.delito_cometido|h.modus_operandi|h.franja_horaria|h.mencionado|h.descripcion_causante|h.hecho_resuelto|h.resuelto_por|h.id_comisaria|h.lugar_hecho|h.detalle_lugar|h.direccion_hecho|h.elemento_sustraido|h.descripcion_elemento|h.arma_utilizada|h.detalle_arma|h.vehiculos_utilizados|h.descripcion_vehiculos|h.jurisdiccion|c.nombre|c.region|comisaria_num", "op": "eq|neq|gt|gte|lt|lte|like|in|between|is_null|is_not_null", "value": "..." }
    ],
        "group_by": ["h.delito_cometido|h.modus_operandi|h.franja_horaria|h.mencionado|h.descripcion_causante|h.hecho_resuelto|h.resuelto_por|h.lugar_hecho|h.detalle_lugar|h.direccion_hecho|h.elemento_sustraido|h.descripcion_elemento|h.arma_utilizada|h.detalle_arma|h.vehiculos_utilizados|h.descripcion_vehiculos|h.jurisdiccion|h.dia_delito|h.id_comisaria|c.nombre|c.region|h.fecha_delito_date|h.fecha_registro"],
    "order_by": [
                { "column": "h.fecha_delito_date|h.fecha_registro|h.delito_cometido|h.modus_operandi|h.franja_horaria|h.mencionado|h.descripcion_causante|h.hecho_resuelto|h.resuelto_por|h.lugar_hecho|h.detalle_lugar|h.direccion_hecho|h.elemento_sustraido|h.descripcion_elemento|h.arma_utilizada|h.detalle_arma|h.vehiculos_utilizados|h.descripcion_vehiculos|h.jurisdiccion|h.dia_delito|h.id_comisaria|c.nombre|c.region|total", "direction": "ASC|DESC" }
    ],
  "limit": 120,
  "reason": "breve explicacion"
}

Catalogo oficial del sistema (tomado de validaciones.js):
- Delitos: ${catalogoDelitos}
- Modalidades: ${catalogoModalidades}

Reglas:
- Si la pregunta NO requiere datos de base, devolver {"should_query":false,"query_type":"detalle","filters":[],"group_by":[],"order_by":[],"limit":120,"reason":"..."}.
- Si la pregunta menciona hechos, delitos, modalidades/modus, comisaria, regional, periodo, mencionados, armas, causantes o resolucion, should_query debe ser true.
- Para "abril 2026" usar filtro between sobre h.fecha_delito_date con ["2026-04-01","2026-04-30"].
- Para "comisaria 1" preferir column=comisaria_num, op=eq, value=1.
- Para "mencionados" usar criterio de valor informativo en h.mencionado: no vacio y que NO contenga DESC, DESCONOC, NO CONSTA ni #NO_CONSTA.
- Para "robo piraña" usar ambos filtros: h.delito_cometido LIKE "%ROBO%" y h.modus_operandi LIKE "%PIRANA (4 O MAS DELINCUENTES)%".
- Para "capital" como regional usar c.region LIKE "%CAPITAL%".
- Para filtros textuales (delito/modus/comisaria/regional/mencionado) preferir op="like" en lugar de op="eq".
- Si piden "todos los hechos" o "detallar", usar query_type=detalle.
- Si piden "cuantos" o "total", usar query_type=conteo.
- Si piden "por delito/comisaria/modalidad/franja", usar query_type=agrupado.
- Nunca incluyas texto fuera del JSON.`;

    try {
        const response = await fetch(`${OLLAMA_URL}/api/chat`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                model: modeloPlanner || MODELO_DEFAULT || 'qwen2.5:3b',
                messages: [
                    { role: 'system', content: plannerPrompt },
                    { role: 'user', content: pregunta }
                ],
                stream: false,
                format: 'json',
                options: {
                    temperature: 0.1,
                    num_predict: 3000,
                    num_ctx: 4096
                }
            }),
            signal: AbortSignal.timeout(45000)
        });

        if (!response.ok) {
            const err = await response.text();
            console.warn('⚠️ planearConsultaSQLConIA: Ollama no respondió OK:', err);
            return null;
        }

        const data = await response.json();
        const contenido = data?.message?.content || '{}';
        const plan = extraerJSONSeguro(contenido);
        if (!plan || typeof plan !== 'object') return null;

        if (typeof plan.should_query !== 'boolean') {
            plan.should_query = true;
        }

        plan.query_type = normalizarTipoQuery(plan.query_type);
        plan.filters = normalizarFiltrosPlanConCatalogoIA(plan.filters, pregunta);
        plan.group_by = Array.isArray(plan.group_by) ? plan.group_by : [];
        plan.order_by = Array.isArray(plan.order_by) ? plan.order_by : [];
        plan.limit = CLAMP_LIMIT(plan.limit, 1, 500, 120);

        return plan;
    } catch (error) {
        console.warn('⚠️ planearConsultaSQLConIA: error al planear:', error.message);
        return null;
    }
}

async function consultarDinamicamenteConIA(mensaje, modeloPlanner) {
    try {
        const pregunta = String(mensaje || '').trim();
        if (!pregunta) return null;

        const plan = await planearConsultaSQLConIA(pregunta, modeloPlanner);
        if (!plan || !plan.should_query) return null;

        const { tipo, sql, params } = construirConsultaDesdePlanSeguro(plan);
        if (!sql) return null;

        const [rows] = await db.execute(sql, params);
        return construirBloqueContextoSQL({
            mensaje: pregunta,
            plan,
            tipo,
            sql,
            params,
            rows
        });
    } catch (error) {
        console.error('❌ Error en consultarDinamicamenteConIA:', error.message);
        return null;
    }
}

async function consultarEstadisticasDB(mensaje) {
    // ── 1. ¿Tiene intención estadística? ────────────────────────────────────
    const intentoEstadistico = /cu[aá]ntos?|cuantas?|total|cantidad|registr[ao]|hechos?|casos?|delitos?|robos?|hurtos?|estafas?|ranking|m[aá]s\s*frecuente|top\s*\d|comparar|evoluc|tendencia|porcentaje|tasa|resoluci[oó]n/i;
    if (!intentoEstadistico.test(mensaje)) return null;

    // ── 2. Extraer período ───────────────────────────────────────────────────
    let anio = null;
    let mesNum = null;

    const matchAnio = mensaje.match(/\b(20\d{2})\b/);
    if (matchAnio) anio = parseInt(matchAnio[1]);

    for (const [nombre, num] of Object.entries(MESES_ES)) {
        if (new RegExp(`\\b${nombre}\\b`, 'i').test(mensaje)) {
            mesNum = num;
            break;
        }
    }

    // "este mes" / "el mes actual" → mes en curso
    if (/este\s*mes|mes\s*actual/i.test(mensaje)) {
        const ahora = new Date();
        anio = anio || ahora.getFullYear();
        mesNum = ahora.getMonth() + 1;
    }
    // "este año" / "el año actual"
    if (/este\s*a[ñn]o|a[ñn]o\s*actual/i.test(mensaje) && !anio) {
        anio = new Date().getFullYear();
    }

    // ── 3. Extraer comisaría ─────────────────────────────────────────────────
    // Por número: "comisaria 1", "cria 1", "comisaría1", "la 1"
    let comisariaNombre = null;
    let comisariaCondicion = null;
    let comisariaParams = [];

    // comisari\w+ cubre: comisaria, comisaría, comisarias, comisarías (con o sin tilde)
    const matchNumero = mensaje.match(/(?:comisari\w+|cria\.?|comis\.?)\s*(?:n[°º]?\s*)?(\d+)\b/i)
        || mensaje.match(/(?:la|n[°º]?)\s*(\d+)\s*(?:comisari\w+|cria\.?|$)/i);
    if (matchNumero) {
        const num = matchNumero[1];
        comisariaCondicion = `(c.nombre LIKE ? OR c.nombre LIKE ?)`;
        comisariaParams = [`Comisaria ${num}`, `Cria. ${num}`];
        comisariaNombre = `Comisaría ${num}`;
    } else {
        // Por nombre: "Cria. Santa Lucia", "comisaría de Alderetes", "Santa Lucia", etc.
        const matchNombre = mensaje.match(/(?:comisari\w+\s*(?:de\s+)?|cria\.?\s+)([a-záéíóúüñA-ZÁÉÍÓÚÜÑ][a-záéíóúüñA-ZÁÉÍÓÚÜÑ\s\.]{2,30})/i);
        if (matchNombre) {
            const fragNombre = matchNombre[1].trim().replace(/\s+/g, ' ');
            comisariaCondicion = `c.nombre LIKE ?`;
            comisariaParams = [`%${fragNombre}%`];
            comisariaNombre = fragNombre;
        }
    }

    // ── 4. Extraer delito/modus ──────────────────────────────────────────────
    let delitoFiltro = null; // { campo, valor }
    for (const kw of KEYWORDS_DELITO) {
        if (kw.busqueda.test(mensaje)) {
            delitoFiltro = kw;
            break;
        }
    }

    // Filtro de mencionados
    const filtrarMencionados = /\bmencionad\w*\b/i.test(String(mensaje || ''));

    // ── 5. Si no hay ningún filtro útil, no ejecutar ─────────────────────────
    if (!anio && !mesNum && !comisariaCondicion && !delitoFiltro && !filtrarMencionados) return null;

    // ── 6. Construir la consulta ─────────────────────────────────────────────
    try {
        const condiciones = [`h.activo_en_dbf = 1`];
        const params = [];

        // Período
        if (anio && mesNum) {
            condiciones.push(`YEAR(h.fecha_delito_date) = ? AND MONTH(h.fecha_delito_date) = ?`);
            params.push(anio, mesNum);
        } else if (anio) {
            condiciones.push(`YEAR(h.fecha_delito_date) = ?`);
            params.push(anio);
        } else if (mesNum) {
            condiciones.push(`MONTH(h.fecha_delito_date) = ?`);
            params.push(mesNum);
        }

        // Comisaría
        if (comisariaCondicion) {
            condiciones.push(comisariaCondicion);
            params.push(...comisariaParams);
        }

        // Delito / modus
        if (delitoFiltro) {
            if (delitoFiltro.condicionRaw) {
                // Condición SQL compuesta (sin parámetros extra)
                condiciones.push(delitoFiltro.condicionRaw);
            } else {
                condiciones.push(`h.${delitoFiltro.campo} LIKE ?`);
                params.push(`%${delitoFiltro.valor}%`);
            }
        }

        if (filtrarMencionados) {
            condiciones.push(`TRIM(COALESCE(h.mencionado, '')) <> ''`);
            condiciones.push(`UPPER(COALESCE(h.mencionado, '')) NOT LIKE '%DESC%'`);
            condiciones.push(`UPPER(COALESCE(h.mencionado, '')) NOT LIKE '%DESCONOC%'`);
            condiciones.push(`UPPER(COALESCE(h.mencionado, '')) NOT LIKE '%NO CONSTA%'`);
            condiciones.push(`UPPER(COALESCE(h.mencionado, '')) NOT LIKE '%#NO_CONSTA%'`);
        }

        const where = condiciones.join(' AND ');

        // Consulta principal: total
        const [[{ total }]] = await db.execute(
            `SELECT COUNT(*) as total FROM hechos_qgis h
             LEFT JOIN comisarias c ON h.id_comisaria = c.id
             WHERE ${where}`,
            params
        );

        // Si hay total > 0 y no hay filtro de delito → desglosar por delito/modus
        let desglose = [];
        if (total > 0 && !delitoFiltro) {
            [desglose] = await db.execute(
                `SELECT h.delito_cometido, h.modus_operandi, COUNT(*) as cantidad
                 FROM hechos_qgis h
                 LEFT JOIN comisarias c ON h.id_comisaria = c.id
                 WHERE ${where} AND h.delito_cometido IS NOT NULL
                 GROUP BY h.delito_cometido, h.modus_operandi
                 ORDER BY cantidad DESC LIMIT 15`,
                params
            );
        }

        // Si no se especificó comisaría pero sí delito+período → desglosar por comisaría
        let porComisaria = [];
        if (!comisariaCondicion && total > 0) {
            [porComisaria] = await db.execute(
                `SELECT c.nombre, COUNT(*) as cantidad
                 FROM hechos_qgis h
                 LEFT JOIN comisarias c ON h.id_comisaria = c.id
                 WHERE ${where}
                 GROUP BY c.nombre ORDER BY cantidad DESC LIMIT 10`,
                params
            );
        }

        // ── 7. Armar el texto de resultado ──────────────────────────────────
        const periodoTexto = anio && mesNum
            ? `${Object.keys(MESES_ES).find(k => MESES_ES[k] === mesNum)} ${anio}`
            : anio ? `todo ${anio}` : mesNum ? Object.keys(MESES_ES).find(k => MESES_ES[k] === mesNum) : 'el período consultado';

        let resultado = `\n=== DATOS REALES DE LA BASE DE DATOS — CONSULTA ESPECÍFICA ===\n`;
        resultado += `Período: ${periodoTexto}\n`;
        if (comisariaNombre) resultado += `Comisaria: ${comisariaNombre}\n`;
        if (delitoFiltro) resultado += `Filtro aplicado: ${delitoFiltro.label || delitoFiltro.valor}\n`;
        if (filtrarMencionados) resultado += `Filtro aplicado: solo hechos con mencionados (mencionado = SI)\n`;
        resultado += `\n⚠️ DATO EXACTO ⚠️ Total de hechos que cumplen el filtro: **${total}**\n`;
        resultado += `INSTRUCCION OBLIGATORIA: La respuesta a la consulta del usuario es exactamente ${total}. Respondé con ese número. No uses el contexto mensual general para esta respuesta. No pidas más información.\n`;

        if (desglose.length > 0) {
            resultado += `\nDesglose por tipo:\n`;
            desglose.forEach(r => {
                resultado += `  - ${r.delito_cometido}${r.modus_operandi ? ' / ' + r.modus_operandi : ''}: ${r.cantidad}\n`;
            });
        }

        if (porComisaria.length > 0) {
            resultado += `\nPor comisaría:\n`;
            porComisaria.forEach(r => {
                resultado += `  - ${r.nombre || 'Sin asignar'}: ${r.cantidad}\n`;
            });
        }

        resultado += `=== FIN CONSULTA ===\n`;
        resultado += `RECORDATORIO FINAL: El número EXACTO y DEFINITIVO para responder es ${total}. No estimes, no especules, no pidas más datos.`;

        return resultado;

    } catch (err) {
        console.error('❌ Error en consultarEstadisticasDB:', err.message);
        return null;
    }
}

// ─── POST /api/ia-local/chat ──────────────────────────────────────────────────
// Chat general con el modelo local (streaming SSE)
router.post('/chat', authMiddleware, async (req, res) => {
    const { mensajes, modelo, contexto } = req.body;

    if (!mensajes || !Array.isArray(mensajes)) {
        return res.status(400).json({ error: 'Se requiere el campo "mensajes" como array' });
    }

    const modeloAUsar = modelo || MODELO_DEFAULT;

    // ── Intentar resolver la consulta con datos reales de la DB ─────────────
    // Se usa una pregunta operativa que puede heredar filtros del mensaje previo
    // para soportar seguimientos como "detallalos" sin perder el recorte.
    const ultimoMensajeUsuario = [...mensajes].reverse().find(m => m.role === 'user')?.content || '';
    const preguntaOperativa = construirPreguntaOperativaIA(mensajes) || ultimoMensajeUsuario;

    // Primero intentar planner SQL general (más flexible para consultas abiertas).
    const datosConsultaSQL = await consultarDinamicamenteConIA(preguntaOperativa, modeloAUsar);

    // Modo exacto como fallback: solo si el planner no logró armar consulta SQL.
    const respuestaExacta = datosConsultaSQL ? null : await responderConsultaExactaMapa(preguntaOperativa);
    if (respuestaExacta) {
        res.setHeader('Content-Type', 'text/event-stream');
        res.setHeader('Cache-Control', 'no-cache');
        res.setHeader('Connection', 'keep-alive');
        res.flushHeaders();

        res.write(`data: ${JSON.stringify({ token: respuestaExacta, finalizado: false })}\n\n`);
        res.write(`data: ${JSON.stringify({ token: '', finalizado: true })}\n\n`);
        return res.end();
    }

    const datosConsulta = datosConsultaSQL ? null : await consultarEstadisticasDB(preguntaOperativa);

    // Si viene contexto real del sistema, enriquecerlo con el prompt base
    let contextoCombinado = SYSTEM_PROMPT;
    if (datosConsultaSQL) {
        // Cuando hay consulta SQL puntual, no mezclar con resumen global para evitar contaminación.
        contextoCombinado += `\n\n${datosConsultaSQL}`;
    } else if (datosConsulta) {
        if (contexto) contextoCombinado += `\n\n${contexto}`;
        contextoCombinado += `\n\n${datosConsulta}`;
    } else if (contexto) {
        contextoCombinado += `\n\n${contexto}`;
    }

    // Armar el array de messages para Ollama (formato OpenAI-compatible)
    const messages = [
        { role: 'system', content: contextoCombinado },
        ...mensajes
    ];

    try {
        // Configurar headers para SSE (streaming)
        res.setHeader('Content-Type', 'text/event-stream');
        res.setHeader('Cache-Control', 'no-cache');
        res.setHeader('Connection', 'keep-alive');
        res.flushHeaders();

        const ollamaResponse = await fetch(`${OLLAMA_URL}/api/chat`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                model: modeloAUsar,
                messages,
                stream: true,
                options: {
                    temperature: 0.75,
                    num_predict: 3000,
                    num_ctx: 6144,
                    top_k: 40,
                    top_p: 0.92,
                    repeat_penalty: 1.05
                }
            }),
            signal: AbortSignal.timeout(300000) // 5 minutos
        });

        if (!ollamaResponse.ok) {
            const err = await ollamaResponse.text();
            console.error(`❌ Ollama error (${ollamaResponse.status}):`, err);
            res.write(`data: ${JSON.stringify({ error: `Error de Ollama (${ollamaResponse.status}): ${err}` })}\n\n`);
            return res.end();
        }

        console.log('✅ Ollama respondió OK. Iniciando streaming...');

        const reader = ollamaResponse.body.getReader();
        const decoder = new TextDecoder();
        let totalLineas = 0;
        let respuestaFinal = '';
        let primeraLinea = true;
        let lineasDelta = 0;
        let buffer = '';

        const extraerDelta = (json) => {
            // Priorizar tokens/deltas (streaming) y evitar exponer campos internos
            // como `message.thinking` (razonamiento interno). Esto previene que
            // se muestre por separado el "thinking" y luego la respuesta final.
            const candidatos = [
                json?.token,
                json?.delta?.content,
                json?.choices?.[0]?.delta?.content,
                json?.choices?.[0]?.message?.content,
                json?.message?.content,
                json?.response
            ];

            for (const valor of candidatos) {
                if (typeof valor === 'string' && valor.length > 0) {
                    return valor;
                }
            }

            return '';
        };

        const procesarLinea = (lineaCruda) => {
            const linea = lineaCruda.trim();
            if (!linea) return;

            totalLineas++;

            let payload = linea;
            if (payload.startsWith('data:')) {
                payload = payload.slice(5).trim();
            }
            if (!payload || payload === '[DONE]') return;

            try {
                const json = JSON.parse(payload);

                if (primeraLinea) {
                    console.log('🔍 Campos en mensaje:', Object.keys(json.message || {}));
                    primeraLinea = false;
                }

                const delta = extraerDelta(json);
                if (delta) {
                    respuestaFinal += delta;
                    lineasDelta++;
                    res.write(`data: ${JSON.stringify({ token: delta, finalizado: false })}\n\n`);
                }
            } catch (e) {
                console.error(`❌ Error parseando línea ${totalLineas}:`, e.message);
            }
        };

        while (true) {
            const { done, value } = await reader.read();
            if (done) break;

            buffer += decoder.decode(value, { stream: true });
            const partes = buffer.split('\n');
            buffer = partes.pop() || '';

            for (const parte of partes) {
                procesarLinea(parte);
            }
        }

        if (buffer.trim()) {
            procesarLinea(buffer);
        }

        console.log(`📌 Stream finalizado. Total líneas: ${totalLineas}, Deltas acumulados: ${lineasDelta}`);

        if (!lineasDelta && respuestaFinal) {
            console.log(`📤 Enviando respuesta final de respaldo (${respuestaFinal.length} caracteres)`);
            res.write(`data: ${JSON.stringify({ token: respuestaFinal, finalizado: true })}\n\n`);
        } else {
            if (!respuestaFinal) {
                console.log('⚠️ No hay respuesta final - stream sin contenido');
            }
            res.write(`data: ${JSON.stringify({ token: '', finalizado: true })}\n\n`);
        }

        console.log(`🏁 Stream cerrado. Respuesta acumulada: ${respuestaFinal.substring(0, 100)}...`);
        res.end();

    } catch (error) {
        console.error('❌ Error en IA local:', error.message);
        if (!res.headersSent) {
            res.status(500).json({ error: 'Error al conectar con Ollama', detalle: error.message });
        } else {
            res.write(`data: ${JSON.stringify({ error: error.message })}\n\n`);
            res.end();
        }
    }
});

// ─── POST /api/ia-local/analizar ─────────────────────────────────────────────
// Análisis específico de estadísticas con datos del sistema (respuesta completa, sin streaming)
router.post('/analizar', authMiddleware, async (req, res) => {
    const { estadisticas, periodo, alcance, modelo } = req.body;

    if (!estadisticas) {
        return res.status(400).json({ error: 'Se requieren datos de estadísticas' });
    }

    const modeloAUsar = modelo || MODELO_DEFAULT;

    const prompt = `Analizá las siguientes estadísticas delictivas y brindá un resumen ejecutivo con:
1. Principales tendencias observadas
2. Delitos más frecuentes y variaciones respecto al período anterior (si hay datos)
3. Aspectos que requieren atención especial
4. Una conclusión breve

PERÍODO: ${periodo || 'No especificado'}
ALCANCE: ${alcance || 'General'}

DATOS:
${typeof estadisticas === 'string' ? estadisticas : JSON.stringify(estadisticas, null, 2)}`;

    try {
        const response = await fetch(`${OLLAMA_URL}/api/chat`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                model: modeloAUsar,
                messages: [
                    { role: 'system', content: SYSTEM_PROMPT },
                    { role: 'user', content: prompt }
                ],
                stream: false,
                options: {
                    temperature: 0.5,
                    num_predict: 3000
                }
            }),
            signal: AbortSignal.timeout(120000)
        });

        if (!response.ok) {
            const err = await response.text();
            return res.status(502).json({ error: `Error de Ollama: ${err}` });
        }

        const data = await response.json();
        const analisis = data.message?.content || 'Sin respuesta del modelo';

        res.json({
            analisis,
            modelo: modeloAUsar,
            tokens: data.eval_count || null
        });

    } catch (error) {
        console.error('❌ Error en análisis IA:', error.message);
        res.status(500).json({ error: 'Error al generar análisis', detalle: error.message });
    }
});

// ─── POST /api/ia-local/revisar-registro ─────────────────────────────────────
// Revisión inteligente de un registro antes de guardar.
// Recibe el objeto registro (con cambios pendientes) y devuelve observaciones.
router.post('/revisar-registro', authMiddleware, async (req, res) => {
    const { registro, modelo } = req.body;

    if (!registro) {
        return res.status(400).json({ error: 'Se requiere el objeto registro' });
    }

    const modeloAUsar = modelo || MODELO_DEFAULT;

    // ── Contexto de validaciones incluidas en el prompt ──────────────────────
    const VALIDACIONES = VALIDACIONES_DELITO_MODUS;

    // Franjas horarias
    const FRANJAS = {
        'MADRUGADA': '00:00 - 04:59',
        'MANANA':    '05:00 - 08:59',
        'VESPERTINA':'09:00 - 12:59',
        'SIESTA':    '13:00 - 16:59',
        'TARDE':     '17:00 - 19:59',
        'NOCHE':     '20:00 - 23:59'
    };

    // ── Obtener modus válidos para el delito actual ─────────────────────────
    const delitoNorm = (registro.delito_cometido || '')
        .toUpperCase().trim()
        .replace(/\s+/g, '_').replace(/-/g, '_')
        .replace(/^\d+_/, '');
    const modusValidos = VALIDACIONES[delitoNorm];
    const modusTexto = modusValidos
        ? `Para el delito "${registro.delito_cometido}", los modus operandi válidos son: ${modusValidos.join(', ')}.`
        : 'No hay restricción de modus operandi para este tipo de delito.';

    // ── Construir el prompt ─────────────────────────────────────────────────
    const PROMPT_SISTEMA = `Sos un supervisor de carga de datos policiales. Tu tarea es revisar un registro de hecho delictivo y detectar inconsistencias, errores o campos sospechosos.
Respondé ÚNICAMENTE con un JSON válido, sin texto antes ni después, con este formato exacto:
{"observaciones":[{"nivel":"error"|"advertencia"|"ok","campo":"nombre_del_campo","mensaje":"descripción breve"}]}

Reglas que debés aplicar:
1. Franja horaria vs hora: ${JSON.stringify(FRANJAS)} — verificá que la hora del hecho coincida con la franja declarada.
2. Modus operandi: ${modusTexto}
3. Número de sumario: debe empezar con "D-" para denuncias o "A-" / "EXCEL" / "MEMORANDUM" para procedimientos.
4. Si el delito es ROBO_AGRAVADO, debe haber un arma_utilizada.
5. Si el delito es HURTO o ROBO, debería haber un elemento_sustraido (si no es tentativa).
6. Detectá campos vacíos importantes: delito_cometido, modus_operandi, lugar_hecho, hora_delito.
7. Si hay observaciones positivas también mencionálas con nivel "ok".
8. Sé específico y breve. Máximo 6 observaciones.`;

    const camposRegistro = `
Número de sumario: ${registro.nro_imagen_sumario || '(vacío)'}
Allanamiento: ${registro.id_allanamiento || '(vacío)'}
Fecha del hecho: ${registro.fecha_delito || '(vacío)'}
Hora del hecho: ${registro.hora_delito || '(vacío)'}
Franja horaria: ${registro.franja_horaria || '(vacío)'}
Delito cometido: ${registro.delito_cometido || '(vacío)'}
Modus operandi: ${registro.modus_operandi || '(vacío)'}
Lugar del hecho: ${registro.lugar_hecho || '(vacío)'}
Detalle del lugar: ${registro.detalle_lugar || '(vacío)'}
Dirección: ${registro.direccion_hecho || '(vacío)'}
Arma utilizada: ${registro.arma_utilizada || '(vacío)'}
Elemento sustraído: ${registro.elemento_sustraido || '(vacío)'}
Hecho resuelto: ${registro.hecho_resuelto || '(vacío)'}
Reseña: ${(registro.reseña_hecho || '').slice(0, 200) || '(vacía)'}`;

    try {
        const response = await fetch(`${OLLAMA_URL}/api/chat`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                model: modeloAUsar,
                messages: [
                    { role: 'system', content: PROMPT_SISTEMA },
                    { role: 'user', content: `Revisá este registro:\n${camposRegistro}` }
                ],
                stream: false,
                format: 'json',
                options: {
                    temperature: 0.1, // Muy bajo para respuestas deterministas
                    num_predict: 3000
                }
            }),
            signal: AbortSignal.timeout(60000)
        });

        if (!response.ok) {
            const err = await response.text();
            return res.status(502).json({ error: `Error de Ollama: ${err}` });
        }

        const data = await response.json();
        const contenido = data.message?.content || '{}';

        // Parsear el JSON de respuesta del modelo
        let resultado;
        try {
            resultado = JSON.parse(contenido);
        } catch {
            // Si el modelo no devolvió JSON válido, intentar extraerlo
            const match = contenido.match(/\{[\s\S]*\}/);
            resultado = match ? JSON.parse(match[0]) : { observaciones: [] };
        }

        res.json({
            observaciones: resultado.observaciones || [],
            modelo: modeloAUsar,
            registroId: registro.id
        });

    } catch (error) {
        console.error('❌ Error en supervisor IA:', error.message);
        res.status(500).json({ error: 'Error al revisar registro', detalle: error.message });
    }
});

// ─── POST /api/ia-local/pull ─────────────────────────────────────────────────
// Descarga un modelo en Ollama (solo para admins)
router.post('/pull', authMiddleware, async (req, res) => {
    const { modelo } = req.body;

    if (!modelo) {
        return res.status(400).json({ error: 'Se requiere el nombre del modelo' });
    }

    // Solo admins pueden descargar modelos
    if (req.user?.rol !== 'admin') {
        return res.status(403).json({ error: 'Solo los administradores pueden descargar modelos' });
    }

    try {
        res.setHeader('Content-Type', 'text/event-stream');
        res.setHeader('Cache-Control', 'no-cache');
        res.setHeader('Connection', 'keep-alive');
        res.flushHeaders();

        const pullResponse = await fetch(`${OLLAMA_URL}/api/pull`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name: modelo, stream: true }),
            signal: AbortSignal.timeout(300000) // 5 minutos
        });

        const reader = pullResponse.body.getReader();
        const decoder = new TextDecoder();

        while (true) {
            const { done, value } = await reader.read();
            if (done) break;

            const chunk = decoder.decode(value, { stream: true });
            const lineas = chunk.split('\n').filter(l => l.trim());

            for (const linea of lineas) {
                try {
                    const json = JSON.parse(linea);
                    res.write(`data: ${JSON.stringify(json)}\n\n`);
                } catch { /* ignorar */ }
            }
        }

        res.end();

    } catch (error) {
        if (!res.headersSent) {
            res.status(500).json({ error: error.message });
        } else {
            res.write(`data: ${JSON.stringify({ error: error.message })}\n\n`);
            res.end();
        }
    }
});

module.exports = router;
