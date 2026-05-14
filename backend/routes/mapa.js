const express = require('express');
const router = express.Router();
const db = require('../config/database');
const fs = require('fs');
const path = require('path');

// Elimina prefijo numérico tipo "010-", "020-" del campo delito
const limpiarDelito = (valor) => {
    if (!valor) return valor;
    return valor.replace(/^\d+-/, '').trim();
};

const esDelitoExcluidoAlertas = (valor = '') => {
    const base = limpiarDelito(valor);
    const normalizado = String(base || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toUpperCase()
        .replace(/[_-]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    if (!normalizado) return false;
    return /\bHALLAZGOS?\b/.test(normalizado)
        || /\bESTAFAS?\b/.test(normalizado)
        || /\b189\s*BIS\b/.test(normalizado);
};

// Mapa de validación delito-modus operandi
const VALIDACIONES_DELITO_MODUS = {
    'HURTO': ['PUNGA', 'MECHERA', 'OPORTUNISTA', 'HURTO_MOTOVEHICULO', 'HURTO_AUTOMOTOR', 'ESCALAMIENTO', 'INHIBIDOR_ALARMAS', 'VIUDA_NEGRA'],
    'TENTATIVA_DE_HURTO': ['PUNGA', 'MECHERA', 'OPORTUNISTA', 'HURTO_MOTOVEHICULO', 'HURTO_AUTOMOTOR', 'ESCALAMIENTO', 'INHIBIDOR_ALARMAS', 'VIUDA_NEGRA'],
    'TENTATIVAS_DE_HURTO': ['PUNGA', 'MECHERA', 'OPORTUNISTA', 'HURTO_MOTOVEHICULO', 'HURTO_AUTOMOTOR', 'ESCALAMIENTO', 'INHIBIDOR_ALARMAS', 'VIUDA_NEGRA'],
    'ROBO': ['ARREBATO', 'ROBO_MOTOVEHICULO','ROBO_TRANSFORMADORES_(EDET)', 'ROBO_AUTOMOTOR', 'PIRANA (4 O MAS DELINCUENTES)', 'CLAVERO_AUTOS', 'BOQUETERO', 'ROMPE_VIDRIO', 'OPORTUNISTA', 'ESCRUCHE', 'SALIDERA'],
    'TENTATIVA_DE_ROBO': ['ARREBATO', 'ROBO_MOTOVEHICULO', 'ROBO_TRANSFORMADORES_(EDET)', 'ROBO_AUTOMOTOR', 'PIRANA (4 O MAS DELINCUENTES)', 'CLAVERO_AUTOS', 'BOQUETERO', 'ROMPE_VIDRIO', 'OPORTUNISTA', 'ESCRUCHE', 'SALIDERA'],
    'TENTATIVAS_DE_ROBO': ['ARREBATO', 'ROBO_MOTOVEHICULO', 'ROBO_TRANSFORMADORES_(EDET)', 'ROBO_AUTOMOTOR', 'PIRANA (4 O MAS DELINCUENTES)', 'CLAVERO_AUTOS', 'BOQUETERO', 'ROMPE_VIDRIO', 'OPORTUNISTA', 'ESCRUCHE', 'SALIDERA'],
    'ROBO_AGRAVADO': ['ASALTANTE', 'ASALTANTES_EN_BANDA', 'ENTRADERA', 'ARIETE'],
    'TENTATIVA_DE_ROBO_AGRAVADO': ['ASALTANTE', 'ASALTANTES_EN_BANDA', 'ENTRADERA', 'ARIETE'],
    'TENTATIVAS_DE_ROBO_AGRAVADO': ['ASALTANTE', 'ASALTANTES_EN_BANDA', 'ENTRADERA', 'ARIETE']
};

// Mapa de franjas horarias
const FRANJAS_HORARIAS = {
    'MADRUGADA': { inicio: '00:00', fin: '04:59' },
    'MANANA': { inicio: '05:00', fin: '08:59' },
    'VESPERTINA': { inicio: '09:00', fin: '12:59' },
    'SIESTA': { inicio: '13:00', fin: '16:59' },
    'TARDE': { inicio: '17:00', fin: '19:59' },
    'NOCHE': { inicio: '20:00', fin: '23:59' }
};

// Mapa de validación lugar_hecho → detalle_lugar
const VALIDACIONES_LUGAR_DETALLE = {
    'VIVIENDA': ['CASA', 'DEPARTAMENTO', 'COUNTRY', 'COUNTRIES', 'EDIFICIO', 'PATIO', 'FONDO', 'GARAGE', 'COCHERA', 'TERRAZA', 'SOTANO', 'INTERIOR', 'EXTERIOR','HALL', 'GALERIA', 'PATIO', 'PENSION', 'KIOSKO', 'FINCA', 'CRIADERO', 'DESPENSA'],
    'VIA_PUBLICA': ['CALLE', 'GARITA', 'AVENIDA', 'ESQUINA', 'VEREDA', 'PLAZA', 'PLAZOLETA', 'PARQUE', 'PEATONAL', 'SEMAFORO', 'PARADA_DE_COLECTIVOS', 'ROTONDA', 'AUTOPISTA', 'RUTA', 'VIAS_FERREAS', 'BALDIO', 'DESCAMPADO', 'TERRENO_VALDIO', 'VENDEDOR/A_AMBULANTE', 'PARADA_DE_COLECTIVOS', 'AUTO_RURAL', 'PARADOR'],
    'COMERCIO': ['SUPERMERCADO', 'MINISERVICE', 'CONSTRUCTORA', 'DESPENSA', 'DRUGSTORE', 'KIOSKO', 'FARMACIA', 'PANADERIA', 'CARNICERIA', 'VERDULERIA', 'FERRETERIA', 'CORRALON', 'LIBRERIA', 'MERCERIA', 'PINTURERIA', 'VETERINARIA', 'GOMERIA', 'ESTACION_DE_SERVICIO', 'LAVADERO_VEHICULOS', 'PELUQUERIA', 'JOYERIA/RELOJERIA', 'LOCAL_VENTA_DE_ARTICULOS_VARIOS', 'LOCAL_VENTA_DE_ELECTRONICA', 'LOCAL_VENTA_DE_INFORMATICA', 'LOCAL_VENTA_DE_REPUESTOS_AUTOMOTOR', 'LOCAL_VENTA_DE_REPUESTOS_MOTOVEHICULOS', 'LOCAL_VENTA-REPARACION_DE_CELULARES', 'LOCAL_VENTAS_DE_ROPA', 'HELADERIA', 'POLLERIA', 'ROTISERIA', 'RESTORANT', 'BAR', 'LOCAL_DE_COMIDAS_RAPIDAS', 'VIVERO', 'FORRAJERIA', 'SEXSHOP', 'ESTETICA', 'ZAPATERIA', 'TALLER', 'TALLER_MECANICO_DE_AUTOMOTORES', 'TALLER_MECANICO_DE_MOTOVEHICULOS', 'METALURGICA', 'CARPINTERIA', 'DESARMADERO', 'FRACCIONADORA', 'DISTRIBUIDORA', 'CONCESIONARIO_DE_AUTOMOTORES', 'CINE', 'TEATRO', 'CIRCO', 'LOCAL_BAILABLE', 'CASINO', 'SALON_DE_FIESTA', 'QUINIELA', 'ESTACIONAMIENTO', 'OFICINA', 'DEPOSITO', 'MERCOFRUT', 'MERCADO_EN_GENERAL', 'GIMNASIO', 'SHOPPING', 'PARADOR', 'GALERIA', 'CYBER_CAFE', 'CIBER_CAFE', 'PAGO_FACIL', 'RAPIPAGO', 'COCHERA', 'CAJERO_AUTOMATICO', 'CAJERO'],
    'ESTABLECIMIENTO_EDUCATIVO_PUBLICO': ['ESCUELA_PRIMARIA', 'ESCUELA_SECUNDARIA', 'PARROQUIA', 'ESCUELA_TECNICA', 'ESCUELA_ESPECIAL', 'ESCUELA_DE_OFICIOS', 'COLEGIO_PRIMARIO', 'COLEGIO_SECUNDARIO', 'JARDIN_DE_INFANTES', 'UNIVERSIDAD', 'INSTITUTO', 'ESTACIONAMIENTO', 'PATIO'],
    'ESTABLECIMIENTO_EDUCATIVO_PRIVADO': ['ESCUELA_PRIMARIA', 'ESCUELA_SECUNDARIA', 'PARROQUIA', 'ESCUELA_TECNICA', 'ESCUELA_ESPECIAL', 'ESCUELA_DE_OFICIOS', 'COLEGIO_PRIMARIO', 'COLEGIO_SECUNDARIO', 'JARDIN_DE_INFANTES', 'UNIVERSIDAD', 'INSTITUTO', 'ESTACIONAMIENTO', 'PATIO'],
    'ESTABLECIMIENTO_PUBLICO_SALUD': ['HOSPITAL', 'CLINICA', 'SANATORIO', 'MATERNIDAD', 'CAPS', 'CENTRO_MEDICO', 'CONSULTORIO', 'CONSULTORIO_ODONTOLOGICO', 'GERIATRICO', 'ESTACIONAMIENTO', 'PATIO'],
    'ESTABLECIMIENTO_PRIVADO_DE_SALUD': ['HOSPITAL', 'CLINICA', 'SANATORIO', 'MATERNIDAD', 'CAPS', 'CENTRO_MEDICO', 'CONSULTORIO', 'CONSULTORIO_ODONTOLOGICO', 'GERIATRICO', 'ESTACIONAMIENTO', 'PATIO'],
    'OFICINA': ['OFICINA', 'CONSULTORIO', 'CEMENTERIO', 'ESCRIBANIA', 'OBRA_SOCIAL', 'SEGUROS', 'FUNDACION', 'MUNICIPALIDAD', 'SEDE_POLITICA'],
    'BANCO': ['CAJERO_AUTOMATICO', 'CAJERO', 'OFICINA', 'ESTACIONAMIENTO'],
    'LUGAR_DE_ESPARCIMIENTO': ['PLAZA', 'PARQUE', 'CANCHA'],
    'HOTEL': ['HOTEL', 'HOSTEL', 'HOSTAL', 'HOTEL_TRANSITORIO', 'ESTACIONAMIENTO', 'EDIFICIO'],
    'TRANSPORTE_PUBLICO_DE_PASAJEROS': ['COLECTIVO', 'TAXI', 'UBER'],
    'TRANSPORTE_OTROS': ['DELIVERY', 'TAXI', 'UBER','COLECTIVO', 'AUTO_RURAL', 'VIAS_FERREAS'],
    'EDIFICIO': ['EDIFICIO', 'HOTEL', 'DEPARTAMENTO', 'HALL', 'TERRAZA', 'SOTANO', 'COCHERA', 'GALERIA', 'PATIO', 'ESTACIONAMIENTO', 'OFICINA', 'PLAYA_DE_ESTACIONAMIENTO', 'GARAGE'],
    'OBRAS_EN_CONSTRUCCION': null, 
    'ESTABLECIMIENTO_PUBLICO': ['CARCEL_PENAL' , 'ESTACIONAMIENTO', 'HOGAR_DE_MENORES','INSTITUTO', 'COMEDORES', 'IGLESIA', 'IGLESIA_CATOLICA', 'PARROQUIA', 'TEMPLO_EVANGELISTA', 'MUSEO', 'CIC', 'CEMENTERIO', 'COMPLEJO','DEPOSITO', 'TERMINAL_DE_OMNIBUS', 'FUNDACION', 'VETERINARIA', 'OFICINA', 'TALLER', 'MUNICIPALIDAD'],
    'ESTABLECIMIENTO_PRIVADO': ['CARCEL_PENAL','FRACCIONADORA','INSTITUTO', 'INGENIO',  'EDIFICIO', 'HOGAR_DE_MENORES', 'COMEDORES', 'IGLESIA', 'IGLESIA_CATOLICA', 'PARROQUIA', 'TEMPLO_EVANGELISTA', 'MUSEO', 'CIC', 'CEMENTERIO', 'CLUB', 'GIMNASIO', 'CANCHA', 'LOCAL_BAILABLE', 'CASINO', 'SALON_DE_FIESTA', 'COMPLEJO', 'PARQUE_INDUSTRIAL', 'COMPLEJO','DEPOSITO', 'GALPON', 'ESTACIONAMIENTO', 'COCHERA', 'HOSTEL', 'HOSTAL', 'CONSTRUCTORA', 'FUNDACION', 'VETERINARIA', 'OFICINA', 'TALLER', 'LAVADERO_VEHICULOS'],
    'CAMPO': ['FINCA', 'CRIADERO', 'CASA', 'INGENIO', 'CRIADERO', 'CANAVERAL', 'POZO_DE_AGUA', 'SILO', 'DESCAMPADO', 'BALDIO', 'TERRENO_PRIVADO'],
    'PREDIO': ['FINCA', 'TERRENO_PRIVADO',  'GALPON', 'COMPLEJO', 'CLUB', 'MUNICIPALIDAD', 'DEPOSITO', 'INGENIO', 'CRIADERO', 'CANAVERAL', 'POZO_DE_AGUA', 'SILO', 'DESCAMPADO', 'BALDIO', 'TALLER', 'TALLER_MECANICO_DE_AUTOMOTORES', 'TALLER_MECANICO_DE_MOTOVEHICULOS', 'METALURGICA', 'CARPINTERIA', 'DESARMADERO', 'PARQUE_INDUSTRIAL', 'FRACCIONADORA', 'DISTRIBUIDORA', 'ESTACIONAMIENTO', 'PLAYA_DE_ESTACIONAMIENTO', 'CONCESIONARIO_DE_AUTOMOTORES', 'VENDEDOR/A_AMBULANTE', 'VIAS_FERREAS'],
    'LUGAR_PUBLICO': ['PLAZA', 'PARQUE', 'PLAZOLETA', 'PEATONAL', 'GALERIA', 'CLUB', 'PARADOR']
};
// Función para validar franja horaria
function esFranjaHorariaInvalida(hora, franja) {
    if (!hora || !franja) return false;
    const horaMatch = hora.match(/(\d{2}):(\d{2})/);
    if (!horaMatch) return false;
    const horaNum = horaMatch[1] + ':' + horaMatch[2];
    const franjaNorm = franja.toUpperCase().replace(/[_\(\)]/g, '').trim();
    let franjaKey = null;
    for (const key in FRANJAS_HORARIAS) {
        if (franjaNorm.includes(key)) {
            franjaKey = key;
            break;
        }
    }
    if (!franjaKey) return false;
    const rango = FRANJAS_HORARIAS[franjaKey];
    return horaNum < rango.inicio || horaNum > rango.fin;
}

// Función para validar combinación delito-modus
function esDelitoModusInvalido(delito, modus) {
    // Tratar valores vacíos o "N/A" como inválidos
    if (!delito || delito.trim() === '' || delito.toUpperCase().trim() === 'N/A') return true;
    if (!modus || modus.trim() === '' || modus.toUpperCase().trim() === 'N/A') return true;
    const delitoNorm = delito.toUpperCase().trim().replace(/\s+/g, '_').replace(/-/g, '_');
    const modusUpper = modus.toUpperCase().trim();
    let modusNorm = modusUpper.replace(/\s+/g, '_').replace(/-/g, '_');
    let delitoKey = delitoNorm;
    if (delitoNorm.includes('_') && /^\d+_/.test(delitoNorm)) {
        delitoKey = delitoNorm.split('_').slice(1).join('_');
    }
    const modusValidos = VALIDACIONES_DELITO_MODUS[delitoKey];
    if (!modusValidos) return false;
    if (modusUpper.includes('PIRANA')) {
        return !modusValidos.some(m => m.includes('PIRANA'));
    }
    return !modusValidos.includes(modusNorm);
}

// Función para validar lugar_hecho con detalle_lugar
function esLugarDetalleLugarInvalido(lugarHecho, detalleLugar) {
    if (!lugarHecho || !detalleLugar) return false;
    if (lugarHecho === '#NO_CONSTA') return true; // Solo #NO_CONSTA es error, #OTRO y NULL son válidos
    const lugarNorm = lugarHecho.toUpperCase().trim().replace(/\s+/g, '_');
    const detalleNorm = detalleLugar.toUpperCase().trim().replace(/\s+/g, '_');
    const detallesValidos = VALIDACIONES_LUGAR_DETALLE[lugarNorm];
    if (!detallesValidos) return false;
    if (detallesValidos === null) return false; // OBRAS_EN_CONSTRUCCION acepta cualquiera incluyendo #OTRO
    // Solo validar #NO_CONSTA y #OTRO si el lugar NO acepta cualquier detalle
    if (detalleLugar === '#NO_CONSTA' || detalleLugar === '#OTRO') return true;
    return !detallesValidos.includes(detalleNorm);
}

function normalizarDelitoKey(delito) {
    if (!delito) return '';
    const delitoNorm = delito.toUpperCase().trim().replace(/\s+/g, '_').replace(/-/g, '_');
    if (/^\d+_/.test(delitoNorm)) {
        return delitoNorm.split('_').slice(1).join('_');
    }
    return delitoNorm;
}

function tieneValorTexto(valor) {
    if (!valor) return false;
    const limpio = String(valor).trim();
    return limpio !== '' && limpio.toUpperCase() !== 'N/A';
}

function esElementoSustraidoFaltantePorDescripcion(delito, modus, elementoSustraido, descripcionElemento) {
    if (!tieneValorTexto(delito) || !tieneValorTexto(modus)) return false;
    const delitoKey = normalizarDelitoKey(delito);
    if (!delitoKey) return false;
    if (delitoKey.includes('HALLAZGO') || /189_?BIS/.test(delitoKey)) return false;

    const descripcion = String(descripcionElemento || '').trim();
    if (descripcion.length <= 6) return false;

    const elemento = String(elementoSustraido || '').trim();
    if (elemento !== '' && elemento !== '{}') return false;

    return true;
}

// Función para validar elemento sustraído en delitos de vehículos
function esElementoSustraidoInvalido(delito, modus, elementoSustraido, descripcionElemento) {
    if (!delito && !modus) return false;
    if (esElementoSustraidoFaltantePorDescripcion(delito, modus, elementoSustraido, descripcionElemento)) return true;

    const delitoUpper = (delito || '').toUpperCase();
    const modusUpper = (modus || '').toUpperCase();
    const elementoUpper = (elementoSustraido || '').toUpperCase();
    if (delitoUpper.includes('TENTATIVA')) return false;
    const esMotovehiculo = delitoUpper.includes('MOTOVEHICULO') || modusUpper.includes('MOTOVEHICULO');
    const esAutomotor = delitoUpper.includes('AUTOMOTOR') || modusUpper.includes('AUTOMOTOR');
    if (esMotovehiculo && !elementoUpper.includes('MOTOVEHICULO')) {
        return true;
    }
    if (esAutomotor && !elementoUpper.includes('AUTOMOTOR')) {
        return true;
    }
    return false;
}

// Función para validar arma en robo agravado
function esArmaInvalidaEnRoboAgravado(delito, armaUtilizada) {
    if (!delito) return false;
    const delitoUpper = delito.toUpperCase();
    const armaUpper = (armaUtilizada || '').toUpperCase();
    if (!delitoUpper.includes('ROBO_AGRAVADO') && !delitoUpper.includes('ROBO AGRAVADO')) {
        return false;
    }
    return armaUpper.includes('NINGUNA') || armaUpper.includes('NO_CONSTA');
}

// GET /api/mapa/registros - Obtener todos los registros con coordenadas
router.get('/registros', async (req, res) => {
    try {
        const { id_comisaria, id_regional, delito, modus_operandi, fecha_desde, fecha_hasta } = req.query;

        let query = `
            SELECT 
                h.id,
                h.id_comisaria,
                h.coord_x,
                h.coord_y,
                h.nro_imagen_sumario,
                h.id_allanamiento,
                h.delito_cometido,
                h.modus_operandi,
                h.fecha_delito,
                h.hora_delito,
                h.franja_horaria,
                h.direccion_hecho,
                h.lugar_hecho,
                h.detalle_lugar,
                h.elemento_sustraido,
                h.descripcion_elemento,
                h.arma_utilizada,
                h.mencionado,
                h.descripcion_causante,
                h.situacion_causante,
                h.hecho_resuelto,
                h.resuelto_por,
                h.vehiculos_utilizados,
                h.descripcion_vehiculos,
                h.reseña_hecho,
                h.fecha_registro,
                h.editado_manualmente,
                h.categoria_especial,
                h.jurisdiccion,
                h.cargado_por_nombre,
                h.es_colaborador,
                COALESCE(c.nombre, h.categoria_especial) as comisaria_nombre
            FROM hechos_qgis h
            LEFT JOIN comisarias c ON h.id_comisaria = c.id
            WHERE h.activo_en_dbf = 1 
            AND h.coord_x IS NOT NULL 
            AND h.coord_y IS NOT NULL
        `;

        const params = [];

        if (id_comisaria) {
            // Manejar múltiples comisarías (si viene como string separado por comas o array)
            const comisarias = Array.isArray(id_comisaria) 
                ? id_comisaria 
                : id_comisaria.split(',').map(id => id.trim());
            
            if (comisarias.length === 1) {
                query += ' AND h.id_comisaria = ?';
                params.push(comisarias[0]);
            } else {
                query += ` AND h.id_comisaria IN (${comisarias.map(() => '?').join(',')})`;
                params.push(...comisarias);
            }
        } else if (id_regional) {
            // Verificar si es una categoría especial (ABIGEATO o FINCAS)
            if (id_regional === 'ABIGEATO' || id_regional === 'FINCAS') {
                query += ' AND h.categoria_especial = ?';
                params.push(id_regional);
            } else {
                query += ' AND c.id_regional = ?';
                params.push(id_regional);
            }
        }

        if (delito) {
            // Manejar múltiples delitos (si viene como array o como string separado por comas)
            const delitos = Array.isArray(delito) 
                ? delito 
                : delito.split(',').map(d => d.trim());
            
            if (delitos.length === 1) {
                query += " AND UPPER(TRIM(REGEXP_REPLACE(h.delito_cometido, '^\\\\d+-', ''))) = ?";
                params.push(delitos[0].toUpperCase());
            } else if (delitos.length > 1) {
                query += ` AND UPPER(TRIM(REGEXP_REPLACE(h.delito_cometido, '^\\\\d+-', ''))) IN (${delitos.map(() => '?').join(',')})`;
                params.push(...delitos.map(d => d.toUpperCase()));
            }

            // Si es ESTAFA, forzar modalidad CUENTO_DEL_TIO
            if (delitos.some(d => d.toUpperCase().includes('ESTAFA'))) {
                query += ' AND h.modus_operandi = ?';
                params.push('CUENTO_DEL_TIO');
            }
        }

        if (modus_operandi && !delito?.toString().toUpperCase().includes('ESTAFA')) {
            // Manejar múltiples modalidades
            const modus = Array.isArray(modus_operandi) 
                ? modus_operandi 
                : modus_operandi.split(',').map(m => m.trim());
            
            if (modus.length === 1) {
                query += ' AND h.modus_operandi = ?';
                params.push(modus[0]);
            } else if (modus.length > 1) {
                query += ` AND h.modus_operandi IN (${modus.map(() => '?').join(',')})`;
                params.push(...modus);
            }
        }

        if (req.query.elemento_sustraido) {
            // Manejar múltiples elementos sustraídos
            const elementos = Array.isArray(req.query.elemento_sustraido) 
                ? req.query.elemento_sustraido 
                : req.query.elemento_sustraido.split(',').map(e => e.trim());
            
            if (elementos.length === 1) {
                query += ' AND h.elemento_sustraido LIKE ?';
                params.push(`%${elementos[0]}%`);
            } else if (elementos.length > 1) {
                const conditions = elementos.map(() => 'h.elemento_sustraido LIKE ?').join(' OR ');
                query += ` AND (${conditions})`;
                params.push(...elementos.map(e => `%${e}%`));
            }
        }

        if (fecha_desde) {
            query += ' AND h.fecha_delito_date >= ?';
            params.push(fecha_desde);
        }

        if (fecha_hasta) {
            query += ' AND h.fecha_delito_date <= ?';
            params.push(fecha_hasta);
        }

        query += ' ORDER BY h.fecha_delito_date DESC LIMIT 30000';

        const [rows] = await db.query(query, params);

        // Calcular tiene_errores para cada registro
        rows.forEach(row => {
            let tieneError = false;
            
            // Error básico: sin identificador válido
            if ((!row.nro_imagen_sumario || row.nro_imagen_sumario === '') && 
                (!row.id_allanamiento || row.id_allanamiento === '')) {
                tieneError = true;
            }
            
            // Error: sumario con formato incorrecto
            if (row.nro_imagen_sumario && row.nro_imagen_sumario !== '') {
                const sumarioUpper = row.nro_imagen_sumario.toUpperCase();
                if (!sumarioUpper.startsWith('D-') && !sumarioUpper.startsWith('A-') && 
                    !sumarioUpper.startsWith('EXCEL') && !sumarioUpper.startsWith('MEMORANDUM') && 
                    !sumarioUpper.startsWith('IMG.')) {
                    tieneError = true;
                }
            }
            
            // Error: allanamiento con formato incorrecto
            if (row.id_allanamiento && row.id_allanamiento !== '' && 
                row.id_allanamiento !== row.nro_imagen_sumario) {
                const allaUpper = row.id_allanamiento.toUpperCase();
                if (!allaUpper.startsWith('A-') && !allaUpper.startsWith('EXCEL') && 
                    !allaUpper.startsWith('MEMORANDUM') && !allaUpper.startsWith('IMG.A')) {
                    tieneError = true;
                }
            }
            
            // Error: sin fecha
            if (!row.fecha_delito || row.fecha_delito === '') {
                tieneError = true;
            }
            
            // Error: año 2024 (año anterior)
            if ((row.nro_imagen_sumario && (row.nro_imagen_sumario.endsWith('/2024') || row.nro_imagen_sumario.endsWith('-2024'))) ||
                (row.id_allanamiento && (row.id_allanamiento.endsWith('/2024') || row.id_allanamiento.endsWith('-2024')))) {
                tieneError = true;
            }
            
            // Error: delito-modus incompatible
            if (esDelitoModusInvalido(row.delito_cometido, row.modus_operandi)) {
                tieneError = true;
            }
            
            // Error: franja horaria incorrecta
            if (row.hora_delito && row.franja_horaria && 
                esFranjaHorariaInvalida(row.hora_delito, row.franja_horaria)) {
                tieneError = true;
            }
            
            // Error: elemento sustraído incorrecto
            if (esElementoSustraidoInvalido(row.delito_cometido, row.modus_operandi, row.elemento_sustraido, row.descripcion_elemento)) {
                tieneError = true;
            }
            
            // Error: falta arma en robo agravado
            if (esArmaInvalidaEnRoboAgravado(row.delito_cometido, row.arma_utilizada)) {
                tieneError = true;
            }
            
            // Error: lugar-detalle incompatible
            if (esLugarDetalleLugarInvalido(row.lugar_hecho, row.detalle_lugar)) {
                tieneError = true;
            }
            
            // Además calcular texto de tipo de error para mostrar en popups
            const tipos = [];
            if ((!row.nro_imagen_sumario || row.nro_imagen_sumario === '') && (!row.id_allanamiento || row.id_allanamiento === '')) {
                tipos.push('Sin identificador');
            } else {
                if (row.nro_imagen_sumario && row.nro_imagen_sumario !== '') {
                    const sumarioUpper = row.nro_imagen_sumario.toUpperCase();
                    if (!sumarioUpper.startsWith('D-') && !sumarioUpper.startsWith('A-') && 
                        !sumarioUpper.startsWith('EXCEL') && !sumarioUpper.startsWith('MEMORANDUM') && 
                        !sumarioUpper.startsWith('IMG.')) {
                        tipos.push('Formato sumario inválido');
                    }
                }
                if (row.id_allanamiento && row.id_allanamiento !== '' && row.id_allanamiento !== row.nro_imagen_sumario) {
                    const allaUpper = row.id_allanamiento.toUpperCase();
                    if (!allaUpper.startsWith('A-') && !allaUpper.startsWith('EXCEL') && 
                        !allaUpper.startsWith('MEMORANDUM') && !allaUpper.startsWith('IMG.A')) {
                        tipos.push('Formato allanamiento inválido');
                    }
                }
            }

            if (!row.fecha_delito || row.fecha_delito === '') {
                tipos.push('Sin fecha');
            }

            if ((row.nro_imagen_sumario && (row.nro_imagen_sumario.endsWith('/2024') || row.nro_imagen_sumario.endsWith('-2024'))) ||
                (row.id_allanamiento && (row.id_allanamiento.endsWith('/2024') || row.id_allanamiento.endsWith('-2024')))) {
                tipos.push('Registro de año anterior (2024)');
            }

            if (esDelitoModusInvalido(row.delito_cometido, row.modus_operandi)) {
                tipos.push('Delito-Modus incompatible');
            }

            if (row.hora_delito && row.franja_horaria && esFranjaHorariaInvalida(row.hora_delito, row.franja_horaria)) {
                tipos.push('Franja horaria incorrecta');
            }

            const faltaElemento = esElementoSustraidoFaltantePorDescripcion(
                row.delito_cometido,
                row.modus_operandi,
                row.elemento_sustraido,
                row.descripcion_elemento
            );
            if (faltaElemento) {
                tipos.push('Falta elemento sustraído');
            } else if (esElementoSustraidoInvalido(row.delito_cometido, row.modus_operandi, row.elemento_sustraido, row.descripcion_elemento)) {
                tipos.push('Elemento sustraído incorrecto');
            }

            if (esArmaInvalidaEnRoboAgravado(row.delito_cometido, row.arma_utilizada)) {
                tipos.push('Arma no declarada en Robo Agravado');
            }

            if (esLugarDetalleLugarInvalido(row.lugar_hecho, row.detalle_lugar)) {
                tipos.push('Clasificación del lugar incorrecta');
            }

            row.tipo_error = tipos.join(', ');
            row.tiene_errores = tieneError ? 1 : 0;
        });

        // Convertir a formato GeoJSON
        const geojson = {
            type: 'FeatureCollection',
            features: rows.map(row => ({
                type: 'Feature',
                geometry: {
                    type: 'Point',
                    coordinates: [parseFloat(row.coord_x), parseFloat(row.coord_y)]
                },
                properties: {
                    id: row.id,
                    sumario: row.nro_imagen_sumario,
                    allanamiento: row.id_allanamiento,
                    delito: limpiarDelito(row.delito_cometido),
                    modus_operandi: row.modus_operandi,
                    
                    fecha: row.fecha_delito,
                    fecha_registro: row.fecha_registro,
                    hora: row.hora_delito,
                    direccion_hecho: row.direccion_hecho,
                    lugar: row.lugar_hecho,
                    detalle_lugar: row.detalle_lugar,
                    elemento_sustraido: row.elemento_sustraido,
                    descripcion_elemento: row.descripcion_elemento,
                    detalle_elemento_secuestrado_1: row.detalle_elemento_secuestrado_1,
                    detalle_elemento_secuestrado_2: row.detalle_elemento_secuestrado_2,
                    detalle_elemento_secuestrado_3: row.detalle_elemento_secuestrado_3,
                    franja_horaria: row.franja_horaria,
                    arma: row.arma_utilizada,
                    mencionado: row.mencionado,
                    descripcion_causante: row.descripcion_causante,
                    situacion_causante: row.situacion_causante,
                    resuelto: row.hecho_resuelto,
                    resuelto_por: row.resuelto_por,
                    vehiculos: row.vehiculos_utilizados,
                    descripcion_vehiculos: row.descripcion_vehiculos,
                    comisaria: row.comisaria_nombre,
                    jurisdiccion: row.jurisdiccion,
                    reseña_hecho: row.reseña_hecho,
                    editado_manualmente: row.editado_manualmente,
                    tiene_errores: row.tiene_errores,
                    tipo_error: row.tipo_error || null,
                    cargado_por_nombre: row.cargado_por_nombre || null,
                    es_colaborador: row.es_colaborador || 0
                }
            }))
        };

        res.json(geojson);
    } catch (error) {
        console.error('Error obteniendo registros del mapa:', error);
        res.status(500).json({ error: 'Error obteniendo datos del mapa' });
    }
});

// GET /api/mapa/buscar-hecho?q=D-123 - Búsqueda typeahead por sumario/allanamiento (sin filtro de comisaría)
router.get('/buscar-hecho', async (req, res) => {
    try {
        const { q } = req.query;
        if (!q || q.trim().length < 2) return res.json([]);

        const termino = q.trim();
        const [rows] = await db.query(`
            SELECT
                h.id,
                h.id_comisaria,
                h.coord_x,
                h.coord_y,
                h.nro_imagen_sumario,
                h.id_allanamiento,
                h.delito_cometido,
                h.modus_operandi,
                h.fecha_delito,
                h.hora_delito,
                h.franja_horaria,
                h.direccion_hecho,
                h.lugar_hecho,
                h.detalle_lugar,
                h.hecho_resuelto,
                h.resuelto_por,
                h.elemento_sustraido,
                h.descripcion_elemento,
                h.arma_utilizada,
                h.mencionado,
                h.descripcion_causante,
                h.vehiculos_utilizados,
                h.descripcion_vehiculos,
                h.reseña_hecho,
                h.fecha_registro,
                h.editado_manualmente,
                h.jurisdiccion,
                COALESCE(c.nombre, h.categoria_especial) as comisaria_nombre
            FROM hechos_qgis h
            LEFT JOIN comisarias c ON h.id_comisaria = c.id
            WHERE h.activo_en_dbf = 1
              AND h.coord_x IS NOT NULL
              AND h.coord_y IS NOT NULL
              AND (
                h.nro_imagen_sumario LIKE ?
                OR h.id_allanamiento LIKE ?
              )
            ORDER BY h.fecha_delito_date DESC
            LIMIT 15
        `, [`%${termino}%`, `%${termino}%`]);

        const features = rows.map(row => ({
            type: 'Feature',
            geometry: { type: 'Point', coordinates: [parseFloat(row.coord_x), parseFloat(row.coord_y)] },
            properties: {
                id: row.id,
                sumario: row.nro_imagen_sumario,
                allanamiento: row.id_allanamiento,
                delito: limpiarDelito(row.delito_cometido),
                modus_operandi: row.modus_operandi,
                fecha: row.fecha_delito,
                fecha_registro: row.fecha_registro,
                hora: row.hora_delito,
                franja_horaria: row.franja_horaria,
                direccion_hecho: row.direccion_hecho,
                lugar: row.lugar_hecho,
                detalle_lugar: row.detalle_lugar,
                resuelto: row.hecho_resuelto,
                resuelto_por: row.resuelto_por,
                elemento_sustraido: row.elemento_sustraido,
                descripcion_elemento: row.descripcion_elemento,
                arma: row.arma_utilizada,
                mencionado: row.mencionado,
                descripcion_causante: row.descripcion_causante,
                vehiculos: row.vehiculos_utilizados,
                descripcion_vehiculos: row.descripcion_vehiculos,
                comisaria: row.comisaria_nombre,
                jurisdiccion: row.jurisdiccion,
                reseña_hecho: row.reseña_hecho,
                editado_manualmente: row.editado_manualmente,
                // Tipo de error calculado para mostrar en popups
                tipo_error: (() => {
                    const tipos = [];
                    if ((!row.nro_imagen_sumario || row.nro_imagen_sumario === '') && (!row.id_allanamiento || row.id_allanamiento === '')) {
                        tipos.push('Sin identificador');
                    } else {
                        if (row.nro_imagen_sumario && row.nro_imagen_sumario !== '') {
                            const sumarioUpper = row.nro_imagen_sumario.toUpperCase();
                            if (!sumarioUpper.startsWith('D-') && !sumarioUpper.startsWith('A-') && 
                                !sumarioUpper.startsWith('EXCEL') && !sumarioUpper.startsWith('MEMORANDUM') && 
                                !sumarioUpper.startsWith('IMG.')) {
                                tipos.push('Formato sumario inválido');
                            }
                        }
                        if (row.id_allanamiento && row.id_allanamiento !== '' && row.id_allanamiento !== row.nro_imagen_sumario) {
                            const allaUpper = row.id_allanamiento.toUpperCase();
                            if (!allaUpper.startsWith('A-') && !allaUpper.startsWith('EXCEL') && 
                                !allaUpper.startsWith('MEMORANDUM') && !allaUpper.startsWith('IMG.A')) {
                                tipos.push('Formato allanamiento inválido');
                            }
                        }
                    }
                    if (!row.fecha_delito || row.fecha_delito === '') tipos.push('Sin fecha');
                    if ((row.nro_imagen_sumario && (row.nro_imagen_sumario.endsWith('/2024') || row.nro_imagen_sumario.endsWith('-2024'))) ||
                        (row.id_allanamiento && (row.id_allanamiento.endsWith('/2024') || row.id_allanamiento.endsWith('-2024')))) {
                        tipos.push('Registro de año anterior (2024)');
                    }
                    if (esDelitoModusInvalido(row.delito_cometido, row.modus_operandi)) tipos.push('Delito-Modus incompatible');
                    if (row.hora_delito && row.franja_horaria && esFranjaHorariaInvalida(row.hora_delito, row.franja_horaria)) tipos.push('Franja horaria incorrecta');
                    const faltaElemento = esElementoSustraidoFaltantePorDescripcion(row.delito_cometido, row.modus_operandi, row.elemento_sustraido, row.descripcion_elemento);
                    if (faltaElemento) tipos.push('Falta elemento sustraído');
                    else if (esElementoSustraidoInvalido(row.delito_cometido, row.modus_operandi, row.elemento_sustraido, row.descripcion_elemento)) tipos.push('Elemento sustraído incorrecto');
                    if (esArmaInvalidaEnRoboAgravado(row.delito_cometido, row.arma_utilizada)) tipos.push('Arma no declarada en Robo Agravado');
                    if (esLugarDetalleLugarInvalido(row.lugar_hecho, row.detalle_lugar)) tipos.push('Clasificación del lugar incorrecta');
                    return tipos.join(', ');
                })()
            }
        }));

        res.json(features);
    } catch (error) {
        console.error('Error en buscar-hecho:', error);
        res.status(500).json({ error: 'Error buscando hecho' });
    }
});

// GET /api/mapa/delitos - Obtener lista de delitos para filtro
router.get('/delitos', async (req, res) => {
    try {
        const [rows] = await db.query(`
            SELECT DISTINCT delito_cometido 
            FROM hechos_qgis 
            WHERE activo_en_dbf = 1 
            AND delito_cometido IS NOT NULL 
            AND delito_cometido != ''
            AND delito_cometido REGEXP '^[0-9]+-'
            AND delito_cometido != 'NO CONSTA'
            ORDER BY delito_cometido
        `);
        res.json(rows.map(r => limpiarDelito(r.delito_cometido)));
    } catch (error) {
        console.error('Error obteniendo delitos:', error);
        res.status(500).json({ error: 'Error obteniendo lista de delitos' });
    }
});

// GET /api/mapa/modus-operandi/:delito - Obtener modus operandi según delito
router.get('/modus-operandi/:delito', async (req, res) => {
    try {
        const { delito } = req.params;
        
        // Mapa de validación delito-modus operandi (solo ROBO/HURTO y tentativas)
        const VALIDACIONES_DELITO_MODUS = {
            'HURTO': ['PUNGA', 'MECHERA', 'OPORTUNISTA', 'HURTO_MOTOVEHICULO', 'HURTO_AUTOMOTOR', 'ESCALAMIENTO', 'INHIBIDOR_ALARMAS', 'VIUDA_NEGRA'],
            'TENTATIVA_DE_HURTO': ['PUNGA', 'MECHERA', 'OPORTUNISTA', 'HURTO_MOTOVEHICULO', 'HURTO_AUTOMOTOR', 'ESCALAMIENTO', 'INHIBIDOR_ALARMAS', 'VIUDA_NEGRA'],
            'TENTATIVAS_DE_HURTO': ['PUNGA', 'MECHERA', 'OPORTUNISTA', 'HURTO_MOTOVEHICULO', 'HURTO_AUTOMOTOR', 'ESCALAMIENTO', 'INHIBIDOR_ALARMAS', 'VIUDA_NEGRA'],
            'ROBO': ['ARREBATO', 'ROBO_MOTOVEHICULO','ROBO_TRANSFORMADORES_(EDET)', 'ROBO_AUTOMOTOR', 'PIRANA (4 O MAS DELINCUENTES)', 'CLAVERO_AUTOS', 'BOQUETERO', 'ROMPE_VIDRIO', 'OPORTUNISTA', 'ESCRUCHE', 'SALIDERA'],
            'TENTATIVA_DE_ROBO': ['ARREBATO', 'ROBO_MOTOVEHICULO', 'ROBO_TRANSFORMADORES_(EDET)', 'ROBO_AUTOMOTOR', 'PIRANA (4 O MAS DELINCUENTES)', 'CLAVERO_AUTOS', 'BOQUETERO', 'ROMPE_VIDRIO', 'OPORTUNISTA', 'ESCRUCHE', 'SALIDERA'],
            'TENTATIVAS_DE_ROBO': ['ARREBATO', 'ROBO_MOTOVEHICULO', 'ROBO_TRANSFORMADORES_(EDET)', 'ROBO_AUTOMOTOR', 'PIRANA (4 O MAS DELINCUENTES)', 'CLAVERO_AUTOS', 'BOQUETERO', 'ROMPE_VIDRIO', 'OPORTUNISTA', 'ESCRUCHE', 'SALIDERA'],
            'ROBO_AGRAVADO': ['ASALTANTE', 'ASALTANTES_EN_BANDA', 'ENTRADERA', 'ARIETE'],
            'TENTATIVA_DE_ROBO_AGRAVADO': ['ASALTANTE', 'ASALTANTES_EN_BANDA', 'ENTRADERA', 'ARIETE'],
            'TENTATIVAS_DE_ROBO_AGRAVADO': ['ASALTANTE', 'ASALTANTES_EN_BANDA', 'ENTRADERA', 'ARIETE']
        };

        // Limpiar el delito (quitar prefijos numéricos como "010-", "020-", etc.)
        const delitoLimpio = delito.replace(/^\d+-/, '');
        
        const modusPermitidos = VALIDACIONES_DELITO_MODUS[delitoLimpio];
        
        if (modusPermitidos) {
            res.json(modusPermitidos);
        } else {
            res.json([]);
        }
    } catch (error) {
        console.error('Error obteniendo modus operandi:', error);
        res.status(500).json({ error: 'Error obteniendo modus operandi' });
    }
});

// GET /api/mapa/elementos-sustraidos - Obtener lista de elementos sustraídos
router.get('/elementos-sustraidos', async (req, res) => {
    try {
        const [elementos] = await db.execute(
            `SELECT DISTINCT elemento_sustraido 
             FROM hechos_qgis 
             WHERE elemento_sustraido IS NOT NULL 
               AND elemento_sustraido != '' 
               AND elemento_sustraido != '{}' 
               AND activo_en_dbf = 1
             ORDER BY elemento_sustraido`
        );
        
        // Separar por comas y eliminar duplicados
        const elementosSet = new Set();
        
        elementos.forEach(e => {
            const valor = e.elemento_sustraido;
            // Separar por comas
            if (valor.includes(',')) {
                valor.split(',').forEach(item => {
                    const limpio = item.trim().replace(/[{}]/g, '');
                    if (limpio) {
                        elementosSet.add(limpio);
                    }
                });
            } else {
                const limpio = valor.trim().replace(/[{}]/g, '');
                if (limpio) {
                    elementosSet.add(limpio);
                }
            }
        });
        
        // Convertir a array, filtrar elementos no deseados y ordenar
        const elementosUnicos = Array.from(elementosSet)
            .filter(elemento => elemento !== '#NO_CONSTA' && elemento !== '#OTROS')
            .sort();
        res.json(elementosUnicos);
    } catch (error) {
        console.error('Error obteniendo elementos sustraídos:', error);
        res.status(500).json({ error: 'Error obteniendo elementos sustraídos' });
    }
});

// GET /api/mapa/regionales - Obtener regionales con registros con coordenadas + categorías especiales
router.get('/regionales', async (req, res) => {
    try {
        // Obtener regionales normales
        const [rows] = await db.query(`
            SELECT DISTINCT r.*
            FROM regionales r
            INNER JOIN comisarias c ON c.id_regional = r.id_regional
            INNER JOIN hechos_qgis h ON h.id_comisaria = c.id
            WHERE h.activo_en_dbf = 1 
            AND h.coord_x IS NOT NULL 
            AND h.coord_y IS NOT NULL
            AND c.activa = 1
            ORDER BY r.nombre_regional
        `);

        // Agregar categorías especiales si tienen registros
        const [abigeato] = await db.query(`
            SELECT COUNT(*) as count 
            FROM hechos_qgis 
            WHERE categoria_especial = 'ABIGEATO' 
            AND activo_en_dbf = 1 
            AND coord_x IS NOT NULL 
            AND coord_y IS NOT NULL
        `);

        const [fincas] = await db.query(`
            SELECT COUNT(*) as count 
            FROM hechos_qgis 
            WHERE categoria_especial = 'FINCAS' 
            AND activo_en_dbf = 1 
            AND coord_x IS NOT NULL 
            AND coord_y IS NOT NULL
        `);

        const resultado = [...rows];

        if (abigeato[0].count > 0) {
            resultado.push({ id_regional: 'ABIGEATO', nombre_regional: 'Abigeato' });
        }

        if (fincas[0].count > 0) {
            resultado.push({ id_regional: 'FINCAS', nombre_regional: 'Fincas' });
        }

        res.json(resultado);
    } catch (error) {
        console.error('Error obteniendo regionales:', error);
        res.status(500).json({ error: 'Error obteniendo regionales' });
    }
});

// GET /api/mapa/comisarias - Obtener comisarías con registros con coordenadas
router.get('/comisarias', async (req, res) => {
    try {
        const { id_regional } = req.query;
        
        let query = `
            SELECT DISTINCT c.*
            FROM comisarias c
            INNER JOIN hechos_qgis h ON h.id_comisaria = c.id
            WHERE h.activo_en_dbf = 1 
            AND h.coord_x IS NOT NULL 
            AND h.coord_y IS NOT NULL
            AND c.activa = 1
        `;
        
        const params = [];
        if (id_regional) {
            query += ' AND c.id_regional = ?';
            params.push(id_regional);
        }
        
        query += ' ORDER BY c.nombre';
        
        const [rows] = await db.query(query, params);
        res.json(rows);
    } catch (error) {
        console.error('Error obteniendo comisarías:', error);
        res.status(500).json({ error: 'Error obteniendo comisarías' });
    }
});

// PUT /api/mapa/actualizar-coordenadas - Actualizar coordenadas de un punto
router.put('/actualizar-coordenadas', async (req, res) => {
    try {
        const { id, coord_x, coord_y } = req.body;

        if (!id || !coord_x || !coord_y) {
            return res.status(400).json({ error: 'Faltan datos requeridos' });
        }

        const query = `
            UPDATE hechos_qgis 
            SET coord_x = ?, 
                coord_y = ?, 
                editado_manualmente = 1
            WHERE id = ?
        `;

        await db.query(query, [coord_x, coord_y, id]);

        res.json({ success: true, message: 'Coordenadas actualizadas correctamente' });
    } catch (error) {
        console.error('Error actualizando coordenadas:', error);
        res.status(500).json({ error: 'Error actualizando coordenadas' });
    }
});

// PUT /api/mapa/actualizar-registro - Actualizar cualquier campo de un registro
router.put('/actualizar-registro', async (req, res) => {
    try {
        const { id, campo, valor } = req.body;

        if (!id || !campo) {
            return res.status(400).json({ error: 'Faltan datos requeridos' });
        }

        // Lista de campos editables desde la tabla de atributos
        const camposPermitidos = [
            'id_comisaria', 'categoria_especial', 'nro_imagen_sumario', 'id_allanamiento',
            'jurisdiccion_allanamiento', 'dependencia_allanamiento', 'jurisdiccion', 'dependencia',
            'fecha_delito', 'fecha_delito_date', 'mes_delito', 'dia_delito', 'hora_delito',
            'franja_horaria', 'es_zona_urbana', 'direccion_hecho', 'lugar_hecho', 'detalle_lugar',
            'delito_cometido', 'modus_operandi', 'vehiculos_utilizados', 'descripcion_vehiculos',
            'arma_utilizada', 'detalle_arma', 'elemento_sustraido', 'descripcion_elemento',
            'reseña_hecho', 'coord_x', 'coord_y', 'sexo_victima', 'edad_victima', 'nombre_victima',
            'dni_victima', 'domicilio_victima', 'nombre_denunciante', 'dni_denunciante',
            'edad_denunciante', 'vinculo_denunciante_victima', 'sexo_denunciante',
            'domicilio_denunciante', 'mencionado', 'alias_causante', 'sexo_causante',
            'edad_causante', 'dni_causante', 'domicilio_causante', 'descripcion_causante',
            'nombre_causante', 'hecho_resuelto', 'fecha_allanamiento', 'hora_allanamiento',
            'mes_allanamiento', 'direccion_allanamiento', 'detalle_lugar_allanamiento',
            'descripcion_allanamiento', 'dependencia_a_cargo', 'detalle_elementos_secu',
            'elemento_secuestrado', 'detalle_elemento_secuestrado_1',
            'detalle_elemento_secuestrado_2', 'detalle_elemento_secuestrado_3',
            'situacion_causante', 'breve_descripcion_allanamiento', 'activo_en_dbf',
            'editado_manualmente', 'fecha_registro', 'fecha_modificacion', 'resuelto_por'
        ];

        if (!camposPermitidos.includes(campo)) {
            return res.status(400).json({ error: 'Campo no permitido' });
        }

        const query = `
            UPDATE hechos_qgis 
            SET ${campo} = ?, 
                editado_manualmente = 1
            WHERE id = ?
        `;

        await db.query(query, [valor, id]);

        res.json({ success: true, message: 'Campo actualizado correctamente' });
    } catch (error) {
        console.error('Error actualizando registro:', error);
        res.status(500).json({ error: 'Error actualizando registro' });
    }
});

// GET /api/mapa/dependencias-registro - Obtener todas las dependencias para registro de denuncias (comisarías + dependencias adicionales)
router.get('/dependencias-registro', async (req, res) => {
    try {
        // Obtener comisarías activas
        const [comisarias] = await db.query(`
            SELECT 
                id,
                nombre,
                'COMISARIA' as tipo
            FROM comisarias 
            WHERE activa = 1 
            ORDER BY nombre
        `);

        // Obtener dependencias adicionales activas
        const [dependenciasAdicionales] = await db.query(`
            SELECT 
                id,
                nombre,
                'DEPENDENCIA_ADICIONAL' as tipo
            FROM dependencias_adicionales 
            WHERE activa = 1 
            ORDER BY nombre
        `);

        // Combinar ambas listas
        const todasDependencias = [
            ...comisarias,
            ...dependenciasAdicionales
        ];

        res.json(todasDependencias);
    } catch (error) {
        console.error('Error obteniendo dependencias para registro:', error);
        res.status(500).json({ error: 'Error obteniendo dependencias para registro' });
    }
});

// POST /api/mapa/guardar-dependencia - Editar directamente el KML de jurisdicciones
router.post('/guardar-dependencia', async (req, res) => {
    try {
        const { originalName, nombre, telefono, domicilio, lat, lng } = req.body || {};
        if (!originalName && !(lat && lng)) {
            return res.status(400).json({ error: 'Falta originalName o lat/lng para identificar la dependencia' });
        }

        const kmlPath = path.join(__dirname, '..', 'public', 'jurisdicciones.kml');
        let kml = fs.readFileSync(kmlPath, 'utf8');

        // Buscar Placemark por coordenadas (coordenadas en KML son lon,lat,0)
        const targetLng = (typeof lng !== 'undefined' && lng !== null) ? parseFloat(lng) : null;
        const targetLat = (typeof lat !== 'undefined' && lat !== null) ? parseFloat(lat) : null;

        const coordMatchStr = (targetLng !== null && targetLat !== null)
            ? `${targetLng.toFixed(4)},${targetLat.toFixed(4)}`
            : null;

        // Buscar todos los placemarks
        const placemarkRegex = /<Placemark>[\s\S]*?<\/Placemark>/gi;
        const matches = kml.match(placemarkRegex) || [];
        let updated = false;
        for (let placemark of matches) {
            const hasCoord = coordMatchStr && placemark.indexOf(coordMatchStr) !== -1;
            const hasName = originalName && placemark.indexOf(`<name>${originalName}`) !== -1;
            if (hasCoord || hasName) {
                let newPlacemark = placemark;

                // Replace <name>...</name>
                if (typeof nombre === 'string') {
                    newPlacemark = newPlacemark.replace(/<name>[\s\S]*?<\/name>/i, `<name>${escapeXml(nombre)}</name>`);
                }

                // Replace ExtendedData DOMICILO value
                if (typeof domicilio === 'string') {
                    if (/Data name="DOMICILO">[\s\S]*?<value>[\s\S]*?<\/value>/i.test(newPlacemark)) {
                        newPlacemark = newPlacemark.replace(/(<Data name="DOMICILO">[\s\S]*?<value>)[\s\S]*?(<\/value>[\s\S]*?<\/Data>)/i, `$1${escapeXml(domicilio)}$2`);
                    } else {
                        // intentar insertar dentro de <ExtendedData>
                        newPlacemark = newPlacemark.replace(/<ExtendedData>([\s\S]*?)<\/ExtendedData>/i, function(_, inner) {
                            return `<ExtendedData>${inner}\n  <Data name="DOMICILO">\n    <value>${escapeXml(domicilio)}</value>\n  </Data>\n</ExtendedData>`;
                        });
                    }
                }

                // Replace ExtendedData TELEFONO value
                if (typeof telefono === 'string') {
                    if (/Data name="TELEFONO">[\s\S]*?<value>[\s\S]*?<\/value>/i.test(newPlacemark)) {
                        newPlacemark = newPlacemark.replace(/(<Data name="TELEFONO">[\s\S]*?<value>)[\s\S]*?(<\/value>[\s\S]*?<\/Data>)/i, `$1${escapeXml(telefono)}$2`);
                    } else {
                        newPlacemark = newPlacemark.replace(/<ExtendedData>([\s\S]*?)<\/ExtendedData>/i, function(_, inner) {
                            return `<ExtendedData>${inner}\n  <Data name="TELEFONO">\n    <value>${escapeXml(telefono)}</value>\n  </Data>\n</ExtendedData>`;
                        });
                    }
                }

                // Update description CDATA if present (try to replace DOMICILO: ... TELEFONO: ... lines)
                if (typeof domicilio === 'string' || typeof telefono === 'string') {
                    newPlacemark = newPlacemark.replace(/<description>\s*<!\[CDATA\[[\s\S]*?\]\]>\s*<\/description>/i, function(match) {
                        let desc = match;
                        // extract inner cdata
                        const innerMatch = match.match(/<!\[CDATA\[([\s\S]*?)\]\]>/i);
                        let inner = innerMatch ? innerMatch[1] : '';
                        // Replace DOMICILO and TELEFONO lines if exist
                        if (typeof domicilio === 'string') {
                            if (/DOMICILO:\s*/i.test(inner)) {
                                inner = inner.replace(/(DOMICILO:\s*)([^<\n\r]*)/i, `$1${domicilio}`);
                            } else {
                                inner += `DOMICILO: ${domicilio}\\n`;
                            }
                        }
                        if (typeof telefono === 'string') {
                            if (/TELEFONO:\s*/i.test(inner)) {
                                inner = inner.replace(/(TELEFONO:\s*)([^<\n\r]*)/i, `$1${telefono}`);
                            } else {
                                inner += `TELEFONO: ${telefono}\\n`;
                            }
                        }
                        return `<description><![CDATA[${inner}]]></description>`;
                    });
                }

                // Replace original placemark in kml
                kml = kml.replace(placemark, newPlacemark);
                updated = true;
                break;
            }
        }

        if (!updated) {
            return res.status(404).json({ error: 'No se encontró la dependencia en el KML' });
        }

        // Guardar archivo
        fs.writeFileSync(kmlPath, kml, 'utf8');
        return res.json({ success: true, message: 'KML actualizado' });
    } catch (error) {
        console.error('Error guardando dependencia en KML:', error);
        res.status(500).json({ error: 'Error guardando dependencia' });
    }
});

function escapeXml(unsafe) {
    if (unsafe === null || typeof unsafe === 'undefined') return '';
    return String(unsafe)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&apos;');
}

// ========== DETECCIÓN DE HECHOS EN RADIO DE 500M - MES ACTUAL ==========

// Fórmula Haversine para calcular distancia en metros entre dos coordenadas GPS
function haversineMetros(lat1, lon1, lat2, lon2) {
    const R = 6371000;
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLon = (lon2 - lon1) * Math.PI / 180;
    const a = Math.sin(dLat/2) * Math.sin(dLat/2) +
              Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
              Math.sin(dLon/2) * Math.sin(dLon/2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
    return R * c;
}

// DBSCAN: detecta grupos de hechos en radio configurable con ventana acotada
router.get('/alertas-proximidad', async (req, res) => {
    try {
        const radioMetros = parseInt(req.query.radio) || 150;
        const minimoHechos = parseInt(req.query.minimo) || 2;
        const { desde, hasta } = req.query;
        const periodoSolicitado = String(req.query.periodo || '').toLowerCase() === 'semana_actual'
            ? 'semana_actual'
            : 'ultimas_2_semanas';
        const MAX_DIAS_ALERTAS = 14;

        const parseFechaISO = (valor) => {
            const texto = String(valor || '').trim();
            if (!/^\d{4}-\d{2}-\d{2}$/.test(texto)) return null;
            const [anio, mes, dia] = texto.split('-').map(Number);
            const fecha = new Date(anio, mes - 1, dia);
            if (Number.isNaN(fecha.getTime())) return null;
            if (fecha.getFullYear() !== anio || fecha.getMonth() !== (mes - 1) || fecha.getDate() !== dia) return null;
            return fecha;
        };

        const formatearFechaISO = (fecha) => {
            const anio = fecha.getFullYear();
            const mes = String(fecha.getMonth() + 1).padStart(2, '0');
            const dia = String(fecha.getDate()).padStart(2, '0');
            return `${anio}-${mes}-${dia}`;
        };

        const hoy = new Date();
        const hoySinHora = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate());
        const fechaDesdeEntrada = parseFechaISO(desde);
        const fechaHastaEntrada = parseFechaISO(hasta);

        let fechaDesdeAplicada;
        let fechaHastaAplicada;
        let rangoRecortado = false;

        if (fechaDesdeEntrada || fechaHastaEntrada) {
            fechaHastaAplicada = fechaHastaEntrada ? new Date(fechaHastaEntrada) : new Date(hoySinHora);
            if (fechaHastaAplicada > hoySinHora) {
                fechaHastaAplicada = new Date(hoySinHora);
                rangoRecortado = true;
            }

            if (fechaDesdeEntrada) {
                fechaDesdeAplicada = new Date(fechaDesdeEntrada);
            } else {
                fechaDesdeAplicada = new Date(fechaHastaAplicada);
                fechaDesdeAplicada.setDate(fechaHastaAplicada.getDate() - (MAX_DIAS_ALERTAS - 1));
                rangoRecortado = true;
            }

            if (fechaDesdeAplicada > fechaHastaAplicada) {
                const aux = fechaDesdeAplicada;
                fechaDesdeAplicada = fechaHastaAplicada;
                fechaHastaAplicada = aux;
                rangoRecortado = true;
            }

            const minDesdePermitida = new Date(fechaHastaAplicada);
            minDesdePermitida.setDate(fechaHastaAplicada.getDate() - (MAX_DIAS_ALERTAS - 1));
            if (fechaDesdeAplicada < minDesdePermitida) {
                fechaDesdeAplicada = minDesdePermitida;
                rangoRecortado = true;
            }
        } else if (periodoSolicitado === 'semana_actual') {
            fechaHastaAplicada = new Date(hoySinHora);
            fechaDesdeAplicada = new Date(hoySinHora);
            const diaSemana = hoySinHora.getDay();
            const diasDesdeLunes = diaSemana === 0 ? 6 : diaSemana - 1;
            fechaDesdeAplicada.setDate(hoySinHora.getDate() - diasDesdeLunes);
        } else {
            fechaHastaAplicada = new Date(hoySinHora);
            fechaDesdeAplicada = new Date(hoySinHora);
            fechaDesdeAplicada.setDate(hoySinHora.getDate() - (MAX_DIAS_ALERTAS - 1));
        }

        const fechaDesdeSql = formatearFechaISO(fechaDesdeAplicada);
        const fechaHastaSql = formatearFechaISO(fechaHastaAplicada);

        // Construir condiciones dinámicas
        const params = [];
        const whereFecha = 'AND h.fecha_delito_date BETWEEN ? AND ?';
        params.push(fechaDesdeSql, fechaHastaSql);

        // Procesar filtro de comisarías (nuevo)
        let whereComisaria = '';
        const comisariasParam = req.query.comisarias;
        if (comisariasParam) {
            const ids = Array.isArray(comisariasParam) 
                ? comisariasParam.map(id => String(id).trim()).filter(Boolean)
                : String(comisariasParam).split(',').map(id => id.trim()).filter(Boolean);
            if (ids.length === 1) {
                whereComisaria = 'AND h.id_comisaria = ?';
                params.push(ids[0]);
            } else if (ids.length > 1) {
                whereComisaria = `AND h.id_comisaria IN (${ids.map(() => '?').join(',')})`;
                params.push(...ids);
            }
        }

        // Procesar filtro de regional (nuevo)
        let whereRegional = '';
        const regionalParam = req.query.regional;
        if (regionalParam && !comisariasParam) {
            // Solo aplicar regional si NO hay comisarías específicas
            whereRegional = 'AND c.id_regional = ?';
            params.push(String(regionalParam).trim());
        }

        const [hechos] = await db.execute(`
            SELECT
                h.id,
                CAST(h.coord_y AS DECIMAL(10,8)) as lat,
                CAST(h.coord_x AS DECIMAL(11,8)) as lng,
                h.delito_cometido,
                h.modus_operandi,
                h.fecha_delito,
                h.hora_delito,
                h.franja_horaria,
                h.nro_imagen_sumario,
                h.id_allanamiento,
                h.direccion_hecho,
                h.lugar_hecho,
                h.detalle_lugar,
                h.elemento_sustraido,
                h.descripcion_elemento,
                h.detalle_elemento_secuestrado_1,
                h.detalle_elemento_secuestrado_2,
                h.detalle_elemento_secuestrado_3,
                h.arma_utilizada,
                h.hecho_resuelto,
                h.resuelto_por,
                h.reseña_hecho,
                h.id_comisaria,
                COALESCE(c.nombre, h.categoria_especial) as comisaria_nombre
            FROM hechos_qgis h
            LEFT JOIN comisarias c ON h.id_comisaria = c.id
            WHERE h.coord_x IS NOT NULL
              AND h.coord_y IS NOT NULL
              AND h.coord_x != 0
              AND h.coord_y != 0
              AND h.activo_en_dbf = 1
              ${whereFecha}
              ${whereComisaria}
              ${whereRegional}
        `, params);

        const mes = `${fechaDesdeSql} al ${fechaHastaSql}`;

        const hechosFiltrados = (hechos || []).filter(h => !esDelitoExcluidoAlertas(h.delito_cometido));

        if (!hechosFiltrados || hechosFiltrados.length === 0) {
            return res.json({
                grupos: [],
                total: 0,
                mes,
                periodo: periodoSolicitado,
                desde: fechaDesdeSql,
                hasta: fechaHastaSql,
                rango_recortado: rangoRecortado
            });
        }

        // Filtrar y mapear puntos válidos
        const puntos = hechosFiltrados.map(h => ({
            id: h.id,
            lat: parseFloat(h.lat),
            lng: parseFloat(h.lng),
            delito: limpiarDelito(h.delito_cometido),
            modus: h.modus_operandi,
            fecha: h.fecha_delito,
            hora: h.hora_delito,
            franja: h.franja_horaria,
            sumario: h.nro_imagen_sumario,
            allanamiento: h.id_allanamiento,
            direccion: h.direccion_hecho,
            lugar: h.lugar_hecho,
            detalle_lugar: h.detalle_lugar,
            elemento: h.elemento_sustraido,
            descripcion_elemento: h.descripcion_elemento,
            detalle1: h.detalle_elemento_secuestrado_1,
            detalle2: h.detalle_elemento_secuestrado_2,
            detalle3: h.detalle_elemento_secuestrado_3,
            arma: h.arma_utilizada,
            resuelto: h.hecho_resuelto,
            resuelto_por: h.resuelto_por,
            relato: h.reseña_hecho,
            id_comisaria: h.id_comisaria,
            comisaria: h.comisaria_nombre
        })).filter(p => !isNaN(p.lat) && !isNaN(p.lng) && p.lat !== 0 && p.lng !== 0);

        console.log(`📍 Analizando proximidad: ${puntos.length} hechos en rango ${mes}`);

        if (puntos.length === 0) {
            return res.json({
                grupos: [],
                total: 0,
                mes,
                periodo: periodoSolicitado,
                desde: fechaDesdeSql,
                hasta: fechaHastaSql,
                rango_recortado: rangoRecortado
            });
        }

        // DBSCAN simplificado
        const labels = new Array(puntos.length).fill(-1); // -1 = no visitado, 0 = ruido
        let clusterIdx = 0;

        const getVecinos = (idx) => {
            const result = [];
            for (let j = 0; j < puntos.length; j++) {
                if (j === idx) continue;
                const dist = haversineMetros(puntos[idx].lat, puntos[idx].lng, puntos[j].lat, puntos[j].lng);
                if (dist <= radioMetros) result.push(j);
            }
            return result;
        };

        for (let i = 0; i < puntos.length; i++) {
            if (labels[i] !== -1) continue;
            const vecinos = getVecinos(i);
            if (vecinos.length < minimoHechos - 1) {
                labels[i] = 0; // ruido (punto aislado)
                continue;
            }
            clusterIdx++;
            labels[i] = clusterIdx;
            const cola = [...vecinos];
            const enCola = new Set(vecinos);
            while (cola.length > 0) {
                const j = cola.shift();
                if (labels[j] === 0) labels[j] = clusterIdx;
                if (labels[j] !== -1) continue;
                labels[j] = clusterIdx;
                const vecinosJ = getVecinos(j);
                if (vecinosJ.length >= minimoHechos - 1) {
                    for (const k of vecinosJ) {
                        if (!enCola.has(k) && (labels[k] === -1 || labels[k] === 0)) {
                            cola.push(k);
                            enCola.add(k);
                        }
                    }
                }
            }
        }

        // Armar grupos con sus puntos
        const mapaGrupos = new Map();
        for (let i = 0; i < puntos.length; i++) {
            if (labels[i] <= 0) continue;
            if (!mapaGrupos.has(labels[i])) mapaGrupos.set(labels[i], []);
            mapaGrupos.get(labels[i]).push(puntos[i]);
        }

        const grupos = [];
        mapaGrupos.forEach((hechosClusters, idx) => {
            const centroLat = hechosClusters.reduce((sum, p) => sum + p.lat, 0) / hechosClusters.length;
            const centroLng = hechosClusters.reduce((sum, p) => sum + p.lng, 0) / hechosClusters.length;
            const delitosUnicos = [...new Set(hechosClusters.map(p => p.delito).filter(Boolean))];
            grupos.push({
                id: `cluster-${idx}`,
                hechos: hechosClusters,
                cantidad: hechosClusters.length,
                centroLat,
                centroLng,
                radio: radioMetros,
                delitos: delitosUnicos,
                mes
            });
        });

        // Ordenar por cantidad de hechos descendente
        grupos.sort((a, b) => b.cantidad - a.cantidad);

        console.log(`🎯 ${grupos.length} grupos detectados en radio de ${radioMetros}m`);

        // Emitir evento por socket a todos los clientes
        const io = req.app.get('io');
        if (io && grupos.length > 0) {
            io.emit('alertas-proximidad', { grupos, timestamp: new Date() });
        }

        res.json({
            grupos,
            total: grupos.length,
            mes,
            periodo: periodoSolicitado,
            desde: fechaDesdeSql,
            hasta: fechaHastaSql,
            rango_recortado: rangoRecortado
        });
    } catch (error) {
        console.error('Error en alertas-proximidad:', error);
        res.status(500).json({ error: 'Error interno del servidor' });
    }
});

// GET /api/mapa/alertas-proximidad-mapa - Alertas para el MAPA (respeta desde/hasta del frontend sin recortar a 14 días)
router.get('/alertas-proximidad-mapa', async (req, res) => {
    try {
        const radioMetros = parseInt(req.query.radio) || 180;
        const minimoHechos = parseInt(req.query.minimo) || 2;
        const { desde, hasta } = req.query;

        const parseFechaISO = (valor) => {
            const texto = String(valor || '').trim();
            if (!/^\d{4}-\d{2}-\d{2}$/.test(texto)) return null;
            const [anio, mes, dia] = texto.split('-').map(Number);
            const fecha = new Date(anio, mes - 1, dia);
            if (Number.isNaN(fecha.getTime())) return null;
            if (fecha.getFullYear() !== anio || fecha.getMonth() !== (mes - 1) || fecha.getDate() !== dia) return null;
            return fecha;
        };

        const formatearFechaISO = (fecha) => {
            const anio = fecha.getFullYear();
            const mes = String(fecha.getMonth() + 1).padStart(2, '0');
            const dia = String(fecha.getDate()).padStart(2, '0');
            return `${anio}-${mes}-${dia}`;
        };

        const hoy = new Date();
        const hoySinHora = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate());
        const fechaDesdeEntrada = parseFechaISO(desde);
        const fechaHastaEntrada = parseFechaISO(hasta);

        let fechaDesdeAplicada;
        let fechaHastaAplicada;
        let rangoRecortado = false;

        // Si el frontend manda fechas, RESPETARLAS (no recortar a 14 días)
        if (fechaDesdeEntrada || fechaHastaEntrada) {
            fechaHastaAplicada = fechaHastaEntrada ? new Date(fechaHastaEntrada) : new Date(hoySinHora);
            if (fechaHastaAplicada > hoySinHora) fechaHastaAplicada = new Date(hoySinHora);

            fechaDesdeAplicada = fechaDesdeEntrada ? new Date(fechaDesdeEntrada) : new Date(fechaHastaAplicada);

            if (fechaDesdeAplicada > fechaHastaAplicada) {
                const aux = fechaDesdeAplicada;
                fechaDesdeAplicada = fechaHastaAplicada;
                fechaHastaAplicada = aux;
                rangoRecortado = true;
            }
            // IMPORTANT: NO SE RECORTA A MAX_DIAS_ALERTAS aquí
        } else {
            // Si NO se proveen fechas, mantener comportamiento legacy (últimas 2 semanas)
            fechaHastaAplicada = new Date(hoySinHora);
            fechaDesdeAplicada = new Date(hoySinHora);
            fechaDesdeAplicada.setDate(hoySinHora.getDate() - 13);
        }

        const fechaDesdeSql = formatearFechaISO(fechaDesdeAplicada);
        const fechaHastaSql = formatearFechaISO(fechaHastaAplicada);

        // Construir condiciones dinámicas
        const params = [];
        const whereFecha = 'AND h.fecha_delito_date BETWEEN ? AND ?';
        params.push(fechaDesdeSql, fechaHastaSql);

        // Procesar filtro de comisarías (acepta comas o múltiples params)
        let whereComisaria = '';
        const comisariasParam = req.query.comisarias;
        if (comisariasParam) {
            const ids = Array.isArray(comisariasParam)
                ? comisariasParam.map(id => String(id).trim()).filter(Boolean)
                : String(comisariasParam).split(',').map(id => id.trim()).filter(Boolean);
            if (ids.length === 1) {
                whereComisaria = 'AND h.id_comisaria = ?';
                params.push(ids[0]);
            } else if (ids.length > 1) {
                whereComisaria = `AND h.id_comisaria IN (${ids.map(() => '?').join(',')})`;
                params.push(...ids);
            }
        }

        // Procesar filtro de regional (solo si no hay comisarías)
        let whereRegional = '';
        const regionalParam = req.query.regional;
        if (regionalParam && !comisariasParam) {
            whereRegional = 'AND c.id_regional = ?';
            params.push(String(regionalParam).trim());
        }

        // Procesar filtro de delito (acepta comas o múltiples params)
        let whereDelito = '';
        const delitoParam = req.query.delito;
        if (delitoParam) {
            const delitos = Array.isArray(delitoParam)
                ? delitoParam.map(d => String(d).trim()).filter(Boolean)
                : String(delitoParam).split(',').map(d => d.trim()).filter(Boolean);
            if (delitos.length === 1) {
                whereDelito = 'AND UPPER(h.delito_cometido) LIKE ?';
                params.push(`%${delitos[0].toUpperCase()}%`);
            } else if (delitos.length > 1) {
                whereDelito = `AND (${delitos.map(() => 'UPPER(h.delito_cometido) LIKE ?').join(' OR ')})`;
                params.push(...delitos.map(d => `%${d.toUpperCase()}%`));
            }
        }

        // Procesar filtro de modus_operandi (acepta comas o múltiples params)
        let whereModusOperandi = '';
        const modusParam = req.query.modus_operandi;
        if (modusParam) {
            const modus = Array.isArray(modusParam)
                ? modusParam.map(m => String(m).trim()).filter(Boolean)
                : String(modusParam).split(',').map(m => m.trim()).filter(Boolean);
            if (modus.length === 1) {
                whereModusOperandi = 'AND UPPER(h.modus_operandi) LIKE ?';
                params.push(`%${modus[0].toUpperCase()}%`);
            } else if (modus.length > 1) {
                whereModusOperandi = `AND (${modus.map(() => 'UPPER(h.modus_operandi) LIKE ?').join(' OR ')})`;
                params.push(...modus.map(m => `%${m.toUpperCase()}%`));
            }
        }

        // Procesar filtro de elemento_sustraido (acepta comas o múltiples params)
        let whereElementoSustraido = '';
        const elementoParam = req.query.elemento_sustraido;
        if (elementoParam) {
            const elementos = Array.isArray(elementoParam)
                ? elementoParam.map(e => String(e).trim()).filter(Boolean)
                : String(elementoParam).split(',').map(e => e.trim()).filter(Boolean);
            if (elementos.length === 1) {
                whereElementoSustraido = 'AND UPPER(h.elemento_sustraido) LIKE ?';
                params.push(`%${elementos[0].toUpperCase()}%`);
            } else if (elementos.length > 1) {
                whereElementoSustraido = `AND (${elementos.map(() => 'UPPER(h.elemento_sustraido) LIKE ?').join(' OR ')})`;
                params.push(...elementos.map(e => `%${e.toUpperCase()}%`));
            }
        }

        const [hechos] = await db.execute(`
            SELECT
                h.id,
                CAST(h.coord_y AS DECIMAL(10,8)) as lat,
                CAST(h.coord_x AS DECIMAL(11,8)) as lng,
                h.delito_cometido,
                h.modus_operandi,
                h.fecha_delito,
                h.hora_delito,
                h.franja_horaria,
                h.nro_imagen_sumario,
                h.id_allanamiento,
                h.direccion_hecho,
                h.lugar_hecho,
                h.detalle_lugar,
                h.elemento_sustraido,
                h.descripcion_elemento,
                h.detalle_elemento_secuestrado_1,
                h.detalle_elemento_secuestrado_2,
                h.detalle_elemento_secuestrado_3,
                h.arma_utilizada,
                h.hecho_resuelto,
                h.resuelto_por,
                h.reseña_hecho,
                h.id_comisaria,
                COALESCE(c.nombre, h.categoria_especial) as comisaria_nombre
            FROM hechos_qgis h
            LEFT JOIN comisarias c ON h.id_comisaria = c.id
            WHERE h.coord_x IS NOT NULL
              AND h.coord_y IS NOT NULL
              AND h.coord_x != 0
              AND h.coord_y != 0
              AND h.activo_en_dbf = 1
              ${whereFecha}
              ${whereComisaria}
              ${whereRegional}
              ${whereDelito}
              ${whereModusOperandi}
              ${whereElementoSustraido}
        `, params);

        const mes = `${fechaDesdeSql} al ${fechaHastaSql}`;

        const hechosFiltrados = (hechos || []).filter(h => !esDelitoExcluidoAlertas(h.delito_cometido));

        if (!hechosFiltrados || hechosFiltrados.length === 0) {
            return res.json({
                grupos: [],
                total: 0,
                mes,
                periodo: (fechaDesdeEntrada || fechaHastaEntrada) ? 'personalizado' : 'ultimas_2_semanas',
                desde: fechaDesdeSql,
                hasta: fechaHastaSql,
                rango_recortado: rangoRecortado
            });
        }

        // Filtrar y mapear puntos válidos
        const puntos = hechosFiltrados.map(h => ({
            id: h.id,
            lat: parseFloat(h.lat),
            lng: parseFloat(h.lng),
            delito: limpiarDelito(h.delito_cometido),
            modus: h.modus_operandi,
            fecha: h.fecha_delito,
            hora: h.hora_delito,
            franja: h.franja_horaria,
            sumario: h.nro_imagen_sumario,
            allanamiento: h.id_allanamiento,
            direccion: h.direccion_hecho,
            lugar: h.lugar_hecho,
            detalle_lugar: h.detalle_lugar,
            elemento: h.elemento_sustraido,
            descripcion_elemento: h.descripcion_elemento,
            detalle1: h.detalle_elemento_secuestrado_1,
            detalle2: h.detalle_elemento_secuestrado_2,
            detalle3: h.detalle_elemento_secuestrado_3,
            arma: h.arma_utilizada,
            resuelto: h.hecho_resuelto,
            resuelto_por: h.resuelto_por,
            relato: h.reseña_hecho,
            id_comisaria: h.id_comisaria,
            comisaria: h.comisaria_nombre
        })).filter(p => !isNaN(p.lat) && !isNaN(p.lng) && p.lat !== 0 && p.lng !== 0);

        // DBSCAN simplificado (igual que en alertas-proximidad)
        const labels = new Array(puntos.length).fill(-1);
        let clusterIdx = 0;

        const getVecinos = (idx) => {
            const result = [];
            for (let j = 0; j < puntos.length; j++) {
                if (j === idx) continue;
                const dist = haversineMetros(puntos[idx].lat, puntos[idx].lng, puntos[j].lat, puntos[j].lng);
                if (dist <= radioMetros) result.push(j);
            }
            return result;
        };

        for (let i = 0; i < puntos.length; i++) {
            if (labels[i] !== -1) continue;
            const vecinos = getVecinos(i);
            if (vecinos.length < minimoHechos - 1) {
                labels[i] = 0;
                continue;
            }
            clusterIdx++;
            labels[i] = clusterIdx;
            const cola = [...vecinos];
            const enCola = new Set(vecinos);
            while (cola.length > 0) {
                const j = cola.shift();
                if (labels[j] === 0) labels[j] = clusterIdx;
                if (labels[j] !== -1) continue;
                labels[j] = clusterIdx;
                const vecinosJ = getVecinos(j);
                if (vecinosJ.length >= minimoHechos - 1) {
                    for (const k of vecinosJ) {
                        if (!enCola.has(k) && (labels[k] === -1 || labels[k] === 0)) {
                            cola.push(k);
                            enCola.add(k);
                        }
                    }
                }
            }
        }

        // Armar grupos
        const mapaGrupos = new Map();
        for (let i = 0; i < puntos.length; i++) {
            if (labels[i] <= 0) continue;
            if (!mapaGrupos.has(labels[i])) mapaGrupos.set(labels[i], []);
            mapaGrupos.get(labels[i]).push(puntos[i]);
        }

        const grupos = [];
        mapaGrupos.forEach((hechosClusters, idx) => {
            const centroLat = hechosClusters.reduce((sum, p) => sum + p.lat, 0) / hechosClusters.length;
            const centroLng = hechosClusters.reduce((sum, p) => sum + p.lng, 0) / hechosClusters.length;
            const delitosUnicos = [...new Set(hechosClusters.map(p => p.delito).filter(Boolean))];
            grupos.push({
                id: `cluster-${idx}`,
                hechos: hechosClusters,
                cantidad: hechosClusters.length,
                centroLat,
                centroLng,
                radio: radioMetros,
                delitos: delitosUnicos,
                mes
            });
        });

        grupos.sort((a,b) => b.cantidad - a.cantidad);

        // NOTA: No emitimos por socket para no mezclar con notificaciones en tiempo real

        res.json({
            grupos,
            total: grupos.length,
            mes,
            periodo: (fechaDesdeEntrada || fechaHastaEntrada) ? 'personalizado' : 'ultimas_2_semanas',
            desde: fechaDesdeSql,
            hasta: fechaHastaSql,
            rango_recortado: rangoRecortado
        });
    } catch (error) {
        console.error('Error en alertas-proximidad-mapa:', error);
        res.status(500).json({ error: 'Error interno del servidor' });
    }
});

// POST /api/mapa/barrios-diccionario — Guardar barrio dibujado al KML
router.post('/barrios-diccionario', async (req, res) => {
    try {
        const { nombre, coordenadas } = req.body; // coordenadas = [[lat,lng], [lat,lng], ...]
        
        if (!nombre || !coordenadas || coordenadas.length < 3) {
            return res.status(400).json({ error: 'Nombre y al menos 3 coordenadas son requeridos' });
        }

        const fs = require('fs');
        const path = require('path');
        const kmlPath = path.join(__dirname, '../public/BARRIOS VULNERABLES.kml');

        // Leer el KML existente
        let kmlContent = fs.readFileSync(kmlPath, 'utf8');

        // Crear el Placemark para el nuevo barrio
        const placemark = `
    <Placemark>
        <name>${nombre}</name>
        <Polygon>
            <outerBoundaryIs>
                <LinearRing>
                    <coordinates>
                        ${coordenadas.map(coord => `${coord[1]},${coord[0]},0`).join('\n                        ')}
                        ${coordenadas[0][1]},${coordenadas[0][0]},0
                    </coordinates>
                </LinearRing>
            </outerBoundaryIs>
        </Polygon>
    </Placemark>`;

        // Insertar antes del </Document>
        kmlContent = kmlContent.replace('</Document>', placemark + '\n</Document>');

        // Guardar el KML actualizado
        fs.writeFileSync(kmlPath, kmlContent, 'utf8');

        console.log(`✅ Barrio personalizado "${nombre}" agregado al KML`);
        res.json({ success: true, message: `Barrio "${nombre}" guardado` });
    } catch (error) {
        console.error('Error guardando barrio:', error);
        res.status(500).json({ error: 'Error al guardar el barrio' });
    }
});

// DELETE /api/mapa/barrios-diccionario/:nombre — Eliminar barrio del KML
router.delete('/barrios-diccionario/:nombre', async (req, res) => {
    try {
        const { nombre } = req.params;
        
        if (!nombre) {
            return res.status(400).json({ error: 'Nombre del barrio es requerido' });
        }

        const fs = require('fs');
        const path = require('path');
        const kmlPath = path.join(__dirname, '../public/BARRIOS VULNERABLES.kml');

        // Leer el KML existente
        let kmlContent = fs.readFileSync(kmlPath, 'utf8');

        // Usar regex para encontrar y eliminar el Placemark con el nombre específico
        const regexPattern = new RegExp(`\\s*<Placemark>\\s*<name>${nombre}<\/name>[\\s\\S]*?<\/Placemark>\\s*`, 'i');
        
        if (!regexPattern.test(kmlContent)) {
            return res.status(404).json({ error: `Barrio "${nombre}" no encontrado` });
        }

        kmlContent = kmlContent.replace(regexPattern, '\n');

        // Guardar el KML actualizado
        fs.writeFileSync(kmlPath, kmlContent, 'utf8');

        console.log(`🗑️ Barrio "${nombre}" eliminado del KML`);
        res.json({ success: true, message: `Barrio "${nombre}" eliminado` });
    } catch (error) {
        console.error('Error eliminando barrio:', error);
        res.status(500).json({ error: 'Error al eliminar el barrio' });
    }
});

module.exports = router;
