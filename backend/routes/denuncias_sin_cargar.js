const express = require('express');
const fs = require('fs');
const path = require('path');
const db = require('../config/database');
const { authMiddleware, checkRole } = require('../middleware/auth');
const { exec } = require('child_process');

const router = express.Router();

const BASE_PATH = 'Z:\\MAPA DEL DELITO';

// PDF sin cargar = nombre solo tiene ID sin descripcion adicional
// Acepta formatos como D-12345-2026 o D-12345/2026 y opcionalmente una letra final (ej. "D-599999/2026 R")
const PDF_SIN_CARGAR = /^[DA]-\d+(?:[-\/]?)\d{4}(?:\s*[A-Za-z])?$/;

//  Helpers de normalizacion 

const sinAcentos = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');

function nombreCarpeta(nombre) {
    let n = String(nombre || '');
    // Remove leading 'Cria.' or 'Cría.' (with or without dot) and trim
    n = n.replace(/^\s*(?:Cria|Cría)\.?\s*/i, '');
    // Expand common abbreviations to full words to improve matching
    n = n.replace(/\bTte\.?\b/i, 'Teniente');
    n = n.replace(/\bTen\.?\b/i, 'Teniente');
    // Sta. -> Santa (ej: Cria. Sta. Cruz)
    n = n.replace(/\bSta\.?\b/i, 'Santa');
    n = n.replace(/\bSta\.\s*/i, 'Santa ');
    // Remove stray punctuation and collapse whitespace
    n = n.replace(/[\.,]/g, ' ');
    n = n.replace(/\s+/g, ' ').trim();
    return sinAcentos(n.toUpperCase());
}

function carpetaRegional(region) {
    return 'UNIDAD REGIONAL ' + sinAcentos(region.toUpperCase());
}

function resolverCarpeta(anio, regional, comNombre) {
    const base = path.join(BASE_PATH, `DENUNCIAS ${anio}`, regional);
    if (!fs.existsSync(base)) return null;
    const objetivo = nombreCarpeta(comNombre);
    try {
        const dirs = fs.readdirSync(base, { withFileTypes: true })
            .filter(e => e.isDirectory()).map(e => e.name);
        const exacto = dirs.find(d => sinAcentos(d.toUpperCase()) === objetivo);
        if (exacto) return path.join(base, exacto);
        const parcial = dirs.find(d => {
            const du = sinAcentos(d.toUpperCase());
            return objetivo.includes(du) || du.includes(objetivo);
        });
        if (parcial) return path.join(base, parcial);

        // Fallback: intentar coincidencia por la última palabra del nombre objetivo
        const objetivoTokens = objetivo.split(/\s+/).filter(Boolean);
        const objetivoLast = objetivoTokens.length ? objetivoTokens[objetivoTokens.length - 1] : null;
        if (objetivoLast) {
            const byLast = dirs.find(d => {
                const du = sinAcentos(d.toUpperCase());
                const tokens = du.split(/\s+/).filter(Boolean);
                return tokens.includes(objetivoLast) || du.includes(' ' + objetivoLast + ' ') || du.endsWith(' ' + objetivoLast) || du.startsWith(objetivoLast + ' ');
            });
            if (byLast) return path.join(base, byLast);
        }

        return null;
    } catch { return null; }
}

const ORDEN_MESES = {
    'ENERO':1,'FEBRERO':2,'MARZO':3,'ABRIL':4,'MAYO':5,'JUNIO':6,
    'JULIO':7,'AGOSTO':8,'SEPTIEMBRE':9,'OCTUBRE':10,'NOVIEMBRE':11,'DICIEMBRE':12
};

function nombreMes(carpeta) {
    const m = carpeta.match(/\d+-(.+)/);
    return m ? m[1].toUpperCase() : carpeta.toUpperCase();
}

// pdfjs-dist cargado via dynamic ESM import (se cachea)
let _pdfjs = null;
async function getPdfjs() {
    if (_pdfjs) return _pdfjs;
    _pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
    return _pdfjs;
}

