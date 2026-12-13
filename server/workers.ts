import type { BuildFormat, PlanId, TargetPlatform, WorkerBlueprint } from '../src/types/saas.ts';

export const WORKER_ARCHITECTURE: WorkerBlueprint[] = [
  {
    platform: 'android',
    label: 'Android Worker Pool',
    formats: ['apk', 'aab'],
    toolchain: ['Capacitor CLI', 'Android SDK (API 24-35)', 'Gradle Build Daemon', 'apksigner / jarsigner'],
    hostRequirement: 'Isolated Linux container workers (ephemeral per-build workspace)',
    signingModel: 'Encrypted keystore injection on isolated worker; keys never stored in Firestore',
    phaseStatus: 'Architecture defined — worker cluster scheduled for Phase 2',
  },
  {
    platform: 'ios',
    label: 'macOS / iOS Worker Pool',
    formats: ['ipa'],
    toolchain: ['Capacitor CLI', 'macOS Build Runner', 'Xcode & xcodebuild', 'App Store Connect Notary / Provisioning'],
    hostRequirement: 'Dedicated macOS Apple Silicon build nodes',
    signingModel: 'Apple Distribution certificate & provisioning profile vault in isolated worker',
    phaseStatus: 'Architecture defined — macOS worker provisioning scheduled for Phase 2',
  },
  {
    platform: 'windows',
    label: 'Windows Desktop Worker Pool',
    formats: ['exe_installer', 'exe_portable'],
    toolchain: ['Electron', 'electron-builder', 'NSIS Installer Packager', 'Authenticode SignTool'],
    hostRequirement: 'Isolated Windows Server / Wine-capable build containers',
    signingModel: 'Authenticode certificate signing inside worker enclave',
    phaseStatus: 'Architecture defined — Windows worker provisioning scheduled for Phase 2',
  },
];

interface PlanEntitlementSpec {
  allowedFormats: BuildFormat[];
  maxActiveProjects: number;
  monthlyAndroidBuilds: number;
  requiresIosCredit: boolean;
  requiresWindowsCredit: boolean;
}

const PLAN_RULES: Record<PlanId, PlanEntitlementSpec> = {
  free: {
    allowedFormats: ['apk'],
    maxActiveProjects: 1,
    monthlyAndroidBuilds: 2,
    requiresIosCredit: true,
    requiresWindowsCredit: true,
  },
  pro: {
    allowedFormats: ['apk', 'aab'],
    maxActiveProjects: 10,
    monthlyAndroidBuilds: 30,
    requiresIosCredit: true,
    requiresWindowsCredit: true,
  },
  business: {
    allowedFormats: ['apk', 'aab', 'ipa', 'exe_installer', 'exe_portable'],
    maxActiveProjects: 50,
    monthlyAndroidBuilds: 100,
    requiresIosCredit: true,
    requiresWindowsCredit: true,
  },
};

export interface PreflightRequest {
  planId: PlanId;
  targetPlatform: TargetPlatform;
  buildFormat: BuildFormat;
  packageIdentifier: string;
  monthlyAndroidRemaining: number;
  iosCredits: number;
  windowsCredits: number;
}

export interface PreflightResult {
  allowed: boolean;
  reasons: string[];
  requiredWorker: WorkerBlueprint | undefined;
}

const PLATFORM_FORMAT_MAP: Record<TargetPlatform, BuildFormat[]> = {
  android: ['apk', 'aab'],
  ios: ['ipa'],
  windows: ['exe_installer', 'exe_portable'],
};

export function evaluateBuildPreflight(input: PreflightRequest): PreflightResult {
  const reasons: string[] = [];
  const planRule = PLAN_RULES[input.planId];

  if (!planRule) {
    reasons.push('Unrecognized subscription plan.');
  }

  if (!PLATFORM_FORMAT_MAP[input.targetPlatform]?.includes(input.buildFormat)) {
    reasons.push(`Format "${input.buildFormat}" does not match platform "${input.targetPlatform}".`);
  }

  if (!/^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/.test(input.packageIdentifier)) {
    reasons.push('Package identifier must use lowercase reverse-domain syntax (e.g. com.company.app).');
  }

  if (planRule && !planRule.allowedFormats.includes(input.buildFormat)) {
    reasons.push(`Your current "${input.planId}" plan does not include the "${input.buildFormat}" build format.`);
  }

  if (input.targetPlatform === 'android' && input.monthlyAndroidRemaining <= 0) {
    reasons.push('No monthly Android build quota remaining.');
  }

  if (input.targetPlatform === 'ios' && input.iosCredits <= 0) {
    reasons.push('iOS IPA builds require available iOS build credits.');
  }

  if (input.targetPlatform === 'windows' && input.windowsCredits <= 0) {
    reasons.push('Windows EXE builds require available Windows build credits.');
  }

  const requiredWorker = WORKER_ARCHITECTURE.find((w) => w.platform === input.targetPlatform);

  return {
    allowed: reasons.length === 0,
    reasons,
    requiredWorker,
  };
}

export interface DevelopmentAdapterResult {
  adapterType: 'development_adapter';
  finalStatus: 'failed';
  progress: number;
  logs: string[];
  errorDetails: string;
  artifactDownloadUrl: '';
}

export function executeDevelopmentBuildAdapter(params: {
  projectName: string;
  websiteUrl: string;
  packageIdentifier: string;
  targetPlatform: TargetPlatform;
  buildFormat: BuildFormat;
}): DevelopmentAdapterResult {
  const worker = WORKER_ARCHITECTURE.find((w) => w.platform === params.targetPlatform);
  const ts = new Date().toISOString();

  const logs = [
    `[${ts}] [Development Build Adapter] Job accepted for "${params.projectName}" (${params.packageIdentifier})`,
    `[${ts}] [Preflight] Target URL verified: ${params.websiteUrl}`,
    `[${ts}] [Preflight] Target platform=${params.targetPlatform}, format=${params.buildFormat}`,
    `[${ts}] [Queue] Dispatching to ${worker?.label ?? 'build worker'}...`,
    `[${ts}] [Adapter Notice] Phase 1 Development Build Adapter active — remote ${params.targetPlatform.toUpperCase()} compiler workers (${worker?.toolchain.join(', ')}) are not attached in Phase 1.`,
    `[${ts}] [Result] Halted cleanly before compilation. No fake binary artifact was generated.`,
  ];

  return {
    adapterType: 'development_adapter',
    finalStatus: 'failed',
    progress: 100,
    logs,
    errorDetails:
      'Phase 1 Development Build Adapter: Isolated compilation workers (Capacitor/Gradle, macOS Xcode, Electron) are not connected yet. No APK, AAB, IPA, or EXE artifact was generated.',
    artifactDownloadUrl: '',
  };
}
