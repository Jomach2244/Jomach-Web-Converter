import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Globe,
  ImagePlus,
  Layers,
  Palette,
  Settings2,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { createDocumentId, createProject, createUserNotification, recordAuditLog, uploadBrandAsset } from '../../lib/firestoreService';
import { DEFAULT_PLATFORM_SETTINGS, FORMAT_META } from '../../lib/plans';
import { projectInputSchema, validateSafeImageFile, websiteUrlSchema } from '../../lib/validation';
import type { BuildFormat, PlatformSettings, ProjectInspectionStatus, ProjectRecord } from '../../types/saas';
import { AlertBanner, Button, Input, Surface, TextArea } from '../ui/DesignSystem';

const STEPS = [
  { id: 1, title: 'Website URL', icon: Globe },
  { id: 2, title: 'App Identity', icon: Layers },
  { id: 3, title: 'Branding', icon: Palette },
  { id: 4, title: 'Platforms', icon: ShieldCheck },
  { id: 5, title: 'Configuration', icon: Settings2 },
  { id: 6, title: 'Review', icon: Check },
];

export function AppCreationWizard({
  onCreated,
  onCancel,
}: {
  onCreated: (project: ProjectRecord) => void;
  onCancel: () => void;
}) {
  const { firebaseUser, projects, plans, subscription, getIdToken, refreshWorkspace } = useAuth();
  const [step, setStep] = useState(1);

  const [projectName, setProjectName] = useState('');
  const [websiteUrl, setWebsiteUrl] = useState('');
  const [inspectionStatus, setInspectionStatus] = useState<ProjectInspectionStatus>('not_checked');
  const [inspectionMessage, setInspectionMessage] = useState<string | null>(null);
  const [inspecting, setInspecting] = useState(false);

  const [appName, setAppName] = useState('');
  const [appDescription, setAppDescription] = useState('');
  const [version, setVersion] = useState('1.0.0');
  const [packageIdentifier, setPackageIdentifier] = useState('com.example.webapp');

  const [primaryColor, setPrimaryColor] = useState('#2563EB');
  const [secondaryColor, setSecondaryColor] = useState('#7C3AED');
  const [iconFile, setIconFile] = useState<File | null>(null);
  const [splashFile, setSplashFile] = useState<File | null>(null);
  const [iconPreview, setIconPreview] = useState<string>('');
  const [splashPreview, setSplashPreview] = useState<string>('');

  const [selectedPlatforms, setSelectedPlatforms] = useState<BuildFormat[]>(['apk']);
  const [platformSettings, setPlatformSettings] = useState<PlatformSettings>(DEFAULT_PLATFORM_SETTINGS);

  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const activePlan = plans.find((p) => p.id === (subscription?.planId || 'free')) || plans[0];
  const activeProjectsCount = projects.filter((p) => p.status !== 'archived').length;

  const runWebsiteInspection = async () => {
    setError(null);
    setInspectionMessage(null);
    const localParse = websiteUrlSchema.safeParse(websiteUrl);
    if (!localParse.success) {
      setError(localParse.error.issues[0]?.message || 'Invalid URL.');
      setInspectionStatus('validation_failed');
      return;
    }

    setInspecting(true);
    try {
      const token = await getIdToken();
      const res = await fetch('/api/projects/inspect-url', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ websiteUrl: localParse.data }),
      });
      const data = await res.json();
      if (!res.ok) {
        setInspectionStatus('validation_failed');
        setError(data.error || 'URL validation failed.');
      } else {
        setWebsiteUrl(data.normalizedUrl);
        setInspectionStatus(data.inspectionStatus);
        setInspectionMessage(data.note);
        if (!projectName && data.hostname) {
          setProjectName(data.hostname.replace(/^www\./, ''));
        }
        if (data.extracted?.title && !appName) {
          setAppName(data.extracted.title.slice(0, 60));
        } else if (!appName && data.hostname) {
          const clean = data.hostname.replace(/^www\./, '').split('.')[0] || 'MyApp';
          setAppName(clean.charAt(0).toUpperCase() + clean.slice(1));
        }
        if (data.extracted?.description && !appDescription) {
          setAppDescription(data.extracted.description.slice(0, 500));
        }
        if (data.extracted?.themeColor) {
          setPrimaryColor(data.extracted.themeColor);
        }
        if (data.hostname && packageIdentifier === 'com.example.webapp') {
          const clean = data.hostname.replace(/^www\./, '').split('.')[0] || 'webapp';
          const pkgPart = clean.toLowerCase().replace(/[^a-z0-9]/g, '') || 'webapp';
          setPackageIdentifier(`com.${pkgPart}.app`);
        }
      }
    } catch {
      setError('Failed to contact backend URL inspection service.');
      setInspectionStatus('validation_failed');
    } finally {
      setInspecting(false);
    }
  };

  const handleFilePick = (kind: 'icon' | 'splash', file: File | undefined) => {
    if (!file) return;
    const check = validateSafeImageFile(file);
    if (!check.valid) {
      setError(check.error || 'Invalid image file.');
      return;
    }
    setError(null);
    const objectUrl = URL.createObjectURL(file);
    if (kind === 'icon') {
      setIconFile(file);
      setIconPreview(objectUrl);
    } else {
      setSplashFile(file);
      setSplashPreview(objectUrl);
    }
  };

  const toggleFormat = (fmt: BuildFormat) => {
    setSelectedPlatforms((prev) =>
      prev.includes(fmt) ? prev.filter((item) => item !== fmt) : [...prev, fmt]
    );
  };

  const validateStepAndAdvance = () => {
    setError(null);
    if (step === 1) {
      const parsed = websiteUrlSchema.safeParse(websiteUrl);
      if (!parsed.success) {
        setError(parsed.error.issues[0]?.message || 'Enter a valid URL.');
        return;
      }
    }
    if (step === 2) {
      const partial = projectInputSchema.pick({
        projectName: true,
        appName: true,
        appDescription: true,
        version: true,
        packageIdentifier: true,
      }).safeParse({
        projectName: projectName || appName,
        appName,
        appDescription,
        version,
        packageIdentifier,
      });
      if (!partial.success) {
        setError(partial.error.issues[0]?.message || 'Check your app identity fields.');
        return;
      }
      if (!projectName.trim()) {
        setProjectName(appName.trim());
      }
    }
    if (step === 4 && selectedPlatforms.length === 0) {
      setError('Select at least one target platform format.');
      return;
    }
    setStep((s) => Math.min(6, s + 1));
  };

  const handleSubmit = async () => {
    if (!firebaseUser) return;
    setError(null);

    if (activePlan && activeProjectsCount >= activePlan.maxActiveProjects) {
      setError(
        `Your "${activePlan.name}" plan allows ${activePlan.maxActiveProjects} active project(s). Archive an existing project or upgrade your subscription.`
      );
      return;
    }

    const validation = projectInputSchema.safeParse({
      projectName: projectName.trim() || appName.trim(),
      websiteUrl: websiteUrl.trim(),
      appName: appName.trim(),
      appDescription: appDescription.trim(),
      version: version.trim(),
      packageIdentifier: packageIdentifier.trim(),
      primaryColor,
      secondaryColor,
      selectedPlatforms,
    });

    if (!validation.success) {
      setError(validation.error.issues[0]?.message || 'Invalid project configuration.');
      return;
    }

    setSubmitting(true);
    try {
      const tempStorageFolder = createDocumentId('asset');
      let uploadedIconUrl = '';
      let uploadedSplashUrl = '';

      if (iconFile) {
        try {
          uploadedIconUrl = await uploadBrandAsset(firebaseUser.uid, tempStorageFolder, 'icon', iconFile);
        } catch {
          throw new Error(
            'App icon upload to Firebase Storage failed. Verify Firebase Storage is enabled in your Firebase Console, or remove the file to save project colors first.'
          );
        }
      }

      if (splashFile) {
        try {
          uploadedSplashUrl = await uploadBrandAsset(firebaseUser.uid, tempStorageFolder, 'splash', splashFile);
        } catch {
          throw new Error(
            'Splash screen upload to Firebase Storage failed. Verify Firebase Storage is enabled in your Firebase Console, or remove the file to save project colors first.'
          );
        }
      }

      const created = await createProject(firebaseUser.uid, {
        projectName: validation.data.projectName,
        websiteUrl: validation.data.websiteUrl,
        appName: validation.data.appName,
        appDescription: validation.data.appDescription,
        version: validation.data.version,
        packageIdentifier: validation.data.packageIdentifier,
        primaryColor: validation.data.primaryColor,
        secondaryColor: validation.data.secondaryColor,
        appIconUrl: uploadedIconUrl || undefined,
        splashScreenUrl: uploadedSplashUrl || undefined,
        selectedPlatforms: validation.data.selectedPlatforms,
        platformSettings,
        inspectionStatus,
        status: 'configured',
        isSample: false,
      });

      await Promise.all([
        createUserNotification(firebaseUser.uid, {
          title: 'Project Configured',
          message: `"${created.projectName}" has been saved and is ready in the Build Centre.`,
          category: 'account',
        }),
        recordAuditLog({
          actorId: firebaseUser.uid,
          actorEmail: firebaseUser.email || '',
          action: 'project.create',
          targetCollection: 'projects',
          targetId: created.id,
          details: `Created project ${created.projectName} (${created.packageIdentifier})`,
        }),
      ]);

      await refreshWorkspace();
      onCreated(created);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save project.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-white">App Creation Wizard</h2>
          <p className="text-sm text-slate-400">
            Step {step} of 6 · {STEPS[step - 1].title}
          </p>
        </div>
        <Button variant="ghost" size="sm" onClick={onCancel}>
          Cancel Wizard
        </Button>
      </div>

      {/* Step Indicator */}
      <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
        {STEPS.map((s) => {
          const Icon = s.icon;
          const active = s.id === step;
          const completed = s.id < step;
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => {
                if (s.id < step) setStep(s.id);
              }}
              className={`flex items-center gap-2 px-3 py-2.5 rounded-lg border text-xs font-medium transition-colors ${
                active
                  ? 'border-blue-500 bg-blue-950/40 text-white'
                  : completed
                  ? 'border-slate-700 bg-slate-900/60 text-slate-200'
                  : 'border-slate-800/80 bg-[#090E1B] text-slate-500'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{s.title}</span>
            </button>
          );
        })}
      </div>

      {error && <AlertBanner tone="error" message={error} onDismiss={() => setError(null)} />}

      <Surface className="p-6 sm:p-8 space-y-6">
        {step === 1 && (
          <div className="space-y-5 max-w-2xl">
            <div className="space-y-1">
              <h3 className="text-lg font-semibold text-white">1. Website URL &amp; SSRF Validation</h3>
              <p className="text-sm text-slate-400">
                Enter the public website URL you want wrapped. Our backend verifies URL syntax and
                blocks private/internal network targets.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-end">
              <div className="flex-1 w-full">
                <Input
                  label="Website URL"
                  value={websiteUrl}
                  onChange={(e) => {
                    setWebsiteUrl(e.target.value);
                    setInspectionStatus('not_checked');
                  }}
                  placeholder="https://yourwebsite.com"
                />
              </div>
              <Button
                type="button"
                variant="outline"
                onClick={runWebsiteInspection}
                disabled={inspecting || !websiteUrl.trim()}
              >
                {inspecting ? 'Checking URL...' : 'Inspect URL'}
              </Button>
            </div>

            <div className="text-xs text-slate-400">
              Inspection Status:{' '}
              <span className="font-mono text-slate-200">{inspectionStatus}</span>
            </div>

            {inspectionMessage && (
              <AlertBanner tone="info" title="Phase 1 Inspection Check" message={inspectionMessage} />
            )}
          </div>
        )}

        {step === 2 && (
          <div className="space-y-5 max-w-2xl">
            <div className="space-y-1">
              <h3 className="text-lg font-semibold text-white">2. Application Identity</h3>
              <p className="text-sm text-slate-400">
                Define how your application appears in store listings, device launchers, and desktop
                windows.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label="Workspace Project Name"
                value={projectName}
                onChange={(e) => setProjectName(e.target.value)}
                placeholder="Acme Storefront Mobile"
              />
              <Input
                label="App Display Name"
                value={appName}
                onChange={(e) => setAppName(e.target.value)}
                placeholder="Acme Store"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label="Package / Bundle Identifier"
                value={packageIdentifier}
                onChange={(e) => setPackageIdentifier(e.target.value.toLowerCase())}
                placeholder="com.acme.store"
                hint="Lowercase reverse-domain identifier (e.g. com.company.app)"
              />
              <Input
                label="Semantic Version"
                value={version}
                onChange={(e) => setVersion(e.target.value)}
                placeholder="1.0.0"
                hint="Format: major.minor.patch"
              />
            </div>

            <TextArea
              label="Short Description"
              rows={3}
              value={appDescription}
              onChange={(e) => setAppDescription(e.target.value)}
              placeholder="Concise description of what your application provides..."
            />
          </div>
        )}

        {step === 3 && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-7 space-y-5">
              <div className="space-y-1">
                <h3 className="text-lg font-semibold text-white">3. Branding &amp; Theme Preview</h3>
                <p className="text-sm text-slate-400">
                  Upload PNG/JPEG/WebP icon and splash assets (up to 2 MB) and pick your native
                  chrome colors.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="block text-sm font-medium text-slate-200">Primary Colour</label>
                  <div className="flex items-center gap-3">
                    <input
                      type="color"
                      value={primaryColor}
                      onChange={(e) => setPrimaryColor(e.target.value)}
                      className="h-10 w-14 rounded bg-transparent border border-slate-700 cursor-pointer"
                    />
                    <span className="font-mono text-sm text-slate-300">{primaryColor}</span>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-sm font-medium text-slate-200">Secondary Colour</label>
                  <div className="flex items-center gap-3">
                    <input
                      type="color"
                      value={secondaryColor}
                      onChange={(e) => setSecondaryColor(e.target.value)}
                      className="h-10 w-14 rounded bg-transparent border border-slate-700 cursor-pointer"
                    />
                    <span className="font-mono text-sm text-slate-300">{secondaryColor}</span>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="border border-dashed border-slate-700 rounded-xl p-4 flex flex-col items-center justify-center gap-2 text-center cursor-pointer hover:border-blue-500 transition-colors">
                  <ImagePlus className="w-5 h-5 text-slate-400" />
                  <span className="text-xs font-medium text-slate-200">
                    {iconFile ? iconFile.name : 'Upload App Icon (PNG/JPG)'}
                  </span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="hidden"
                    onChange={(e) => handleFilePick('icon', e.target.files?.[0])}
                  />
                </label>

                <label className="border border-dashed border-slate-700 rounded-xl p-4 flex flex-col items-center justify-center gap-2 text-center cursor-pointer hover:border-blue-500 transition-colors">
                  <ImagePlus className="w-5 h-5 text-slate-400" />
                  <span className="text-xs font-medium text-slate-200">
                    {splashFile ? splashFile.name : 'Upload Splash Screen'}
                  </span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="hidden"
                    onChange={(e) => handleFilePick('splash', e.target.files?.[0])}
                  />
                </label>
              </div>
            </div>

            {/* Live Device Branding Preview */}
            <div className="lg:col-span-5 flex justify-center">
              <div className="w-64 rounded-[28px] border-4 border-slate-800 bg-[#060913] overflow-hidden">
                <div
                  className="px-4 py-3 flex items-center justify-between text-white text-xs font-medium"
                  style={{ backgroundColor: primaryColor }}
                >
                  <span className="truncate">{appName || 'App Preview'}</span>
                  <span className="font-mono opacity-80">v{version}</span>
                </div>
                <div className="p-6 flex flex-col items-center text-center space-y-4 min-h-[260px] justify-center relative">
                  {splashPreview ? (
                    <img
                      src={splashPreview}
                      alt="Splash preview"
                      className="w-20 h-20 rounded-xl object-cover border border-slate-700"
                    />
                  ) : (
                    <div
                      className="w-16 h-16 rounded-2xl flex items-center justify-center text-white font-bold text-xl"
                      style={{
                        background: `linear-gradient(135deg, ${primaryColor}, ${secondaryColor})`,
                      }}
                    >
                      {iconPreview ? (
                        <img
                          src={iconPreview}
                          alt="Icon preview"
                          className="w-full h-full object-cover rounded-2xl"
                        />
                      ) : (
                        (appName || 'J').charAt(0).toUpperCase()
                      )}
                    </div>
                  )}
                  <div className="space-y-1">
                    <div className="text-sm font-semibold text-white">{appName || 'Your App Name'}</div>
                    <div className="text-xs text-slate-400 font-mono truncate max-w-[190px]">
                      {websiteUrl || 'https://example.com'}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {step === 4 && (
          <div className="space-y-5">
            <div className="space-y-1">
              <h3 className="text-lg font-semibold text-white">4. Target Platform Selection</h3>
              <p className="text-sm text-slate-400">
                Choose the output formats to include in this project. Build execution checks your
                plan entitlements and credits in the Build Centre.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {Object.values(FORMAT_META).map((fmt) => {
                const selected = selectedPlatforms.includes(fmt.id);
                const includedInPlan = activePlan?.allowedFormats.includes(fmt.id);
                return (
                  <button
                    key={fmt.id}
                    type="button"
                    onClick={() => toggleFormat(fmt.id)}
                    className={`text-left p-5 rounded-xl border transition-colors ${
                      selected
                        ? 'border-blue-500 bg-blue-950/30'
                        : 'border-slate-800 bg-[#090E1B] hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-xs font-mono text-blue-400 uppercase">{fmt.platform}</span>
                      <span className="text-xs font-mono text-slate-400">{fmt.extension}</span>
                    </div>
                    <div className="text-sm font-semibold text-white">{fmt.label}</div>
                    <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">{fmt.description}</p>
                    <div className="mt-3 text-xs text-slate-400">
                      {includedInPlan ? 'Included in your plan' : 'Requires plan upgrade / credits'}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {step === 5 && (
          <div className="space-y-6">
            <div className="space-y-1">
              <h3 className="text-lg font-semibold text-white">5. Platform-Specific Configuration</h3>
              <p className="text-sm text-slate-400">
                Configure native runtime parameters passed to Capacitor and Electron builders.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="p-4 rounded-xl border border-slate-800 bg-[#090E1B] space-y-4">
                <h4 className="text-sm font-semibold text-white">Android (Capacitor / Gradle)</h4>
                <Input
                  label="Min SDK Level"
                  type="number"
                  min={21}
                  max={36}
                  value={platformSettings.androidMinSdk}
                  onChange={(e) =>
                    setPlatformSettings((p) => ({ ...p, androidMinSdk: Number(e.target.value) }))
                  }
                />
                <Input
                  label="Target SDK Level"
                  type="number"
                  min={28}
                  max={36}
                  value={platformSettings.androidTargetSdk}
                  onChange={(e) =>
                    setPlatformSettings((p) => ({ ...p, androidTargetSdk: Number(e.target.value) }))
                  }
                />
              </div>

              <div className="p-4 rounded-xl border border-slate-800 bg-[#090E1B] space-y-4">
                <h4 className="text-sm font-semibold text-white">iOS (Capacitor / Xcode)</h4>
                <Input
                  label="iOS Deployment Target"
                  value={platformSettings.iosDeploymentTarget}
                  onChange={(e) =>
                    setPlatformSettings((p) => ({ ...p, iosDeploymentTarget: e.target.value }))
                  }
                />
                <div className="space-y-1.5">
                  <label className="block text-sm font-medium text-slate-200">Orientation</label>
                  <select
                    value={platformSettings.iosOrientation}
                    onChange={(e) =>
                      setPlatformSettings((p) => ({
                        ...p,
                        iosOrientation: e.target.value as PlatformSettings['iosOrientation'],
                      }))
                    }
                    className="w-full rounded-lg bg-[#080D1A] border border-slate-700/80 px-3 py-2.5 text-sm text-slate-100"
                  >
                    <option value="portrait">Portrait</option>
                    <option value="landscape">Landscape</option>
                    <option value="all">All Orientations</option>
                  </select>
                </div>
              </div>

              <div className="p-4 rounded-xl border border-slate-800 bg-[#090E1B] space-y-4">
                <h4 className="text-sm font-semibold text-white">Windows (Electron)</h4>
                <Input
                  label="Default Window Width (px)"
                  type="number"
                  min={400}
                  max={3840}
                  value={platformSettings.windowsWindowWidth}
                  onChange={(e) =>
                    setPlatformSettings((p) => ({
                      ...p,
                      windowsWindowWidth: Number(e.target.value),
                    }))
                  }
                />
                <Input
                  label="Default Window Height (px)"
                  type="number"
                  min={300}
                  max={2160}
                  value={platformSettings.windowsWindowHeight}
                  onChange={(e) =>
                    setPlatformSettings((p) => ({
                      ...p,
                      windowsWindowHeight: Number(e.target.value),
                    }))
                  }
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-6 pt-2">
              <label className="flex items-center gap-2 text-sm text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={platformSettings.enableDeepLinks}
                  onChange={(e) =>
                    setPlatformSettings((p) => ({ ...p, enableDeepLinks: e.target.checked }))
                  }
                  className="rounded border-slate-700"
                />
                Enable Universal / Deep Links
              </label>
              <label className="flex items-center gap-2 text-sm text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={platformSettings.enablePullToRefresh}
                  onChange={(e) =>
                    setPlatformSettings((p) => ({ ...p, enablePullToRefresh: e.target.checked }))
                  }
                  className="rounded border-slate-700"
                />
                Enable Mobile Pull-to-Refresh
              </label>
              <label className="flex items-center gap-2 text-sm text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={platformSettings.windowsAutoUpdate}
                  onChange={(e) =>
                    setPlatformSettings((p) => ({ ...p, windowsAutoUpdate: e.target.checked }))
                  }
                  className="rounded border-slate-700"
                />
                Enable Windows Auto-Update Channel
              </label>
            </div>
          </div>
        )}

        {step === 6 && (
          <div className="space-y-6">
            <div className="space-y-1">
              <h3 className="text-lg font-semibold text-white">6. Review &amp; Save Project</h3>
              <p className="text-sm text-slate-400">
                Verify your settings before saving to Firestore. You can edit any field later from My
                Projects.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-sm">
              <div className="p-4 rounded-xl border border-slate-800 bg-[#090E1B] space-y-2">
                <div className="text-xs font-medium text-slate-400">Identity &amp; Origin</div>
                <div className="flex justify-between gap-4">
                  <span className="text-slate-400">Project Name</span>
                  <span className="text-white font-medium">{projectName || appName}</span>
                </div>
                <div className="flex justify-between gap-4">
                  <span className="text-slate-400">App Name</span>
                  <span className="text-white font-medium">{appName}</span>
                </div>
                <div className="flex justify-between gap-4">
                  <span className="text-slate-400">Package ID</span>
                  <span className="text-white font-mono">{packageIdentifier}</span>
                </div>
                <div className="flex justify-between gap-4">
                  <span className="text-slate-400">Website URL</span>
                  <span className="text-blue-400 font-mono truncate max-w-[240px]">{websiteUrl}</span>
                </div>
              </div>

              <div className="p-4 rounded-xl border border-slate-800 bg-[#090E1B] space-y-2">
                <div className="text-xs font-medium text-slate-400">Targets &amp; Theme</div>
                <div className="flex justify-between gap-4">
                  <span className="text-slate-400">Selected Formats</span>
                  <span className="text-white font-mono">
                    {selectedPlatforms.join(', ').toUpperCase()}
                  </span>
                </div>
                <div className="flex justify-between gap-4">
                  <span className="text-slate-400">Version</span>
                  <span className="text-white font-mono">{version}</span>
                </div>
                <div className="flex justify-between gap-4">
                  <span className="text-slate-400">Inspection</span>
                  <span className="text-slate-200 font-mono text-xs">{inspectionStatus}</span>
                </div>
                <div className="flex justify-between gap-4">
                  <span className="text-slate-400">Colors</span>
                  <span className="text-white font-mono">
                    {primaryColor} / {secondaryColor}
                  </span>
                </div>
              </div>
            </div>
          </div>
        )}

        <div className="pt-4 border-t border-slate-800 flex items-center justify-between">
          <Button
            type="button"
            variant="outline"
            onClick={() => (step === 1 ? onCancel() : setStep((s) => s - 1))}
            disabled={submitting}
          >
            <ArrowLeft className="w-4 h-4" />
            {step === 1 ? 'Back' : 'Previous'}
          </Button>

          {step < 6 ? (
            <Button type="button" onClick={validateStepAndAdvance}>
              Continue
              <ArrowRight className="w-4 h-4" />
            </Button>
          ) : (
            <Button type="button" onClick={handleSubmit} disabled={submitting}>
              {submitting ? 'Saving Project...' : 'Save Project'}
              <Check className="w-4 h-4" />
            </Button>
          )}
        </div>
      </Surface>
    </div>
  );
}
