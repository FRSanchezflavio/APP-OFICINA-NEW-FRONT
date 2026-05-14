/**
 * 🎯 Gestor de Puntos Temporales en el Mapa
 * 
 * Maneja la visualización de puntos que aparecen cuando se hace clic en notificaciones
 * y desaparecen al perder el foco.
 * 
 * Características:
 * - Punto fluorescente que se centra en el mapa
 * - Se visualiza incluso sin jurisdicción/comisaría seleccionada
 * - Desaparece cuando se hace click fuera o pierdo foco
 * - Animación pulsante para llamar la atención
 */

import L from 'leaflet';

class TemporaryPointManager {
    constructor(mapRef) {
        this.mapRef = mapRef;
        this.puntosTemporales = new Map(); // id_hecho -> marker
        this.timeouts = new Map();
        this.duracionPorDefecto = 60000; // 1 minuto
    }

    /**
     * Agrega un punto temporal al mapa
     * @param {number} id_hecho - ID del hecho
     * @param {number} lat - Latitud
     * @param {number} lng - Longitud
     * @param {Object} propiedades - Propiedades del hecho
     * @param {number} duracion - Duración en ms (default 60s)
     * @param {string} tipo - Tipo de punto: 'notificacion' o 'busqueda'
     */
    agregarPunto(id_hecho, lat, lng, propiedades, duracion = this.duracionPorDefecto, tipo = 'notificacion') {
        console.log('🔧 agregarPunto llamado con tipo:', tipo);
        const map = this.mapRef?.current || this.mapRef;
        
        if (!map) {
            console.error('Mapa no disponible');
            return;
        }

        // Eliminar punto anterior si existe
        if (this.puntosTemporales.has(id_hecho)) {
            this.removerPunto(id_hecho);
        }

        // Crear marcador temporal con ícono especial
        const icono = this.crearIconoTemporal();
        
        // Usar L de la instancia del mapa
        const mapL = this.mapRef?.L || L;
        
        if (!mapL || !mapL.Marker) {
            console.error('❌ Leaflet no disponible');
            return;
        }

        const marker = new mapL.Marker([lat, lng], { 
            icon: icono,
            className: 'punto-temporal-marker',
            zIndexOffset: 1000 // Asegurar que esté arriba
        });

        // Agregar popup con información según el tipo
        console.log('🔍 Verificando tipo para popup:', tipo, '(tipo === "busqueda"):', tipo === 'busqueda');
        
        let popupContent;
        if (tipo === 'busqueda') {
            console.log('📝 Usando popup de BUSQUEDA');
            popupContent = this.crearPopupContentBusqueda(propiedades);
        } else {
            console.log('📝 Usando popup de NOTIFICACION (tipo no es busqueda)');
            popupContent = this.crearPopupContent(propiedades);
        }
        
        console.log('📝 Creando popup para tipo:', tipo, 'contenido:', popupContent.substring(0, 100) + '...');
        
        marker.bindPopup(popupContent, { 
            maxWidth: 400,
            className: 'popup-punto-temporal'
        });

        // Agregar tooltip según el tipo
        const tooltipText = tipo === 'busqueda' 
            ? '🔍 Hecho encontrado (haz click para más info)'
            : '🎯 Hecho en notificación (haz click para más info)';
        
        marker.bindTooltip(tooltipText, {
            permanent: false,
            direction: 'top',
            className: 'tooltip-punto-temporal'
        });

        marker.addTo(map);
        marker.openPopup();

        // Guardar referencia
        this.puntosTemporales.set(id_hecho, marker);

        // Configurar eliminación automática
        this.configurarEliminacionAutomatica(id_hecho, duracion);

        // Reproducir sonido solo para notificaciones
        if (tipo === 'notificacion') {
            this.reproducirSonido();
        }

        console.log(`📍 Punto temporal agregado - Hecho: ${id_hecho} (${tipo})`);
    }

