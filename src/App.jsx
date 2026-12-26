import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { isFirebaseConfigured } from './firebase';
import { AuthProvider, useAuth } from './context/AuthContext';
import SetupNotice from './components/SetupNotice';
import Layout from './components/Layout';
import AuthPage from './pages/AuthPage';
import DashboardPage from './pages/DashboardPage';
import ScanAttendancePage from './pages/ScanAttendancePage';
import ScheduleMatchesPage from './pages/ScheduleMatchesPage';
import ProfileGrowthPage from './pages/ProfileGrowthPage';
import EditProfilePage from './pages/EditProfilePage';
import AiCoachPage from './pages/AiCoachPage';
import AdminPage from './pages/AdminPage';

function AppRoutes() {
  const { user, loading, isStaff } = useAuth();

  if (!isFirebaseConfigured) {
    return <SetupNotice />;
  }

  if (loading) {
    return (
      <div className="auth-screen">
        <div style={{ textAlign: 'center', color: 'var(--text-muted)' }}>
          <div style={{ fontSize: 16, fontWeight: 700, color: 'var(--text)', marginBottom: 6 }}>
            Loading Kabaddi Squad...
          </div>
          <div style={{ fontSize: 13 }}>Connecting to Firebase</div>
        </div>
      </div>
    );
  }

  if (!user) {
    return <AuthPage />;
  }

  return (
    <Routes>
      <Route element={<Layout />}>
        <Route path="/" element={<DashboardPage />} />
        <Route path="/scan" element={<ScanAttendancePage />} />
        <Route path="/schedule" element={<ScheduleMatchesPage />} />
        <Route path="/profile" element={<ProfileGrowthPage />} />
        <Route path="/profile/edit" element={<EditProfilePage />} />
        <Route path="/coach" element={<AiCoachPage />} />
        <Route path="/admin" element={isStaff ? <AdminPage /> : <Navigate to="/" replace />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </BrowserRouter>
  );
}
