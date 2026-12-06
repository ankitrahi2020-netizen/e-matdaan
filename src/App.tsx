import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { MotionConfig } from 'framer-motion';
import { AppProvider } from './context/AppContext';
import { useApp } from './context/useApp';
import { Navbar } from './components/Navbar';
import { Footer } from './components/Footer';
import { AccessibilityPanel } from './components/AccessibilityPanel';
import { ToastViewport } from './components/ui';

import LandingPage from './pages/LandingPage';
import RegisterPage from './pages/RegisterPage';
import LoginPage from './pages/LoginPage';
import BallotPage from './pages/BallotPage';
import ReviewPage from './pages/ReviewPage';
import ReceiptPage from './pages/ReceiptPage';
import ResultsPage from './pages/ResultsPage';
import AuditPage from './pages/AuditPage';
import AdminLoginPage from './pages/AdminLoginPage';
import AdminDashboardPage from './pages/AdminDashboardPage';
import ArchitecturePage from './pages/ArchitecturePage';
import InsightsPage from './pages/InsightsPage';
import AssistedPage from './pages/AssistedPage';
import SetupPage from './pages/SetupPage';
import NotFoundPage from './pages/NotFoundPage';

function AppShell() {
  const { toasts, dismissToast, reduceMotion } = useApp();

  return (
    <MotionConfig reducedMotion={reduceMotion ? 'always' : 'user'}>
      <div className="min-h-screen flex flex-col bg-[#F7F9FC]">
        <Navbar />
        <ToastViewport toasts={toasts} onDismiss={dismissToast} />
        <main id="main-content" className="flex-1">
          <Routes>
            <Route path="/" element={<LandingPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/ballot" element={<BallotPage />} />
            <Route path="/review" element={<ReviewPage />} />
            <Route path="/receipt" element={<ReceiptPage />} />
            <Route path="/results" element={<ResultsPage />} />
            <Route path="/audit" element={<AuditPage />} />
            <Route path="/admin/login" element={<AdminLoginPage />} />
            <Route path="/admin" element={<AdminDashboardPage />} />
            <Route path="/architecture" element={<ArchitecturePage />} />
            <Route path="/insights" element={<InsightsPage />} />
            <Route path="/assisted" element={<AssistedPage />} />
            <Route path="/setup" element={<SetupPage />} />
            <Route path="*" element={<NotFoundPage />} />
          </Routes>
        </main>
        <Footer />
        <AccessibilityPanel />
      </div>
    </MotionConfig>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AppProvider>
        <AppShell />
      </AppProvider>
    </BrowserRouter>
  );
}