    /**
     * Crea un ícono especial para puntos temporales
     */
    crearIconoTemporal() {
        const mapL = this.mapRef?.L || L;
        
        if (!mapL || !mapL.divIcon) {
            console.error('❌ Leaflet divIcon no disponible');
            return null;
        }

        return mapL.divIcon({
            html: `
                <div class="punto-temporal-container">
                    <div class="punto-temporal-pulso"></div>
                    <div class="punto-temporal-centro">🎯</div>
                </div>
            `,
            iconSize: [40, 40],
            iconAnchor: [20, 20],
            popupAnchor: [0, -20],
            className: 'punto-temporal-icono'
        });
    }

    /**
     * Crea el contenido del popup con toda la información del hecho
     */
    crearPopupContent(propiedades) {
        console.log('📝 Creando popup NOTIFICACION con propiedades:', propiedades);
        const delito = propiedades.delito || propiedades.delito_cometido || 'N/A';
        const modalidad = propiedades.modus_operandi || 'N/A';
        const sumario = propiedades.nro_imagen_sumario || 'N/A';
        const allanamiento = propiedades.id_allanamiento || 'N/A';
        const fecha = propiedades.fecha_delito || 'N/A';
        
        // Formatear fecha
        let fechaFormateada = 'N/A';
        if (propiedades.fecha_delito && propiedades.fecha_delito !== 'N/A') {
            try {
                const fechaObj = new Date(propiedades.fecha_delito);
                if (!isNaN(fechaObj.getTime())) {
                    const dias = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
                    const diaSemana = dias[fechaObj.getDay()];
                    const dia = fechaObj.getDate().toString().padStart(2, '0');
                    const mes = (fechaObj.getMonth() + 1).toString().padStart(2, '0');
                    const año = fechaObj.getFullYear();
                    fechaFormateada = `${diaSemana} ${dia}-${mes}-${año}`;
                } else {
                    fechaFormateada = propiedades.fecha_delito;
                }
            } catch (e) {
                fechaFormateada = propiedades.fecha_delito;
            }
        }
        
        const hora = propiedades.hora_delito || 'N/A';
        const direccion = propiedades.direccion_hecho || 'N/A';
        const lugar = propiedades.lugar || propiedades.lugar_hecho || 'N/A';
        const detalleLugar = propiedades.detalle_lugar || 'N/A';
        const resuelto = propiedades.resuelto || 'NO';
        const resueltosPor = propiedades.resuelto_por || '{}';
        const elementoSustraido = propiedades.elemento_sustraido || 'N/A';
        const comisaria = propiedades.comisaria_nombre || 'N/A';
        const reseña = propiedades.reseña_hecho || '';

        return `
            <div class="popup-temporal-content">
                <h4 class="popup-titulo">🔔 Hecho en Notificación</h4>
                
                <div class="popup-info">
                    <div class="popup-section">
                        <p><strong>Delito:</strong> ${delito}</p>
                        <p><strong>Modalidad:</strong> ${modalidad}</p>
                    </div>

                    <div class="popup-section">
                        <p><strong>Sumario:</strong> ${sumario}</p>
                        <p><strong>Allanamiento:</strong> ${allanamiento}</p>
                    </div>

                    <div class="popup-section">
                        <p><strong>Fecha:</strong> ${fechaFormateada}</p>
                        <p><strong>Hora:</strong> ${hora}</p>
                    </div>

                    <div class="popup-section">
                        <p><strong>Dirección:</strong> ${direccion}</p>
                        <p><strong>Lugar:</strong> ${lugar}</p>
                        <p><strong>Detalle Lugar:</strong> ${detalleLugar}</p>
                    </div>

                    <div class="popup-section">
                        <p><strong>Resuelto:</strong> ${resuelto}</p>
                        <p><strong>Resuelto Por:</strong> ${resueltosPor}</p>
                    </div>

                    <div class="popup-section">
                        <p><strong>Elemento Sustraído:</strong> ${elementoSustraido}</p>
                        <p><strong>Comisaría:</strong> ${comisaria}</p>
                    </div>

                    ${reseña ? `
                    <div class="popup-section">
                        <p><strong>▼ Relato del Hecho</strong></p>
                        <p style="font-size: 0.75rem; line-height: 1.3; color: #bdc3c7;">${reseña}</p>
                    </div>
                    ` : ''}
                </div>

                <p class="popup-nota">Este marcador desaparecerá automáticamente en 1 minuto</p>
            </div>
        `;
    }

