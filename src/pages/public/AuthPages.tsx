import React, { useState } from 'react';
import { ArrowRight, KeyRound, MailCheck, RefreshCw } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { isFirebaseConfigured } from '../../lib/firebase';
import { AlertBanner, Button, Input, Surface } from '../../components/ui/DesignSystem';
import type { AppRoute } from '../../components/layout/PublicLayout';

function GoogleButton({
  label,
  onClick,
  disabled,
}: {
  label: string;
  onClick: () => void;
  disabled: boolean;
}) {
  return (
    <Button
      type="button"
      variant="outline"
      className="w-full"
      onClick={onClick}
      disabled={disabled}
    >
      <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
        <path
          fill="#4285F4"
          d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
        />
        <path
          fill="#34A853"
          d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
        />
        <path
          fill="#FBBC05"
          d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
        />
        <path
          fill="#EA4335"
          d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
        />
      </svg>
      {label}
    </Button>
  );
}

function mapFirebaseAuthError(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.includes('auth/operation-not-allowed')) {
    return 'Email/Password sign-in is not yet enabled in the Firebase Console Authentication settings. Enable Email/Password in Firebase Console or use Google Sign-In.';
  }
  if (msg.includes('auth/invalid-credential') || msg.includes('auth/wrong-password')) {
    return 'Incorrect email address or password.';
  }
  if (msg.includes('auth/user-not-found')) {
    return 'No account exists for this email address.';
  }
  if (msg.includes('auth/email-already-in-use')) {
    return 'An account with this email address already exists.';
  }
  if (msg.includes('auth/weak-password')) {
    return 'Use a stronger password (at least 6 characters).';
  }
  if (msg.includes('auth/popup-closed-by-user')) {
    return 'Sign-in popup was closed before completion.';
  }
  return msg;
}

