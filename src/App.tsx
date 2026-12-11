import React from 'react';
import { AdminBackoffice } from './components/admin/AdminBackoffice';
import { EmployeePWA } from './components/employee/EmployeePWA';
import { LoginGateway } from './components/LoginGateway';
import { AppErrorBoundary, OfflineIndicator } from './components/PWAWidgets';
import { AuthProvider, useAuth } from './contexts/AuthContext';

const AppRouter: React.FC = () => {
  const { authReady, user, role } = useAuth();

  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="text-center space-y-3">
          <div className="w-10 h-10 rounded-2xl bg-emerald-600 text-white font-display font-bold text-lg flex items-center justify-center mx-auto animate-pulse">
            N
          </div>
          <p className="text-xs font-medium text-slate-500">Memuat sistem NusaHR...</p>
        </div>
      </div>
    );
  }

  if (!user || !role) {
    return <LoginGateway />;
  }

  if (role === 'admin') {
    return <AdminBackoffice />;
  }

  return <EmployeePWA />;
};

export default function App() {
  return (
    <AppErrorBoundary>
      <AuthProvider>
        <OfflineIndicator />
        <AppRouter />
      </AuthProvider>
    </AppErrorBoundary>
  );
}
