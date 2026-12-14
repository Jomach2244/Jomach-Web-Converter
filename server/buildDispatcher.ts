import crypto from 'node:crypto';
import type { BuildFormat, BuildStatus, TargetPlatform } from '../src/types/saas.ts';

export interface WorkerConnectionStatus {
  mode: 'github_actions' | 'dedicated_workers' | 'unconfigured';
  androidConnected: boolean;
  iosConnected: boolean;
  windowsConnected: boolean;
  githubRepoConfigured: boolean;
  workflowName: string;
}

function getGithubConfig() {
  const token = process.env.GITHUB_BUILD_TOKEN?.trim() || '';
  const repo = process.env.GITHUB_BUILD_REPO?.trim() || '';
  const workflow = process.env.GITHUB_BUILD_WORKFLOW?.trim() || 'jomach-android-apk.yml';
  const ref = process.env.GITHUB_BUILD_REF?.trim() || 'main';
  return { token, repo, workflow, ref };
}

function getWorkerUrl(platform: TargetPlatform): string {
  if (platform === 'android') return process.env.ANDROID_WORKER_URL?.trim() || '';
  if (platform === 'ios') return process.env.IOS_WORKER_URL?.trim() || '';
  return process.env.WINDOWS_WORKER_URL?.trim() || '';
}

export function getLiveWorkerStatus(): WorkerConnectionStatus {
  const gh = getGithubConfig();
  const hasGithub = Boolean(gh.token && gh.repo && gh.repo.includes('/'));
  const hasAndroidUrl = Boolean(getWorkerUrl('android'));
  const hasIosUrl = Boolean(getWorkerUrl('ios'));
  const hasWindowsUrl = Boolean(getWorkerUrl('windows'));

  const mode = hasGithub
    ? 'github_actions'
    : hasAndroidUrl || hasIosUrl || hasWindowsUrl
    ? 'dedicated_workers'
    : 'unconfigured';

  return {
    mode,
    androidConnected: hasGithub || hasAndroidUrl,
    iosConnected: hasGithub || hasIosUrl,
    windowsConnected: hasGithub || hasWindowsUrl,
    githubRepoConfigured: hasGithub,
    workflowName: gh.workflow,
  };
}

export interface RemoteDispatchPayload {
  buildId: string;
  projectName: string;
  appName: string;
  packageIdentifier: string;
  websiteUrl: string;
  version: string;
  targetPlatform: TargetPlatform;
  buildFormat: BuildFormat;
  primaryColor: string;
  windowsWindowWidth: number;
  windowsWindowHeight: number;
}

export interface RemoteDispatchOutcome {
  dispatched: boolean;
  workerProvider: 'github_actions' | 'dedicated_worker' | 'unconfigured';
  status: BuildStatus;
  externalRunId?: string;
  externalRunUrl?: string;
  logs: string[];
  errorDetails?: string;
}

