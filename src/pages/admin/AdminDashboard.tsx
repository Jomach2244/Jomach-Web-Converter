import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  Coins,
  CreditCard,
  FolderKanban,
  Hammer,
  LayoutDashboard,
  LifeBuoy,
  Receipt,
  Settings,
  Sliders,
  Users,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import {
  fetchAdminSettings,
  fetchAllBuildsAdmin,
  fetchAllCreditsAdmin,
  fetchAllPaymentsAdmin,
  fetchAllProjectsAdmin,
  fetchAllSubscriptionsAdmin,
  fetchAllTicketsAdmin,
  fetchAllUsersAdmin,
  fetchAuditLogsAdmin,
  recordAuditLog,
  saveAdminSettings,
  saveSubscriptionPlan,
  seedDefaultPlansIfAdmin,
  updateProject,
  updateSupportTicketAdmin,
  updateUserCreditsAdmin,
  updateUserStatusAdmin,
  updateUserSubscriptionAdmin,
} from '../../lib/firestoreService';
import { formatNaira } from '../../lib/plans';
import type {
  AdminSettingsRecord,
  AuditLogRecord,
  BuildCreditBalance,
  BuildFormat,
  BuildJobRecord,
  PaymentRecord,
  PlanId,
  ProjectRecord,
  SubscriptionPlan,
  SupportTicketRecord,
  UserProfileRecord,
  UserSubscriptionRecord,
} from '../../types/saas';
import { AlertBanner, Button, Input, Modal, Surface, TextArea } from '../../components/ui/DesignSystem';
import type { AppRoute } from '../../components/layout/PublicLayout';

type AdminSection =
  | 'overview'
  | 'users'
  | 'projects'
  | 'builds'
  | 'subscriptions'
  | 'plans'
  | 'payments'
  | 'credits'
  | 'tickets'
  | 'settings'
  | 'logs';

