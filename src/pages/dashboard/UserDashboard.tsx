import React, { useState } from 'react';
import {
  Bell,
  Check,
  Coins,
  CreditCard,
  FolderKanban,
  Hammer,
  HelpCircle,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  PlusSquare,
  Settings,
  Shield,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import {
  createSupportTicket,
  markNotificationRead,
  updateOwnProfile,
} from '../../lib/firestoreService';
import { formatNaira } from '../../lib/plans';
import { supportTicketSchema } from '../../lib/validation';
import { BuildCentrePanel } from '../../components/dashboard/BuildCentrePanel';
import { ProjectsPanel } from '../../components/dashboard/ProjectsPanel';
import { AppCreationWizard } from '../../components/wizard/AppCreationWizard';
import {
  AlertBanner,
  Button,
  EmptyState,
  Input,
  Surface,
  TextArea,
} from '../../components/ui/DesignSystem';
import type { AppRoute } from '../../components/layout/PublicLayout';

export type DashboardSection =
  | 'overview'
  | 'projects'
  | 'create'
  | 'build-centre'
  | 'build-history'
  | 'subscription'
  | 'credits'
  | 'notifications'
  | 'settings'
  | 'support';

export function UserDashboard({ onNavigate }: { onNavigate: (path: AppRoute) => void }) {
  const {
    firebaseUser,
    profile,
    subscription,
    credits,
    isAdmin,
    plans,
    projects,
    builds,
    notifications,
    tickets,
    loadingWorkspace,
    workspaceError,
    refreshWorkspace,
    logout,
    requestPasswordReset,
  } = useAuth();

  const [section, setSection] = useState<DashboardSection>('overview');
  const [buildCentreProjectId, setBuildCentreProjectId] = useState<string | undefined>(undefined);
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const [displayNameInput, setDisplayNameInput] = useState(profile?.displayName || '');
  const [companyInput, setCompanyInput] = useState(profile?.companyName || '');
  const [settingsStatus, setSettingsStatus] = useState<{ tone: 'success' | 'error'; text: string } | null>(
    null
  );
  const [savingSettings, setSavingSettings] = useState(false);

  const [ticketSubject, setTicketSubject] = useState('');
  const [ticketMessage, setTicketMessage] = useState('');
  const [ticketPriority, setTicketPriority] = useState<'low' | 'normal' | 'high'>('normal');
  const [ticketStatus, setTicketStatus] = useState<{ tone: 'success' | 'error'; text: string } | null>(
    null
  );
  const [submittingTicket, setSubmittingTicket] = useState(false);

  const [billingNotice, setBillingNotice] = useState<string | null>(null);

  const navItems: { id: DashboardSection; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'projects', label: 'My Projects', icon: FolderKanban },
    { id: 'create', label: 'Create New App', icon: PlusSquare },
    { id: 'build-centre', label: 'Build Centre', icon: Hammer },
    { id: 'build-history', label: 'Build History', icon: History },
    { id: 'subscription', label: 'Subscription', icon: CreditCard },
    { id: 'credits', label: 'Build Credits', icon: Coins },
    { id: 'notifications', label: 'Notifications', icon: Bell },
    { id: 'settings', label: 'Account Settings', icon: Settings },
    { id: 'support', label: 'Help and Support', icon: HelpCircle },
  ];

  const activePlan = plans.find((p) => p.id === (subscription?.planId || 'free')) || plans[0];
  const successfulBuilds = builds.filter((b) => b.status === 'completed').length;
  const failedBuilds = builds.filter((b) => b.status === 'failed').length;
  const unreadCount = notifications.filter((n) => !n.read).length;

  const selectSection = (id: DashboardSection) => {
    setSection(id);
    setSidebarOpen(false);
    if (id === 'settings' && profile) {
      setDisplayNameInput(profile.displayName);
      setCompanyInput(profile.companyName || '');
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) return;
    setSavingSettings(true);
    setSettingsStatus(null);
    try {
      await updateOwnProfile(firebaseUser.uid, {
        displayName: displayNameInput,
        companyName: companyInput,
      });
      await refreshWorkspace();
      setSettingsStatus({ tone: 'success', text: 'Account profile saved to Firestore.' });
    } catch (err) {
      setSettingsStatus({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Unable to save settings.',
      });
    } finally {
      setSavingSettings(false);
    }
  };

  const handleTicketSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) return;
    const parsed = supportTicketSchema.safeParse({
      subject: ticketSubject,
      message: ticketMessage,
      priority: ticketPriority,
    });
    if (!parsed.success) {
      setTicketStatus({
        tone: 'error',
        text: parsed.error.issues[0]?.message || 'Check ticket fields.',
      });
      return;
    }

    setSubmittingTicket(true);
    setTicketStatus(null);
    try {
      await createSupportTicket({
        uid: firebaseUser.uid,
        userEmail: firebaseUser.email || '',
        subject: parsed.data.subject,
        message: parsed.data.message,
        priority: parsed.data.priority,
      });
      setTicketSubject('');
      setTicketMessage('');
      await refreshWorkspace();
      setTicketStatus({ tone: 'success', text: 'Support ticket submitted to Firestore.' });
    } catch (err) {
      setTicketStatus({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Unable to submit ticket.',
      });
    } finally {
      setSubmittingTicket(false);
    }
  };

  const handlePlanUpgradeCheck = async (planId: string) => {
    setBillingNotice(null);
    try {
      const token = await firebaseUser?.getIdToken();
      const res = await fetch('/api/payments/paystack/initialize', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ planId }),
      });
      const data = await res.json();
      setBillingNotice(data.error || 'Paystack checkout is not active in Phase 1.');
    } catch {
      setBillingNotice('Paystack checkout is scheduled for Phase 2 once keys are configured.');
    }
  };

  return (
    <div className="min-h-screen bg-[#060913] text-slate-100 flex">
      {/* Sidebar Desktop + Mobile Drawer */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-64 bg-[#090E1B] border-r border-slate-800/90 flex flex-col justify-between transition-transform lg:static lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="p-4 space-y-6">
          <div className="flex items-center justify-between px-2">
            <button
              type="button"
              onClick={() => onNavigate('/')}
              className="text-base font-bold text-white font-display tracking-tight"
            >
              Jomach App Studio
            </button>
            <button
              type="button"
              onClick={() => setSidebarOpen(false)}
              className="lg:hidden p-1 text-slate-400 hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <nav className="space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = section === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => selectSection(item.id)}
                  className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                    active
                      ? 'bg-blue-600/15 text-blue-400 border border-blue-500/30'
                      : 'text-slate-400 hover:text-white hover:bg-slate-800/50 border border-transparent'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </span>
                  {item.id === 'notifications' && unreadCount > 0 && (
                    <span className="text-xs font-mono text-blue-400 tabular-nums">{unreadCount}</span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="p-4 border-t border-slate-800/80 space-y-2">
          {isAdmin && (
            <Button
              variant="secondary"
              size="sm"
              className="w-full justify-start"
              onClick={() => onNavigate('/admin')}
            >
              <Shield className="w-4 h-4" />
              Admin Console
            </Button>
          )}
          <Button
            variant="ghost"
            size="sm"
            className="w-full justify-start text-slate-400"
            onClick={async () => {
              await logout();
              onNavigate('/');
            }}
          >
            <LogOut className="w-4 h-4" />
            Sign Out
          </Button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 border-b border-slate-800/80 bg-[#080C18] px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 rounded-lg text-slate-300 hover:bg-slate-800"
              aria-label="Open sidebar"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="text-sm text-slate-400 truncate">
              Workspace <span className="mx-1.5">/</span>{' '}
              <span className="text-white font-medium">
                {navItems.find((n) => n.id === section)?.label}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <span className="hidden sm:inline text-xs text-slate-400">
              {profile?.email || firebaseUser?.email}
            </span>
            <Button size="sm" onClick={() => selectSection('create')}>
              New App
            </Button>
          </div>
        </header>

        <main className="flex-1 p-6 lg:p-8 max-w-6xl w-full mx-auto space-y-6">
          {workspaceError && (
            <AlertBanner tone="error" title="Workspace Sync Error" message={workspaceError} />
          )}

          {loadingWorkspace && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {[1, 2, 3].map((k) => (
                <div
                  key={k}
                  className="h-24 rounded-xl bg-[#0D1322] border border-slate-800 animate-pulse"
                />
              ))}
            </div>
          )}

          {section === 'overview' && (
            <div className="space-y-8">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h1 className="text-2xl font-bold text-white">
                    Welcome, {profile?.displayName || firebaseUser?.displayName || 'Builder'}
                  </h1>
                  <p className="text-sm text-slate-400">
                    All metrics below come directly from your Firestore workspace records.
                  </p>
                </div>
                <Button onClick={() => selectSection('create')}>Create New App</Button>
              </div>

              <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
                <Surface className="p-5 space-y-1">
                  <div className="text-xs text-slate-400">Total Projects</div>
                  <div className="text-2xl font-bold text-white font-mono tabular-nums">
                    {projects.length}
                  </div>
                </Surface>
                <Surface className="p-5 space-y-1">
                  <div className="text-xs text-slate-400">Total Builds</div>
                  <div className="text-2xl font-bold text-white font-mono tabular-nums">
                    {builds.length}
                  </div>
                </Surface>
                <Surface className="p-5 space-y-1">
                  <div className="text-xs text-slate-400">Successful Builds</div>
                  <div className="text-2xl font-bold text-emerald-400 font-mono tabular-nums">
                    {successfulBuilds}
                  </div>
                </Surface>
                <Surface className="p-5 space-y-1">
                  <div className="text-xs text-slate-400">Failed / Adapter Halted</div>
                  <div className="text-2xl font-bold text-rose-400 font-mono tabular-nums">
                    {failedBuilds}
                  </div>
                </Surface>
                <Surface className="p-5 space-y-1">
                  <div className="text-xs text-slate-400">Remaining Monthly Android Builds</div>
                  <div className="text-2xl font-bold text-blue-400 font-mono tabular-nums">
                    {credits?.monthlyAndroidRemaining ?? 0} / {credits?.monthlyAndroidLimit ?? 0}
                  </div>
                </Surface>
                <Surface className="p-5 space-y-1">
                  <div className="text-xs text-slate-400">Current Subscription</div>
                  <div className="text-2xl font-bold text-white">{activePlan?.name || 'Free'}</div>
                </Surface>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <Surface className="p-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="text-base font-semibold text-white">Recent Projects</h2>
                    <Button variant="ghost" size="sm" onClick={() => selectSection('projects')}>
                      View All
                    </Button>
                  </div>
                  {projects.length === 0 ? (
                    <p className="text-sm text-slate-400">
                      No projects created yet. Open Create New App to configure your first project.
                    </p>
                  ) : (
                    <div className="divide-y divide-slate-800/80">
                      {projects.slice(0, 4).map((p) => (
                        <div key={p.id} className="py-3 flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <div className="text-sm font-medium text-white truncate">
                              {p.projectName}
                            </div>
                            <div className="text-xs text-slate-400 font-mono truncate">
                              {p.websiteUrl}
                            </div>
                          </div>
                          <span className="text-xs text-blue-400 capitalize shrink-0">
                            {p.status}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </Surface>

                <Surface className="p-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="text-base font-semibold text-white">Recent Build Activity</h2>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => selectSection('build-history')}
                    >
                      History
                    </Button>
                  </div>
                  {builds.length === 0 ? (
                    <p className="text-sm text-slate-400">
                      No build activity recorded yet. Visit the Build Centre to test preflight checks.
                    </p>
                  ) : (
                    <div className="divide-y divide-slate-800/80">
                      {builds.slice(0, 4).map((b) => (
                        <div key={b.id} className="py-3 flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <div className="text-sm font-mono text-white truncate">{b.id}</div>
                            <div className="text-xs text-slate-400 uppercase">
                              {b.buildFormat} · {b.adapterType}
                            </div>
                          </div>
                          <span className="text-xs capitalize text-slate-300 shrink-0">
                            {b.status}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </Surface>
              </div>
            </div>
          )}

          {section === 'projects' && (
            <ProjectsPanel
              onOpenWizard={() => selectSection('create')}
              onSendToBuildCentre={(pid) => {
                setBuildCentreProjectId(pid);
                selectSection('build-centre');
              }}
            />
          )}

          {section === 'create' && (
            <AppCreationWizard
              onCreated={() => selectSection('projects')}
              onCancel={() => selectSection('projects')}
            />
          )}

          {section === 'build-centre' && (
            <BuildCentrePanel initialProjectId={buildCentreProjectId} mode="centre" />
          )}

          {section === 'build-history' && <BuildCentrePanel mode="history" />}

          {section === 'subscription' && (
            <div className="space-y-6">
              <div>
                <h2 className="text-xl font-bold text-white">Subscription</h2>
                <p className="text-sm text-slate-400">
                  Manage your plan entitlements. Live Paystack upgrades activate in Phase 2.
                </p>
              </div>

              {billingNotice && (
                <AlertBanner
                  tone="info"
                  title="Paystack Checkout Readiness"
                  message={billingNotice}
                  onDismiss={() => setBillingNotice(null)}
                />
              )}

              <Surface className="p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="text-xs text-slate-400">Current Plan</div>
                  <div className="text-xl font-bold text-white">
                    {activePlan?.name} ({formatNaira(activePlan?.monthlyPriceNgn ?? 0)} / month)
                  </div>
                  <div className="text-xs text-slate-400">
                    Status: <span className="text-emerald-400 capitalize">{subscription?.status || 'active'}</span>{' '}
                    · Billing Provider: <span className="font-mono">{subscription?.billingProvider || 'none'}</span>
                  </div>
                </div>
              </Surface>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                {plans.map((p) => {
                  const isCurrent = p.id === (subscription?.planId || 'free');
                  return (
                    <Surface key={p.id} className="p-6 flex flex-col justify-between space-y-5">
                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <h3 className="text-lg font-bold text-white">{p.name}</h3>
                          <span className="font-mono text-sm text-white">
                            {formatNaira(p.monthlyPriceNgn)}
                          </span>
                        </div>
                        <p className="text-xs text-slate-400">{p.tagline}</p>
                        <ul className="text-xs text-slate-300 space-y-1.5 pt-2 border-t border-slate-800">
                          <li>{p.maxActiveProjects} active projects</li>
                          <li>{p.monthlyAndroidBuilds} monthly Android builds</li>
                          <li>Formats: {p.allowedFormats.join(', ').toUpperCase()}</li>
                        </ul>
                      </div>
                      <Button
                        variant={isCurrent ? 'outline' : 'primary'}
                        disabled={isCurrent}
                        onClick={() => handlePlanUpgradeCheck(p.id)}
                      >
                        {isCurrent ? 'Current Plan' : `Prepare ${p.name} Upgrade`}
                      </Button>
                    </Surface>
                  );
                })}
              </div>
            </div>
          )}

          {section === 'credits' && (
            <div className="space-y-6">
              <div>
                <h2 className="text-xl font-bold text-white">Build Credits &amp; Quotas</h2>
                <p className="text-sm text-slate-400">
                  Android monthly build limits are tracked separately from iOS and Windows build
                  credits.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                <Surface className="p-6 space-y-2">
                  <div className="text-xs text-slate-400">Android Monthly Builds</div>
                  <div className="text-3xl font-bold text-white font-mono tabular-nums">
                    {credits?.monthlyAndroidRemaining ?? 0}{' '}
                    <span className="text-sm font-normal text-slate-400">
                      / {credits?.monthlyAndroidLimit ?? 0}
                    </span>
                  </div>
                  <p className="text-xs text-slate-400">Included in your subscription tier.</p>
                </Surface>

                <Surface className="p-6 space-y-2">
                  <div className="text-xs text-slate-400">iOS Build Credits</div>
                  <div className="text-3xl font-bold text-blue-400 font-mono tabular-nums">
                    {credits?.iosCredits ?? 0}
                  </div>
                  <p className="text-xs text-slate-400">
                    Used by macOS Xcode workers when building IPA archives.
                  </p>
                </Surface>

                <Surface className="p-6 space-y-2">
                  <div className="text-xs text-slate-400">Windows Build Credits</div>
                  <div className="text-3xl font-bold text-violet-400 font-mono tabular-nums">
                    {credits?.windowsCredits ?? 0}
                  </div>
                  <p className="text-xs text-slate-400">
                    Used by Electron workers for EXE installers and portable packages.
                  </p>
                </Surface>
              </div>
            </div>
          )}

          {section === 'notifications' && (
            <div className="space-y-6">
              <div>
                <h2 className="text-xl font-bold text-white">Notifications</h2>
                <p className="text-sm text-slate-400">Account, project, and build adapter updates.</p>
              </div>

              {notifications.length === 0 ? (
                <EmptyState
                  icon={<Bell className="w-5 h-5" />}
                  title="No notifications"
                  description="Project creation and build adapter events will appear here."
                />
              ) : (
                <Surface className="divide-y divide-slate-800">
                  {notifications.map((n) => (
                    <div key={n.id} className="p-5 flex items-start justify-between gap-4">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-semibold text-white">{n.title}</span>
                          {!n.read && <span className="text-xs text-blue-400">Unread</span>}
                        </div>
                        <p className="text-sm text-slate-400">{n.message}</p>
                        <div className="text-xs text-slate-500 font-mono">
                          {new Date(n.createdAt).toLocaleString()}
                        </div>
                      </div>
                      {!n.read && (
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={async () => {
                            try {
                              await markNotificationRead(n.id);
                              await refreshWorkspace();
                            } catch (err) {
                              setSettingsStatus({
                                tone: 'error',
                                text: err instanceof Error ? err.message : 'Unable to update notification.',
                              });
                            }
                          }}
                        >
                          <Check className="w-4 h-4" />
                          Mark Read
                        </Button>
                      )}
                    </div>
                  ))}
                </Surface>
              )}
            </div>
          )}

          {section === 'settings' && (
            <div className="space-y-6 max-w-2xl">
              <div>
                <h2 className="text-xl font-bold text-white">Account Settings</h2>
                <p className="text-sm text-slate-400">
                  Update your display details and manage Firebase Authentication security.
                </p>
              </div>

              {settingsStatus && (
                <AlertBanner
                  tone={settingsStatus.tone}
                  message={settingsStatus.text}
                  onDismiss={() => setSettingsStatus(null)}
                />
              )}

              <Surface className="p-6">
                <form onSubmit={handleSaveSettings} className="space-y-4">
                  <Input
                    label="Display Name"
                    value={displayNameInput}
                    onChange={(e) => setDisplayNameInput(e.target.value)}
                    required
                  />
                  <Input
                    label="Company or Organization (optional)"
                    value={companyInput}
                    onChange={(e) => setCompanyInput(e.target.value)}
                    placeholder="Jomach Technologies"
                  />
                  <div className="text-xs text-slate-400 space-y-1 pt-1">
                    <div>
                      Email: <span className="font-mono text-slate-200">{firebaseUser?.email}</span>
                    </div>
                    <div>
                      Verification:{' '}
                      <span className="text-emerald-400">
                        {firebaseUser?.emailVerified ? 'Verified' : 'Unverified'}
                      </span>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-3 pt-2">
                    <Button type="submit" disabled={savingSettings}>
                      {savingSettings ? 'Saving...' : 'Save Profile'}
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={async () => {
                        if (!firebaseUser?.email) return;
                        try {
                          await requestPasswordReset(firebaseUser.email);
                          setSettingsStatus({
                            tone: 'success',
                            text: 'Password reset email dispatched by Firebase Auth.',
                          });
                        } catch (err) {
                          setSettingsStatus({
                            tone: 'error',
                            text: err instanceof Error ? err.message : 'Unable to send reset email.',
                          });
                        }
                      }}
                    >
                      Send Password Reset Email
                    </Button>
                  </div>
                </form>
              </Surface>
            </div>
          )}

          {section === 'support' && (
            <div className="space-y-6">
              <div>
                <h2 className="text-xl font-bold text-white">Help and Support</h2>
                <p className="text-sm text-slate-400">
                  Submit a support ticket tracked directly in Firestore and answered by platform
                  administrators.
                </p>
              </div>

              {ticketStatus && (
                <AlertBanner
                  tone={ticketStatus.tone}
                  message={ticketStatus.text}
                  onDismiss={() => setTicketStatus(null)}
                />
              )}

              <Surface className="p-6 max-w-2xl">
                <form onSubmit={handleTicketSubmit} className="space-y-4">
                  <Input
                    label="Subject"
                    value={ticketSubject}
                    onChange={(e) => setTicketSubject(e.target.value)}
                    placeholder="Question about Android AAB signing configuration"
                    required
                  />
                  <div className="space-y-1.5">
                    <label className="block text-sm font-medium text-slate-200">Priority</label>
                    <select
                      value={ticketPriority}
                      onChange={(e) =>
                        setTicketPriority(e.target.value as 'low' | 'normal' | 'high')
                      }
                      className="w-full rounded-lg bg-[#080D1A] border border-slate-700/80 px-3 py-2.5 text-sm text-slate-100"
                    >
                      <option value="low">Low</option>
                      <option value="normal">Normal</option>
                      <option value="high">High</option>
                    </select>
                  </div>
                  <TextArea
                    label="Message"
                    rows={4}
                    value={ticketMessage}
                    onChange={(e) => setTicketMessage(e.target.value)}
                    placeholder="Provide details about your project or question..."
                    required
                  />
                  <Button type="submit" disabled={submittingTicket}>
                    {submittingTicket ? 'Submitting...' : 'Submit Support Ticket'}
                  </Button>
                </form>
              </Surface>

              <Surface className="divide-y divide-slate-800">
                <div className="px-5 py-3.5 text-sm font-semibold text-white">
                  Your Support Tickets ({tickets.length})
                </div>
                {tickets.length === 0 ? (
                  <div className="p-6 text-sm text-slate-400">No support tickets submitted yet.</div>
                ) : (
                  tickets.map((t) => (
                    <div key={t.id} className="p-5 space-y-2">
                      <div className="flex items-center justify-between gap-4">
                        <span className="text-sm font-semibold text-white">{t.subject}</span>
                        <span className="text-xs font-mono capitalize text-blue-400">
                          {t.status} · {t.priority}
                        </span>
                      </div>
                      <p className="text-sm text-slate-300">{t.message}</p>
                      {t.adminResponse && (
                        <div className="mt-2 p-3 rounded-lg bg-[#080D1A] border border-slate-800 text-xs text-slate-300">
                          <span className="font-semibold text-blue-400">Admin Response: </span>
                          {t.adminResponse}
                        </div>
                      )}
                    </div>
                  ))
                )}
              </Surface>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