export async function dispatchToRemoteWorker(
  payload: RemoteDispatchPayload
): Promise<RemoteDispatchOutcome> {
  const ts = new Date().toISOString();
  const workerUrl = getWorkerUrl(payload.targetPlatform);

  // 1. Dedicated OS Worker Pool (if configured)
  if (workerUrl) {
    try {
      const bodyStr = JSON.stringify(payload);
      const secret = process.env.WORKER_WEBHOOK_SECRET || '';
      const signature = secret
        ? crypto.createHmac('sha256', secret).update(bodyStr).digest('hex')
        : '';

      const res = await fetch(workerUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(signature ? { 'X-Jomach-Signature': `sha256=${signature}` } : {}),
        },
        body: bodyStr,
      });

      if (!res.ok) {
        const text = await res.text().catch(() => '');
        return {
          dispatched: false,
          workerProvider: 'dedicated_worker',
          status: 'failed',
          logs: [
            `[${ts}] Dedicated ${payload.targetPlatform} worker returned HTTP ${res.status}.`,
          ],
          errorDetails: text || `Worker responded with HTTP ${res.status}`,
        };
      }

      const data = (await res.json().catch(() => ({}))) as {
        runId?: string;
        runUrl?: string;
      };

      return {
        dispatched: true,
        workerProvider: 'dedicated_worker',
        status: 'queued',
        externalRunId: data.runId || payload.buildId,
        externalRunUrl: data.runUrl || '',
        logs: [
          `[${ts}] Dispatched ${payload.buildFormat.toUpperCase()} job to dedicated ${payload.targetPlatform} worker.`,
          `[${ts}] Worker accepted build ${payload.buildId}.`,
        ],
      };
    } catch (err) {
      return {
        dispatched: false,
        workerProvider: 'dedicated_worker',
        status: 'failed',
        logs: [`[${ts}] Failed to reach dedicated ${payload.targetPlatform} worker.`],
        errorDetails: err instanceof Error ? err.message : 'Worker network error.',
      };
    }
  }

  // 2. GitHub Actions Remote Runner (Capacitor/Gradle + macOS Xcode + Electron)
  const gh = getGithubConfig();
  if (gh.token && gh.repo && gh.repo.includes('/')) {
    const dispatchUrl = `https://api.github.com/repos/${gh.repo}/actions/workflows/${encodeURIComponent(
      gh.workflow
    )}/dispatches`;

    try {
      const dispatchRes = await fetch(dispatchUrl, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${gh.token}`,
          Accept: 'application/vnd.github+json',
          'X-GitHub-Api-Version': '2022-11-28',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          ref: gh.ref,
          inputs: {
            build_id: payload.buildId,
            project_name: payload.projectName,
            app_name: payload.appName,
            package_id: payload.packageIdentifier,
            website_url: payload.websiteUrl,
            version: payload.version,
            build_format: payload.buildFormat,
            primary_color: payload.primaryColor,
            windows_width: String(payload.windowsWindowWidth),
            windows_height: String(payload.windowsWindowHeight),
          },
        }),
      });

      if (!dispatchRes.ok) {
        const errBody = await dispatchRes.text().catch(() => '');
        return {
          dispatched: false,
          workerProvider: 'github_actions',
          status: 'failed',
          logs: [
            `[${ts}] GitHub Actions dispatch failed with HTTP ${dispatchRes.status}.`,
          ],
          errorDetails:
            errBody ||
            `Verify GITHUB_BUILD_TOKEN, GITHUB_BUILD_REPO (${gh.repo}), and workflow (${gh.workflow}).`,
        };
      }

      // Brief delay then look up the newly created run
      await new Promise((r) => setTimeout(r, 2000));
      const runsUrl = `https://api.github.com/repos/${gh.repo}/actions/workflows/${encodeURIComponent(
        gh.workflow
      )}/runs?event=workflow_dispatch&per_page=5`;

      const runsRes = await fetch(runsUrl, {
        headers: {
          Authorization: `Bearer ${gh.token}`,
          Accept: 'application/vnd.github+json',
          'X-GitHub-Api-Version': '2022-11-28',
        },
      });

      let runId = '';
      let runUrl = '';
      if (runsRes.ok) {
        const runsJson = (await runsRes.json()) as {
          workflow_runs?: Array<{ id: number; html_url: string }>;
        };
        const latestRun = runsJson.workflow_runs?.[0];
        if (latestRun) {
          runId = String(latestRun.id);
          runUrl = latestRun.html_url;
        }
      }

      return {
        dispatched: true,
        workerProvider: 'github_actions',
        status: 'queued',
        externalRunId: runId || undefined,
        externalRunUrl: runUrl || undefined,
        logs: [
          `[${ts}] Triggered GitHub Actions workflow "${gh.workflow}" on ${gh.repo} (${payload.buildFormat.toUpperCase()}).`,
          runUrl
            ? `[${ts}] Runner URL: ${runUrl}`
            : `[${ts}] Workflow queued — click Sync Build Status in a few seconds to attach run telemetry.`,
        ],
      };
    } catch (err) {
      return {
        dispatched: false,
        workerProvider: 'github_actions',
        status: 'failed',
        logs: [`[${ts}] Network error contacting GitHub Actions API.`],
        errorDetails: err instanceof Error ? err.message : 'GitHub API error.',
      };
    }
  }

  // 3. No live workers configured yet
  return {
    dispatched: false,
    workerProvider: 'unconfigured',
    status: 'failed',
    logs: [
      `[${ts}] Remote OS build workers are not configured yet.`,
      `[${ts}] Add GITHUB_BUILD_TOKEN & GITHUB_BUILD_REPO (using /build-runners/github-actions/jomach-build.yml) or set ANDROID_WORKER_URL / IOS_WORKER_URL / WINDOWS_WORKER_URL in Secrets.`,
    ],
    errorDetails:
      'No remote Capacitor/Gradle, Xcode, or Electron build runner is connected yet. Configure GitHub Actions runner secrets or download the generated project source scaffold to compile locally.',
  };
}

export interface SyncedRunResult {
  status: BuildStatus;
  progress: number;
  externalRunUrl?: string;
  artifactDownloadUrl: string;
  logs: string[];
  errorDetails: string;
}

export async function syncGithubWorkflowRun(
  runId: string,
  buildId: string
): Promise<SyncedRunResult> {
  const gh = getGithubConfig();
  if (!gh.token || !gh.repo) {
    throw new Error('GitHub build runner credentials are not configured on the server.');
  }

  const runRes = await fetch(`https://api.github.com/repos/${gh.repo}/actions/runs/${runId}`, {
    headers: {
      Authorization: `Bearer ${gh.token}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
    },
  });

  if (!runRes.ok) {
    throw new Error(`Unable to fetch GitHub Actions run ${runId} (HTTP ${runRes.status}).`);
  }

  const runData = (await runRes.json()) as {
    status: string;
    conclusion: string | null;
    html_url: string;
  };

  const ts = new Date().toISOString();
  if (runData.status === 'queued') {
    return {
      status: 'queued',
      progress: 15,
      externalRunUrl: runData.html_url,
      artifactDownloadUrl: '',
      logs: [`[${ts}] GitHub runner queued (${runData.html_url}).`],
      errorDetails: '',
    };
  }

  if (runData.status === 'in_progress') {
    return {
      status: 'building',
      progress: 55,
      externalRunUrl: runData.html_url,
      artifactDownloadUrl: '',
      logs: [`[${ts}] Runner actively compiling native package (${runData.html_url}).`],
      errorDetails: '',
    };
  }

  if (runData.conclusion === 'success') {
    const artRes = await fetch(
      `https://api.github.com/repos/${gh.repo}/actions/runs/${runId}/artifacts`,
      {
        headers: {
          Authorization: `Bearer ${gh.token}`,
          Accept: 'application/vnd.github+json',
          'X-GitHub-Api-Version': '2022-11-28',
        },
      }
    );

    let artifactPath = '';
    if (artRes.ok) {
      const artJson = (await artRes.json()) as {
        artifacts?: Array<{ id: number; name: string; size_in_bytes: number }>;
      };
      const match =
        artJson.artifacts?.find((a) => a.name.includes(buildId)) || artJson.artifacts?.[0];
      if (match) {
        artifactPath = `/api/builds/artifact/${runId}/${match.id}`;
      }
    }

    if (!artifactPath) {
      return {
        status: 'failed',
        progress: 100,
        externalRunUrl: runData.html_url,
        artifactDownloadUrl: '',
        logs: [`[${ts}] Workflow completed, but no build artifact was found on GitHub.`],
        errorDetails: 'Build runner finished without uploading a compiled binary artifact.',
      };
    }

    return {
      status: 'completed',
      progress: 100,
      externalRunUrl: runData.html_url,
      artifactDownloadUrl: artifactPath,
      logs: [
        `[${ts}] Compilation succeeded on remote runner.`,
        `[${ts}] Real compiled artifact ready for download (${artifactPath}).`,
      ],
      errorDetails: '',
    };
  }

  return {
    status: runData.conclusion === 'cancelled' ? 'cancelled' : 'failed',
    progress: 100,
    externalRunUrl: runData.html_url,
    artifactDownloadUrl: '',
    logs: [
      `[${ts}] Remote runner finished with conclusion="${runData.conclusion || 'unknown'}". Inspect runner logs at ${runData.html_url}`,
    ],
    errorDetails: `Remote build failed (${runData.conclusion || 'unknown'}). Check GitHub Actions run logs.`,
  };
}

export async function fetchGithubArtifactZip(artifactId: string): Promise<Response> {
  const gh = getGithubConfig();
  if (!gh.token || !gh.repo) {
    throw new Error('GitHub build runner credentials are not configured.');
  }

  return fetch(
    `https://api.github.com/repos/${gh.repo}/actions/artifacts/${encodeURIComponent(
      artifactId
    )}/zip`,
    {
      headers: {
        Authorization: `Bearer ${gh.token}`,
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
      },
    }
  );
}