    /**
     * Crea el contenido HTML del popup para hechos encontrados por búsqueda
     * @param {Object} propiedades - Propiedades del hecho
     * @returns {string} HTML del popup
     */
    crearPopupContentBusqueda(propiedades) {
        console.log('📝 Creando popup BUSQUEDA con propiedades:', propiedades);
        const delito = propiedades.delito || 'N/A';
        const modalidad = propiedades.modus_operandi || 'N/A';
        const sumario = propiedades.sumario || 'N/A';
        const allanamiento = propiedades.allanamiento || 'N/A';
        
        // Formatear fecha
        let fechaFormateada = 'N/A';
        if (propiedades.fecha && propiedades.fecha !== 'N/A') {
            try {
                const fecha = new Date(propiedades.fecha);
                if (!isNaN(fecha.getTime())) {
                    const dias = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
                    const diaSemana = dias[fecha.getDay()];
                    const dia = fecha.getDate().toString().padStart(2, '0');
                    const mes = (fecha.getMonth() + 1).toString().padStart(2, '0');
                    const año = fecha.getFullYear();
                    fechaFormateada = `${diaSemana} ${dia}-${mes}-${año}`;
                } else {
                    fechaFormateada = propiedades.fecha;
                }
            } catch (e) {
                fechaFormateada = propiedades.fecha;
            }
        }
        
        const hora = propiedades.hora || 'N/A';
        const direccion = propiedades.direccion_hecho || 'N/A';
        const lugar = propiedades.lugar || 'N/A';
        const detalleLugar = propiedades.detalle_lugar || '';
        const resuelto = propiedades.resuelto || 'NO';
        const resueltosPorRaw = propiedades.resuelto_por || '';
        const resueltosPor = (resueltosPorRaw === '{}' || resueltosPorRaw === '[]') ? '' : resueltosPorRaw;
        const elementoSustraido = propiedades.elemento_sustraido || 'N/A';
        const comisaria = propiedades.comisaria_nombre || propiedades.comisaria || '';
        const reseña = propiedades.reseña_hecho || '';

        return `
            <div class="popup-temporal-content">
                <h4 class="popup-titulo">🔍 Hecho Encontrado</h4>
                
                <div class="popup-info">
                    <div class="popup-section">
                        <p><strong>Delito:</strong> ${delito}</p>
                        <p><strong>Modalidad:</strong> ${modalidad}</p>
                    </div>

                    <div class="popup-section">
                        <p><strong>Sumario:</strong> ${sumario}</p>
                        <p><strong>Allanamiento:</strong> ${allanamiento}</p>
                    </div>

                    <div class="popup-section">
                        <p><strong>Fecha:</strong> ${fechaFormateada}</p>
                        <p><strong>Hora:</strong> ${hora}</p>
                    </div>

                    <div class="popup-section">
                        <p><strong>Dirección:</strong> ${direccion}</p>
                        <p><strong>Lugar:</strong> ${lugar}</p>
                        ${detalleLugar ? `<p><strong>Detalle Lugar:</strong> ${detalleLugar}</p>` : ''}
                    </div>

                    <div class="popup-section">
                        <p><strong>Resuelto:</strong> ${resuelto}</p>
                        ${resueltosPor ? `<p><strong>Resuelto Por:</strong> ${resueltosPor}</p>` : ''}
                    </div>

                    <div class="popup-section">
                        <p><strong>Elemento Sustraído:</strong> ${elementoSustraido}</p>
                        ${comisaria ? `<p><strong>Comisaría:</strong> ${comisaria}</p>` : ''}
                    </div>

                    ${reseña ? `
                    <div class="popup-section">
                        <p><strong>▼ Relato del Hecho</strong></p>
                        <p style="font-size: 0.75rem; line-height: 1.3; color: #bdc3c7;">${reseña}</p>
                    </div>
                    ` : ''}
                </div>

                <p class="popup-nota">Este marcador desaparecerá automáticamente en 1 minuto</p>
            </div>
        `;
    }