async function extraerDelito(filePath) {
    try {
        const { getDocument } = await getPdfjs();
        const buffer = fs.readFileSync(filePath);
        const pdf = await getDocument({ data: new Uint8Array(buffer) }).promise;
        let texto = '';
        const paginas = Math.min(pdf.numPages, 2);
        for (let i = 1; i <= paginas; i++) {
            const page = await pdf.getPage(i);
            const content = await page.getTextContent();
            texto += content.items.map(it => it.str).join(' ') + ' ';
        }
        const m = /DELITO:\s*([^\n\r]+)/i.exec(texto);
        if (m) return m[1].replace(/\s+/g, ' ').trim();
        return null;
    } catch { return null; }
}

//  Escaneo rapido (solo cuenta, sin leer PDFs) 

function escanearRapido(carpetaComisaria) {
    let total = 0;
    try {
        const entries = fs.readdirSync(carpetaComisaria, { withFileTypes: true });
        for (const entry of entries) {
            const subPath = path.join(carpetaComisaria, entry.name);
            if (entry.isDirectory()) {
                try {
                    for (const pdf of fs.readdirSync(subPath, { withFileTypes: true })) {
                        if (!pdf.name.toLowerCase().endsWith('.pdf')) continue;
                        if (PDF_SIN_CARGAR.test(path.basename(pdf.name, '.pdf'))) total++;
                    }
                } catch {}
            } else if (entry.isFile() && entry.name.toLowerCase().endsWith('.pdf')) {
                if (PDF_SIN_CARGAR.test(path.basename(entry.name, '.pdf'))) total++;
            }
        }
    } catch {}
    return total;
}

//  Escaneo detallado (lee PDFs para extraer delito) 

async function escanearDetallado(carpetaComisaria) {
    const archivos = [];
    try {
        const entries = fs.readdirSync(carpetaComisaria, { withFileTypes: true });
        for (const entry of entries) {
            const subPath = path.join(carpetaComisaria, entry.name);
            let mes = 'SIN MES';
            let pdfs = [];
            if (entry.isDirectory()) {
                mes = nombreMes(entry.name);
                try { pdfs = fs.readdirSync(subPath, { withFileTypes: true }); } catch {}
                for (const pdf of pdfs) {
                    if (!pdf.name.toLowerCase().endsWith('.pdf')) continue;
                    const base = path.basename(pdf.name, '.pdf');
                    if (!PDF_SIN_CARGAR.test(base)) continue;
                    const fullPath = path.join(subPath, pdf.name);
                    let stats = null;
                    try { stats = fs.statSync(fullPath); } catch (e) { stats = null; }
                    // Detectar letra sugirió tras el año (ej: "D-599999/2026 R")
                    let tipoLetra = null;
                    const m = base.match(/^([DA]-\d+(?:[-\/]?)\d{4})(?:\s*([A-Za-z]))?$/i);
                    if (m && m[2]) tipoLetra = m[2].toUpperCase();
                    archivos.push({ mes, id: base, archivo: pdf.name, ruta: fullPath, fecha: stats ? stats.mtime : null, tipoLetra });
                }
            } else if (entry.isFile() && entry.name.toLowerCase().endsWith('.pdf')) {
                const base = path.basename(entry.name, '.pdf');
                if (PDF_SIN_CARGAR.test(base)) {
                    const fullPath = subPath;
                    let stats = null;
                    try { stats = fs.statSync(fullPath); } catch (e) { stats = null; }
                    let tipoLetra = null;
                    const m2 = base.match(/^([DA]-\d+(?:[-\/]?)\d{4})(?:\s*([A-Za-z]))?$/i);
                    if (m2 && m2[2]) tipoLetra = m2[2].toUpperCase();
                    archivos.push({ mes: 'SIN MES', id: base, archivo: entry.name, ruta: fullPath, fecha: stats ? stats.mtime : null, tipoLetra });
                }
            }
        }
    } catch {}

    // Leer PDFs en lotes de 5 para extraer delito
    const LOTE = 5;
    const resultados = [];
    for (let i = 0; i < archivos.length; i += LOTE) {
        const lote = archivos.slice(i, i + LOTE);
        const res = await Promise.all(lote.map(async t => {
            const ext = (await extraerDelito(t.ruta)) || null;
            const delitoFinal = ext || (t.tipoLetra ? `POSIBLE: ${t.tipoLetra}` : 'SIN IDENTIFICAR');
            return { ...t, delito: delitoFinal };
        }));
        resultados.push(...res);
    }

    // Agrupar por mes
    const porMes = {};
        for (const r of resultados) {
        if (!porMes[r.mes]) porMes[r.mes] = [];
        porMes[r.mes].push({ id: r.id, archivo: r.archivo, delito: r.delito, fecha: r.fecha });
    }

    const meses = Object.entries(porMes)
        .map(([mes, archivosMes]) => ({
            mes,
            orden: ORDEN_MESES[mes] || 99,
            archivos: archivosMes.sort((a, b) => a.id.localeCompare(b.id)),
            cantidad: archivosMes.length
        }))
        .sort((a, b) => a.orden - b.orden);

    return { total: resultados.length, meses };
}

