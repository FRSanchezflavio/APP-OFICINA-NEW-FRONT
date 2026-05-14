const dotenv = require("dotenv");
dotenv.config();
const fs = require("fs");
const dbf = require("dbf-reader");
const mysql = require("mysql2/promise");

async function readDbfFile(ruta_dbf) {
  try {
    const dr = require("dbf-reader");
    if (dr && dr.Dbf && typeof dr.Dbf.read === "function") {
      const buffer = fs.readFileSync(ruta_dbf);
      const datatable = dr.Dbf.read(buffer);
      if (datatable && Array.isArray(datatable.rows)) {
        return datatable.rows;
      }
    }
  } catch (e) {}

  try {
    const dbfLib = require("dbf");
    if (dbfLib && typeof dbfLib.parse === "function") {
      const buffer = fs.readFileSync(ruta_dbf);
      const parsed = dbfLib.parse(buffer);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch (e) {}

  try {
    const NodeDbf = require("node-dbf");
    if (NodeDbf) {
      return await new Promise((resolve, reject) => {
        const rows = [];
        const reader = new NodeDbf(ruta_dbf, { encoding: "utf-8" });
        reader.on("record", (rec) => rows.push(rec));
        reader.on("end", () => resolve(rows));
        reader.on("error", (err) => reject(err));
        reader.parse();
      });
    }
  } catch (e) {}

  throw new Error(
    "No se encontró una librería DBF compatible en runtime. Instala 'dbf-reader' o 'dbf' y ejecuta de nuevo: npm install dbf-reader dbf --save"
  );
}

// ----------------------------
// Configuración MySQL
// ----------------------------
const dbConfig = {
  host: "192.168.1.85",
  user: "appuser",
  password: "7895123654",
  database: "estadistica_delitos",
  port: 3306,
};

// Función para convertir fecha de formato texto a DATE de MySQL
function parsearFecha(fechaTexto) {
  if (!fechaTexto) return null;

  // Formato esperado: "viernes 31-10-2025" o "31-10-2025"
  // Extraer solo la parte DD-MM-YYYY
  const match = fechaTexto.match(/(\d{1,2})-(\d{1,2})-(\d{4})/);
  if (!match) return null;

  const dia = match[1].padStart(2, "0");
  const mes = match[2].padStart(2, "0");
  const anio = match[3];

  // Formato MySQL: YYYY-MM-DD
  return `${anio}-${mes}-${dia}`;
}

// ----------------------------
// Función para sincronizar una comisaría
// ----------------------------
async function sincronizarComisaria(comisaria) {
  const { id, nombre, ruta_dbf } = comisaria;
  // console.log(`📂 Sincronizando comisaría: ${nombre}`);
  if (!ruta_dbf) {
    console.error(`❌ No hay ruta DBF definida para ${nombre}`);
    return;
  }

  let records;
  try {
    records = await readDbfFile(ruta_dbf);
    // console.log(`✅ DBF abierto: ${records.length} registros`);
  } catch (err) {
    console.error(`❌ Error leyendo DBF (${ruta_dbf}):`, err.message || err);
    return;
  }
  const conn = await mysql.createConnection(dbConfig);

  await conn.execute(
    `UPDATE hechos_qgis SET activo_en_dbf = 0 WHERE id_comisaria = ?`,
    [id]
  );

  let insertados = 0,
    actualizados = 0;

  for (const rec of records) {
    let data = {
      nro_imagen_sumario: rec.ID_N_SRIO || null,
      id_allanamiento: rec.ID_ALLA || rec.ID_Alla || null,
      fecha_delito: rec.FECHA_HECH || null,
      fecha_delito_date: parsearFecha(rec.FECHA_HECH),
      hora_delito: rec.HORA_HECH || null,
      franja_horaria: rec.FRAN_HORAR || null,
      delito_cometido: rec.DELITO || null,
      modus_operandi: rec.MODUS_OPER || null,
      lugar_hecho: rec.LUGR_HECHO || null,
      direccion_hecho: rec.DIREC_HECH || null,
      detalle_lugar: rec.DET_LUG_HE || null,
      arma_utilizada: rec.ARMA_UTILI || null,
      elemento_sustraido: rec.ELEMN_SUST || null,
      hecho_resuelto: rec.HECH_RESUE || null,
      vehiculos_utilizados: rec.VEHIC_UTIL || null,
      reseña_hecho: rec.RESEN_HECH || null,
      coord_x: rec.X || rec.COORD_X || rec.x || rec.coord_x || null,
      coord_y: rec.Y || rec.COORD_Y || rec.y || rec.coord_y || null,
      mencionado: rec.AP_NOM_CAU || null,
      resuelto_por: rec.RESOL_HECH || rec.Resol_Hech || null,
      jurisdiccion: rec.JURIS_HECH || null,
      dependencia: rec.DPCIA_INT || null,
    };


    if (data.nro_imagen_sumario && data.nro_imagen_sumario.startsWith(":")) {
      data.nro_imagen_sumario = data.nro_imagen_sumario.substring(1).trim();
    }
    if (data.id_allanamiento && data.id_allanamiento.startsWith(":")) {
      data.id_allanamiento = data.id_allanamiento.substring(1).trim();
    }
    const sumarioUpper = (data.nro_imagen_sumario || "").toUpperCase();
    const allanamientoUpper = (data.id_allanamiento || "").toUpperCase();
    const esProcedimiento =
      sumarioUpper.startsWith("A-") ||
      sumarioUpper.startsWith("EXCEL") ||
      sumarioUpper.startsWith("MEMORANDUM") ||
      sumarioUpper.startsWith("IMG.A") ||
      allanamientoUpper.startsWith("A-") ||
      allanamientoUpper.startsWith("EXCEL") ||
      allanamientoUpper.startsWith("MEMORANDUM") ||
      allanamientoUpper.startsWith("IMG.A");

    if (esProcedimiento && !data.hecho_resuelto) {
      data.hecho_resuelto = "SI";
    }

    // Determinar el identificador principal (sumario o allanamiento)
    const identificador_principal =
      data.nro_imagen_sumario || data.id_allanamiento || null;

    // NO insertar registros completamente vacíos (sin identificador)
    if (!identificador_principal || identificador_principal.trim() === "") {
      continue;
    }

    // Filtrar solo registros de 2025 y 2026 usando la fecha convertida
    if (data.fecha_delito_date && 
        !data.fecha_delito_date.startsWith("2025") && 
        !data.fecha_delito_date.startsWith("2026")) {
      continue;
    }

    // Verificar si ya existe este registro exacto (por sumario o allanamiento)
    const [rows] = await conn.execute(
      `SELECT id, editado_manualmente, activo_en_dbf FROM hechos_qgis 
             WHERE id_comisaria = ? 
             AND (
                 (nro_imagen_sumario = ? AND nro_imagen_sumario IS NOT NULL)
                 OR (id_allanamiento = ? AND id_allanamiento IS NOT NULL)
             )
             AND COALESCE(fecha_delito, '') = COALESCE(?, '')
             AND COALESCE(hora_delito, '') = COALESCE(?, '')
             AND COALESCE(delito_cometido, '') = COALESCE(?, '')
             LIMIT 1`,
      [
        id,
        identificador_principal,
        identificador_principal,
        data.fecha_delito,
        data.hora_delito,
        data.delito_cometido,
      ]
    );

    if (rows.length === 0) {
      // Verificar si existe un registro eliminado manualmente con los mismos datos
      const [rowsEliminados] = await conn.execute(
        `SELECT id FROM hechos_qgis 
                 WHERE id_comisaria = ? 
                 AND activo_en_dbf = 0 
                 AND editado_manualmente = 1
                 AND (
                     (nro_imagen_sumario = ? AND nro_imagen_sumario IS NOT NULL)
                     OR (id_allanamiento = ? AND id_allanamiento IS NOT NULL)
                 )
                 LIMIT 1`,
        [id, identificador_principal, identificador_principal]
      );

      // Si fue eliminado manualmente, no lo volvemos a insertar
      if (rowsEliminados.length > 0) {
        continue;
      }

      // Insertar nuevo registro
      try {
        await conn.execute(
          `INSERT INTO hechos_qgis (
        id_comisaria, nro_imagen_sumario, id_allanamiento, fecha_delito, fecha_delito_date, hora_delito, 
        franja_horaria, delito_cometido, modus_operandi, 
        lugar_hecho, direccion_hecho, detalle_lugar, arma_utilizada, elemento_sustraido, hecho_resuelto, 
        vehiculos_utilizados, reseña_hecho, coord_x, coord_y, mencionado, resuelto_por, jurisdiccion, dependencia, activo_en_dbf
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            id,
            data.nro_imagen_sumario,
            data.id_allanamiento,
            data.fecha_delito,
            data.fecha_delito_date,
            data.hora_delito,
            data.franja_horaria,
            data.delito_cometido,
            data.modus_operandi,
            data.lugar_hecho,
            data.direccion_hecho,
            data.detalle_lugar,
            data.arma_utilizada,
            data.elemento_sustraido,
            data.hecho_resuelto,
            data.vehiculos_utilizados,
            data.reseña_hecho,
            data.coord_x,
            data.coord_y,
            data.mencionado,
            data.resuelto_por,
            data.jurisdiccion,
            data.dependencia,
            1,
          ]
        );
        insertados++;
      } catch (err) {
        console.error(
          `❌ Error insertando ${data.nro_imagen_sumario}:`,
          err.message
        );
      }
    } else {
      // Actualizar registro existente solo si NO fue editado manualmente
      await conn.execute(
        `UPDATE hechos_qgis SET 
                    nro_imagen_sumario = IF(editado_manualmente = 0, ?, nro_imagen_sumario),
                    id_allanamiento = IF(editado_manualmente = 0, ?, id_allanamiento),
                    fecha_delito = IF(editado_manualmente = 0, ?, fecha_delito),
                    fecha_delito_date = IF(editado_manualmente = 0, ?, fecha_delito_date),
                    hora_delito = IF(editado_manualmente = 0, ?, hora_delito),
                    franja_horaria = IF(editado_manualmente = 0, ?, franja_horaria),
                    delito_cometido = IF(editado_manualmente = 0, ?, delito_cometido),
                    modus_operandi = IF(editado_manualmente = 0, ?, modus_operandi),
                    lugar_hecho = IF(editado_manualmente = 0, ?, lugar_hecho),
                    direccion_hecho = IF(editado_manualmente = 0, ?, direccion_hecho),
                    detalle_lugar = IF(editado_manualmente = 0, ?, detalle_lugar),
                    arma_utilizada = IF(editado_manualmente = 0, ?, arma_utilizada),
                    elemento_sustraido = IF(editado_manualmente = 0, ?, elemento_sustraido),
                    hecho_resuelto = IF(editado_manualmente = 0, ?, hecho_resuelto),
                    vehiculos_utilizados = IF(editado_manualmente = 0, ?, vehiculos_utilizados),
                    reseña_hecho = IF(editado_manualmente = 0, ?, reseña_hecho),
                    coord_x = IF(editado_manualmente = 0, ?, coord_x),
                    coord_y = IF(editado_manualmente = 0, ?, coord_y),
                    mencionado = IF(editado_manualmente = 0, ?, mencionado),
                    resuelto_por = IF(editado_manualmente = 0, ?, resuelto_por),
                    jurisdiccion = IF(editado_manualmente = 0, ?, jurisdiccion),
                    dependencia = IF(editado_manualmente = 0, ?, dependencia),
                    activo_en_dbf = 1
                WHERE id = ?`,
        [
          data.nro_imagen_sumario,
          data.id_allanamiento,
          data.fecha_delito,
          data.fecha_delito_date,
          data.hora_delito,
          data.franja_horaria,
          data.delito_cometido,
          data.modus_operandi,
          data.lugar_hecho,
          data.direccion_hecho,
          data.detalle_lugar,
          data.arma_utilizada,
          data.elemento_sustraido,
          data.hecho_resuelto,
          data.vehiculos_utilizados,
          data.reseña_hecho,
          data.coord_x,
          data.coord_y,
          data.mencionado,
          data.resuelto_por,
          data.jurisdiccion,
          data.dependencia,
          rows[0].id,
        ]
      );
      actualizados++;
    }
  }

  await conn.end();
  // console.log(
  //   `✅ Sincronización completa para ${nombre}: ${insertados} nuevos, ${actualizados} actualizados`
  // );
}

// ----------------------------
// Main: sincronizar todas las comisarías activas
// ----------------------------
async function main() {
  const conn = await mysql.createConnection(dbConfig);
  const [comisarias] = await conn.execute(
    `SELECT * FROM comisarias WHERE activa = 1`
  );
  await conn.end();

  for (const comisaria of comisarias) {
    await sincronizarComisaria(comisaria);
  }

  console.log("🎉 Sincronización finalizada para todas las comisarías activas");
}

// Ejecutar
if (process.env.DBF_PATH) {
  (async () => {
    // Buscar comisaría que coincida con la ruta del DBF
    const conn = await mysql.createConnection(dbConfig);
    let [comisarias] = await conn.execute(
      `SELECT id, nombre FROM comisarias WHERE ruta_dbf = ? LIMIT 1`,
      [process.env.DBF_PATH]
    );

    let idComisaria, nombreComisaria;
    if (comisarias.length === 0) {
      // Si no existe, buscar o crear comisaría genérica
      [comisarias] = await conn.execute(
        `SELECT id, nombre FROM comisarias WHERE nombre = 'Import Externo' LIMIT 1`
      );
      if (comisarias.length === 0) {
        const [result] = await conn.execute(
          `INSERT INTO comisarias (nombre, region, activa, ruta_dbf) VALUES ('Import Externo', 'EXTERNA', 0, '')`
        );
        idComisaria = result.insertId;
        nombreComisaria = "Import Externo";
        console.log(
          `✅ Comisaría 'Import Externo' creada con ID: ${idComisaria}`
        );
      } else {
        idComisaria = comisarias[0].id;
        nombreComisaria = comisarias[0].nombre;
      }
    } else {
      idComisaria = comisarias[0].id;
      nombreComisaria = comisarias[0].nombre;
      console.log(
        `✅ Usando comisaría existente: ${nombreComisaria} (ID: ${idComisaria})`
      );
    }
    await conn.end();

    const com = {
      id: idComisaria,
      nombre: nombreComisaria,
      ruta_dbf: process.env.DBF_PATH,
    };
    await sincronizarComisaria(com);
  })().catch(console.error);
} else {
  main().catch(console.error);
}
