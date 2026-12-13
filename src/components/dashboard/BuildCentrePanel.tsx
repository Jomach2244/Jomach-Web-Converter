import React, { useEffect, useState } from 'react';
import {
  Download,
  ExternalLink,
  FolderArchive,
  Hammer,
  History,
  Play,
  RefreshCw,
  Rocket,
  Terminal,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import {
  cancelBuildJob,
  createBuildJob,
  createDocumentId,
  createUserNotification,
  recordAuditLog,
  updateBuildJobSync,
} from '../../lib/firestoreService';
import { FORMAT_META } from '../../lib/plans';
import type { BuildFormat, BuildJobRecord, WorkerBlueprint } from '../../types/saas';
import { AlertBanner, Button, EmptyState, Modal, Surface } from '../ui/DesignSystem';

interface LiveWorkerStatus {
  mode: 'github_actions' | 'dedicated_workers' | 'unconfigured';
  androidConnected: boolean;
  iosConnected: boolean;
  windowsConnected: boolean;
  githubRepoConfigured: boolean;
  workflowName: string;
}

export function BuildCentrePanel({
  initialProjectId,
  mode,
}: {
  initialProjectId?: string;
  mode: 'centre' | 'history';
}) {
  const {
    firebaseUser,
    projects,
    builds,
    subscription,
    credits,
    getIdToken,
    refreshWorkspace,
  } = useAuth();

  const [selectedProjectId, setSelectedProjectId] = useState(
    initialProjectId || projects[0]?.id || ''
  );
  const [selectedFormat, setSelectedFormat] = useState<BuildFormat>('apk');
  const [workers, setWorkers] = useState<WorkerBlueprint[]>([]);
  const [liveStatus, setLiveStatus] = useState<LiveWorkerStatus | null>(null);
  const [running, setRunning] = useState(false);
  const [syncingId, setSyncingId] = useState<string | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [exportingScaffold, setExportingScaffold] = useState(false);
  const [feedback, setFeedback] = useState<{
    tone: 'info' | 'success' | 'warning' | 'error';
    text: string;
  } | null>(null);
  const [inspectingBuild, setInspectingBuild] = useState<BuildJobRecord | null>(null);

  useEffect(() => {
    if (initialProjectId) {
      setSelectedProjectId(initialProjectId);
    } else if (!selectedProjectId && projects[0]) {
      setSelectedProjectId(projects[0].id);
    }
  }, [initialProjectId, projects, selectedProjectId]);

  useEffect(() => {
    fetch('/api/workers/architecture')
      .then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d.workers)) setWorkers(d.workers);
        if (d.liveStatus) setLiveStatus(d.liveStatus);
      })
      .catch(() => {});
  }, []);

  const activeProject = projects.find((p) => p.id === selectedProjectId) || projects[0];

  const handleDispatchRemoteBuild = async () => {
    if (!firebaseUser || !activeProject) return;
    setRunning(true);
    setFeedback(null);

    const meta = FORMAT_META[selectedFormat];
    const buildId = createDocumentId('bld');

    try {
      const token = await getIdToken();
      const res = await fetch('/api/builds/dispatch', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          buildId,
          projectName: activeProject.projectName,
          appName: activeProject.appName,
          websiteUrl: activeProject.websiteUrl,
          packageIdentifier: activeProject.packageIdentifier,
          version: activeProject.version,
          primaryColor: activeProject.primaryColor,
          windowsWindowWidth: activeProject.platformSettings?.windowsWindowWidth || 1280,
          windowsWindowHeight: activeProject.platformSettings?.windowsWindowHeight || 800,
          planId: subscription?.planId || 'free',
          targetPlatform: meta.platform,
          buildFormat: selectedFormat,
          monthlyAndroidRemaining: credits?.monthlyAndroidRemaining ?? 0,
          iosCredits: credits?.iosCredits ?? 0,
          windowsCredits: credits?.windowsCredits ?? 0,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setFeedback({
          tone: 'error',
          text: data.error || 'Subscription or preflight validation blocked this build.',
        });
        return;
      }

      const adapterType =
        data.workerProvider === 'github_actions'
          ? 'github_actions'
          : data.workerProvider === 'dedicated_worker'
          ? 'dedicated_worker'
          : 'development_adapter';

      await createBuildJob(firebaseUser.uid, {
        id: buildId,
        projectId: activeProject.id,
        targetPlatform: meta.platform,
        buildFormat: selectedFormat,
        status: data.status,
        progress: data.dispatched ? 15 : 100,
        logs: data.logs || [],
        errorDetails: data.errorDetails || '',
        adapterType,
        externalRunId: data.externalRunId,
        externalRunUrl: data.externalRunUrl,
        artifactDownloadUrl: '',
      });

      await Promise.all([
        createUserNotification(firebaseUser.uid, {
          title: data.dispatched ? 'Remote Build Dispatched' : 'Worker Configuration Required',
          message: data.dispatched
            ? `Build ${buildId} (${selectedFormat.toUpperCase()}) was queued on ${data.workerProvider}.`
            : data.errorDetails || 'Remote OS build workers are not configured yet.',
          category: 'build',
        }),
        recordAuditLog({
          actorId: firebaseUser.uid,
          actorEmail: firebaseUser.email || '',
          action: data.dispatched ? 'build.remote_dispatch' : 'build.worker_unconfigured',
          targetCollection: 'builds',
          targetId: buildId,
          details: `Target=${meta.platform}/${selectedFormat}, provider=${data.workerProvider}`,
        }),
      ]);

      await refreshWorkspace();
      setFeedback({
        tone: data.dispatched ? 'success' : 'warning',
        text: data.dispatched
          ? `Dispatched ${selectedFormat.toUpperCase()} build to remote runner (${data.workerProvider}). Use "Sync Status" to monitor compilation.`
          : data.errorDetails || 'No remote build worker configured yet.',
      });
    } catch (err) {
      setFeedback({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Unable to dispatch build job.',
      });
    } finally {
      setRunning(false);
    }
  };

  const handleSyncRun = async (build: BuildJobRecord) => {
    if (!build.externalRunId) return;
    setSyncingId(build.id);
    setFeedback(null);
    try {
      const token = await getIdToken();
      const res = await fetch('/api/builds/sync-run', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ runId: build.externalRunId, buildId: build.id }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ tone: 'error', text: data.error || 'Could not sync remote run.' });
        return;
      }

      const mergedLogs = [...build.logs, ...(data.logs || [])].slice(-50);
      await updateBuildJobSync(build.id, {
        status: data.status,
        progress: data.progress,
        logs: mergedLogs,
        errorDetails: data.errorDetails || '',
        externalRunUrl: data.externalRunUrl || build.externalRunUrl,
        artifactDownloadUrl: data.artifactDownloadUrl || '',
      });
      await refreshWorkspace();
      setFeedback({
        tone: data.status === 'completed' ? 'success' : data.status === 'failed' ? 'error' : 'info',
        text:
          data.status === 'completed'
            ? `Build ${build.id} compiled successfully. Your artifact is ready for download.`
            : `Build ${build.id} is currently "${data.status}".`,
      });
    } catch (err) {
      setFeedback({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Status sync failed.',
      });
    } finally {
      setSyncingId(null);
    }
  };

  const handleDownloadArtifact = async (build: BuildJobRecord) => {
    if (!build.artifactDownloadUrl) return;
    setDownloadingId(build.id);
    setFeedback(null);
    try {
      const token = await getIdToken();
      const res = await fetch(build.artifactDownloadUrl, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        setFeedback({
          tone: 'error',
          text: errData.error || 'Failed to download build artifact.',
        });
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `jomach-${build.id}-${build.buildFormat}.zip`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch {
      setFeedback({ tone: 'error', text: 'Network error while downloading compiled artifact.' });
    } finally {
      setDownloadingId(null);
    }
  };

  const handleExportProjectScaffold = async () => {
    if (!activeProject) return;
    setExportingScaffold(true);
    setFeedback(null);
    try {
      const token = await getIdToken();
      const res = await fetch('/api/builds/export-scaffold', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          projectName: activeProject.projectName,
          appName: activeProject.appName,
          appDescription: activeProject.appDescription,
          websiteUrl: activeProject.websiteUrl,
          packageIdentifier: activeProject.packageIdentifier,
          version: activeProject.version,
          primaryColor: activeProject.primaryColor,
          secondaryColor: activeProject.secondaryColor,
          platformSettings: activeProject.platformSettings,
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        setFeedback({ tone: 'error', text: err.error || 'Failed to generate scaffold archive.' });
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${activeProject.packageIdentifier}-capacitor-electron-scaffold.tar.gz`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setFeedback({
        tone: 'success',
        text: 'Downloaded Capacitor (Android/iOS) + Electron (Windows) project scaffold (.tar.gz).',
      });
    } catch {
      setFeedback({ tone: 'error', text: 'Unable to export project source bundle.' });
    } finally {
      setExportingScaffold(false);
    }
  };

  const handleRunDevelopmentAdapter = async () => {
    if (!firebaseUser || !activeProject) return;
    setRunning(true);
    setFeedback(null);

    const meta = FORMAT_META[selectedFormat];
    try {
      const token = await getIdToken();
      const res = await fetch('/api/builds/development-adapter', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          projectName: activeProject.projectName,
          websiteUrl: activeProject.websiteUrl,
          packageIdentifier: activeProject.packageIdentifier,
          planId: subscription?.planId || 'free',
          targetPlatform: meta.platform,
          buildFormat: selectedFormat,
          monthlyAndroidRemaining: credits?.monthlyAndroidRemaining ?? 0,
          iosCredits: credits?.iosCredits ?? 0,
          windowsCredits: credits?.windowsCredits ?? 0,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setFeedback({
          tone: 'error',
          text: data.error || 'Build preflight rejected this request.',
        });
        return;
      }

      const createdJob = await createBuildJob(firebaseUser.uid, {
        projectId: activeProject.id,
        targetPlatform: meta.platform,
        buildFormat: selectedFormat,
        status: data.finalStatus,
        progress: data.progress,
        logs: data.logs,
        errorDetails: data.errorDetails,
        adapterType: data.adapterType,
        artifactDownloadUrl: '',
      });

      await refreshWorkspace();
      setFeedback({
        tone: 'warning',
        text: `Diagnostic job ${createdJob.id} logged: ${data.errorDetails}`,
      });
    } catch (err) {
      setFeedback({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Unable to execute development adapter.',
      });
    } finally {
      setRunning(false);
    }
  };

  const handleCancelBuild = async (buildId: string) => {
    try {
      await cancelBuildJob(buildId);
      await refreshWorkspace();
    } catch (err) {
      setFeedback({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Unable to cancel build.',
      });
    }
  };

  const workersReady = liveStatus && liveStatus.mode !== 'unconfigured';

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h2 className="text-xl font-bold text-white">
          {mode === 'centre' ? 'Build Centre' : 'Build History'}
        </h2>
        <p className="text-sm text-slate-400">
          {mode === 'centre'
            ? 'Dispatch Capacitor/Gradle (Android), macOS Xcode (iOS), and Electron (Windows) builds or export project source bundles.'
            : 'Inspect chronological build jobs, live remote runner status, and compiled artifact downloads.'}
        </p>
      </div>

      {feedback && (
        <AlertBanner
          tone={feedback.tone}
          message={feedback.text}
          onDismiss={() => setFeedback(null)}
        />
      )}

      {mode === 'centre' && (
        <>
          <AlertBanner
            tone={workersReady ? 'success' : 'warning'}
            title={
              workersReady
                ? `Remote Build Workers Connected (${liveStatus.mode.replace('_', ' ')})`
                : 'Remote OS Build Workers Not Yet Connected'
            }
            message={
              workersReady
                ? 'Remote Capacitor/Gradle, macOS Xcode, and Electron runners are active. Dispatch a build below and sync progress to download compiled binaries.'
                : 'This Linux web server does not run Android SDK, macOS Xcode, or Windows NSIS locally. Add GITHUB_BUILD_TOKEN & GITHUB_BUILD_REPO (using /build-runners/github-actions/jomach-build.yml) in Secrets to compile real APK/AAB/IPA/EXE files in the cloud, or export the generated Capacitor & Electron source scaffold below.'
            }
          />

          {projects.length === 0 ? (
            <EmptyState
              icon={<Hammer className="w-5 h-5" />}
              title="Create a project first"
              description="You need at least one saved project before launching builds or exporting Capacitor/Electron scaffolds."
            />
          ) : (
            <Surface className="p-6 space-y-5">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="block text-sm font-medium text-slate-200">Select Project</label>
                  <select
                    value={activeProject?.id || ''}
                    onChange={(e) => setSelectedProjectId(e.target.value)}
                    className="w-full rounded-lg bg-[#080D1A] border border-slate-700/80 px-3.5 py-2.5 text-sm text-slate-100"
                  >
                    {projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.projectName} ({p.packageIdentifier})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-sm font-medium text-slate-200">Target Build Format</label>
                  <select
                    value={selectedFormat}
                    onChange={(e) => setSelectedFormat(e.target.value as BuildFormat)}
                    className="w-full rounded-lg bg-[#080D1A] border border-slate-700/80 px-3.5 py-2.5 text-sm text-slate-100"
                  >
                    {Object.values(FORMAT_META).map((fmt) => (
                      <option key={fmt.id} value={fmt.id}>
                        {fmt.label} ({fmt.extension})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <Button onClick={handleDispatchRemoteBuild} disabled={running}>
                  <Rocket className="w-4 h-4" />
                  {running ? 'Dispatching Build...' : `Build ${FORMAT_META[selectedFormat].shortName} on Remote Runner`}
                </Button>
                <Button
                  variant="secondary"
                  onClick={handleExportProjectScaffold}
                  disabled={exportingScaffold}
                >
                  <FolderArchive className="w-4 h-4" />
                  {exportingScaffold
                    ? 'Generating Archive...'
                    : 'Download Capacitor & Electron Source (.tar.gz)'}
                </Button>
                <Button variant="outline" onClick={handleRunDevelopmentAdapter} disabled={running}>
                  <Play className="w-4 h-4" />
                  Run Preflight Diagnostic
                </Button>
              </div>
            </Surface>
          )}

          {/* Worker Pool Status Cards */}
          {workers.length > 0 && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              {workers.map((w) => {
                const connected =
                  w.platform === 'android'
                    ? liveStatus?.androidConnected
                    : w.platform === 'ios'
                    ? liveStatus?.iosConnected
                    : liveStatus?.windowsConnected;
                return (
                  <Surface key={w.platform} className="p-5 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-semibold text-white">{w.label}</span>
                      <span
                        className={`text-xs font-mono ${
                          connected ? 'text-emerald-400' : 'text-amber-400'
                        }`}
                      >
                        {connected ? 'Connected' : 'Awaiting Runner'}
                      </span>
                    </div>
                    <div className="text-xs text-blue-400 font-mono">
                      {w.toolchain.join(' · ')}
                    </div>
                    <p className="text-xs text-slate-400 leading-relaxed">{w.hostRequirement}</p>
                  </Surface>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* Build Jobs Table */}
      <Surface className="overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <History className="w-4 h-4 text-blue-400" />
            <span>Build Jobs ({builds.length})</span>
          </div>
        </div>

        {builds.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-400">
            No build jobs recorded yet. Dispatch a remote build or run a preflight diagnostic above.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-800 text-xs text-slate-400">
                  <th className="py-3 px-4 font-medium">Job ID</th>
                  <th className="py-3 px-4 font-medium">Project</th>
                  <th className="py-3 px-4 font-medium">Format</th>
                  <th className="py-3 px-4 font-medium">Runner</th>
                  <th className="py-3 px-4 font-medium">Status</th>
                  <th className="py-3 px-4 font-medium">Created</th>
                  <th className="py-3 px-4 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80">
                {builds.map((b) => {
                  const proj = projects.find((p) => p.id === b.projectId);
                  const isActiveRemote =
                    b.adapterType === 'github_actions' &&
                    Boolean(b.externalRunId) &&
                    !['completed', 'failed', 'cancelled'].includes(b.status);
                  const canDownload =
                    b.status === 'completed' && Boolean(b.artifactDownloadUrl);
                  return (
                    <tr key={b.id} className="hover:bg-slate-900/40">
                      <td className="py-3 px-4 font-mono text-xs text-slate-300">{b.id}</td>
                      <td className="py-3 px-4 text-slate-200">{proj?.projectName || b.projectId}</td>
                      <td className="py-3 px-4 font-mono text-xs uppercase text-slate-300">
                        {b.buildFormat}
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-slate-400">{b.adapterType}</td>
                      <td className="py-3 px-4">
                        <span
                          className={`text-xs font-medium capitalize ${
                            b.status === 'completed'
                              ? 'text-emerald-400'
                              : b.status === 'failed'
                              ? 'text-rose-400'
                              : b.status === 'cancelled'
                              ? 'text-slate-400'
                              : 'text-blue-400'
                          }`}
                        >
                          {b.status}
                        </span>
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-slate-400 tabular-nums">
                        {new Date(b.createdAt).toLocaleString()}
                      </td>
                      <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                        {isActiveRemote && (
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={syncingId === b.id}
                            onClick={() => handleSyncRun(b)}
                          >
                            <RefreshCw className="w-3.5 h-3.5" />
                            {syncingId === b.id ? 'Syncing...' : 'Sync Status'}
                          </Button>
                        )}
                        {canDownload && (
                          <Button
                            size="sm"
                            variant="primary"
                            disabled={downloadingId === b.id}
                            onClick={() => handleDownloadArtifact(b)}
                          >
                            <Download className="w-3.5 h-3.5" />
                            {downloadingId === b.id ? 'Downloading...' : 'Download Binary'}
                          </Button>
                        )}
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => setInspectingBuild(b)}
                        >
                          <Terminal className="w-3.5 h-3.5" />
                          Logs
                        </Button>
                        {!['completed', 'failed', 'cancelled'].includes(b.status) && (
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => handleCancelBuild(b.id)}
                          >
                            <XCircle className="w-3.5 h-3.5 text-rose-400" />
                            Cancel
                          </Button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Surface>

      {/* Logs Modal */}
      <Modal
        open={Boolean(inspectingBuild)}
        title={`Build Logs · ${inspectingBuild?.id || ''}`}
        onClose={() => setInspectingBuild(null)}
        maxWidth="max-w-2xl"
      >
        {inspectingBuild && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-4 text-xs text-slate-400">
              <span>
                Status: <strong className="text-white capitalize">{inspectingBuild.status}</strong>
              </span>
              <span>
                Runner: <strong className="text-white font-mono">{inspectingBuild.adapterType}</strong>
              </span>
              {inspectingBuild.externalRunUrl && (
                <a
                  href={inspectingBuild.externalRunUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-blue-400 hover:underline"
                >
                  Open Runner Logs
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>

            {inspectingBuild.errorDetails && (
              <AlertBanner tone="warning" message={inspectingBuild.errorDetails} />
            )}

            <div className="bg-[#060913] border border-slate-800 rounded-lg p-4 font-mono text-xs text-slate-300 space-y-1.5 max-h-72 overflow-y-auto">
              {inspectingBuild.logs.map((line, i) => (
                <div key={i} className="leading-relaxed">
                  {line}
                </div>
              ))}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