// 
// GET /api/denuncias-sin-cargar/operador/:id?anio=2026
// Conteo rapido por comisaria del operador (para badges en la tabla)
// 
router.get('/operador/:id', authMiddleware, checkRole('admin', 'jefe', 'filtrador'), async (req, res) => {
    const { id } = req.params;
    const anio = req.query.anio || new Date().getFullYear();
    try {
        const [comisarias] = await db.execute(
            `SELECT c.id, c.nombre, c.region
             FROM comisarias c
             INNER JOIN operador_comisaria oc ON c.id = oc.id_comisaria
             WHERE oc.id_operador = ?
             ORDER BY c.nombre`, [id]
        );
        const resultado = comisarias.map(c => {
            const carpeta = resolverCarpeta(anio, carpetaRegional(c.region), c.nombre);
            return { id: c.id, nombre: c.nombre, sin_cargar: carpeta ? escanearRapido(carpeta) : 0 };
        });
        res.json({ comisarias: resultado });
    } catch (error) {
        console.error('Error conteo sin cargar operador:', error);
        res.status(500).json({ error: error.message });
    }
});

// 
// GET /api/denuncias-sin-cargar/comisaria/:id?anio=2026
// Detalle completo con tipo de delito por comisaria
// 
router.get('/comisaria/:id', authMiddleware, checkRole('admin', 'jefe', 'filtrador'), async (req, res) => {
    const { id } = req.params;
    const anio = req.query.anio || new Date().getFullYear();
    try {
        const [[comisaria]] = await db.execute(
            'SELECT id, nombre, region FROM comisarias WHERE id = ?', [id]
        );
        if (!comisaria) return res.status(404).json({ error: 'Comisaria no encontrada' });
        const carpeta = resolverCarpeta(anio, carpetaRegional(comisaria.region), comisaria.nombre);
        if (!carpeta) return res.json({ id, nombre: comisaria.nombre, anio, total: 0, meses: [] });
        const resultado = await escanearDetallado(carpeta);
        res.json({ id, nombre: comisaria.nombre, anio, ...resultado });
    } catch (error) {
        console.error('Error detalle comisaria:', error);
        res.status(500).json({ error: error.message });
    }
});

// GET /api/denuncias-sin-cargar/comisaria/:id/path?anio=2026
// Devuelve la ruta resuelta de la carpeta en el disco (si existe)
router.get('/comisaria/:id/path', authMiddleware, checkRole('admin', 'jefe', 'filtrador'), async (req, res) => {
    const { id } = req.params;
    const anio = req.query.anio || new Date().getFullYear();
    try {
        const [[comisaria]] = await db.execute(
            'SELECT id, nombre, region FROM comisarias WHERE id = ?', [id]
        );
        if (!comisaria) return res.status(404).json({ error: 'Comisaria no encontrada' });
        const carpeta = resolverCarpeta(anio, carpetaRegional(comisaria.region), comisaria.nombre);
        if (!carpeta) return res.status(404).json({ error: 'No se encontro carpeta para la comisaria' });
        res.json({ path: carpeta });
    } catch (error) {
        console.error('Error al resolver ruta de comisaria:', error);
        res.status(500).json({ error: error.message });
    }
});

