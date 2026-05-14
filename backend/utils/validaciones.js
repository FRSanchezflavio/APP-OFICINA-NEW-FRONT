/**
 * Funciones de validación compartidas entre registros.js, operadores.js y mapa.js
 * Fuente de verdad única — modificar SOLO aquí.
 */

// Delitos que NO requieren modus operandi (puede ir vacío o "OTRO")
const DELITOS_SIN_MODUS_REQUERIDO = ['HALLAZGO', 'ESTAFA'];

// Mapa de validación delito-modus operandi
const VALIDACIONES_DELITO_MODUS = {
    'HURTO': ['PUNGA', 'MECHERA', 'OPORTUNISTA', 'HURTO_MOTOVEHICULO', 'HURTO_AUTOMOTOR', 'ESCALAMIENTO', 'INHIBIDOR_ALARMAS', 'VIUDA_NEGRA'],
    'TENTATIVA_DE_HURTO': ['PUNGA', 'MECHERA', 'OPORTUNISTA', 'HURTO_MOTOVEHICULO', 'HURTO_AUTOMOTOR', 'ESCALAMIENTO', 'INHIBIDOR_ALARMAS', 'VIUDA_NEGRA'],
    'TENTATIVAS_DE_HURTO': ['PUNGA', 'MECHERA', 'OPORTUNISTA', 'HURTO_MOTOVEHICULO', 'HURTO_AUTOMOTOR', 'ESCALAMIENTO', 'INHIBIDOR_ALARMAS', 'VIUDA_NEGRA'],
    'ROBO': ['ARREBATO', 'ROBO_MOTOVEHICULO', 'ROBO_TRANSFORMADORES_(EDET)', 'ROBO_AUTOMOTOR', 'PIRANA (4 O MAS DELINCUENTES)', 'CLAVERO_AUTOS', 'BOQUETERO', 'ROMPE_VIDRIO', 'OPORTUNISTA', 'ESCRUCHE', 'SALIDERA'],
    'TENTATIVA_DE_ROBO': ['ARREBATO', 'ROBO_MOTOVEHICULO', 'ROBO_TRANSFORMADORES_(EDET)', 'ROBO_AUTOMOTOR', 'PIRANA (4 O MAS DELINCUENTES)', 'CLAVERO_AUTOS', 'BOQUETERO', 'ROMPE_VIDRIO', 'OPORTUNISTA', 'ESCRUCHE', 'SALIDERA'],
    'TENTATIVAS_DE_ROBO': ['ARREBATO', 'ROBO_MOTOVEHICULO', 'ROBO_TRANSFORMADORES_(EDET)', 'ROBO_AUTOMOTOR', 'PIRANA (4 O MAS DELINCUENTES)', 'CLAVERO_AUTOS', 'BOQUETERO', 'ROMPE_VIDRIO', 'OPORTUNISTA', 'ESCRUCHE', 'SALIDERA'],
    'ROBO_AGRAVADO': ['ASALTANTE', 'ASALTANTES_EN_BANDA', 'ENTRADERA', 'ARIETE'],
    'TENTATIVA_DE_ROBO_AGRAVADO': ['ASALTANTE', 'ASALTANTES_EN_BANDA', 'ENTRADERA', 'ARIETE'],
    'TENTATIVAS_DE_ROBO_AGRAVADO': ['ASALTANTE', 'ASALTANTES_EN_BANDA', 'ENTRADERA', 'ARIETE']
};

