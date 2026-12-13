import type { BuildFormat, PlatformSettings, SubscriptionPlan, TargetPlatform } from '../types/saas';

export const DEFAULT_PLATFORM_SETTINGS: PlatformSettings = {
  androidMinSdk: 24,
  androidTargetSdk: 35,
  androidNavigationBarColor: '#060913',
  iosDeploymentTarget: '15.0',
  iosOrientation: 'portrait',
  windowsWindowWidth: 1280,
  windowsWindowHeight: 800,
  windowsAutoUpdate: false,
  enableDeepLinks: true,
  enablePullToRefresh: true,
};

export const FORMAT_META: Record<
  BuildFormat,
  {
    id: BuildFormat;
    platform: TargetPlatform;
    label: string;
    shortName: string;
    extension: string;
    description: string;
  }
> = {
  apk: {
    id: 'apk',
    platform: 'android',
    label: 'Android APK',
    shortName: 'APK',
    extension: '.apk',
    description: 'Direct install package for testing and enterprise sideloading.',
  },
  aab: {
    id: 'aab',
    platform: 'android',
    label: 'Android App Bundle',
    shortName: 'AAB',
    extension: '.aab',
    description: 'Google Play Store publishing bundle with dynamic delivery.',
  },
  ipa: {
    id: 'ipa',
    platform: 'ios',
    label: 'iOS IPA',
    shortName: 'IPA',
    extension: '.ipa',
    description: 'Signed iOS application archive for TestFlight and App Store.',
  },
  exe_installer: {
    id: 'exe_installer',
    platform: 'windows',
    label: 'Windows EXE Installer',
    shortName: 'EXE Setup',
    extension: '.exe',
    description: 'NSIS desktop installer with Start Menu shortcuts and uninstaller.',
  },
  exe_portable: {
    id: 'exe_portable',
    platform: 'windows',
    label: 'Windows Portable EXE',
    shortName: 'Portable EXE',
    extension: '.exe',
    description: 'Single-file standalone Windows executable requiring no installation.',
  },
};

export const INITIAL_CONFIGURABLE_PLANS: SubscriptionPlan[] = [
  {
    id: 'free',
    name: 'Free',
    tagline: 'For early evaluation and single-website Android testing',
    monthlyPriceNgn: 0,
    maxActiveProjects: 1,
    monthlyAndroidBuilds: 2,
    iosBuildCreditsIncluded: 0,
    windowsBuildCreditsIncluded: 0,
    allowedFormats: ['apk'],
    allowCustomBranding: false,
    priorityQueue: false,
    teamCollaboration: false,
    isActive: true,
    updatedAt: '2026-12-13T00:00:00.000Z',
  },
  {
    id: 'pro',
    name: 'Pro',
    tagline: 'For growing teams publishing Android apps to Google Play',
    monthlyPriceNgn: 5000,
    maxActiveProjects: 10,
    monthlyAndroidBuilds: 30,
    iosBuildCreditsIncluded: 0,
    windowsBuildCreditsIncluded: 0,
    allowedFormats: ['apk', 'aab'],
    allowCustomBranding: true,
    priorityQueue: true,
    teamCollaboration: false,
    isActive: true,
    updatedAt: '2026-12-13T00:00:00.000Z',
  },
  {
    id: 'business',
    name: 'Business',
    tagline: 'For multi-platform operations across Android, iOS, and Windows',
    monthlyPriceNgn: 15000,
    maxActiveProjects: 50,
    monthlyAndroidBuilds: 100,
    iosBuildCreditsIncluded: 5,
    windowsBuildCreditsIncluded: 10,
    allowedFormats: ['apk', 'aab', 'ipa', 'exe_installer', 'exe_portable'],
    allowCustomBranding: true,
    priorityQueue: true,
    teamCollaboration: true,
    isActive: true,
    updatedAt: '2026-12-13T00:00:00.000Z',
  },
];

export function formatNaira(amount: number): string {
  return `₦${amount.toLocaleString('en-NG')}`;
}
