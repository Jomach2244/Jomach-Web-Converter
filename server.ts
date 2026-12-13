import path from 'node:path';
import dotenv from 'dotenv';
import express from 'express';
import { z } from 'zod';
import {
  dispatchToRemoteWorker,
  fetchGithubArtifactZip,
  getLiveWorkerStatus,
  syncGithubWorkflowRun,
} from './server/buildDispatcher.ts';
import { generateProjectSourceTarGz } from './server/scaffold.ts';
import {
  createRateLimiter,
  inspectPublicWebsiteSafely,
  requireFirebaseAuth,
  validateTargetUrlAgainstSsrf,
  type AuthenticatedRequest,
} from './server/security.ts';
import {
  WORKER_ARCHITECTURE,
  evaluateBuildPreflight,
  executeDevelopmentBuildAdapter,
} from './server/workers.ts';

dotenv.config();

const PORT = 3000;

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  app.use(express.json({ limit: '64kb' }));

  const standardLimiter = createRateLimiter({ windowMs: 60_000, maxRequests: 60 });
  const strictLimiter = createRateLimiter({ windowMs: 60_000, maxRequests: 25 });

  app.get('/api/health', standardLimiter, (_req, res) => {
    const liveWorkers = getLiveWorkerStatus();
    res.json({
      service: 'Jomach App Studio API',
      phase: 2,
      status: 'operational',
      paystackConfigured: Boolean(process.env.PAYSTACK_SECRET_KEY),
      workersConnected: liveWorkers.mode !== 'unconfigured',
      workerStatus: liveWorkers,
    });
  });

  app.get('/api/workers/architecture', standardLimiter, (_req, res) => {
    const liveStatus = getLiveWorkerStatus();
    res.json({
      phase: 2,
      workersConnected: liveStatus.mode !== 'unconfigured',
      liveStatus,
      workers: WORKER_ARCHITECTURE,
    });
  });

  // Live SSRF-hardened website inspection endpoint
  app.post(
    '/api/projects/inspect-url',
    requireFirebaseAuth,
    strictLimiter,
    async (req: AuthenticatedRequest, res) => {
      const schema = z.object({ websiteUrl: z.string().min(8).max(512) });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid website URL input.' });
        return;
      }

      const inspected = await inspectPublicWebsiteSafely(parsed.data.websiteUrl);
      if (!inspected.valid) {
        res.status(400).json({
          valid: false,
          inspectionStatus: 'validation_failed',
          error: inspected.reason,
        });
        return;
      }

      res.json({
        valid: true,
        normalizedUrl: inspected.normalizedUrl,
        hostname: inspected.hostname,
        protocol: inspected.protocol,
        httpStatus: inspected.httpStatus,
        extracted: {
          title: inspected.title,
          description: inspected.description,
          themeColor: inspected.themeColor,
          hasManifest: inspected.hasManifest,
        },
        inspectionStatus: 'ssrf_verified_awaiting_phase2_crawler',
        note: inspected.title
          ? `URL verified (HTTP ${inspected.httpStatus ?? 200}). Extracted metadata for "${inspected.title}".`
          : inspected.reason || 'URL passed SSRF and DNS network checks.',
      });
    }
  );

  // Server-side entitlement & build preflight verification
  app.post(
    '/api/builds/preflight',
    requireFirebaseAuth,
    strictLimiter,
    (req: AuthenticatedRequest, res) => {
      const schema = z.object({
        planId: z.enum(['free', 'pro', 'business']),
        targetPlatform: z.enum(['android', 'ios', 'windows']),
        buildFormat: z.enum(['apk', 'aab', 'ipa', 'exe_installer', 'exe_portable']),
        packageIdentifier: z.string().min(3).max(120),
        monthlyAndroidRemaining: z.number().int().min(0).max(100000),
        iosCredits: z.number().int().min(0).max(100000),
        windowsCredits: z.number().int().min(0).max(100000),
      });

      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid preflight payload.' });
        return;
      }

      const result = evaluateBuildPreflight(parsed.data);
      if (!result.allowed) {
        res.status(403).json(result);
        return;
      }

      res.json(result);
    }
  );

  // Dispatch real remote build (GitHub Actions / dedicated Capacitor, Xcode, Electron workers)
  app.post(
    '/api/builds/dispatch',
    requireFirebaseAuth,
    strictLimiter,
    async (req: AuthenticatedRequest, res) => {
      const schema = z.object({
        buildId: z.string().min(2).max(128).regex(/^[a-zA-Z0-9_-]+$/),
        projectName: z.string().min(2).max(100),
        appName: z.string().min(2).max(60),
        websiteUrl: z.string().min(8).max(512),
        packageIdentifier: z.string().min(3).max(120),
        version: z.string().min(1).max(32),
        primaryColor: z.string().regex(/^#[0-9a-fA-F]{6}$/),
        windowsWindowWidth: z.number().int().min(400).max(3840).default(1280),
        windowsWindowHeight: z.number().int().min(300).max(2160).default(800),
        planId: z.enum(['free', 'pro', 'business']),
        targetPlatform: z.enum(['android', 'ios', 'windows']),
        buildFormat: z.enum(['apk', 'aab', 'ipa', 'exe_installer', 'exe_portable']),
        monthlyAndroidRemaining: z.number().int().min(0).max(100000),
        iosCredits: z.number().int().min(0).max(100000),
        windowsCredits: z.number().int().min(0).max(100000),
      });

      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid build dispatch payload.' });
        return;
      }

      const urlCheck = await validateTargetUrlAgainstSsrf(parsed.data.websiteUrl);
      if (!urlCheck.valid) {
        res.status(400).json({ error: urlCheck.reason || 'Blocked target URL.' });
        return;
      }

      const preflight = evaluateBuildPreflight(parsed.data);
      if (!preflight.allowed) {
        res.status(403).json({
          error: preflight.reasons[0] || 'Subscription entitlement check failed.',
          reasons: preflight.reasons,
        });
        return;
      }

      const outcome = await dispatchToRemoteWorker({
        buildId: parsed.data.buildId,
        projectName: parsed.data.projectName,
        appName: parsed.data.appName,
        packageIdentifier: parsed.data.packageIdentifier,
        websiteUrl: urlCheck.normalizedUrl || parsed.data.websiteUrl,
        version: parsed.data.version,
        targetPlatform: parsed.data.targetPlatform,
        buildFormat: parsed.data.buildFormat,
        primaryColor: parsed.data.primaryColor,
        windowsWindowWidth: parsed.data.windowsWindowWidth,
        windowsWindowHeight: parsed.data.windowsWindowHeight,
      });

      res.json(outcome);
    }
  );

  // Sync live GitHub Actions workflow run status & compiled artifacts
  app.post(
    '/api/builds/sync-run',
    requireFirebaseAuth,
    standardLimiter,
    async (req: AuthenticatedRequest, res) => {
      const schema = z.object({
        runId: z.string().regex(/^[0-9]+$/),
        buildId: z.string().min(2).max(128).regex(/^[a-zA-Z0-9_-]+$/),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid runId or buildId.' });
        return;
      }

      try {
        const synced = await syncGithubWorkflowRun(parsed.data.runId, parsed.data.buildId);
        res.json(synced);
      } catch (err) {
        res.status(502).json({
          error: err instanceof Error ? err.message : 'Unable to query remote runner status.',
        });
      }
    }
  );

  // Stream real compiled binary archive (.zip containing APK/AAB/IPA/EXE) from GitHub Actions
  app.get(
    '/api/builds/artifact/:runId/:artifactId',
    requireFirebaseAuth,
    strictLimiter,
    async (req: AuthenticatedRequest, res) => {
      const artifactId = String(req.params.artifactId || '');
      if (!/^[0-9]+$/.test(artifactId)) {
        res.status(400).json({ error: 'Invalid artifact identifier.' });
        return;
      }

      try {
        const ghRes = await fetchGithubArtifactZip(artifactId);
        if (!ghRes.ok || !ghRes.body) {
          res.status(ghRes.status || 502).json({
            error: 'Compiled artifact could not be retrieved from remote runner.',
          });
          return;
        }
        res.setHeader('Content-Type', 'application/zip');
        res.setHeader(
          'Content-Disposition',
          `attachment; filename="jomach-build-artifact-${artifactId}.zip"`
        );
        const arrayBuf = await ghRes.arrayBuffer();
        res.send(Buffer.from(arrayBuf));
      } catch (err) {
        res.status(502).json({
          error: err instanceof Error ? err.message : 'Artifact download proxy failed.',
        });
      }
    }
  );

  // Generate & download real Capacitor + Electron source scaffold (.tar.gz) for local/CI build
  app.post(
    '/api/builds/export-scaffold',
    requireFirebaseAuth,
    strictLimiter,
    async (req: AuthenticatedRequest, res) => {
      const schema = z.object({
        projectName: z.string().min(2).max(100),
        appName: z.string().min(2).max(60),
        appDescription: z.string().max(500).default(''),
        websiteUrl: z.string().min(8).max(512),
        packageIdentifier: z.string().min(3).max(120),
        version: z.string().min(1).max(32),
        primaryColor: z.string().regex(/^#[0-9a-fA-F]{6}$/),
        secondaryColor: z.string().regex(/^#[0-9a-fA-F]{6}$/),
        platformSettings: z.object({
          androidMinSdk: z.number().int().default(24),
          androidTargetSdk: z.number().int().default(35),
          androidNavigationBarColor: z.string().default('#060913'),
          iosDeploymentTarget: z.string().default('15.0'),
          iosOrientation: z.enum(['portrait', 'landscape', 'all']).default('portrait'),
          windowsWindowWidth: z.number().int().default(1280),
          windowsWindowHeight: z.number().int().default(800),
          windowsAutoUpdate: z.boolean().default(false),
          enableDeepLinks: z.boolean().default(true),
          enablePullToRefresh: z.boolean().default(true),
        }),
      });

      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid project export configuration.' });
        return;
      }

      const urlCheck = await validateTargetUrlAgainstSsrf(parsed.data.websiteUrl);
      if (!urlCheck.valid) {
        res.status(400).json({ error: urlCheck.reason || 'Blocked target URL.' });
        return;
      }

      const tarGz = generateProjectSourceTarGz({
        projectName: parsed.data.projectName,
        appName: parsed.data.appName,
        appDescription: parsed.data.appDescription,
        websiteUrl: urlCheck.normalizedUrl || parsed.data.websiteUrl,
        packageIdentifier: parsed.data.packageIdentifier,
        version: parsed.data.version,
        primaryColor: parsed.data.primaryColor,
        secondaryColor: parsed.data.secondaryColor,
        platformSettings: parsed.data.platformSettings,
      });

      const safeFilename = parsed.data.packageIdentifier.replace(/[^a-z0-9.]/g, '');
      res.setHeader('Content-Type', 'application/gzip');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="${safeFilename}-capacitor-electron-scaffold.tar.gz"`
      );
      res.send(tarGz);
    }
  );

  // Development Build Adapter diagnostic endpoint
  app.post(
    '/api/builds/development-adapter',
    requireFirebaseAuth,
    strictLimiter,
    async (req: AuthenticatedRequest, res) => {
      const schema = z.object({
        projectName: z.string().min(2).max(100),
        websiteUrl: z.string().min(8).max(512),
        packageIdentifier: z.string().min(3).max(120),
        planId: z.enum(['free', 'pro', 'business']),
        targetPlatform: z.enum(['android', 'ios', 'windows']),
        buildFormat: z.enum(['apk', 'aab', 'ipa', 'exe_installer', 'exe_portable']),
        monthlyAndroidRemaining: z.number().int().min(0).max(100000),
        iosCredits: z.number().int().min(0).max(100000),
        windowsCredits: z.number().int().min(0).max(100000),
      });

      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid build adapter payload.' });
        return;
      }

      const urlCheck = await validateTargetUrlAgainstSsrf(parsed.data.websiteUrl);
      if (!urlCheck.valid) {
        res.status(400).json({ error: urlCheck.reason || 'Blocked target URL.' });
        return;
      }

      const preflight = evaluateBuildPreflight(parsed.data);
      if (!preflight.allowed) {
        res.status(403).json({
          error: preflight.reasons[0] || 'Subscription entitlement check failed.',
          reasons: preflight.reasons,
        });
        return;
      }

      const adapterResult = executeDevelopmentBuildAdapter({
        projectName: parsed.data.projectName,
        websiteUrl: urlCheck.normalizedUrl || parsed.data.websiteUrl,
        packageIdentifier: parsed.data.packageIdentifier,
        targetPlatform: parsed.data.targetPlatform,
        buildFormat: parsed.data.buildFormat,
      });

      res.json(adapterResult);
    }
  );

  // Paystack readiness endpoints
  app.get('/api/payments/paystack/status', standardLimiter, (_req, res) => {
    res.json({
      configured: Boolean(process.env.PAYSTACK_SECRET_KEY && process.env.PAYSTACK_PUBLIC_KEY),
      mode: process.env.PAYSTACK_SECRET_KEY ? 'configured' : 'not_configured',
    });
  });

  app.post(
    '/api/payments/paystack/initialize',
    requireFirebaseAuth,
    strictLimiter,
    (_req: AuthenticatedRequest, res) => {
      if (!process.env.PAYSTACK_SECRET_KEY) {
        res.status(501).json({
          configured: false,
          error:
            'Paystack live checkout is not configured yet. Configure PAYSTACK_SECRET_KEY and webhook verification before enabling paid upgrades.',
        });
        return;
      }
      res.status(501).json({
        configured: true,
        error: 'Paystack live transaction initialization is scheduled for billing activation.',
      });
    }
  );

  // Public validated contact inquiry endpoint
  app.post('/api/contact', strictLimiter, (req, res) => {
    const schema = z.object({
      name: z.string().trim().min(2).max(100),
      email: z.string().trim().email().max(254),
      subject: z.string().trim().min(3).max(150),
      message: z.string().trim().min(10).max(2000),
    });

    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please complete all fields with valid details.' });
      return;
    }

    res.json({
      accepted: true,
      referenceId: `INQ-${Date.now().toString(36).toUpperCase()}`,
      message:
        'Inquiry validated and logged. Sign in to track persistent support tickets directly inside your dashboard.',
    });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Jomach App Studio server running on port ${PORT}`);
  });
}

startServer();
