import { io } from 'socket.io-client';
import { tokenStorage } from './tokenStorage';

const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || 'http://localhost:3000';

export const socket = io(`${SOCKET_URL}/ws`, {
    autoConnect: false,
    auth: (cb) => cb({ token: tokenStorage.getAccessToken() }),
});

export const connectSocket = () => {
    if (!socket.connected) {
        socket.connect();
    }
};

export const disconnectSocket = () => {
    if (socket.connected) {
        socket.disconnect();
    }
};