    /**
     * Configura la eliminación automática del punto
     */
    configurarEliminacionAutomatica(id_hecho, duracion) {
        // Limpiar timeout anterior si existe
        if (this.timeouts.has(id_hecho)) {
            clearTimeout(this.timeouts.get(id_hecho));
        }

        // Crear nuevo timeout
        const timeout = setTimeout(() => {
            this.removerPunto(id_hecho);
        }, duracion);

        this.timeouts.set(id_hecho, timeout);

        // También remover al cerrar el popup
        const marker = this.puntosTemporales.get(id_hecho);
        if (marker) {
            marker.on('popupclose', () => {
                // Dar oportunidad de volver a abrir, sino eliminar en 2s
                setTimeout(() => {
                    if (!marker.isPopupOpen()) {
                        this.removerPunto(id_hecho);
                    }
                }, 2000);
            });
        }
    }

    /**
     * Elimina un punto temporal
     */
    removerPunto(id_hecho) {
        const map = this.mapRef?.current || this.mapRef;
        const marker = this.puntosTemporales.get(id_hecho);

        if (marker && map) {
            // Animación de desvanecimiento
            const container = marker.getElement();
            if (container) {
                container.style.transition = 'opacity 0.5s ease-out';
                container.style.opacity = '0';
                
                setTimeout(() => {
                    map.removeLayer(marker);
                }, 500);
            } else {
                map.removeLayer(marker);
            }
        }

        // Limpiar referencias
        this.puntosTemporales.delete(id_hecho);
        
        if (this.timeouts.has(id_hecho)) {
            clearTimeout(this.timeouts.get(id_hecho));
            this.timeouts.delete(id_hecho);
        }

        console.log(`🗑️  Punto temporal removido - Hecho: ${id_hecho}`);
    }

    /**
     * Elimina todos los puntos temporales
     */
    limpiarTodos() {
        const ids = Array.from(this.puntosTemporales.keys());
        ids.forEach(id => this.removerPunto(id));
    }

    /**
     * Formatea la fecha
     */
    formatearFecha(fecha) {
        if (!fecha) return 'N/A';
        try {
            const d = new Date(fecha);
            return d.toLocaleDateString('es-AR');
        } catch {
            return fecha;
        }
    }

    /**
     * Reproduce sonido de notificación (opcional)
     */
    reproducirSonido() {
        try {
            // Crear un simple beep con Web Audio API
            const audioContext = new (window.AudioContext || window.webkitAudioContext)();
            const oscillator = audioContext.createOscillator();
            const gain = audioContext.createGain();
            
            oscillator.connect(gain);
            gain.connect(audioContext.destination);
            
            oscillator.frequency.value = 800;
            oscillator.type = 'sine';
            
            gain.gain.setValueAtTime(0.3, audioContext.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.01, audioContext.currentTime + 0.1);
            
            oscillator.start(audioContext.currentTime);
            oscillator.stop(audioContext.currentTime + 0.1);
        } catch (e) {
            // Silent fail - algunos navegadores no permiten audio
        }
    }

    /**
     * Centra el mapa en un hecho sin agregar punto temporal
     * (usado cuando hay jurisdicción/comisaría seleccionada)
     */
    centrarEnHecho(lat, lng, zoom = 18) {
        const map = this.mapRef?.current || this.mapRef;
        if (map && typeof map.setView === 'function') {
            map.setView([lat, lng], zoom);
        }
    }
}

export default TemporaryPointManager;
