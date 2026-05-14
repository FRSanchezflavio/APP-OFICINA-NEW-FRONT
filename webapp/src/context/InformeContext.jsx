import { createContext, useContext, useState } from 'react';

const InformeContext = createContext();

export const useInforme = () => {
    const context = useContext(InformeContext);
    if (!context) {
        throw new Error('useInforme debe usarse dentro de InformeProvider');
    }
    return context;
};

export const InformeProvider = ({ children }) => {
    const [elementosInforme, setElementosInforme] = useState([]);
    const [contenidoTextoLibre, setContenidoTextoLibre] = useState(['']); // Array de HTML por página
    const [tituloInforme, setTituloInforme] = useState('Informe de Seguridad');

    const agregarElemento = (elemento) => {
        // elemento = { tipo: 'grafico'|'mapa'|'tabla'|'texto', titulo, data, timestamp }
        const nuevoElemento = {
            ...elemento,
            id: Date.now() + Math.random(),
            timestamp: new Date().toISOString()
        };
        setElementosInforme(prev => [...prev, nuevoElemento]);
        return nuevoElemento;
    };

    const eliminarElemento = (id) => {
        setElementosInforme(prev => prev.filter(el => el.id !== id));
    };

    const reordenarElementos = (elementosReordenados) => {
        setElementosInforme(elementosReordenados);
    };

    const limpiarInforme = () => {
        setElementosInforme([]);
        setContenidoTextoLibre(['']);
        setTituloInforme('Informe de Seguridad');
    };

    const actualizarElemento = (id, cambios) => {
        setElementosInforme(prev => 
            prev.map(el => el.id === id ? { ...el, ...cambios } : el)
        );
    };

    const actualizarContenidoTextoLibre = (nuevoContenido) => {
        setContenidoTextoLibre(nuevoContenido);
    };

    const guardarInforme = () => {
        const informeCompleto = {
            titulo: tituloInforme,
            elementos: elementosInforme,
            textoLibre: contenidoTextoLibre,
            fechaGuardado: new Date().toISOString()
        };
        localStorage.setItem('informeGuardado', JSON.stringify(informeCompleto));
        alert('Informe guardado correctamente');
    };

    const cargarInforme = () => {
        const informeGuardado = localStorage.getItem('informeGuardado');
        if (informeGuardado) {
            try {
                const informe = JSON.parse(informeGuardado);
                setTituloInforme(informe.titulo || 'Informe de Seguridad');
                setElementosInforme(informe.elementos || []);
                setContenidoTextoLibre(informe.textoLibre || ['']);
                alert('Informe cargado correctamente');
            } catch (error) {
                alert('Error al cargar el informe: ' + error.message);
            }
        } else {
            alert('No hay informe guardado');
        }
    };

    return (
        <InformeContext.Provider value={{
            elementosInforme,
            contenidoTextoLibre,
            tituloInforme,
            setTituloInforme,
            agregarElemento,
            eliminarElemento,
            reordenarElementos,
            limpiarInforme,
            actualizarElemento,
            actualizarContenidoTextoLibre,
            guardarInforme,
            cargarInforme,
            cantidadElementos: elementosInforme.length
        }}>
            {children}
        </InformeContext.Provider>
    );
};
