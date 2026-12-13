import React, { useState } from 'react';
import { Menu, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { Button } from '../ui/DesignSystem';

export type AppRoute =
  | '/'
  | '/features'
  | '/how-it-works'
  | '/pricing'
  | '/faq'
  | '/contact'
  | '/docs'
  | '/login'
  | '/register'
  | '/forgot-password'
  | '/dashboard'
  | '/admin';

interface PublicLayoutProps {
  currentPath: string;
  onNavigate: (path: AppRoute) => void;
  children: React.ReactNode;
}

export function PublicLayout({ currentPath, onNavigate, children }: PublicLayoutProps) {
  const { firebaseUser } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const navItems: { label: string; path: AppRoute }[] = [
    { label: 'Features', path: '/features' },
    { label: 'How It Works', path: '/how-it-works' },
    { label: 'Pricing', path: '/pricing' },
    { label: 'Docs', path: '/docs' },
    { label: 'FAQ', path: '/faq' },
  ];

  const go = (path: AppRoute) => {
    setMobileMenuOpen(false);
    onNavigate(path);
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#060913] text-slate-100">
      <header className="sticky top-0 z-40 border-b border-slate-800/80 bg-[#060913]/90 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              go('/');
            }}
            className="text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0 font-display"
          >
            Jomach App Studio
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-300">
            {navItems.map((item) => (
              <a
                key={item.path}
                href={item.path}
                onClick={(e) => {
                  e.preventDefault();
                  go(item.path);
                }}
                className={`whitespace-nowrap shrink-0 transition-colors hover:text-white ${
                  currentPath === item.path ? 'text-white underline underline-offset-8 decoration-blue-500' : ''
                }`}
              >
                {item.label}
              </a>
            ))}
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <div className="hidden md:block">
              <Button
                size="sm"
                onClick={() => go(firebaseUser ? '/dashboard' : '/login')}
              >
                {firebaseUser ? 'Open Dashboard' : 'Sign In'}
              </Button>
            </div>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Toggle navigation menu"
              className="md:hidden p-2 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <div className="md:hidden border-t border-slate-800 bg-[#0A0F1E] px-6 py-4 space-y-3">
            <div className="flex flex-col space-y-2">
              {navItems.map((item) => (
                <button
                  key={item.path}
                  type="button"
                  onClick={() => go(item.path)}
                  className={`text-left py-2 text-sm font-medium ${
                    currentPath === item.path ? 'text-blue-400' : 'text-slate-300'
                  }`}
                >
                  {item.label}
                </button>
              ))}
              <button
                type="button"
                onClick={() => go('/contact')}
                className="text-left py-2 text-sm font-medium text-slate-300"
              >
                Contact
              </button>
            </div>
            <div className="pt-2 border-t border-slate-800 flex items-center gap-3">
              <Button className="w-full" onClick={() => go(firebaseUser ? '/dashboard' : '/login')}>
                {firebaseUser ? 'Open Dashboard' : 'Sign In'}
              </Button>
            </div>
          </div>
        )}
      </header>

      <main className="flex-1">{children}</main>

      <footer className="border-t border-slate-800/80 bg-[#050811]">
        <div className="max-w-7xl mx-auto px-6 py-12 grid grid-cols-1 md:grid-cols-4 gap-8">
          <div className="space-y-3 md:col-span-1">
            <div className="text-base font-bold text-white font-display">Jomach App Studio</div>
            <p className="text-sm text-slate-400 leading-relaxed">
              Your Website. Your App. Your Platform. Website-to-application conversion engineering
              for Android, iOS, and Windows.
            </p>
          </div>

          <div className="space-y-2.5 text-sm">
            <div className="font-semibold text-slate-200">Platform</div>
            <ul className="space-y-2 text-slate-400">
              <li>
                <button type="button" onClick={() => go('/features')} className="hover:text-white">
                  Features
                </button>
              </li>
              <li>
                <button type="button" onClick={() => go('/how-it-works')} className="hover:text-white">
                  How It Works
                </button>
              </li>
              <li>
                <button type="button" onClick={() => go('/pricing')} className="hover:text-white">
                  Pricing
                </button>
              </li>
              <li>
                <button type="button" onClick={() => go('/docs')} className="hover:text-white">
                  Documentation
                </button>
              </li>
            </ul>
          </div>

          <div className="space-y-2.5 text-sm">
            <div className="font-semibold text-slate-200">Support</div>
            <ul className="space-y-2 text-slate-400">
              <li>
                <button type="button" onClick={() => go('/faq')} className="hover:text-white">
                  Frequently Asked Questions
                </button>
              </li>
              <li>
                <button type="button" onClick={() => go('/contact')} className="hover:text-white">
                  Contact Engineering Support
                </button>
              </li>
            </ul>
          </div>

          <div className="space-y-2.5 text-sm">
            <div className="font-semibold text-slate-200">Account</div>
            <ul className="space-y-2 text-slate-400">
              <li>
                <button type="button" onClick={() => go('/login')} className="hover:text-white">
                  Login
                </button>
              </li>
              <li>
                <button type="button" onClick={() => go('/register')} className="hover:text-white">
                  Create Account
                </button>
              </li>
              <li>
                <button type="button" onClick={() => go('/forgot-password')} className="hover:text-white">
                  Reset Password
                </button>
              </li>
              <li>
                <button type="button" onClick={() => go('/dashboard')} className="hover:text-white">
                  User Dashboard
                </button>
              </li>
            </ul>
          </div>
        </div>

        <div className="border-t border-slate-800/70">
          <div className="max-w-7xl mx-auto px-6 py-5 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
            <span>© {new Date().getFullYear()} Jomach App Studio. All rights reserved.</span>
            <span>Android APK · Android AAB · iOS IPA · Windows EXE</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
