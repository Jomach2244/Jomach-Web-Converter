import React, { useState } from 'react';
import {
  BookOpen,
  Check,
  ChevronDown,
  Cpu,
  Lock,
  Mail,
  Server,
  Shield,
  Smartphone,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { formatNaira } from '../../lib/plans';
import { AlertBanner, Button, Input, Surface, TextArea } from '../../components/ui/DesignSystem';
import type { AppRoute } from '../../components/layout/PublicLayout';

export function FeaturesPage({ onNavigate }: { onNavigate: (path: AppRoute) => void }) {
  const sections = [
    {
      title: '6-Step App Creation Wizard',
      detail:
        'Capture website URLs, validate syntax and SSRF safety, configure semantic versions, reverse-domain package IDs, icons, splash screens, and platform-specific SDK settings.',
    },
    {
      title: 'Multi-Platform Target Matrix',
      detail:
        'Prepare configurations for Android APK, Android AAB, iOS IPA, Windows EXE Installer, and Windows Portable EXE from a single project record.',
    },
    {
      title: 'Build Centre & Development Adapter',
      detail:
        'Inspect preflight subscription entitlements, trigger the clearly labelled Development Build Adapter, review timestamped logs, and track build status history.',
    },
    {
      title: 'Role-Based Admin Console',
      detail:
        'Manage users, projects, build queues, pricing plans, credit balances, support tickets, platform toggles, and immutable audit logs behind verified admin rules.',
    },
    {
      title: 'Credit & Quota Architecture',
      detail:
        'Track monthly Android build limits separately from iOS and Windows build credits so macOS and Windows compute costs remain sustainable.',
    },
    {
      title: 'Security-First Foundation',
      detail:
        'Strict Firestore rules, verified email gates, server-side Firebase ID token verification, sliding-window rate limiting, and DNS-resolving SSRF guards.',
    },
  ];

  return (
    <div className="max-w-7xl mx-auto px-6 py-16 space-y-12">
      <div className="max-w-3xl space-y-3">
        <div className="text-xs font-medium text-blue-400">Platform Capabilities</div>
        <h1 className="text-3xl sm:text-4xl font-bold text-white tracking-tight">
          Engineered for reliable website-to-application delivery
        </h1>
        <p className="text-slate-400 text-base leading-relaxed">
          Jomach App Studio separates web control-plane workflows from OS-isolated native build
          workers so every release remains auditable, secure, and scalable.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {sections.map((s) => (
          <Surface key={s.title} className="p-6 space-y-3">
            <h2 className="text-lg font-semibold text-white">{s.title}</h2>
            <p className="text-sm text-slate-400 leading-relaxed">{s.detail}</p>
          </Surface>
        ))}
      </div>

      <Surface className="p-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
        <div className="space-y-1">
          <h3 className="text-lg font-semibold text-white">Ready to structure your first app project?</h3>
          <p className="text-sm text-slate-400">
            Create an account and configure your website inside the App Creation Wizard.
          </p>
        </div>
        <Button onClick={() => onNavigate('/register')}>Create Free Account</Button>
      </Surface>
    </div>
  );
}

export function HowItWorksPage({ onNavigate }: { onNavigate: (path: AppRoute) => void }) {
  const workers = [
    {
      platform: 'Android Build Workers',
      formats: 'APK & AAB',
      stack: 'Capacitor CLI · Android SDK · Gradle · apksigner',
      notes:
        'Runs in isolated Linux containers. Compiles debug or Play-ready AAB bundles with configurable minSdk/targetSdk and keystore injection.',
    },
    {
      platform: 'iOS Build Workers',
      formats: 'IPA',
      stack: 'Capacitor CLI · macOS Runner · Xcode · Provisioning Profiles',
      notes:
        'Requires dedicated Apple Silicon macOS nodes for xcodebuild compilation and Apple distribution signing.',
    },
    {
      platform: 'Windows Build Workers',
      formats: 'EXE Installer & Portable EXE',
      stack: 'Electron · electron-builder · NSIS · Authenticode',
      notes:
        'Packages desktop shells with configurable initial window dimensions and optional auto-update metadata.',
    },
  ];

  return (
    <div className="max-w-7xl mx-auto px-6 py-16 space-y-14">
      <div className="max-w-3xl space-y-3">
        <div className="text-xs font-medium text-blue-400">Conversion Architecture</div>
        <h1 className="text-3xl sm:text-4xl font-bold text-white tracking-tight">
          How websites become native Android, iOS, and Windows apps
        </h1>
        <p className="text-slate-400 text-base leading-relaxed">
          Customer websites are never executed on the main API server. Configuration happens in the
          control plane while compilation executes in isolated OS-specific worker pools.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {workers.map((w) => (
          <Surface key={w.platform} className="p-6 space-y-4">
            <div className="flex items-center justify-between">
              <Cpu className="w-5 h-5 text-blue-400" />
              <span className="text-xs font-mono text-slate-400">{w.formats}</span>
            </div>
            <h2 className="text-lg font-semibold text-white">{w.platform}</h2>
            <div className="text-xs font-mono text-violet-300 bg-[#080D1A] border border-slate-800 rounded-lg px-3 py-2">
              {w.stack}
            </div>
            <p className="text-sm text-slate-400 leading-relaxed">{w.notes}</p>
          </Surface>
        ))}
      </div>

      <Surface className="p-6 sm:p-8 space-y-4">
        <div className="flex items-center gap-2 text-amber-300 text-sm font-medium">
          <Server className="w-4 h-4" />
          <span>Phase 1 Status Transparency</span>
        </div>
        <p className="text-sm text-slate-300 leading-relaxed">
          In Phase 1, the Build Centre operates with a clearly labelled Development Build Adapter. It
          validates URLs, checks your subscription and credit balances, and logs pipeline steps
          without fabricating fake APK, AAB, IPA, or EXE files. Remote workers attach in Phase 2.
        </p>
        <div>
          <Button variant="outline" onClick={() => onNavigate('/docs')}>
            Read Technical Architecture Docs
          </Button>
        </div>
      </Surface>
    </div>
  );
}

export function PricingPage({ onNavigate }: { onNavigate: (path: AppRoute) => void }) {
  const { plans, firebaseUser } = useAuth();

  return (
    <div className="max-w-7xl mx-auto px-6 py-16 space-y-12">
      <div className="max-w-3xl space-y-3">
        <div className="text-xs font-medium text-blue-400">Configurable Subscription Plans</div>
        <h1 className="text-3xl sm:text-4xl font-bold text-white tracking-tight">
          Pricing and build credit structure
        </h1>
        <p className="text-slate-400 text-base leading-relaxed">
          All initial prices are configurable examples managed through the Admin Console. Live
          Paystack billing activates in Phase 2 once keys and webhooks are configured.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {plans.map((plan) => (
          <Surface
            key={plan.id}
            className={`p-6 flex flex-col justify-between space-y-6 ${
              plan.id === 'pro' ? 'border-blue-500/70 bg-[#0D152B]' : ''
            }`}
          >
            <div className="space-y-4">
              <div>
                <h2 className="text-xl font-bold text-white">{plan.name}</h2>
                <p className="text-sm text-slate-400 mt-1">{plan.tagline}</p>
              </div>
              <div className="flex items-baseline gap-1">
                <span className="text-3xl font-bold text-white tabular-nums">
                  {formatNaira(plan.monthlyPriceNgn)}
                </span>
                <span className="text-xs text-slate-400">/ month</span>
              </div>
              <ul className="space-y-2.5 text-sm text-slate-300 pt-4 border-t border-slate-800">
                <li className="flex items-center gap-2">
                  <Check className="w-4 h-4 text-blue-400 shrink-0" />
                  <span className="tabular-nums">{plan.maxActiveProjects} active projects</span>
                </li>
                <li className="flex items-center gap-2">
                  <Check className="w-4 h-4 text-blue-400 shrink-0" />
                  <span className="tabular-nums">{plan.monthlyAndroidBuilds} Android builds / month</span>
                </li>
                <li className="flex items-center gap-2">
                  <Check className="w-4 h-4 text-blue-400 shrink-0" />
                  <span className="tabular-nums">{plan.iosBuildCreditsIncluded} included iOS credits</span>
                </li>
                <li className="flex items-center gap-2">
                  <Check className="w-4 h-4 text-blue-400 shrink-0" />
                  <span className="tabular-nums">{plan.windowsBuildCreditsIncluded} included Windows credits</span>
                </li>
                <li className="flex items-center gap-2">
                  <Check className="w-4 h-4 text-blue-400 shrink-0" />
                  <span>{plan.allowCustomBranding ? 'No Jomach watermark' : 'Jomach branding'}</span>
                </li>
                <li className="flex items-center gap-2">
                  <Check className="w-4 h-4 text-blue-400 shrink-0" />
                  <span>{plan.priorityQueue ? 'Priority build queue' : 'Standard queue'}</span>
                </li>
              </ul>
            </div>

            <Button
              variant={plan.id === 'pro' ? 'primary' : 'outline'}
              className="w-full"
              onClick={() => onNavigate(firebaseUser ? '/dashboard' : '/register')}
            >
              {firebaseUser ? 'Manage in Dashboard' : 'Get Started'}
            </Button>
          </Surface>
        ))}
      </div>

      <Surface className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-slate-800 text-slate-400">
              <th className="py-3.5 px-5 font-medium">Entitlement</th>
              {plans.map((p) => (
                <th key={p.id} className="py-3.5 px-5 font-semibold text-white">
                  {p.name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/80 text-slate-300">
            <tr>
              <td className="py-3.5 px-5">Monthly Price</td>
              {plans.map((p) => (
                <td key={p.id} className="py-3.5 px-5 font-mono tabular-nums">
                  {formatNaira(p.monthlyPriceNgn)}
                </td>
              ))}
            </tr>
            <tr>
              <td className="py-3.5 px-5">Active Projects</td>
              {plans.map((p) => (
                <td key={p.id} className="py-3.5 px-5 font-mono tabular-nums">
                  {p.maxActiveProjects}
                </td>
              ))}
            </tr>
            <tr>
              <td className="py-3.5 px-5">Android Monthly Builds</td>
              {plans.map((p) => (
                <td key={p.id} className="py-3.5 px-5 font-mono tabular-nums">
                  {p.monthlyAndroidBuilds}
                </td>
              ))}
            </tr>
            <tr>
              <td className="py-3.5 px-5">Supported Formats</td>
              {plans.map((p) => (
                <td key={p.id} className="py-3.5 px-5 font-mono text-xs">
                  {p.allowedFormats.join(', ').toUpperCase()}
                </td>
              ))}
            </tr>
            <tr>
              <td className="py-3.5 px-5">Team Collaboration</td>
              {plans.map((p) => (
                <td key={p.id} className="py-3.5 px-5">
                  {p.teamCollaboration ? 'Included' : 'Not included'}
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </Surface>
    </div>
  );
}

export function FaqPage() {
  const [openIndex, setOpenIndex] = useState<number | null>(0);
  const faqs = [
    {
      q: 'Can I convert any public website into an application?',
      a: 'Yes, provided the site uses HTTP or HTTPS and resolves to a public internet address. Internal network addresses, localhost URLs, and cloud metadata endpoints are automatically blocked for security.',
    },
    {
      q: 'What is the difference between Android APK and Android AAB?',
      a: 'APK files are directly installable packages useful for device testing and private distribution. AAB (Android App Bundle) is the publishing format required by Google Play.',
    },
    {
      q: 'Why do iOS and Windows builds use separate build credits?',
      a: 'iOS compilation requires dedicated macOS Apple Silicon infrastructure and Xcode signing, while Windows builds use Electron packagers on Windows runners. Separate credits let plans scale predictably.',
    },
    {
      q: 'How are Paystack payments handled?',
      a: 'Paystack checkout integration is architecturally prepared without fake payment confirmations. Live upgrades will verify signed Paystack webhooks on the backend before updating Firestore entitlements.',
    },
    {
      q: 'Can administrators adjust pricing and build quotas?',
      a: 'Yes. Verified administrators can edit plan pricing, project limits, monthly Android allowances, format entitlements, and individual user credit balances directly in the Admin Console.',
    },
  ];

  return (
    <div className="max-w-4xl mx-auto px-6 py-16 space-y-8">
      <div className="space-y-2">
        <div className="text-xs font-medium text-blue-400">FAQ</div>
        <h1 className="text-3xl font-bold text-white tracking-tight">Frequently Asked Questions</h1>
        <p className="text-slate-400 text-base">
          Technical, billing, and platform details for Jomach App Studio.
        </p>
      </div>

      <div className="divide-y divide-slate-800 border border-slate-800 rounded-xl bg-[#0D1322]">
        {faqs.map((item, idx) => {
          const open = openIndex === idx;
          return (
            <div key={item.q} className="p-6">
              <button
                type="button"
                onClick={() => setOpenIndex(open ? null : idx)}
                className="w-full flex items-center justify-between gap-4 text-left"
              >
                <span className="text-base font-medium text-white">{item.q}</span>
                <ChevronDown
                  className={`w-4 h-4 text-slate-400 shrink-0 transition-transform ${
                    open ? 'rotate-180' : ''
                  }`}
                />
              </button>
              {open && <p className="mt-3 text-sm text-slate-400 leading-relaxed">{item.a}</p>}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function ContactPage() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setResult(null);
    try {
      const res = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email, subject, message }),
      });
      const data = await res.json();
      if (!res.ok) {
        setResult({ type: 'error', text: data.error || 'Could not submit inquiry.' });
      } else {
        setResult({
          type: 'success',
          text: `${data.message} Reference: ${data.referenceId}`,
        });
        setName('');
        setEmail('');
        setSubject('');
        setMessage('');
      }
    } catch {
      setResult({ type: 'error', text: 'Network error while submitting form.' });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-6 py-16 space-y-8">
      <div className="space-y-2">
        <div className="text-xs font-medium text-blue-400">Contact</div>
        <h1 className="text-3xl font-bold text-white tracking-tight">Contact Jomach App Studio</h1>
        <p className="text-slate-400 text-base">
          Questions about platform plans, custom builds, or enterprise workers? Send us a message.
        </p>
      </div>

      <Surface className="p-6 sm:p-8">
        <form onSubmit={handleSubmit} className="space-y-5">
          {result && (
            <AlertBanner
              tone={result.type}
              message={result.text}
              onDismiss={() => setResult(null)}
            />
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <Input
              label="Full Name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Adaeze Okafor"
              required
            />
            <Input
              label="Email Address"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="adaeze@company.com"
              required
            />
          </div>
          <Input
            label="Subject"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            placeholder="Enterprise Android and iOS packaging inquiry"
            required
          />
          <TextArea
            label="Message"
            rows={5}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Describe your website, target platforms, and timeline..."
            required
          />
          <div className="flex items-center justify-between gap-4">
            <span className="text-xs text-slate-400 flex items-center gap-1.5">
              <Mail className="w-3.5 h-3.5" />
              Signed-in users can also open persistent tickets inside Help &amp; Support.
            </span>
            <Button type="submit" disabled={submitting}>
              {submitting ? 'Sending...' : 'Send Message'}
            </Button>
          </div>
        </form>
      </Surface>
    </div>
  );
}

export function DocsPage() {
  return (
    <div className="max-w-5xl mx-auto px-6 py-16 space-y-10">
      <div className="space-y-2">
        <div className="text-xs font-medium text-blue-400">Documentation</div>
        <h1 className="text-3xl font-bold text-white tracking-tight">
          Architecture &amp; Platform Documentation
        </h1>
        <p className="text-slate-400 text-base leading-relaxed">
          Reference documentation for Phase 1 control plane operations and Phase 2 isolated build
          workers.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <Surface className="p-6 space-y-3">
          <div className="flex items-center gap-2 text-blue-400 text-sm font-semibold">
            <Lock className="w-4 h-4" />
            <span>Authentication &amp; Data Isolation</span>
          </div>
          <p className="text-sm text-slate-400 leading-relaxed">
            Authentication uses Firebase Auth with Google Sign-In and Email/Password flows. Standard
            writes in Firestore require verified email status (`email_verified == true`) and strict
            `ownerId` matching.
          </p>
        </Surface>

        <Surface className="p-6 space-y-3">
          <div className="flex items-center gap-2 text-violet-400 text-sm font-semibold">
            <Shield className="w-4 h-4" />
            <span>URL Inspection &amp; SSRF Protection</span>
          </div>
          <p className="text-sm text-slate-400 leading-relaxed">
            Submitted URLs are checked on the Node.js backend via scheme allowlisting, port limits
            (80/443), private CIDR blocking, and DNS resolution checks to prevent internal network
            or cloud metadata access.
          </p>
        </Surface>

        <Surface className="p-6 space-y-3">
          <div className="flex items-center gap-2 text-blue-400 text-sm font-semibold">
            <Smartphone className="w-4 h-4" />
            <span>Android &amp; iOS Worker Pipeline (Phase 2)</span>
          </div>
          <p className="text-sm text-slate-400 leading-relaxed">
            Android jobs will dispatch to isolated Linux containers running Capacitor, Android SDK,
            and Gradle to produce APK and AAB artifacts. iOS jobs will dispatch to macOS Apple
            Silicon nodes running Xcode for signed IPA archives.
          </p>
        </Surface>

        <Surface className="p-6 space-y-3">
          <div className="flex items-center gap-2 text-violet-400 text-sm font-semibold">
            <BookOpen className="w-4 h-4" />
            <span>Windows Worker Pipeline &amp; Paystack (Phase 2)</span>
          </div>
          <p className="text-sm text-slate-400 leading-relaxed">
            Windows builds package applications via Electron and `electron-builder` into NSIS
            installers or portable executables. Paystack billing uses server-side secret keys and
            signed webhooks—never client-trusted upgrades.
          </p>
        </Surface>
      </div>
    </div>
  );
}