export function LoginPage({ onNavigate }: { onNavigate: (path: AppRoute) => void }) {
  const { signInWithEmail, signInWithGoogle } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      await signInWithEmail(email, password);
      onNavigate('/dashboard');
    } catch (err) {
      setError(mapFirebaseAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleGoogle = async () => {
    setLoading(true);
    setError(null);
    try {
      await signInWithGoogle();
      onNavigate('/dashboard');
    } catch (err) {
      setError(mapFirebaseAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-md mx-auto px-6 py-20">
      <Surface className="p-8 space-y-6">
        <div className="space-y-1.5">
          <h1 className="text-2xl font-bold text-white">Sign in to Jomach App Studio</h1>
          <p className="text-sm text-slate-400">
            Access your projects, build history, and subscription controls.
          </p>
        </div>

        {!isFirebaseConfigured && (
          <AlertBanner
            tone="warning"
            title="Firebase Configuration Required"
            message="Firebase credentials are not configured yet. Follow setup instructions to connect your project."
          />
        )}

        {error && <AlertBanner tone="error" message={error} onDismiss={() => setError(null)} />}

        <GoogleButton label="Continue with Google" onClick={handleGoogle} disabled={loading} />

        <div className="relative flex items-center py-1">
          <div className="flex-grow border-t border-slate-800" />
          <span className="shrink-0 px-3 text-xs text-slate-500">or sign in with email</span>
          <div className="flex-grow border-t border-slate-800" />
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <Input
            label="Email Address"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@company.com"
            required
          />
          <Input
            label="Password"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Enter your password"
            required
          />
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => onNavigate('/forgot-password')}
              className="text-xs text-blue-400 hover:text-blue-300"
            >
              Forgot password?
            </button>
          </div>
          <Button type="submit" className="w-full" disabled={loading}>
            {loading ? 'Signing in...' : 'Sign In'}
            <ArrowRight className="w-4 h-4" />
          </Button>
        </form>

        <div className="text-center text-sm text-slate-400 pt-2 border-t border-slate-800/80">
          Need an account?{' '}
          <button
            type="button"
            onClick={() => onNavigate('/register')}
            className="text-blue-400 hover:text-blue-300 font-medium"
          >
            Create account
          </button>
        </div>
      </Surface>
    </div>
  );
}

export function RegisterPage({ onNavigate }: { onNavigate: (path: AppRoute) => void }) {
  const { registerWithEmail, signInWithGoogle } = useAuth();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      await registerWithEmail(name, email, password);
      onNavigate('/dashboard');
    } catch (err) {
      setError(mapFirebaseAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleGoogle = async () => {
    setLoading(true);
    setError(null);
    try {
      await signInWithGoogle();
      onNavigate('/dashboard');
    } catch (err) {
      setError(mapFirebaseAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-md mx-auto px-6 py-20">
      <Surface className="p-8 space-y-6">
        <div className="space-y-1.5">
          <h1 className="text-2xl font-bold text-white">Create your Jomach account</h1>
          <p className="text-sm text-slate-400">
            Start converting your website into Android, iOS, and Windows applications.
          </p>
        </div>

        {error && <AlertBanner tone="error" message={error} onDismiss={() => setError(null)} />}

        <GoogleButton label="Sign up with Google" onClick={handleGoogle} disabled={loading} />

        <div className="relative flex items-center py-1">
          <div className="flex-grow border-t border-slate-800" />
          <span className="shrink-0 px-3 text-xs text-slate-500">or register with email</span>
          <div className="flex-grow border-t border-slate-800" />
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <Input
            label="Full Name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="John Maduka"
            required
          />
          <Input
            label="Email Address"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@company.com"
            required
          />
          <Input
            label="Password"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Minimum 6 characters"
            required
          />
          <Input
            label="Confirm Password"
            type="password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            placeholder="Re-enter password"
            required
          />
          <Button type="submit" className="w-full" disabled={loading}>
            {loading ? 'Creating Account...' : 'Create Account'}
          </Button>
        </form>

        <div className="text-center text-sm text-slate-400 pt-2 border-t border-slate-800/80">
          Already registered?{' '}
          <button
            type="button"
            onClick={() => onNavigate('/login')}
            className="text-blue-400 hover:text-blue-300 font-medium"
          >
            Sign in
          </button>
        </div>
      </Surface>
    </div>
  );
}

export function ForgotPasswordPage({ onNavigate }: { onNavigate: (path: AppRoute) => void }) {
  const { requestPasswordReset } = useAuth();
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setStatus(null);
    try {
      await requestPasswordReset(email);
      setStatus({
        type: 'success',
        text: 'If an account exists for that email, Firebase has dispatched a password reset link.',
      });
    } catch (err) {
      setStatus({ type: 'error', text: mapFirebaseAuthError(err) });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-md mx-auto px-6 py-20">
      <Surface className="p-8 space-y-6">
        <div className="space-y-1.5">
          <div className="w-10 h-10 rounded-lg bg-slate-900 border border-slate-800 flex items-center justify-center text-blue-400 mb-3">
            <KeyRound className="w-5 h-5" />
          </div>
          <h1 className="text-2xl font-bold text-white">Reset your password</h1>
          <p className="text-sm text-slate-400">
            Enter your account email address and we will send you a password reset link.
          </p>
        </div>

        {status && (
          <AlertBanner
            tone={status.type}
            message={status.text}
            onDismiss={() => setStatus(null)}
          />
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <Input
            label="Email Address"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@company.com"
            required
          />
          <Button type="submit" className="w-full" disabled={loading}>
            {loading ? 'Sending Reset Link...' : 'Send Reset Link'}
          </Button>
        </form>

        <div className="text-center text-sm text-slate-400 pt-2 border-t border-slate-800/80">
          Remembered your password?{' '}
          <button
            type="button"
            onClick={() => onNavigate('/login')}
            className="text-blue-400 hover:text-blue-300 font-medium"
          >
            Back to login
          </button>
        </div>
      </Surface>
    </div>
  );
}

export function EmailVerificationGate() {
  const { firebaseUser, resendVerificationEmail, refreshEmailVerification, logout } = useAuth();
  const [message, setMessage] = useState<{ type: 'info' | 'success' | 'error'; text: string } | null>(
    null
  );
  const [busy, setBusy] = useState(false);

  const handleResend = async () => {
    setBusy(true);
    setMessage(null);
    try {
      await resendVerificationEmail();
      setMessage({
        type: 'success',
        text: 'Verification email sent. Check your inbox and spam folder.',
      });
    } catch (err) {
      setMessage({ type: 'error', text: mapFirebaseAuthError(err) });
    } finally {
      setBusy(false);
    }
  };

  const handleRefresh = async () => {
    setBusy(true);
    setMessage(null);
    try {
      const verified = await refreshEmailVerification();
      if (!verified) {
        setMessage({
          type: 'info',
          text: 'Your email is still unverified. Click the verification link in your inbox first.',
        });
      }
    } catch (err) {
      setMessage({ type: 'error', text: mapFirebaseAuthError(err) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-[80vh] flex items-center justify-center p-6">
      <Surface className="max-w-lg w-full p-8 space-y-6">
        <div className="w-11 h-11 rounded-xl bg-blue-950/60 border border-blue-800/60 flex items-center justify-center text-blue-400">
          <MailCheck className="w-5 h-5" />
        </div>
        <div className="space-y-2">
          <h1 className="text-2xl font-bold text-white">Verify your email address</h1>
          <p className="text-sm text-slate-300 leading-relaxed">
            For tenant security, Jomach App Studio requires verified email ownership before creating
            projects or triggering builds. We sent a verification link to{' '}
            <span className="font-mono text-white">{firebaseUser?.email}</span>.
          </p>
        </div>

        {message && (
          <AlertBanner
            tone={message.type}
            message={message.text}
            onDismiss={() => setMessage(null)}
          />
        )}

        <div className="flex flex-wrap gap-3">
          <Button onClick={handleRefresh} disabled={busy}>
            <RefreshCw className="w-4 h-4" />
            I Verified My Email
          </Button>
          <Button variant="outline" onClick={handleResend} disabled={busy}>
            Resend Email
          </Button>
          <Button variant="ghost" onClick={logout} disabled={busy}>
            Sign Out
          </Button>
        </div>
      </Surface>
    </div>
  );
}
