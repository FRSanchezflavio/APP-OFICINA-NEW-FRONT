import { io } from 'socket.io-client';

const SOCKET_URL = import.meta.env.VITE_API_URL || 'http://localhost:3001';

class SocketService {
    constructor() {
        this.socket = null;
    }

    connect() {
        if (!this.socket) {
            this.socket = io(SOCKET_URL, {
                autoConnect: true,
                reconnection: true,
                reconnectionDelay: 1000,
                reconnectionAttempts: 5
            });

            this.socket.on('connect', () => {
                console.log('✅ Socket conectado:', this.socket.id);
            });

            this.socket.on('disconnect', () => {
                console.log('❌ Socket desconectado');
            });

            this.socket.on('connect_error', (error) => {
                console.error('Error de conexión socket:', error);
            });
        }
        return this.socket;
    }

    subscribeToComisaria(idComisaria) {
        if (this.socket) {
            this.socket.emit('subscribe-comisaria', idComisaria);
        }
    }

    unsubscribeFromComisaria(idComisaria) {
        if (this.socket) {
            this.socket.emit('unsubscribe-comisaria', idComisaria);
        }
    }

    disconnect() {
        if (this.socket) {
            this.socket.disconnect();
            this.socket = null;
        }
    }
}

export default new SocketService();
