import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext.jsx';
import { NotificationProvider } from './context/NotificationContext.jsx';
import Navbar from './components/common/Navbar.jsx';
import Footer from './components/common/Footer.jsx';
import LandingPage from './pages/LandingPage.jsx';
import LoginPage from './pages/LoginPage.jsx';
import RegisterPage from './pages/RegisterPage.jsx';
import ExploreItemsPage from './pages/ExploreItemsPage.jsx';
import AIDetectivePage from './pages/AIDetectivePage.jsx';
import DashboardPage from './pages/DashboardPage.jsx';
import ReportLostPage from './pages/ReportLostPage.jsx';
import ReportFoundPage from './pages/ReportFoundPage.jsx';
import MyItemsListPage from './pages/MyItemsListPage.jsx';
import MatchesPage from './pages/MatchesPage.jsx';
import NotificationsPage from './pages/NotificationsPage.jsx';
import VerificationHubPage from './pages/VerificationHubPage.jsx';
import RecoveryTrackingPage from './pages/RecoveryTrackingPage.jsx';
import ProfileSettingsPage from './pages/ProfileSettingsPage.jsx';
import ItemDetailPage from './pages/ItemDetailPage.jsx';
import ClaimWorkspacePage from './pages/ClaimWorkspacePage.jsx';
import ModeratorConsolePage from './pages/ModeratorConsolePage.jsx';

function ProtectedRoute({ children, roles = null }) {
  const { user, loading } = useAuth();
  if (loading) return <div className="p-8 text-center text-slate-500">Checking session...</div>;
  if (!user) return <Navigate to="/login" replace />;
  if (roles && !roles.includes(user.role)) return <Navigate to="/dashboard" replace />;
  return children;
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <NotificationProvider>
          <div className="min-h-screen flex flex-col bg-slate-50">
            <Navbar />
            <main className="flex-1">
              <Routes>
                <Route path="/" element={<LandingPage />} />
                <Route path="/login" element={<LoginPage />} />
                <Route path="/register" element={<RegisterPage />} />
                <Route path="/explore" element={<ExploreItemsPage />} />
                <Route path="/detective" element={<AIDetectivePage />} />
                <Route path="/items/:id" element={<ItemDetailPage />} />

                <Route
                  path="/dashboard"
                  element={
                    <ProtectedRoute>
                      <DashboardPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/report"
                  element={
                    <ProtectedRoute>
                      <Navigate to="/report/lost" replace />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/report/lost"
                  element={
                    <ProtectedRoute>
                      <ReportLostPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/report/found"
                  element={
                    <ProtectedRoute>
                      <ReportFoundPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/dashboard/lost"
                  element={
                    <ProtectedRoute>
                      <MyItemsListPage reportType="LOST" />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/dashboard/found"
                  element={
                    <ProtectedRoute>
                      <MyItemsListPage reportType="FOUND" />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/dashboard/matches"
                  element={
                    <ProtectedRoute>
                      <MatchesPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/dashboard/notifications"
                  element={
                    <ProtectedRoute>
                      <NotificationsPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/dashboard/verification"
                  element={
                    <ProtectedRoute>
                      <VerificationHubPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/dashboard/recovery"
                  element={
                    <ProtectedRoute>
                      <RecoveryTrackingPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/dashboard/profile"
                  element={
                    <ProtectedRoute>
                      <ProfileSettingsPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/claims/:id"
                  element={
                    <ProtectedRoute>
                      <ClaimWorkspacePage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/moderator"
                  element={
                    <ProtectedRoute roles={['moderator', 'admin']}>
                      <ModeratorConsolePage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/admin"
                  element={
                    <ProtectedRoute roles={['moderator', 'admin']}>
                      <ModeratorConsolePage />
                    </ProtectedRoute>
                  }
                />
              </Routes>
            </main>
            <Footer />
          </div>
        </NotificationProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}
