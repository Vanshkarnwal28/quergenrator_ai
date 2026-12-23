import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api, getToken, setToken } from '../lib/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [databases, setDatabases] = useState([]);
  const [activeDbId, setActiveDbId] = useState('');
  const [modelStatus, setModelStatus] = useState(null);

  const refreshDatabases = useCallback(async () => {
    if (!getToken()) {
      setDatabases([]);
      return [];
    }
    try {
      const list = await api.get('/databases');
      setDatabases(list);
      setActiveDbId((prev) => {
        if (prev && list.some((d) => d.id === prev)) return prev;
        return list[0]?.id || '';
      });
      return list;
    } catch {
      return [];
    }
  }, []);

  const refreshModelStatus = useCallback(async () => {
    if (!getToken()) return null;
    try {
      const info = await api.get('/ai/model-info');
      setModelStatus(info);
      return info;
    } catch {
      return null;
    }
  }, []);

  const loadSession = useCallback(async () => {
    if (!getToken()) {
      setLoading(false);
      return;
    }
    try {
      const me = await api.get('/auth/me');
      setUser(me);
      await Promise.all([refreshDatabases(), refreshModelStatus()]);
    } catch {
      setToken('');
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, [refreshDatabases, refreshModelStatus]);

  useEffect(() => {
    loadSession();
  }, [loadSession]);

  const login = async (email, password) => {
    const res = await api.post('/auth/login', { email, password });
    setToken(res.access_token);
    setUser(res.user);
    await Promise.all([refreshDatabases(), refreshModelStatus()]);
    return res.user;
  };

  const register = async (payload) => {
    const res = await api.post('/auth/register', payload);
    setToken(res.access_token);
    setUser(res.user);
    await Promise.all([refreshDatabases(), refreshModelStatus()]);
    return res.user;
  };

  const logout = () => {
    setToken('');
    setUser(null);
    setDatabases([]);
    setActiveDbId('');
    setModelStatus(null);
  };

  const activeDb = databases.find((d) => d.id === activeDbId) || null;

  return (
    <AuthContext.Provider
      value={{
        user,
        setUser,
        loading,
        login,
        register,
        logout,
        databases,
        refreshDatabases,
        activeDbId,
        setActiveDbId,
        activeDb,
        modelStatus,
        refreshModelStatus,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
