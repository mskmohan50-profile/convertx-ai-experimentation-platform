import { BrowserRouter, Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import { AppShell } from '@/components/layout/AppShell';
import { MarketingShell } from '@/components/layout/MarketingShell';
import { LoadingState } from '@/components/ui';
import { AuthProvider, useAuth } from '@/lib/auth';
import { AnalyticsPage } from '@/pages/AnalyticsPage';
import { DashboardPage } from '@/pages/DashboardPage';
import { ExperimentDetailPage } from '@/pages/ExperimentDetailPage';
import { ExperimentsPage } from '@/pages/ExperimentsPage';
import { LoginPage } from '@/pages/LoginPage';
import { MarketingPage } from '@/pages/MarketingPage';
import { NotFoundPage } from '@/pages/NotFoundPage';
import { PageBuilderPage } from '@/pages/PageBuilderPage';
import { PagesPage } from '@/pages/PagesPage';
import { PublicLandingPage } from '@/pages/PublicLandingPage';
import { RegisterPage } from '@/pages/RegisterPage';
import { SettingsPage } from '@/pages/SettingsPage';

function ProtectedRoute() {
  const { status } = useAuth();
  const location = useLocation();

  if (status === 'loading') return <div className="flex min-h-screen items-center justify-center bg-navy-950"><LoadingState label="Checking your session…" /></div>;
  if (status === 'unauthenticated') return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  return <Outlet />;
}

function GuestRoute({ children }: { children: React.ReactNode }) {
  const { status } = useAuth();
  if (status === 'authenticated') return <Navigate to="/dashboard" replace />;
  return <>{children}</>;
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route element={<MarketingShell />}>
            <Route path="/" element={<MarketingPage />} />
          </Route>
          <Route path="/login" element={<GuestRoute><LoginPage /></GuestRoute>} />
          <Route path="/register" element={<GuestRoute><RegisterPage /></GuestRoute>} />
          <Route path="/p/:slug" element={<PublicLandingPage />} />
          <Route element={<ProtectedRoute />}>
            <Route element={<AppShell />}>
              <Route path="/dashboard" element={<DashboardPage />} />
              <Route path="/pages" element={<PagesPage />} />
              <Route path="/pages/new" element={<PageBuilderPage />} />
              <Route path="/pages/:id/edit" element={<PageBuilderPage />} />
              <Route path="/experiments" element={<ExperimentsPage />} />
              <Route path="/experiments/:id" element={<ExperimentDetailPage />} />
              <Route path="/experiments/:id/analytics" element={<AnalyticsPage />} />
              <Route path="/settings" element={<SettingsPage />} />
            </Route>
          </Route>
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}