// POST /api/denuncias-sin-cargar/comisaria/:id/open?anio=2026
// Intenta abrir la carpeta en el Explorador de Windows (ejecuta `explorer "ruta"` en el servidor)
router.post('/comisaria/:id/open', authMiddleware, checkRole('admin', 'jefe'), async (req, res) => {
    const { id } = req.params;
    const anio = req.body?.anio || req.query?.anio || new Date().getFullYear();
    try {
        const [[comisaria]] = await db.execute(
            'SELECT id, nombre, region FROM comisarias WHERE id = ?', [id]
        );
        if (!comisaria) return res.status(404).json({ error: 'Comisaria no encontrada' });
        const carpeta = resolverCarpeta(anio, carpetaRegional(comisaria.region), comisaria.nombre);
        if (!carpeta) return res.status(404).json({ error: 'No se encontro carpeta para la comisaria' });
        if (!fs.existsSync(carpeta)) return res.status(404).json({ error: 'La ruta encontrada no existe en disco' });

        // Intentar abrir explorer y forzar focus usando PowerShell AppActivate (puede no funcionar por políticas de Windows)
        try {
            const folderName = path.basename(carpeta).replace(/"/g, '');
            const psCmd = "powershell -NoProfile -WindowStyle Hidden -Command \"Start-Process explorer -ArgumentList \\\"" + carpeta + "\\\"; Start-Sleep -Milliseconds 200; $ws=(New-Object -ComObject WScript.Shell); for ($i=0;$i -lt 8;$i++){ if ($ws.AppActivate('" + folderName + "')){break}; Start-Sleep -Milliseconds 150 }\"";
            exec(psCmd, (err, stdout, stderr) => {
                if (err) {
                    console.warn('Explorer apertura con focus falló, intentando apertura simple:', err.message);
                    // Intento de fallback simple
                    exec(`explorer "${carpeta}"`, (err2) => {
                        if (err2) {
                            console.error('Error abriendo carpeta en servidor (fallback):', err2);
                            return res.status(500).json({ error: 'No se pudo abrir la carpeta en el servidor', details: err2.message });
                        }
                        return res.json({ success: true, path: carpeta, focusAttempted: false });
                    });
                } else {
                    return res.json({ success: true, path: carpeta, focusAttempted: true });
                }
            });
        } catch (ex) {
            console.error('Error construyendo comando para abrir carpeta:', ex);
            // Ultimo recurso: apertura simple
            exec(`explorer "${carpeta}"`, (err3) => {
                if (err3) return res.status(500).json({ error: 'No se pudo abrir la carpeta en el servidor', details: err3.message });
                res.json({ success: true, path: carpeta, focusAttempted: false });
            });
        }
    } catch (error) {
        console.error('Error al abrir carpeta de comisaria:', error);
        res.status(500).json({ error: error.message });
    }
});

// 
// GET /api/denuncias-sin-cargar/comisaria/:id/pdf?anio=2026&operador=Nombre
// Exporta a PDF el listado de denuncias sin cargar de una comisaria
// 
router.get('/comisaria/:id/pdf', authMiddleware, checkRole('admin', 'jefe'), async (req, res) => {
    const { id } = req.params;
    const anio = req.query.anio || new Date().getFullYear();
    const operadorNombre = req.query.operador || '';
    try {
        const [[comisaria]] = await db.execute(
            'SELECT id, nombre, region FROM comisarias WHERE id = ?', [id]
        );
        if (!comisaria) return res.status(404).json({ error: 'Comisaria no encontrada' });
        const carpeta = resolverCarpeta(anio, carpetaRegional(comisaria.region), comisaria.nombre);
        let datos = { total: 0, meses: [] };
        if (carpeta) datos = await escanearDetallado(carpeta);

        const PDFDocument = require('pdfkit');
        const doc = new PDFDocument({ margin: 50, size: 'A4' });
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition',
            `attachment; filename="Denuncias_Sin_Cargar_${comisaria.nombre.replace(/\s+/g,'_')}_${anio}.pdf"`);
        doc.pipe(res);

        doc.fontSize(15).font('Helvetica-Bold')
            .text('DENUNCIAS SIN CARGAR EN EL SISTEMA', { align: 'center' });
        doc.moveDown(0.3);
        doc.fontSize(13).font('Helvetica-Bold').text(comisaria.nombre.toUpperCase(), { align: 'center' });
        doc.fontSize(10).font('Helvetica')
            .text(`Region: ${comisaria.region}   Ano: ${anio}`, { align: 'center' });
        if (operadorNombre) doc.text(`Operador: ${operadorNombre}`, { align: 'center' });
        doc.text(`Generado: ${new Date().toLocaleDateString('es-AR')}`, { align: 'center' });
        doc.moveDown(0.3);
        doc.fontSize(11).font('Helvetica-Bold')
            .text(`Total sin cargar: ${datos.total}`, { align: 'center' });
        doc.moveDown(0.8);

        if (datos.total === 0) {
            doc.fontSize(11).font('Helvetica').text('No hay denuncias pendientes.', { align: 'center' });
        } else {
            for (const mes of datos.meses) {
                doc.fontSize(12).font('Helvetica-Bold').fillColor('#1a1a2e').text(`${mes.mes}  (${mes.cantidad})`);
                doc.moveTo(50, doc.y).lineTo(doc.page.width - 50, doc.y).strokeColor('#aaaaaa').stroke();
                doc.moveDown(0.25);
                let alt = false;
                for (const arch of mes.archivos) {
                    const y = doc.y;
                    if (alt) doc.rect(50, y - 1, doc.page.width - 100, 13).fill('#f4f4f4').stroke('#f4f4f4');
                    alt = !alt;
                    const delitoCorto = (() => {
                        const d = arch.delito || '';
                        const markers = [' MODALIDAD:', '\nMODALIDAD:', ' DATOS DEL', '\nDATOS DEL', '\n'];
                        for (const m of markers) {
                            const idx = d.indexOf(m);
                            if (idx > 0) return d.substring(0, idx).trim();
                        }
                        return d.trim();
                    })();
                    doc.fillColor('#000000').fontSize(8.5).font('Helvetica');
                    doc.text(arch.id, 55, y, { width: 135, lineBreak: false });
                    doc.text(delitoCorto, 195, y, { width: doc.page.width - 245 });
                    doc.moveDown(0.05);
                }
                doc.moveDown(0.6);
            }
        }
        doc.end();
    } catch (error) {
        console.error('Error generando PDF denuncias sin cargar:', error);
        if (!res.headersSent) res.status(500).json({ error: error.message });
    }
});

