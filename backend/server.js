const express = require('express');
const http = require('http');
const socketIo = require('socket.io');
const cors = require('cors');
const fileUpload = require('express-fileupload');
const { exec } = require('child_process');
const fs = require('fs');
require('dotenv').config();

const authRoutes = require('./routes/auth');
const regionalesRoutes = require('./routes/regionales');
const registrosRoutes = require('./routes/registros');
const operadoresRoutes = require('./routes/operadores');
const estadisticasRoutes = require('./routes/estadisticas');
const mapaRoutes = require('./routes/mapa');
const trailersRoutes = require('./routes/trailers');
const sidicRoutes = require('./routes/sidic');
const meritosRoutes = require('./routes/meritos');
const iaLocalRoutes = require('./routes/ia_local');
const iaGithubRoutes = require('./routes/ia_github');
const denunciasSinCargarRoutes = require('./routes/denuncias_sin_cargar');
const notificacionesRoutes = require('./routes/notificaciones');
const pdfSearchRoutes = require('./routes/pdf_search');

const app = express();
const server = http.createServer(app);
const io = socketIo(server, {
    cors: {
        origin: '*',
        methods: ['GET', 'POST', 'PUT', 'DELETE']
    }
});

// Middleware
app.use(cors());
app.use(express.json());
app.use(fileUpload({ limits: { fileSize: 20 * 1024 * 1024 } })); // 20MB max
app.use((req, res, next) => {
    // console.log('🔥 PETICIÓN RECIBIDA:', req.method, req.url);
    next();
});

// Servir archivos estáticos (KML, imágenes)
app.use('/public', express.static('public'));

// Servir el frontend compilado (producción)
const path = require('path');
const frontendDist = path.join(__dirname, '..', 'webapp', 'dist');
app.use(express.static(frontendDist));

// Servir las fonts estándar de pdfjs desde node_modules para fallback HTTP (si hiciera falta)
const pdfjsFontsCandidates = [
    path.join(__dirname, 'node_modules', 'pdfjs-dist', 'standard_fonts'),
    path.join(__dirname, '..', 'node_modules', 'pdfjs-dist', 'standard_fonts')
];
const pdfjsFontsPath = pdfjsFontsCandidates.find((p) => fs.existsSync(p));
if (pdfjsFontsPath) {
    app.use('/pdfjs-standard-fonts', express.static(pdfjsFontsPath));
    console.log('✅ Serviendo pdfjs standard_fonts en /pdfjs-standard-fonts desde:', pdfjsFontsPath);
} else {
    console.warn('⚠️ pdfjs standard_fonts no encontrado en candidatos:', pdfjsFontsCandidates.join(' | '));
}

// Rutas
app.use('/api/auth', authRoutes);
app.use('/api/regionales', regionalesRoutes);
app.use('/api/registros', registrosRoutes);
app.use('/api/operadores', operadoresRoutes);
app.use('/api/estadisticas', estadisticasRoutes);
app.use('/api/mapa', mapaRoutes);
app.use('/api/trailers', trailersRoutes);
app.use('/api/sidic', sidicRoutes);
app.use('/api/meritos', meritosRoutes);
app.use('/api/ia-local', iaLocalRoutes);
app.use('/api/ia-github', iaGithubRoutes);
app.use('/api/denuncias-sin-cargar', denunciasSinCargarRoutes);
app.use('/api/notificaciones', notificacionesRoutes);
app.use('/api/search', pdfSearchRoutes);

// Proxy para Google Geocoding (evita CORS del browser)
app.get('/api/places/search', async (req, res) => {
    const { query } = req.query;
    if (!query) return res.status(400).json({ error: 'query requerido' });
    const key = process.env.GOOGLE_MAPS_KEY;
    if (!key) return res.status(500).json({ error: 'GOOGLE_MAPS_KEY no configurada' });
    try {
        const url = `https://maps.googleapis.com/maps/api/geocode/json?address=${encodeURIComponent(query)}&key=${key}&language=es&region=ar`;
        const response = await fetch(url);
        const data = await response.json();
        res.json(data);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Ruta para ejecutar notificaciones.js
app.post('/api/notificaciones/ejecutar', (req, res) => {
    console.log('Ejecutando notificaciones.js...');
    exec('node notificaciones.js', { cwd: __dirname }, (error, stdout, stderr) => {
        if (error) {
            console.error('Error ejecutando notificaciones.js:', error);
            return res.status(500).json({ success: false, error: error.message });
        }
        if (stderr) {
            console.error('Stderr:', stderr);
        }
        console.log('Notificaciones ejecutadas exitosamente:', stdout);
        res.json({ success: true, output: stdout });
    });
});


// Socket.IO para actualizaciones en tiempo real
io.on('connection', (socket) => {
    console.log('Cliente conectado:', socket.id);

    socket.on('subscribe-comisaria', (id_comisaria) => {
        socket.join(`comisaria-${id_comisaria}`);
        console.log(`Cliente ${socket.id} suscrito a comisaria ${id_comisaria}`);
    });

    socket.on('unsubscribe-comisaria', (id_comisaria) => {
        socket.leave(`comisaria-${id_comisaria}`);
        console.log(`Cliente ${socket.id} desuscrito de comisaria ${id_comisaria}`);
    });

    socket.on('disconnect', () => {
        console.log('Cliente desconectado:', socket.id);
    });
});

// Función global para emitir notificaciones de errores
global.emitirNuevosErrores = (errores) => {
    console.log('🔔 Emitiendo notificaciones de errores a todos los clientes conectados');
    io.emit('nuevos-errores', { errores, timestamp: new Date() });
};

// Exportar io para usarlo en otras partes
app.set('io', io);

// SPA fallback — debe ir despues de todas las rutas /api
app.get('*', (req, res) => {
    res.sendFile(path.join(frontendDist, 'index.html'));
});

const PORT = process.env.PORT || 3001;
server.listen(PORT, '0.0.0.0', () => {
    console.log(`🚀 Servidor backend corriendo en puerto ${PORT}`);
});
