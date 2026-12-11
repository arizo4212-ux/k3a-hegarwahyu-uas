import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  apiFetch,
  setAuthToken,
  startRealtimeStream,
  stopRealtimeStream,
} from '../lib/apiClient';
import { resetHrmStore } from '../services/hrmService';
import type {
  AdminUser,
  AppPortalMode,
  AuthSessionUser,
  Employee,
} from '../types/hrm';

interface LoginResponse {
  token: string;
  role: 'admin' | 'employee';
  adminProfile?: AdminUser;
  employeeProfile?: Employee;
}

interface AuthContextValue {
  user: AuthSessionUser | null;
  authReady: boolean;
  portalMode: AppPortalMode;
  setPortalMode: (mode: AppPortalMode) => void;
  role: 'admin' | 'employee' | null;
  adminProfile: AdminUser | null;
  employeeProfile: Employee | null;
  authError: string | null;
  clearAuthError: () => void;
  loginQuickByName: (fullName: string, targetPortal: AppPortalMode) => Promise<void>;
  loginWithEmail: (
    email: string,
    password: string,
    targetPortal: AppPortalMode
  ) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<AuthSessionUser | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [portalMode, setPortalMode] = useState<AppPortalMode>(() => {
    const saved = localStorage.getItem('nusahr_portal_mode');
    return saved === 'admin' ? 'admin' : 'employee';
  });
  const [role, setRole] = useState<'admin' | 'employee' | null>(null);
  const [adminProfile, setAdminProfile] = useState<AdminUser | null>(null);
  const [employeeProfile, setEmployeeProfile] = useState<Employee | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    setAuthReady(true);
    return () => {
      stopRealtimeStream();
    };
  }, []);

  const handleSetPortalMode = (mode: AppPortalMode) => {
    setPortalMode(mode);
    localStorage.setItem('nusahr_portal_mode', mode);
    setAuthError(null);
  };

  const applySessionResponse = (res: LoginResponse) => {
    setAuthToken(res.token);
    resetHrmStore();

    if (res.role === 'admin' && res.adminProfile) {
      setUser({
        uid: res.adminProfile.uid,
        email: res.adminProfile.email,
        displayName: res.adminProfile.fullName,
      });
      setAdminProfile(res.adminProfile);
      setEmployeeProfile(null);
      setRole('admin');
      setPortalMode('admin');
    } else if (res.role === 'employee' && res.employeeProfile) {
      setUser({
        uid: res.employeeProfile.uid,
        email: res.employeeProfile.email,
        displayName: res.employeeProfile.fullName,
      });
      setEmployeeProfile(res.employeeProfile);
      setAdminProfile(null);
      setRole('employee');
      setPortalMode('employee');
    }

    startRealtimeStream();
  };

  const loginQuickByName = async (fullName: string, targetPortal: AppPortalMode) => {
    setAuthError(null);
    try {
      const res = await apiFetch<LoginResponse>('/api/auth/quick-access', {
        method: 'POST',
        body: JSON.stringify({
          fullName: fullName.trim(),
          portalMode: targetPortal,
        }),
      });
      applySessionResponse(res);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal masuk ke sistem.';
      setAuthError(msg);
      throw err;
    }
  };

  const loginWithEmail = async (
    email: string,
    password: string,
    targetPortal: AppPortalMode
  ) => {
    setAuthError(null);
    try {
      const res = await apiFetch<LoginResponse>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          email: email.trim(),
          password,
          portalMode: targetPortal,
        }),
      });
      applySessionResponse(res);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal masuk ke sistem.';
      setAuthError(msg);
      throw err;
    }
  };

  const logout = async () => {
    setAuthError(null);
    stopRealtimeStream();
    setAuthToken(null);
    resetHrmStore();
    setUser(null);
    setRole(null);
    setAdminProfile(null);
    setEmployeeProfile(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        authReady,
        portalMode,
        setPortalMode: handleSetPortalMode,
        role,
        adminProfile,
        employeeProfile,
        authError,
        clearAuthError: () => setAuthError(null),
        loginQuickByName,
        loginWithEmail,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
