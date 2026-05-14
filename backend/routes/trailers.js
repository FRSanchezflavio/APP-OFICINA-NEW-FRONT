const express = require('express');
const router = express.Router();
const db = require('../config/database');

// Obtener todos los trailers y garitas con coordenadas
router.get('/trailers-garitas', async (req, res) => {
    try {
        const query = `
            SELECT 
                OBJECTID,
                NOMBRE,
                DIRECCION,
                JURISDIC as jurisdiccion,
                DISTRICTO as distrito,
                CASE
                    WHEN UPPER(TRIM(COALESCE(TIPO, ''))) = 'TRAILER' THEN 'TRAILER'
                    WHEN UPPER(TRIM(COALESCE(TIPO, ''))) = 'GARITA' THEN 'GARITA'
                    WHEN UPPER(CONCAT(COALESCE(NOMBRE, ''), ' ', COALESCE(DIRECCION, ''))) LIKE '%TRAILER%' THEN 'TRAILER'
                    WHEN UPPER(CONCAT(COALESCE(NOMBRE, ''), ' ', COALESCE(DIRECCION, ''))) LIKE '%GARITA%' THEN 'GARITA'
                    ELSE NULL
                END AS tipo_normalizado,
                coord_x,
                coord_y
            FROM trailers_garitas
            WHERE coord_x IS NOT NULL 
            AND coord_y IS NOT NULL
            ORDER BY NOMBRE
        `;
        
        const [results] = await db.query(query);
        
        // Convertir a formato GeoJSON
        const geojson = {
            type: 'FeatureCollection',
            features: results.map(row => ({
                type: 'Feature',
                geometry: {
                    type: 'Point',
                    coordinates: [parseFloat(row.coord_x), parseFloat(row.coord_y)]
                },
                properties: {
                    id: row.OBJECTID,
                    nombre: row.NOMBRE,
                    direccion: row.DIRECCION,
                    jurisdiccion: row.jurisdiccion,
                    distrito: row.distrito,
                    tipo: row.tipo_normalizado || 'GARITA'
                }
            }))
        };
        
        res.json(geojson);
    } catch (error) {
        console.error('Error obteniendo trailers y garitas:', error);
        res.status(500).json({ error: 'Error al obtener trailers y garitas' });
    }
});

module.exports = router;