// Mapa de franjas horarias
const FRANJAS_HORARIAS = {
    'MADRUGADA': { inicio: '00:00', fin: '04:59' },
    'MANANA':    { inicio: '05:00', fin: '08:59' },
    'VESPERTINA':{ inicio: '09:00', fin: '12:59' },
    'SIESTA':    { inicio: '13:00', fin: '16:59' },
    'TARDE':     { inicio: '17:00', fin: '19:59' },
    'NOCHE':     { inicio: '20:00', fin: '23:59' }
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
    'OFICINA': ['OFICINA', 'CEMENTERIO', 'CONSULTORIO', 'ESCRIBANIA', 'OBRA_SOCIAL', 'SEGUROS', 'FUNDACION', 'MUNICIPALIDAD', 'SEDE_POLITICA'],
    'BANCO': ['CAJERO_AUTOMATICO', 'CAJERO', 'OFICINA', 'ESTACIONAMIENTO'],
    'LUGAR_DE_ESPARCIMIENTO': ['PLAZA', 'PARQUE', 'CANCHA'],
    'HOTEL': ['HOTEL', 'HOSTEL', 'HOSTAL', 'HOTEL_TRANSITORIO', 'ESTACIONAMIENTO', 'EDIFICIO'],
    'TRANSPORTE_PUBLICO_DE_PASAJEROS': ['COLECTIVO', 'TAXI', 'UBER'],
    'TRANSPORTE_OTROS': ['DELIVERY', 'TAXI', 'UBER','COLECTIVO', 'AUTO_RURAL', 'VIAS_FERREAS'],
    'EDIFICIO': ['EDIFICIO', 'HOTEL', 'DEPARTAMENTO', 'HALL', 'TERRAZA', 'SOTANO', 'COCHERA', 'GALERIA', 'PATIO', 'ESTACIONAMIENTO', 'OFICINA', 'PLAYA_DE_ESTACIONAMIENTO', 'GARAGE'],
    'OBRAS_EN_CONSTRUCCION': null, 
    'ESTABLECIMIENTO_PUBLICO': ['CARCEL_PENAL', 'ESTACIONAMIENTO', 'INSTITUTO', 'HOGAR_DE_MENORES', 'COMEDORES', 'IGLESIA', 'IGLESIA_CATOLICA', 'PARROQUIA', 'TEMPLO_EVANGELISTA', 'MUSEO', 'CIC', 'CEMENTERIO', 'COMPLEJO','DEPOSITO', 'TERMINAL_DE_OMNIBUS', 'FUNDACION', 'VETERINARIA', 'OFICINA', 'TALLER', 'MUNICIPALIDAD'],
    'ESTABLECIMIENTO_PRIVADO': ['CARCEL_PENAL', 'INGENIO',  'INSTITUTO', 'FRACCIONADORA', 'EDIFICIO', 'HOGAR_DE_MENORES', 'COMEDORES', 'IGLESIA', 'IGLESIA_CATOLICA', 'PARROQUIA', 'TEMPLO_EVANGELISTA', 'MUSEO', 'CIC', 'CEMENTERIO', 'CLUB', 'GIMNASIO', 'CANCHA', 'LOCAL_BAILABLE', 'CASINO', 'SALON_DE_FIESTA', 'COMPLEJO', 'PARQUE_INDUSTRIAL', 'COMPLEJO','DEPOSITO', 'GALPON', 'ESTACIONAMIENTO', 'COCHERA', 'HOSTEL', 'HOSTAL', 'CONSTRUCTORA', 'FUNDACION', 'VETERINARIA', 'OFICINA', 'TALLER', 'LAVADERO_VEHICULOS'],
    'CAMPO': ['FINCA', 'CRIADERO', 'CASA', 'INGENIO', 'CRIADERO', 'CANAVERAL', 'POZO_DE_AGUA', 'SILO', 'DESCAMPADO', 'BALDIO', 'TERRENO_PRIVADO'],
    'PREDIO': ['FINCA', 'TERRENO_PRIVADO', 'GALPON', 'COMPLEJO', 'CLUB', 'MUNICIPALIDAD', 'DEPOSITO', 'INGENIO', 'CRIADERO', 'CANAVERAL', 'POZO_DE_AGUA', 'SILO', 'DESCAMPADO', 'BALDIO', 'TALLER', 'TALLER_MECANICO_DE_AUTOMOTORES', 'TALLER_MECANICO_DE_MOTOVEHICULOS', 'METALURGICA', 'CARPINTERIA', 'DESARMADERO', 'PARQUE_INDUSTRIAL', 'FRACCIONADORA', 'DISTRIBUIDORA', 'ESTACIONAMIENTO', 'PLAYA_DE_ESTACIONAMIENTO', 'CONCESIONARIO_DE_AUTOMOTORES', 'VENDEDOR/A_AMBULANTE', 'VIAS_FERREAS'],
    'LUGAR_PUBLICO': ['PLAZA', 'PARQUE', 'PLAZOLETA', 'PEATONAL', 'GALERIA', 'CLUB', 'PARADOR']
};

