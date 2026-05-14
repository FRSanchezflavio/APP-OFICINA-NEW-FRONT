const extraerClaveDuplicado = (hecho = {}) => {
    const props = hecho?.properties || {};
    return {
        sumario: props.nro_imagen_sumario || null,
        allanamiento: props.id_allanamiento || null
    };
};

const construirIndicesDuplicados = (hechos = []) => {
    const sumarios = new Set();
    const allanamientos = new Set();

    (Array.isArray(hechos) ? hechos : []).forEach((hecho) => {
        const { sumario, allanamiento } = extraerClaveDuplicado(hecho);
        if (sumario) sumarios.add(sumario);
        if (allanamiento) allanamientos.add(allanamiento);
    });

    return { sumarios, allanamientos };
};

export const filtrarHechosNoDuplicados = (hechosNuevos = [], hechosExistentes = []) => {
    const { sumarios, allanamientos } = construirIndicesDuplicados(hechosExistentes);

    return (Array.isArray(hechosNuevos) ? hechosNuevos : []).filter((hecho) => {
        const { sumario, allanamiento } = extraerClaveDuplicado(hecho);

        if (sumario && sumarios.has(sumario)) return false;
        if (allanamiento && allanamientos.has(allanamiento)) return false;

        if (sumario) sumarios.add(sumario);
        if (allanamiento) allanamientos.add(allanamiento);

        return true;
    });
};

export const crearNotificacionesDesdeHechos = (hechos = [], baseTimestamp = Date.now()) => {
    return (Array.isArray(hechos) ? hechos : []).map((hecho, index) => ({
        id: hecho?.properties?.id || baseTimestamp + index,
        hecho,
        timestamp: new Date(),
        leida: false
    }));
};
