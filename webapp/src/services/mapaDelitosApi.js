const API_BASE_URL = (import.meta.env.VITE_API_URL || 'http://localhost:3001').replace(/\/+$/, '');

const buildUrl = (path, params) => {
    let query = '';

    if (params instanceof URLSearchParams) {
        query = params.toString();
    } else if (typeof params === 'string') {
        query = params.replace(/^\?/, '');
    } else if (params && typeof params === 'object') {
        const search = new URLSearchParams();
        Object.entries(params).forEach(([key, value]) => {
            if (value === undefined || value === null || value === '') return;
            if (Array.isArray(value)) {
                value.forEach((entry) => {
                    if (entry !== undefined && entry !== null && entry !== '') {
                        search.append(key, String(entry));
                    }
                });
            } else {
                search.append(key, String(value));
            }
        });
        query = search.toString();
    }

    return `${API_BASE_URL}${path}${query ? `?${query}` : ''}`;
};

const fetchJson = async (path, options = {}) => {
    const { params, headers: customHeaders, ...fetchOptions } = options;

    const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;
    const headers = {
        ...(customHeaders || {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {})
    };

    const response = await fetch(buildUrl(path, params), {
        ...fetchOptions,
        headers
    });
    const data = await response.json().catch(() => null);

    if (!response.ok) {
        const message = data?.error || data?.message || `HTTP ${response.status}`;
        const error = new Error(message);
        error.status = response.status;
        error.data = data;
        throw error;
    }

    return data;
};

export const getRegionalesMapa = () => fetchJson('/api/mapa/regionales');

export const getComisariasMapa = () => fetchJson('/api/mapa/comisarias');

export const getDelitosMapa = () => fetchJson('/api/mapa/delitos');

export const getModusOperandiMapa = (delito) =>
    fetchJson(`/api/mapa/modus-operandi/${encodeURIComponent(delito)}`);

export const getElementosSustraidosMapa = () => fetchJson('/api/mapa/elementos-sustraidos');

export const getRegistrosMapa = (params, options = {}) =>
    fetchJson('/api/mapa/registros', { ...options, params });

export const getAlertasProximidadMapa = (params, options = {}) =>
    fetchJson('/api/mapa/alertas-proximidad', { ...options, params });

export const getAlertasProximidadMapaPeriodo = (params, options = {}) =>
    fetchJson('/api/mapa/alertas-proximidad-mapa', { ...options, params });

export const getNotificacionesPendientes = () =>
    fetchJson('/api/registros/notificaciones-pendientes');

export const buscarNuevosHechos = () =>
    fetchJson('/api/registros/buscar-nuevos-hechos', { method: 'POST' });