/**
 * Verifica si la franja horaria no corresponde a la hora del delito.
 */
function esFranjaHorariaInvalida(hora, franja) {
    if (!hora || !franja) return false;
    const horaMatch = hora.match(/(\d{2}):(\d{2})/);
    if (!horaMatch) return false;
    const horaNum = horaMatch[1] + ':' + horaMatch[2];
    const franjaNorm = franja.toUpperCase().replace(/[_()]/g, '').trim();
    let franjaKey = null;
    for (const key in FRANJAS_HORARIAS) {
        if (franjaNorm.includes(key)) { franjaKey = key; break; }
    }
    if (!franjaKey) return false;
    const rango = FRANJAS_HORARIAS[franjaKey];
    return horaNum < rango.inicio || horaNum > rango.fin;
}

/**
 * Verifica si la combinación delito-modus operandi es inválida.
 * Devuelve true también si el delito o modus están vacíos / son N/A.
 */
function esDelitoModusInvalido(delito, modus) {
    if (!delito || delito.trim() === '' || delito.toUpperCase().trim() === 'N/A') return true;

    const delitoNorm = delito.toUpperCase().trim().replace(/\s+/g, '_').replace(/-/g, '_');

    // Extraer nombre del delito si viene con código (ej: "050-HURTO" → "HURTO")
    let delitoKey = delitoNorm;
    if (/^\d+_/.test(delitoNorm)) {
        delitoKey = delitoNorm.split('_').slice(1).join('_');
    }

    // HALLAZGO y ESTAFA no requieren modus operandi (puede ir vacío o "OTRO")
    if (DELITOS_SIN_MODUS_REQUERIDO.includes(delitoKey)) return false;

    if (!modus  || modus.trim()  === '' || modus.toUpperCase().trim()  === 'N/A') return true;

    const modusUpper = modus.toUpperCase().trim();
    const modusNorm  = modusUpper.replace(/\s+/g, '_').replace(/-/g, '_');

    const modusValidos = VALIDACIONES_DELITO_MODUS[delitoKey];
    if (!modusValidos) return false;

    // CASO ESPECIAL: PIRANA
    if (modusUpper.includes('PIRANA')) {
        return !modusValidos.some(m => m.includes('PIRANA'));
    }

    return !modusValidos.includes(modusNorm);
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

/**
 * Verifica si el lugar_hecho y detalle_lugar son incompatibles.
 */
function esLugarDetalleLugarInvalido(lugarHecho, detalleLugar) {
    if (!lugarHecho || !detalleLugar) return false;
    if (lugarHecho  === '#NO_CONSTA') return true; // Solo #NO_CONSTA es error, #OTRO y NULL son válidos

    const lugarNorm  = lugarHecho.toUpperCase().trim().replace(/\s+/g, '_');
    const detalleNorm = detalleLugar.toUpperCase().trim().replace(/\s+/g, '_');

    const detallesValidos = VALIDACIONES_LUGAR_DETALLE[lugarNorm];
    if (!detallesValidos) return false;        // Lugar desconocido → no validar
    if (detallesValidos === null) return false; // OBRAS_EN_CONSTRUCCION → acepta cualquiera incluyendo #OTRO y NULL

    // Solo validar #NO_CONSTA y #OTRO si el lugar NO acepta cualquier detalle
    if (detalleLugar === '#NO_CONSTA' || detalleLugar === '#OTRO') return true;

    return !detallesValidos.includes(detalleNorm);
}

/**
 * Verifica si el elemento sustraído es incorrecto para delitos de vehículos.
 */
function esElementoSustraidoInvalido(delito, modus, elementoSustraido, descripcionElemento) {
    if (!delito && !modus) return false;
    if (esElementoSustraidoFaltantePorDescripcion(delito, modus, elementoSustraido, descripcionElemento)) return true;

    const delitoUpper = (delito || '').toUpperCase();
    const modusUpper = (modus || '').toUpperCase();
    const elementoUpper = (elementoSustraido || '').toUpperCase();

    if (delitoUpper.includes('TENTATIVA')) return false;

    const esMotovehiculo = delitoUpper.includes('MOTOVEHICULO') || modusUpper.includes('MOTOVEHICULO');
    const esAutomotor    = delitoUpper.includes('AUTOMOTOR')    || modusUpper.includes('AUTOMOTOR');

    if (esMotovehiculo && !elementoUpper.includes('MOTOVEHICULO')) return true;
    if (esAutomotor    && !elementoUpper.includes('AUTOMOTOR'))    return true;

    return false;
}

/**
 * Verifica si un robo agravado no tiene arma cargada.
 */
function esArmaInvalidaEnRoboAgravado(delito, armaUtilizada) {
    if (!delito) return false;
    const delitoUpper = delito.toUpperCase();
    const armaUpper   = (armaUtilizada || '').toUpperCase();
    if (!delitoUpper.includes('ROBO_AGRAVADO') && !delitoUpper.includes('ROBO AGRAVADO')) return false;
    return armaUpper.includes('NINGUNA') || armaUpper.includes('NO_CONSTA');
}

/**
 * Verifica si el formato del sumario es inválido.
 * Prefijos aceptados: D-, A-, EXCEL, MEMORANDUM, IMG.
 */
function esSumarioFormatoInvalido(nroImagenSumario) {
    if (!nroImagenSumario || nroImagenSumario === '') return false;
    const s = nroImagenSumario.toUpperCase();
    return !s.startsWith('D-') && !s.startsWith('A-') &&
           !s.startsWith('EXCEL') && !s.startsWith('MEMORANDUM') &&
           !s.startsWith('IMG.');
}

/**
 * Verifica si el formato del allanamiento es inválido.
 * Prefijos aceptados: A-, EXCEL, MEMORANDUM, IMG.A.
 */
function esAllanamientoFormatoInvalido(idAllanamiento, nroImagenSumario) {
    if (!idAllanamiento || idAllanamiento === '') return false;
    if (idAllanamiento === nroImagenSumario) return false; // mismo valor → no es error
    const a = idAllanamiento.toUpperCase();
    return !a.startsWith('A-') && !a.startsWith('EXCEL') &&
           !a.startsWith('MEMORANDUM') && !a.startsWith('IMG.A');
}

/**
 * Verifica si el registro pertenece al año anterior (2024).
 */
function esRegistroAnioAnterior(nroImagenSumario, idAllanamiento) {
    return (nroImagenSumario && (nroImagenSumario.endsWith('/2024') || nroImagenSumario.endsWith('-2024'))) ||
           (idAllanamiento   && (idAllanamiento.endsWith('/2024')   || idAllanamiento.endsWith('-2024')));
}

module.exports = {
    VALIDACIONES_DELITO_MODUS,
    DELITOS_SIN_MODUS_REQUERIDO,
    FRANJAS_HORARIAS,
    VALIDACIONES_LUGAR_DETALLE,
    esFranjaHorariaInvalida,
    esDelitoModusInvalido,
    esLugarDetalleLugarInvalido,
    esElementoSustraidoInvalido,
    esElementoSustraidoFaltantePorDescripcion,
    esArmaInvalidaEnRoboAgravado,
    esSumarioFormatoInvalido,
    esAllanamientoFormatoInvalido,
    esRegistroAnioAnterior,
};