export function AdminDashboard({ onNavigate }: { onNavigate: (path: AppRoute) => void }) {
  const { firebaseUser, isAdmin, plans, refreshPlans } = useAuth();
  const [section, setSection] = useState<AdminSection>('overview');
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  const [users, setUsers] = useState<UserProfileRecord[]>([]);
  const [projects, setProjects] = useState<ProjectRecord[]>([]);
  const [builds, setBuilds] = useState<BuildJobRecord[]>([]);
  const [subscriptions, setSubscriptions] = useState<UserSubscriptionRecord[]>([]);
  const [creditsList, setCreditsList] = useState<BuildCreditBalance[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [tickets, setTickets] = useState<SupportTicketRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogRecord[]>([]);
  const [adminSettings, setAdminSettings] = useState<AdminSettingsRecord | null>(null);

  const [editingPlan, setEditingPlan] = useState<SubscriptionPlan | null>(null);
  const [editingCredits, setEditingCredits] = useState<BuildCreditBalance | null>(null);
  const [editingTicket, setEditingTicket] = useState<SupportTicketRecord | null>(null);
  const [ticketReply, setTicketReply] = useState('');
  const [ticketStatusInput, setTicketStatusInput] = useState<SupportTicketRecord['status']>('in_progress');

  const loadAdminData = useCallback(async () => {
    if (!isAdmin) return;
    setLoading(true);
    try {
      const [u, p, b, s, c, pay, t, logs, settings] = await Promise.all([
        fetchAllUsersAdmin(),
        fetchAllProjectsAdmin(),
        fetchAllBuildsAdmin(),
        fetchAllSubscriptionsAdmin(),
        fetchAllCreditsAdmin(),
        fetchAllPaymentsAdmin(),
        fetchAllTicketsAdmin(),
        fetchAuditLogsAdmin(),
        fetchAdminSettings(),
      ]);
      setUsers(u);
      setProjects(p);
      setBuilds(b);
      setSubscriptions(s);
      setCreditsList(c);
      setPayments(pay);
      setTickets(t);
      setAuditLogs(logs);
      setAdminSettings(settings);
    } catch (err) {
      setFeedback({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Unable to fetch admin records.',
      });
    } finally {
      setLoading(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    loadAdminData();
  }, [loadAdminData]);

  if (!isAdmin) {
    return (
      <div className="min-h-screen bg-[#060913] text-slate-100 flex items-center justify-center p-6">
        <Surface className="max-w-md w-full p-8 space-y-4">
          <h1 className="text-xl font-bold text-white">Administrator Access Required</h1>
          <p className="text-sm text-slate-400">
            This console is restricted to verified administrators defined in Firestore rules and the
            trusted `admins` collection.
          </p>
          <Button onClick={() => onNavigate('/dashboard')}>Return to User Dashboard</Button>
        </Surface>
      </div>
    );
  }

  const navItems: { id: AdminSection; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'users', label: 'User Management', icon: Users },
    { id: 'projects', label: 'Project Management', icon: FolderKanban },
    { id: 'builds', label: 'Build Management', icon: Hammer },
    { id: 'subscriptions', label: 'Subscription Management', icon: CreditCard },
    { id: 'plans', label: 'Pricing & Plans', icon: Sliders },
    { id: 'payments', label: 'Payments', icon: Receipt },
    { id: 'credits', label: 'Build Credits', icon: Coins },
    { id: 'tickets', label: 'Support Tickets', icon: LifeBuoy },
    { id: 'settings', label: 'Platform Settings', icon: Settings },
    { id: 'logs', label: 'System Logs', icon: Activity },
  ];

  const handleSavePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPlan || !firebaseUser) return;
    try {
      await saveSubscriptionPlan(editingPlan);
      await recordAuditLog({
        actorId: firebaseUser.uid,
        actorEmail: firebaseUser.email || '',
        action: 'admin.plan.update',
        targetCollection: 'plans',
        targetId: editingPlan.id,
        details: `Updated plan ${editingPlan.name} (${formatNaira(editingPlan.monthlyPriceNgn)})`,
      });
      await refreshPlans();
      await loadAdminData();
      setEditingPlan(null);
      setFeedback({ tone: 'success', text: `Plan "${editingPlan.name}" updated in Firestore.` });
    } catch (err) {
      setFeedback({ tone: 'error', text: err instanceof Error ? err.message : 'Failed to save plan.' });
    }
  };

  const handleSaveCredits = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCredits || !firebaseUser) return;
    try {
      await updateUserCreditsAdmin(editingCredits.userId, editingCredits);
      await recordAuditLog({
        actorId: firebaseUser.uid,
        actorEmail: firebaseUser.email || '',
        action: 'admin.credits.update',
        targetCollection: 'buildCredits',
        targetId: editingCredits.userId,
        details: `Android=${editingCredits.monthlyAndroidRemaining}/${editingCredits.monthlyAndroidLimit}, iOS=${editingCredits.iosCredits}, Windows=${editingCredits.windowsCredits}`,
      });
      await loadAdminData();
      setEditingCredits(null);
      setFeedback({ tone: 'success', text: 'User build credits updated.' });
    } catch (err) {
      setFeedback({ tone: 'error', text: err instanceof Error ? err.message : 'Failed to update credits.' });
    }
  };

  const handleSaveTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTicket || !firebaseUser) return;
    try {
      await updateSupportTicketAdmin(editingTicket.id, ticketStatusInput, ticketReply);
      await recordAuditLog({
        actorId: firebaseUser.uid,
        actorEmail: firebaseUser.email || '',
        action: 'admin.ticket.update',
        targetCollection: 'supportTickets',
        targetId: editingTicket.id,
        details: `Set status=${ticketStatusInput}`,
      });
      await loadAdminData();
      setEditingTicket(null);
      setFeedback({ tone: 'success', text: 'Support ticket updated.' });
    } catch (err) {
      setFeedback({ tone: 'error', text: err instanceof Error ? err.message : 'Failed to update ticket.' });
    }
  };

  const handleSavePlatformSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminSettings || !firebaseUser) return;
    try {
      await saveAdminSettings(adminSettings);
      await recordAuditLog({
        actorId: firebaseUser.uid,
        actorEmail: firebaseUser.email || '',
        action: 'admin.settings.update',
        targetCollection: 'adminSettings',
        targetId: 'global',
        details: `Android=${adminSettings.androidEnabled}, iOS=${adminSettings.iosEnabled}, Windows=${adminSettings.windowsEnabled}`,
      });
      await loadAdminData();
      setFeedback({ tone: 'success', text: 'Platform settings saved.' });
    } catch (err) {
      setFeedback({ tone: 'error', text: err instanceof Error ? err.message : 'Failed to save settings.' });
    }
  };

  return (
    <div className="min-h-screen bg-[#060913] text-slate-100 flex">
      <aside className="w-64 bg-[#090E1B] border-r border-slate-800/90 flex flex-col justify-between shrink-0">
        <div className="p-4 space-y-5">
          <div className="px-2 space-y-0.5">
            <div className="text-base font-bold text-white font-display">Jomach Admin</div>
            <div className="text-xs text-slate-400">Operations Console</div>
          </div>

          <nav className="space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = section === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSection(item.id)}
                  className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                    active
                      ? 'bg-violet-600/20 text-violet-300 border border-violet-500/30'
                      : 'text-slate-400 hover:text-white hover:bg-slate-800/50 border border-transparent'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="p-4 border-t border-slate-800/80">
          <Button
            variant="outline"
            size="sm"
            className="w-full justify-start"
            onClick={() => onNavigate('/dashboard')}
          >
            <ArrowLeft className="w-4 h-4" />
            User Dashboard
          </Button>
        </div>
      </aside>

      <main className="flex-1 p-6 lg:p-8 max-w-6xl w-full mx-auto space-y-6">
        <div className="flex items-center justify-between gap-4 border-b border-slate-800 pb-4">
          <div>
            <h1 className="text-xl font-bold text-white">
              {navItems.find((n) => n.id === section)?.label}
            </h1>
            <p className="text-xs text-slate-400">Authenticated Admin: {firebaseUser?.email}</p>
          </div>
          <Button variant="outline" size="sm" onClick={loadAdminData} disabled={loading}>
            Refresh Data
          </Button>
        </div>

        {feedback && (
          <AlertBanner
            tone={feedback.tone}
            message={feedback.text}
            onDismiss={() => setFeedback(null)}
          />
        )}

        {section === 'overview' && (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <Surface className="p-5 space-y-1">
              <div className="text-xs text-slate-400">Users</div>
              <div className="text-2xl font-bold text-white font-mono tabular-nums">{users.length}</div>
            </Surface>
            <Surface className="p-5 space-y-1">
              <div className="text-xs text-slate-400">Projects</div>
              <div className="text-2xl font-bold text-white font-mono tabular-nums">{projects.length}</div>
            </Surface>
            <Surface className="p-5 space-y-1">
              <div className="text-xs text-slate-400">Build Jobs</div>
              <div className="text-2xl font-bold text-white font-mono tabular-nums">{builds.length}</div>
            </Surface>
            <Surface className="p-5 space-y-1">
              <div className="text-xs text-slate-400">Open Tickets</div>
              <div className="text-2xl font-bold text-blue-400 font-mono tabular-nums">
                {tickets.filter((t) => t.status !== 'resolved').length}
              </div>
            </Surface>
          </div>
        )}

        {section === 'users' && (
          <Surface className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-800 text-xs text-slate-400">
                  <th className="py-3 px-4">User</th>
                  <th className="py-3 px-4">Email</th>
                  <th className="py-3 px-4">Role</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80">
                {users.map((u) => (
                  <tr key={u.uid}>
                    <td className="py-3 px-4 font-medium text-white">{u.displayName}</td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-300">{u.email}</td>
                    <td className="py-3 px-4 capitalize text-slate-300">{u.role}</td>
                    <td className="py-3 px-4 capitalize text-slate-300">{u.status}</td>
                    <td className="py-3 px-4 text-right">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={async () => {
                          try {
                            const next = u.status === 'active' ? 'suspended' : 'active';
                            await updateUserStatusAdmin(u.uid, next);
                            await loadAdminData();
                            setFeedback({ tone: 'success', text: `User status updated to ${next}.` });
                          } catch (err) {
                            setFeedback({
                              tone: 'error',
                              text: err instanceof Error ? err.message : 'Unable to update user status.',
                            });
                          }
                        }}
                      >
                        {u.status === 'active' ? 'Suspend' : 'Reactivate'}
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Surface>
        )}

        {section === 'projects' && (
          <Surface className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-800 text-xs text-slate-400">
                  <th className="py-3 px-4">Project</th>
                  <th className="py-3 px-4">Owner UID</th>
                  <th className="py-3 px-4">Website URL</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80">
                {projects.map((p) => (
                  <tr key={p.id}>
                    <td className="py-3 px-4 text-white font-medium">{p.projectName}</td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-400">{p.ownerId}</td>
                    <td className="py-3 px-4 font-mono text-xs text-blue-400">{p.websiteUrl}</td>
                    <td className="py-3 px-4 capitalize text-slate-300">{p.status}</td>
                    <td className="py-3 px-4 text-right">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={async () => {
                          try {
                            const next = p.status === 'archived' ? 'configured' : 'archived';
                            await updateProject(p.id, { status: next });
                            await loadAdminData();
                            setFeedback({ tone: 'success', text: `Project status updated to ${next}.` });
                          } catch (err) {
                            setFeedback({
                              tone: 'error',
                              text: err instanceof Error ? err.message : 'Unable to update project.',
                            });
                          }
                        }}
                      >
                        {p.status === 'archived' ? 'Restore' : 'Archive'}
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Surface>
        )}

        {section === 'builds' && (
          <Surface className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-800 text-xs text-slate-400">
                  <th className="py-3 px-4">Build ID</th>
                  <th className="py-3 px-4">User UID</th>
                  <th className="py-3 px-4">Platform / Format</th>
                  <th className="py-3 px-4">Adapter</th>
                  <th className="py-3 px-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80">
                {builds.map((b) => (
                  <tr key={b.id}>
                    <td className="py-3 px-4 font-mono text-xs text-white">{b.id}</td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-400">{b.userId}</td>
                    <td className="py-3 px-4 font-mono text-xs uppercase text-slate-300">
                      {b.targetPlatform} / {b.buildFormat}
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-400">{b.adapterType}</td>
                    <td className="py-3 px-4 capitalize text-slate-200">{b.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Surface>
        )}

        {section === 'subscriptions' && (
          <Surface className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-800 text-xs text-slate-400">
                  <th className="py-3 px-4">User UID</th>
                  <th className="py-3 px-4">Plan</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Provider</th>
                  <th className="py-3 px-4 text-right">Assign Plan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80">
                {subscriptions.map((sub) => (
                  <tr key={sub.userId}>
                    <td className="py-3 px-4 font-mono text-xs text-white">{sub.userId}</td>
                    <td className="py-3 px-4 uppercase font-mono text-xs text-blue-400">{sub.planId}</td>
                    <td className="py-3 px-4 capitalize text-slate-300">{sub.status}</td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-400">{sub.billingProvider}</td>
                    <td className="py-3 px-4 text-right">
                      <select
                        value={sub.planId}
                        onChange={async (e) => {
                          try {
                            const nextPlan = e.target.value as PlanId;
                            await updateUserSubscriptionAdmin(sub.userId, nextPlan, 'active');
                            await loadAdminData();
                            setFeedback({ tone: 'success', text: `Subscription assigned to ${nextPlan}.` });
                          } catch (err) {
                            setFeedback({
                              tone: 'error',
                              text: err instanceof Error ? err.message : 'Unable to assign subscription.',
                            });
                          }
                        }}
                        className="rounded-lg bg-[#080D1A] border border-slate-700 px-2.5 py-1.5 text-xs text-white"
                      >
                        <option value="free">Free</option>
                        <option value="pro">Pro</option>
                        <option value="business">Business</option>
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Surface>
        )}

        {section === 'plans' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <p className="text-sm text-slate-400">
                Edit subscription pricing, project caps, monthly Android allowances, and platform
                entitlements stored in Firestore `plans`.
              </p>
              <Button
                size="sm"
                variant="outline"
                onClick={async () => {
                  await seedDefaultPlansIfAdmin();
                  await refreshPlans();
                  setFeedback({ tone: 'success', text: 'Default plans synced to Firestore.' });
                }}
              >
                Sync Default Plans to Firestore
              </Button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {plans.map((p) => (
                <Surface key={p.id} className="p-6 space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-lg font-bold text-white">{p.name}</h3>
                    <span className="font-mono text-base text-blue-400 tabular-nums">
                      {formatNaira(p.monthlyPriceNgn)}
                    </span>
                  </div>
                  <div className="text-xs text-slate-400 space-y-1">
                    <div>Max Projects: {p.maxActiveProjects}</div>
                    <div>Android Builds/mo: {p.monthlyAndroidBuilds}</div>
                    <div>iOS Credits: {p.iosBuildCreditsIncluded}</div>
                    <div>Windows Credits: {p.windowsBuildCreditsIncluded}</div>
                    <div>Formats: {p.allowedFormats.join(', ').toUpperCase()}</div>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    className="w-full"
                    onClick={() => setEditingPlan({ ...p })}
                  >
                    Edit {p.name} Plan
                  </Button>
                </Surface>
              ))}
            </div>
          </div>
        )}

        {section === 'payments' && (
          <div className="space-y-4">
            <AlertBanner
              tone="info"
              title="Paystack Integration Status"
              message="No live payments have been processed in Phase 1. Verified payment records appear here once Paystack secret keys and webhook verification are enabled."
            />
            <Surface className="p-6 text-sm text-slate-400">
              {payments.length === 0
                ? 'No payment records exist yet.'
                : `${payments.length} payment record(s) loaded.`}
            </Surface>
          </div>
        )}

        {section === 'credits' && (
          <Surface className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-800 text-xs text-slate-400">
                  <th className="py-3 px-4">User UID</th>
                  <th className="py-3 px-4">Android Remaining / Limit</th>
                  <th className="py-3 px-4">iOS Credits</th>
                  <th className="py-3 px-4">Windows Credits</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80">
                {creditsList.map((c) => (
                  <tr key={c.userId}>
                    <td className="py-3 px-4 font-mono text-xs text-white">{c.userId}</td>
                    <td className="py-3 px-4 font-mono text-xs tabular-nums text-slate-300">
                      {c.monthlyAndroidRemaining} / {c.monthlyAndroidLimit}
                    </td>
                    <td className="py-3 px-4 font-mono text-xs tabular-nums text-blue-400">
                      {c.iosCredits}
                    </td>
                    <td className="py-3 px-4 font-mono text-xs tabular-nums text-violet-400">
                      {c.windowsCredits}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <Button size="sm" variant="outline" onClick={() => setEditingCredits({ ...c })}>
                        Adjust Credits
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Surface>
        )}

        {section === 'tickets' && (
          <Surface className="divide-y divide-slate-800">
            {tickets.length === 0 ? (
              <div className="p-6 text-sm text-slate-400">No support tickets submitted.</div>
            ) : (
              tickets.map((t) => (
                <div key={t.id} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="text-sm font-semibold text-white">{t.subject}</div>
                    <div className="text-xs text-slate-400 font-mono">
                      {t.userEmail} · {t.status} · {t.priority}
                    </div>
                    <p className="text-sm text-slate-300">{t.message}</p>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setEditingTicket(t);
                      setTicketStatusInput(t.status);
                      setTicketReply(t.adminResponse || '');
                    }}
                  >
                    Respond
                  </Button>
                </div>
              ))
            )}
          </Surface>
        )}

        {section === 'settings' && adminSettings && (
          <Surface className="p-6 max-w-2xl">
            <form onSubmit={handleSavePlatformSettings} className="space-y-4">
              <div className="space-y-3">
                <label className="flex items-center gap-2.5 text-sm text-slate-200">
                  <input
                    type="checkbox"
                    checked={adminSettings.androidEnabled}
                    onChange={(e) =>
                      setAdminSettings((s) => (s ? { ...s, androidEnabled: e.target.checked } : s))
                    }
                  />
                  Enable Android Platform Targets (APK / AAB)
                </label>
                <label className="flex items-center gap-2.5 text-sm text-slate-200">
                  <input
                    type="checkbox"
                    checked={adminSettings.iosEnabled}
                    onChange={(e) =>
                      setAdminSettings((s) => (s ? { ...s, iosEnabled: e.target.checked } : s))
                    }
                  />
                  Enable iOS Platform Targets (IPA)
                </label>
                <label className="flex items-center gap-2.5 text-sm text-slate-200">
                  <input
                    type="checkbox"
                    checked={adminSettings.windowsEnabled}
                    onChange={(e) =>
                      setAdminSettings((s) => (s ? { ...s, windowsEnabled: e.target.checked } : s))
                    }
                  />
                  Enable Windows Desktop Targets (EXE)
                </label>
                <label className="flex items-center gap-2.5 text-sm text-amber-300">
                  <input
                    type="checkbox"
                    checked={adminSettings.maintenanceMode}
                    onChange={(e) =>
                      setAdminSettings((s) => (s ? { ...s, maintenanceMode: e.target.checked } : s))
                    }
                  />
                  Maintenance Mode
                </label>
              </div>
              <Input
                label="Default Worker Region"
                value={adminSettings.defaultWorkerRegion}
                onChange={(e) =>
                  setAdminSettings((s) =>
                    s ? { ...s, defaultWorkerRegion: e.target.value } : s
                  )
                }
              />
              <Button type="submit">Save Platform Settings</Button>
            </form>
          </Surface>
        )}

        {section === 'logs' && (
          <Surface className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-800 text-xs text-slate-400">
                  <th className="py-3 px-4">Timestamp</th>
                  <th className="py-3 px-4">Actor</th>
                  <th className="py-3 px-4">Action</th>
                  <th className="py-3 px-4">Target</th>
                  <th className="py-3 px-4">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80">
                {auditLogs.map((l) => (
                  <tr key={l.id}>
                    <td className="py-3 px-4 font-mono text-xs text-slate-400 tabular-nums">
                      {new Date(l.createdAt).toLocaleString()}
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-300">{l.actorEmail}</td>
                    <td className="py-3 px-4 font-mono text-xs text-blue-400">{l.action}</td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-400">
                      {l.targetCollection}/{l.targetId}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-300">{l.details}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Surface>
        )}
      </main>

      {/* Edit Plan Modal */}
      <Modal
        open={Boolean(editingPlan)}
        title={`Edit Plan · ${editingPlan?.name || ''}`}
        onClose={() => setEditingPlan(null)}
      >
        {editingPlan && (
          <form onSubmit={handleSavePlan} className="space-y-4">
            <Input
              label="Monthly Price (₦ NGN)"
              type="number"
              min={0}
              value={editingPlan.monthlyPriceNgn}
              onChange={(e) =>
                setEditingPlan({ ...editingPlan, monthlyPriceNgn: Number(e.target.value) })
              }
            />
            <div className="grid grid-cols-2 gap-4">
              <Input
                label="Max Active Projects"
                type="number"
                min={0}
                value={editingPlan.maxActiveProjects}
                onChange={(e) =>
                  setEditingPlan({ ...editingPlan, maxActiveProjects: Number(e.target.value) })
                }
              />
              <Input
                label="Monthly Android Builds"
                type="number"
                min={0}
                value={editingPlan.monthlyAndroidBuilds}
                onChange={(e) =>
                  setEditingPlan({ ...editingPlan, monthlyAndroidBuilds: Number(e.target.value) })
                }
              />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <Input
                label="iOS Credits Included"
                type="number"
                min={0}
                value={editingPlan.iosBuildCreditsIncluded}
                onChange={(e) =>
                  setEditingPlan({
                    ...editingPlan,
                    iosBuildCreditsIncluded: Number(e.target.value),
                  })
                }
              />
              <Input
                label="Windows Credits Included"
                type="number"
                min={0}
                value={editingPlan.windowsBuildCreditsIncluded}
                onChange={(e) =>
                  setEditingPlan({
                    ...editingPlan,
                    windowsBuildCreditsIncluded: Number(e.target.value),
                  })
                }
              />
            </div>
            <div className="space-y-2">
              <div className="text-xs font-medium text-slate-300">Allowed Build Formats</div>
              <div className="flex flex-wrap gap-3">
                {(['apk', 'aab', 'ipa', 'exe_installer', 'exe_portable'] as BuildFormat[]).map(
                  (fmt) => (
                    <label key={fmt} className="flex items-center gap-1.5 text-xs text-slate-300">
                      <input
                        type="checkbox"
                        checked={editingPlan.allowedFormats.includes(fmt)}
                        onChange={(e) => {
                          const next = e.target.checked
                            ? [...editingPlan.allowedFormats, fmt]
                            : editingPlan.allowedFormats.filter((x) => x !== fmt);
                          if (next.length > 0) {
                            setEditingPlan({ ...editingPlan, allowedFormats: next });
                          }
                        }}
                      />
                      <span className="font-mono uppercase">{fmt}</span>
                    </label>
                  )
                )}
              </div>
            </div>
            <div className="flex justify-end gap-3 pt-2">
              <Button type="button" variant="ghost" onClick={() => setEditingPlan(null)}>
                Cancel
              </Button>
              <Button type="submit">Save Plan</Button>
            </div>
          </form>
        )}
      </Modal>

      {/* Edit Credits Modal */}
      <Modal
        open={Boolean(editingCredits)}
        title="Adjust User Build Credits"
        onClose={() => setEditingCredits(null)}
      >
        {editingCredits && (
          <form onSubmit={handleSaveCredits} className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <Input
                label="Monthly Android Remaining"
                type="number"
                min={0}
                value={editingCredits.monthlyAndroidRemaining}
                onChange={(e) =>
                  setEditingCredits({
                    ...editingCredits,
                    monthlyAndroidRemaining: Number(e.target.value),
                  })
                }
              />
              <Input
                label="Monthly Android Limit"
                type="number"
                min={0}
                value={editingCredits.monthlyAndroidLimit}
                onChange={(e) =>
                  setEditingCredits({
                    ...editingCredits,
                    monthlyAndroidLimit: Number(e.target.value),
                  })
                }
              />
              <Input
                label="iOS Credits"
                type="number"
                min={0}
                value={editingCredits.iosCredits}
                onChange={(e) =>
                  setEditingCredits({ ...editingCredits, iosCredits: Number(e.target.value) })
                }
              />
              <Input
                label="Windows Credits"
                type="number"
                min={0}
                value={editingCredits.windowsCredits}
                onChange={(e) =>
                  setEditingCredits({ ...editingCredits, windowsCredits: Number(e.target.value) })
                }
              />
            </div>
            <div className="flex justify-end gap-3">
              <Button type="button" variant="ghost" onClick={() => setEditingCredits(null)}>
                Cancel
              </Button>
              <Button type="submit">Save Credits</Button>
            </div>
          </form>
        )}
      </Modal>

      {/* Respond to Ticket Modal */}
      <Modal
        open={Boolean(editingTicket)}
        title="Respond to Support Ticket"
        onClose={() => setEditingTicket(null)}
      >
        {editingTicket && (
          <form onSubmit={handleSaveTicket} className="space-y-4">
            <div className="text-sm text-slate-300">{editingTicket.subject}</div>
            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-slate-200">Ticket Status</label>
              <select
                value={ticketStatusInput}
                onChange={(e) =>
                  setTicketStatusInput(e.target.value as SupportTicketRecord['status'])
                }
                className="w-full rounded-lg bg-[#080D1A] border border-slate-700 px-3 py-2 text-sm text-white"
              >
                <option value="open">Open</option>
                <option value="in_progress">In Progress</option>
                <option value="resolved">Resolved</option>
              </select>
            </div>
            <TextArea
              label="Administrator Response"
              rows={4}
              value={ticketReply}
              onChange={(e) => setTicketReply(e.target.value)}
            />
            <div className="flex justify-end gap-3">
              <Button type="button" variant="ghost" onClick={() => setEditingTicket(null)}>
                Cancel
              </Button>
              <Button type="submit">Update Ticket</Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
