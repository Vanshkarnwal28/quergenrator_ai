import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ToastProvider } from './components/Toast';

// Lazy-load pages for faster initial bundle load
const LandingPage = lazy(() => import('./pages/LandingPage').then((m) => ({ default: m.LandingPage })));
const LoginPage = lazy(() => import('./pages/AuthPages').then((m) => ({ default: m.LoginPage })));
const RegisterPage = lazy(() => import('./pages/AuthPages').then((m) => ({ default: m.RegisterPage })));
const ForgotPasswordPage = lazy(() => import('./pages/AuthPages').then((m) => ({ default: m.ForgotPasswordPage })));
const OverviewPage = lazy(() => import('./pages/OverviewPage').then((m) => ({ default: m.OverviewPage })));
const PlaygroundPage = lazy(() => import('./pages/PlaygroundPage').then((m) => ({ default: m.PlaygroundPage })));
const DatabasesPage = lazy(() => import('./pages/DatabasesPage').then((m) => ({ default: m.DatabasesPage })));
const ConnectDatabasePage = lazy(() => import('./pages/DatabasesPage').then((m) => ({ default: m.ConnectDatabasePage })));
const UploadDatabasePage = lazy(() => import('./pages/UploadDatabasePage').then((m) => ({ default: m.UploadDatabasePage })));
const SchemaExplorerPage = lazy(() => import('./pages/SchemaExplorerPage').then((m) => ({ default: m.SchemaExplorerPage })));
const ModelInfoPage = lazy(() => import('./pages/ModelInfoPage').then((m) => ({ default: m.ModelInfoPage })));
const ModelPerformancePage = lazy(() => import('./pages/ModelPerformancePage').then((m) => ({ default: m.ModelPerformancePage })));
const ToolCallingPage = lazy(() => import('./pages/ToolCallingPage').then((m) => ({ default: m.ToolCallingPage })));
const QueryHistoryPage = lazy(() => import('./pages/HistoryAndAuditPages').then((m) => ({ default: m.QueryHistoryPage })));
const AuditLogsPage = lazy(() => import('./pages/HistoryAndAuditPages').then((m) => ({ default: m.AuditLogsPage })));
const ResearchPaperPage = lazy(() => import('./pages/ResearchPaperPage').then((m) => ({ default: m.ResearchPaperPage })));
const TeamPage = lazy(() => import('./pages/AdminPages').then((m) => ({ default: m.TeamPage })));
const SettingsPage = lazy(() => import('./pages/AdminPages').then((m) => ({ default: m.SettingsPage })));

function LoadingFallback() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-[#f6f8fb] text-slate-500 text-sm">
      Loading GraphQuery AI…
    </div>
  );
}

function ProtectedRoute({ children }) {
  const { user, loading } = useAuth();
  if (loading) return <LoadingFallback />;
  if (!user) return <Navigate to="/login" replace />;
  return children;
}

export default function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <BrowserRouter>
          <Suspense fallback={<LoadingFallback />}>
            <Routes>
              <Route path="/" element={<LandingPage />} />
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />
              <Route path="/forgot-password" element={<ForgotPasswordPage />} />

              <Route path="/app" element={<Navigate to="/app/overview" replace />} />
              <Route path="/app/overview" element={<ProtectedRoute><OverviewPage /></ProtectedRoute>} />
              <Route path="/app/playground" element={<ProtectedRoute><PlaygroundPage /></ProtectedRoute>} />
              <Route path="/app/databases" element={<ProtectedRoute><DatabasesPage /></ProtectedRoute>} />
              <Route path="/app/databases/connect" element={<ProtectedRoute><ConnectDatabasePage /></ProtectedRoute>} />
              <Route path="/app/databases/upload" element={<ProtectedRoute><UploadDatabasePage /></ProtectedRoute>} />
              <Route path="/app/schema" element={<ProtectedRoute><SchemaExplorerPage /></ProtectedRoute>} />
              <Route path="/app/models" element={<ProtectedRoute><ModelInfoPage /></ProtectedRoute>} />
              <Route path="/app/performance" element={<ProtectedRoute><ModelPerformancePage /></ProtectedRoute>} />
              <Route path="/app/tool-calling" element={<ProtectedRoute><ToolCallingPage /></ProtectedRoute>} />
              <Route path="/app/history" element={<ProtectedRoute><QueryHistoryPage /></ProtectedRoute>} />
              <Route path="/app/audit-logs" element={<ProtectedRoute><AuditLogsPage /></ProtectedRoute>} />
              <Route path="/app/research" element={<ProtectedRoute><ResearchPaperPage /></ProtectedRoute>} />
              <Route path="/app/team" element={<ProtectedRoute><TeamPage /></ProtectedRoute>} />
              <Route path="/app/settings" element={<ProtectedRoute><SettingsPage /></ProtectedRoute>} />

              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Suspense>
        </BrowserRouter>
      </AuthProvider>
    </ToastProvider>
  );
}
