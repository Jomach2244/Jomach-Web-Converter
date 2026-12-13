import React, { useEffect, useState } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ErrorBoundary } from './components/ui/ErrorBoundary';
import { PublicLayout, type AppRoute } from './components/layout/PublicLayout';
import { HomePage } from './pages/public/HomePage';
import {
  ContactPage,
  DocsPage,
  FaqPage,
  FeaturesPage,
  HowItWorksPage,
  PricingPage,
} from './pages/public/MarketingPages';
import {
  EmailVerificationGate,
  ForgotPasswordPage,
  LoginPage,
  RegisterPage,
} from './pages/public/AuthPages';
import { UserDashboard } from './pages/dashboard/UserDashboard';
import { AdminDashboard } from './pages/admin/AdminDashboard';

const VALID_PATHS: AppRoute[] = [
  '/',
  '/features',
  '/how-it-works',
  '/pricing',
  '/faq',
  '/contact',
  '/docs',
  '/login',
  '/register',
  '/forgot-password',
  '/dashboard',
  '/admin',
];

function normalizeRoute(pathname: string): AppRoute {
  if (VALID_PATHS.includes(pathname as AppRoute)) {
    return pathname as AppRoute;
  }
  return '/';
}

function AppRouter() {
  const { authReady, firebaseUser } = useAuth();
  const [route, setRoute] = useState<AppRoute>(() =>
    normalizeRoute(typeof window !== 'undefined' ? window.location.pathname : '/')
  );

  useEffect(() => {
    const onPopState = () => {
      setRoute(normalizeRoute(window.location.pathname));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = (nextPath: AppRoute) => {
    if (nextPath !== route) {
      window.history.pushState({}, '', nextPath);
      setRoute(nextPath);
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#060913] text-slate-300 flex items-center justify-center">
        <div className="text-sm font-medium">Loading Jomach App Studio...</div>
      </div>
    );
  }

  // Protected Dashboard and Admin routes
  if (route === '/dashboard' || route === '/admin') {
    if (!firebaseUser) {
      return (
        <PublicLayout currentPath="/login" onNavigate={navigate}>
          <LoginPage onNavigate={navigate} />
        </PublicLayout>
      );
    }

    if (!firebaseUser.emailVerified) {
      return (
        <PublicLayout currentPath={route} onNavigate={navigate}>
          <EmailVerificationGate />
        </PublicLayout>
      );
    }

    if (route === '/admin') {
      return <AdminDashboard onNavigate={navigate} />;
    }

    return <UserDashboard onNavigate={navigate} />;
  }

  // Public Website Routes
  return (
    <PublicLayout currentPath={route} onNavigate={navigate}>
      {route === '/' && <HomePage onNavigate={navigate} />}
      {route === '/features' && <FeaturesPage onNavigate={navigate} />}
      {route === '/how-it-works' && <HowItWorksPage onNavigate={navigate} />}
      {route === '/pricing' && <PricingPage onNavigate={navigate} />}
      {route === '/faq' && <FaqPage />}
      {route === '/contact' && <ContactPage />}
      {route === '/docs' && <DocsPage />}
      {route === '/login' && <LoginPage onNavigate={navigate} />}
      {route === '/register' && <RegisterPage onNavigate={navigate} />}
      {route === '/forgot-password' && <ForgotPasswordPage onNavigate={navigate} />}
    </PublicLayout>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <AppRouter />
      </AuthProvider>
    </ErrorBoundary>
  );
}
