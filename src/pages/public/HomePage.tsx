import React, { useState } from 'react';
import {
  ArrowRight,
  Check,
  ChevronDown,
  Layers,
  Laptop,
  ShieldCheck,
  Smartphone,
  Terminal,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { FORMAT_META, formatNaira } from '../../lib/plans';
import { Button, Surface } from '../../components/ui/DesignSystem';
import type { AppRoute } from '../../components/layout/PublicLayout';

const HOME_FAQS = [
  {
    q: 'Which output formats will Jomach App Studio generate?',
    a: 'The platform architecture supports Android APK, Android App Bundle (AAB), iOS IPA, Windows EXE Installer, and Windows Portable EXE through isolated OS-specific build workers.',
  },
  {
    q: 'How does website-to-app packaging work technically?',
    a: 'Mobile builds wrap your responsive web application using Capacitor with native Android SDK/Gradle and macOS Xcode toolchains, while Windows desktop builds package your web origin using Electron and electron-builder.',
  },
  {
    q: 'What is included in this Phase 1 SaaS release?',
    a: 'Phase 1 delivers account authentication, Firestore project storage, the 6-step App Creation Wizard, the Build Centre with a labelled Development Build Adapter, configurable subscription plans, and the protected Admin Console. Live remote APK/AAB/IPA/EXE compilation workers activate in Phase 2.',
  },
  {
    q: 'Are subscription prices and build credits configurable?',
    a: 'Yes. The initial Free (₦0), Pro (₦5,000), and Business (₦15,000) tiers are editable directly from the Admin Dashboard alongside monthly Android build quotas and separate iOS and Windows credits.',
  },
];

export function HomePage({ onNavigate }: { onNavigate: (path: AppRoute) => void }) {
  const { firebaseUser, plans } = useAuth();
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [workersImgFailed, setWorkersImgFailed] = useState(false);
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);

  return (
    <div>
      {/* Hero Section */}
      <section className="relative overflow-hidden border-b border-slate-800/80">
        <div className="max-w-7xl mx-auto px-6 py-20 lg:py-28 grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
          <div className="lg:col-span-6 space-y-6">
            <div className="text-xs font-medium text-blue-400 tracking-wide">
              Jomach App Studio · Phase 1 SaaS Platform
            </div>
            <h1
              className="text-4xl sm:text-5xl lg:text-[3.35rem] font-bold tracking-tight text-white leading-[1.1]"
              style={{ textWrap: 'balance' }}
            >
              Your Website. Your App. Your Platform.
            </h1>
            <p className="text-base sm:text-lg text-slate-300 leading-relaxed max-w-xl">
              Submit your web URL, configure native identity and branding, select Android, iOS, or
              Windows targets, and manage application releases from one unified workspace.
            </p>
            <div className="flex flex-wrap items-center gap-4 pt-2">
              <Button
                size="lg"
                onClick={() => onNavigate(firebaseUser ? '/dashboard' : '/register')}
              >
                {firebaseUser ? 'Go to Dashboard' : 'Start Free Project'}
                <ArrowRight className="w-4 h-4" />
              </Button>
              <Button
                variant="outline"
                size="lg"
                onClick={() => onNavigate('/how-it-works')}
              >
                Explore Architecture
              </Button>
            </div>
            <div className="pt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-400">
              <span>Android APK &amp; AAB</span>
              <span aria-hidden="true">·</span>
              <span>iOS IPA</span>
              <span aria-hidden="true">·</span>
              <span>Windows EXE Installer &amp; Portable</span>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="rounded-xl overflow-hidden border border-slate-800 bg-[#0B1020] aspect-video">
              {!heroImgFailed ? (
                <img
                  src="/src/assets/images/jomach_platform_hero_1797170847978.jpg"
                  alt="Jomach App Studio cross-platform mobile, tablet, and desktop build targets"
                  referrerPolicy="no-referrer"
                  onError={() => setHeroImgFailed(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center p-8 text-center bg-gradient-to-br from-[#0D1428] to-[#060913]">
                  <Smartphone className="w-10 h-10 text-blue-400 mb-3" />
                  <div className="text-sm font-medium text-slate-200">
                    Multi-Platform Application Workspace
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Platform Compatibility Matrix */}
      <section className="border-b border-slate-800/80 bg-[#080C18]">
        <div className="max-w-7xl mx-auto px-6 py-20 space-y-10">
          <div className="max-w-2xl space-y-3">
            <h2 className="text-2xl sm:text-3xl font-bold text-white tracking-tight">
              Five native distribution targets from one web codebase
            </h2>
            <p className="text-slate-400 text-base leading-relaxed">
              Every project stores platform-specific metadata, SDK targets, and branding settings
              ready for isolated compilation workers.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {Object.values(FORMAT_META).map((fmt) => (
              <Surface key={fmt.id} className="p-6 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-mono text-blue-400 uppercase">{fmt.platform}</span>
                  <span className="text-xs font-mono text-slate-400">{fmt.extension}</span>
                </div>
                <h3 className="text-lg font-semibold text-white">{fmt.label}</h3>
                <p className="text-sm text-slate-400 leading-relaxed">{fmt.description}</p>
              </Surface>
            ))}

            <Surface className="p-6 space-y-3 bg-[#0B1124]">
              <div className="flex items-center justify-between">
                <span className="text-xs font-mono text-violet-400">ARCHITECTURE</span>
                <span className="text-xs font-mono text-slate-400">Isolated</span>
              </div>
              <h3 className="text-lg font-semibold text-white">OS-Isolated Build Pools</h3>
              <p className="text-sm text-slate-400 leading-relaxed">
                Android Gradle containers, macOS Xcode runners, and Windows Electron workers scale
                independently without executing untrusted web code on the main server.
              </p>
            </Surface>
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section className="border-b border-slate-800/80">
        <div className="max-w-7xl mx-auto px-6 py-20 grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
          <div className="lg:col-span-6 space-y-8">
            <div className="space-y-3">
              <h2 className="text-2xl sm:text-3xl font-bold text-white tracking-tight">
                Structured conversion workflow from URL to release job
              </h2>
              <p className="text-slate-400 leading-relaxed">
                Configure every detail inside the 6-step App Creation Wizard before dispatching jobs
                to the Build Centre.
              </p>
            </div>

            <div className="space-y-6">
              {[
                {
                  num: '01.',
                  title: 'Submit and validate your website URL',
                  desc: 'Server-side URL and network checks verify public HTTPS targets and block internal metadata or private IP access.',
                },
                {
                  num: '02.',
                  title: 'Define app identity and visual branding',
                  desc: 'Set package identifiers, semantic versions, primary and secondary palette tokens, icons, and splash assets.',
                },
                {
                  num: '03.',
                  title: 'Configure Android, iOS, and Windows targets',
                  desc: 'Tailor Android SDK levels, iOS deployment targets, and Windows desktop window dimensions per project.',
                },
                {
                  num: '04.',
                  title: 'Track build state and credits in the Build Centre',
                  desc: 'Phase 1 runs a transparent Development Build Adapter while Phase 2 connects dedicated Capacitor and Electron workers.',
                },
              ].map((step) => (
                <div key={step.num} className="flex gap-4">
                  <span className="font-mono text-sm text-blue-400 shrink-0 pt-0.5">{step.num}</span>
                  <div className="space-y-1">
                    <h3 className="text-base font-semibold text-white">{step.title}</h3>
                    <p className="text-sm text-slate-400 leading-relaxed">{step.desc}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="rounded-xl overflow-hidden border border-slate-800 bg-[#0B1020] aspect-video">
              {!workersImgFailed ? (
                <img
                  src="/src/assets/images/jomach_build_workers_1797170848558.jpg"
                  alt="Isolated Android, macOS, and Windows worker nodes"
                  referrerPolicy="no-referrer"
                  onError={() => setWorkersImgFailed(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center p-8 text-center">
                  <Terminal className="w-10 h-10 text-violet-400 mb-3" />
                  <div className="text-sm font-medium text-slate-200">
                    Dedicated OS Build Workers
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Feature Highlights */}
      <section className="border-b border-slate-800/80 bg-[#080C18]">
        <div className="max-w-7xl mx-auto px-6 py-20 space-y-10">
          <div className="max-w-2xl space-y-3">
            <h2 className="text-2xl sm:text-3xl font-bold text-white tracking-tight">
              Built for secure multi-tenant operations
            </h2>
            <p className="text-slate-400 leading-relaxed">
              Every project, build job, credit ledger, and administrative setting is backed by
              Firebase Authentication, Firestore ownership rules, and server-side validation.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <Surface className="p-6 space-y-3">
              <ShieldCheck className="w-5 h-5 text-blue-400" />
              <h3 className="text-base font-semibold text-white">Tenant-Isolated Storage</h3>
              <p className="text-sm text-slate-400 leading-relaxed">
                Firestore security rules enforce verified email ownership on every project, build
                log, notification, and support ticket.
              </p>
            </Surface>

            <Surface className="p-6 space-y-3">
              <Layers className="w-5 h-5 text-violet-400" />
              <h3 className="text-base font-semibold text-white">Configurable Quotas &amp; Credits</h3>
              <p className="text-sm text-slate-400 leading-relaxed">
                Separate monthly Android build quotas from iOS and Windows build credits, editable
                live by platform administrators.
              </p>
            </Surface>

            <Surface className="p-6 space-y-3">
              <Laptop className="w-5 h-5 text-blue-400" />
              <h3 className="text-base font-semibold text-white">Honest Phase 1 Adapter</h3>
              <p className="text-sm text-slate-400 leading-relaxed">
                No fabricated binaries or fake downloads. The Development Build Adapter logs
                preflight diagnostics until OS workers attach.
              </p>
            </Surface>
          </div>
        </div>
      </section>

      {/* Pricing Preview */}
      <section className="border-b border-slate-800/80">
        <div className="max-w-7xl mx-auto px-6 py-20 space-y-10">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div className="max-w-2xl space-y-2">
              <h2 className="text-2xl sm:text-3xl font-bold text-white tracking-tight">
                Transparent subscription tiers
              </h2>
              <p className="text-sm text-slate-400">
                Initial configurable Naira pricing. Prices, quotas, and platform entitlements are
                adjustable from the Admin Console.
              </p>
            </div>
            <Button variant="outline" onClick={() => onNavigate('/pricing')}>
              Compare Full Matrix
            </Button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {plans.map((plan) => (
              <Surface
                key={plan.id}
                className={`p-6 flex flex-col justify-between space-y-6 ${
                  plan.id === 'pro' ? 'border-blue-500/60 bg-[#0D152B]' : ''
                }`}
              >
                <div className="space-y-4">
                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <h3 className="text-lg font-bold text-white">{plan.name}</h3>
                      {plan.id === 'pro' && (
                        <span className="text-xs font-medium text-blue-400">Popular Tier</span>
                      )}
                    </div>
                    <p className="text-xs text-slate-400">{plan.tagline}</p>
                  </div>

                  <div className="flex items-baseline gap-1">
                    <span className="text-3xl font-bold text-white font-display tabular-nums">
                      {formatNaira(plan.monthlyPriceNgn)}
                    </span>
                    <span className="text-xs text-slate-400">/ month</span>
                  </div>

                  <ul className="space-y-2.5 text-sm text-slate-300 pt-2 border-t border-slate-800/80">
                    <li className="flex items-center gap-2">
                      <Check className="w-4 h-4 text-blue-400 shrink-0" />
                      <span className="tabular-nums">{plan.maxActiveProjects} active project(s)</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <Check className="w-4 h-4 text-blue-400 shrink-0" />
                      <span className="tabular-nums">
                        {plan.monthlyAndroidBuilds} Android builds / month
                      </span>
                    </li>
                    <li className="flex items-center gap-2">
                      <Check className="w-4 h-4 text-blue-400 shrink-0" />
                      <span>Formats: {plan.allowedFormats.join(', ').toUpperCase()}</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <Check className="w-4 h-4 text-blue-400 shrink-0" />
                      <span>
                        {plan.allowCustomBranding ? 'Custom branding (no Jomach watermark)' : 'Jomach branding included'}
                      </span>
                    </li>
                  </ul>
                </div>

                <Button
                  variant={plan.id === 'pro' ? 'primary' : 'outline'}
                  className="w-full"
                  onClick={() => onNavigate(firebaseUser ? '/dashboard' : '/register')}
                >
                  {plan.monthlyPriceNgn === 0 ? 'Start Free' : `Select ${plan.name}`}
                </Button>
              </Surface>
            ))}
          </div>
        </div>
      </section>

      {/* FAQ Preview */}
      <section className="bg-[#080C18]">
        <div className="max-w-4xl mx-auto px-6 py-20 space-y-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div className="space-y-2">
              <h2 className="text-2xl sm:text-3xl font-bold text-white tracking-tight">
                Frequently asked questions
              </h2>
              <p className="text-sm text-slate-400">
                Clear technical answers about Phase 1 capabilities and Phase 2 worker rollout.
              </p>
            </div>
            <Button variant="ghost" onClick={() => onNavigate('/faq')}>
              View All Questions
            </Button>
          </div>

          <div className="divide-y divide-slate-800 border border-slate-800 rounded-xl bg-[#0D1322]">
            {HOME_FAQS.map((item, idx) => {
              const isOpen = openFaqIdx === idx;
              return (
                <div key={item.q} className="p-5">
                  <button
                    type="button"
                    onClick={() => setOpenFaqIdx(isOpen ? null : idx)}
                    className="w-full flex items-center justify-between gap-4 text-left"
                  >
                    <span className="text-sm sm:text-base font-medium text-white">{item.q}</span>
                    <ChevronDown
                      className={`w-4 h-4 text-slate-400 shrink-0 transition-transform duration-150 ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                  {isOpen && (
                    <p className="mt-3 text-sm text-slate-400 leading-relaxed">{item.a}</p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>
    </div>
  );
}
