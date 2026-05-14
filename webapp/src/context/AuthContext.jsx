import { createContext, useContext, useState, useCallback, useEffect } from 'react';

const AuthContext = createContext(null);

const SIMULATED_USER = {
  nombre: 'A. Rossi',
  email: 'a.rossi@policia.gob.ar',
  rol: 'Comisario General',
  regional: 'Capital',
};

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    try {
      const stored = localStorage.getItem('usuario');
      const token = localStorage.getItem('token');
      if (stored && token) return JSON.parse(stored);
    } catch { /* ignore */ }
    return null;
  });

  const [isAuthenticated, setIsAuthenticated] = useState(() => {
    return !!localStorage.getItem('token');
  });

  const login = useCallback(async (email, password) => {
    // Try real API first, fall back to simulated login
    try {
      const { default: api } = await import('../services/api');
      const response = await api.post('/auth/login', { email, contraseña: password });
      localStorage.setItem('token', response.data.token);
      localStorage.setItem('usuario', JSON.stringify(response.data.usuario));
      setUser(response.data.usuario);
      setIsAuthenticated(true);
      return { success: true };
    } catch (apiErr) {
      // Simulated login fallback
      if (email && password && password.length >= 4) {
        const simulatedToken = 'sim_' + Date.now();
        localStorage.setItem('token', simulatedToken);
        localStorage.setItem('usuario', JSON.stringify(SIMULATED_USER));
        setUser(SIMULATED_USER);
        setIsAuthenticated(true);
        return { success: true };
      }
      return {
        success: false,
        error: apiErr.response?.data?.error || 'Credenciales inválidas. Ingrese email y contraseña.',
      };
    }
  }, []);

  const logout = useCallback(() => {
    localStorage.removeItem('token');
    localStorage.removeItem('usuario');
    setUser(null);
    setIsAuthenticated(false);
  }, []);

  return (
    <AuthContext.Provider value={{ user, isAuthenticated, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}

export default AuthContext;