// 
// GET /api/denuncias-sin-cargar?anio=2026
// Escaneo global de todas las regionales (panel inferior)
// 
router.get('/', authMiddleware, checkRole('admin', 'jefe'), async (req, res) => {
    const anio = req.query.anio || new Date().getFullYear();
    const carpetaAnio = path.join(BASE_PATH, `DENUNCIAS ${anio}`);
    if (!fs.existsSync(carpetaAnio))
        return res.status(404).json({ error: `No se encontro la carpeta: ${carpetaAnio}` });

    const resultado = {};
    function escanearGlobal(dirPath, nivel, regional, comisaria) {
        let entries;
        try { entries = fs.readdirSync(dirPath, { withFileTypes: true }); } catch { return; }
        for (const entry of entries) {
            const fp = path.join(dirPath, entry.name);
            if (entry.isDirectory()) {
                if (nivel === 0) escanearGlobal(fp, 1, entry.name, null);
                else if (nivel === 1) escanearGlobal(fp, 2, regional, entry.name);
                else if (nivel <= 3) escanearGlobal(fp, nivel + 1, regional, comisaria);
            } else if (entry.isFile() && entry.name.toLowerCase().endsWith('.pdf')) {
                if (PDF_SIN_CARGAR.test(path.basename(entry.name, '.pdf'))) {
                    const r = regional || 'SIN REGIONAL', c = comisaria || 'SIN COMISARIA';
                    if (!resultado[r]) resultado[r] = {};
                    if (!resultado[r][c]) resultado[r][c] = { cantidad: 0, archivos: [] };
                    resultado[r][c].cantidad++;
                    resultado[r][c].archivos.push(entry.name);
                }
            }
        }
    }
    escanearGlobal(carpetaAnio, 0, null, null);

    const regionales = Object.entries(resultado).map(([rn, obj]) => {
        const comisarias = Object.entries(obj)
            .map(([cn, d]) => ({ comisaria: cn, cantidad: d.cantidad, archivos: d.archivos.sort() }))
            .sort((a, b) => b.cantidad - a.cantidad);
        return { regional: rn, comisarias, total: comisarias.reduce((s, c) => s + c.cantidad, 0) };
    }).sort((a, b) => b.total - a.total);

    res.json({ anio, total: regionales.reduce((s, r) => s + r.total, 0), regionales });
});

module.exports = router;
