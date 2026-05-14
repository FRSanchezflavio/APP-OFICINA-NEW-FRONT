const express = require('express');
const router = express.Router();
const db = require('../config/database');
const { exec } = require('child_process');
const path = require('path');
const fs = require('fs').promises;
const { authMiddleware } = require('../middleware/auth');

// Generar gráficos automáticos con S.I.D.I.C
router.post('/generar-graficos', authMiddleware, async (req, res) => {
    console.log('\n=== SOLICITUD GENERAR GRÁFICOS S.I.D.I.C ===');
    console.log('Body:', req.body);
    
    try {
        const { id_comisaria, fecha_inicio, fecha_fin } = req.body;
        
        if (!id_comisaria || !fecha_inicio || !fecha_fin) {
            return res.status(400).json({ 
                error: 'Faltan parámetros: id_comisaria, fecha_inicio, fecha_fin' 
            });
        }
        
        console.log('Buscando comisaría ID:', id_comisaria);
        
        // Obtener información de la comisaría para encontrar su shapefile
        const [comisarias] = await db.query(
            'SELECT nombre, ruta_dbf FROM comisarias WHERE id = ?',
            [id_comisaria]
        );
        
        if (comisarias.length === 0) {
            console.error('Comisaría no encontrada');
            return res.status(404).json({ error: 'Comisaría no encontrada' });
        }
        
        const comisaria = comisarias[0];
        console.log('Comisaría encontrada:', comisaria.nombre);
        
        let shapefile_path = null;
        
        // Si tiene ruta_dbf, convertir a ruta .shp
        if (comisaria.ruta_dbf) {
            shapefile_path = comisaria.ruta_dbf.replace('.dbf', '.shp').replace('.DBF', '.shp');
            console.log('Ruta shapefile desde DB:', shapefile_path);
        }
        
        // Si no tiene ruta en DB, buscar en rutas_shpbac.txt
        if (!shapefile_path) {
            console.log('No hay ruta_shape en DB, buscando en rutas_shpbac.txt...');
            const rutasPath = path.join(__dirname, '../../rutas_shpbac.txt');
            try {
                const contenido = await fs.readFile(rutasPath, 'utf-8');
                const lineas = contenido.split('\n');
                
                // Buscar línea que contenga el nombre de la comisaría
                const nombreNormalizado = comisaria.nombre
                    .toLowerCase()
                    .replace(/[^a-z0-9]/g, '');
                
                console.log('Buscando shapefile para:', nombreNormalizado);
                
                for (const linea of lineas) {
                    const lineaNormalizada = linea
                        .toLowerCase()
                        .replace(/[^a-z0-9]/g, '');
                    
                    if (lineaNormalizada.includes(nombreNormalizado)) {
                        shapefile_path = linea.trim();
                        console.log('Shapefile encontrado:', shapefile_path);
                        break;
                    }
                }
            } catch (err) {
                console.error('Error leyendo rutas_shpbac.txt:', err);
            }
        }
        
        if (!shapefile_path) {
            console.error('No se encontró shapefile para la comisaría');
            return res.status(404).json({ 
                error: 'No se encontró el shapefile para esta comisaría' 
            });
        }
        
        console.log('Shapefile a usar:', shapefile_path);
        
        // Directorio de salida para los gráficos
        const timestamp = Date.now();
        const outputDir = path.join(__dirname, '../../temp/graficos', `${id_comisaria}_${timestamp}`);
        
        console.log('Directorio de salida:', outputDir);
        
        // Ruta al script Python
        const pythonScript = path.join(__dirname, '../../S.I.D.I.C/generar_solo_graficos.py');
        
        console.log('Script Python:', pythonScript);
        
        // Usar Python del sistema en lugar del venv
        const comando = `python "${pythonScript}" "${shapefile_path}" "${fecha_inicio}" "${fecha_fin}" "${outputDir}"`;
        
        console.log('Comando completo:', comando);
        
        // Ejecutar script Python
        exec(comando, { 
            maxBuffer: 10 * 1024 * 1024,
            timeout: 60000 
        }, async (error, stdout, stderr) => {
            console.log('\n=== RESULTADO PYTHON ===');
            console.log('stdout:', stdout);
            console.log('stderr (warnings):', stderr);
            
            // Intentar parsear el resultado primero
            let resultado;
            try {
                resultado = JSON.parse(stdout);
            } catch (parseError) {
                console.error('Error parseando stdout:', parseError);
                console.error('stdout recibido:', stdout);
                return res.status(500).json({ 
                    error: 'Error procesando resultado de S.I.D.I.C',
                    detalles: 'Respuesta inválida del script Python'
                });
            }
            
            // Si el resultado indica error, reportarlo
            if (!resultado.success) {
                console.error('Script Python reportó error:', resultado.error);
                return res.status(500).json({ 
                    error: 'Error generando gráficos',
                    detalles: resultado.error
                });
            }
            
            // Si llegamos aquí, stderr son solo warnings y el script fue exitoso
            console.log('Resultado parseado:', resultado);
            
            try {
                // Leer las imágenes y convertirlas a base64
                const graficosBase64 = [];
                
                console.log('Leyendo archivos PNG...');
                for (const grafico of resultado.graficos) {
                    try {
                        console.log(`Leyendo: ${grafico.archivo}`);
                        const imagenBuffer = await fs.readFile(grafico.archivo);
                        console.log(`Archivo leído, tamaño: ${imagenBuffer.length} bytes`);
                        const base64 = imagenBuffer.toString('base64');
                        
                        const graficoItem = {
                            nombre: grafico.nombre,
                            tipo: grafico.tipo,
                            data: `data:image/png;base64,${base64}`
                        };
                        
                        // Agregar tabla si existe
                        if (grafico.tabla_archivo) {
                            try {
                                console.log(`Leyendo tabla: ${grafico.tabla_archivo}`);
                                const tablaBuffer = await fs.readFile(grafico.tabla_archivo);
                                console.log(`Tabla leída, tamaño: ${tablaBuffer.length} bytes`);
                                const tablaBase64 = tablaBuffer.toString('base64');
                                graficoItem.tabla_data = `data:image/png;base64,${tablaBase64}`;
                            } catch (err) {
                                console.error(`Error leyendo tabla ${grafico.tabla_archivo}:`, err);
                            }
                        }
                        
                        graficosBase64.push(graficoItem);
                        console.log(`✓ Gráfico ${grafico.nombre} convertido a base64`);
                    } catch (err) {
                        console.error(`Error leyendo gráfico ${grafico.archivo}:`, err);
                    }
                }

                
                console.log(`Total gráficos procesados: ${graficosBase64.length}`);
                
                // Verificar si existe el PDF generado
                const pdfPath = path.join(outputDir, 'informe.pdf');
                let pdfBase64 = null;
                
                try {
                    if (await fs.access(pdfPath).then(() => true).catch(() => false)) {
                        console.log('PDF encontrado, leyendo...');
                        const pdfBuffer = await fs.readFile(pdfPath);
                        pdfBase64 = pdfBuffer.toString('base64');
                        console.log('✓ PDF convertido a base64');
                    }
                } catch (pdfError) {
                    console.error('No se pudo leer el PDF:', pdfError);
                }
                
                // Limpiar archivos temporales (opcional, puedes mantenerlos)
                // await fs.rm(outputDir, { recursive: true, force: true });
                
                console.log('Enviando respuesta al frontend...');
                const respuesta = {
                    success: true,
                    graficos: graficosBase64,
                    total_hechos: resultado.total_hechos,
                    fecha_inicio: resultado.fecha_inicio,
                    fecha_fin: resultado.fecha_fin,
                    comisaria: comisaria.nombre
                };
                
                // Agregar PDF si está disponible
                if (pdfBase64) {
                    respuesta.pdf = `data:application/pdf;base64,${pdfBase64}`;
                }
                
                res.json(respuesta);
                
            } catch (parseError) {
                console.error('Error parseando resultado:', parseError);
                console.error('stdout:', stdout);
                res.status(500).json({ 
                    error: 'Error procesando resultado de S.I.D.I.C',
                    stdout: stdout.substring(0, 500)
                });
            }
        });
        
    } catch (error) {
        console.error('Error en /generar-graficos:', error);
        res.status(500).json({ 
            error: 'Error interno del servidor',
            detalles: error.message 
        });
    }
});

module.exports = router;
