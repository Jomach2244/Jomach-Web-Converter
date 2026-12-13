export type TargetPlatform = 'android' | 'ios' | 'windows';

export type BuildFormat = 'apk' | 'aab' | 'ipa' | 'exe_installer' | 'exe_portable';

export type BuildStatus =
  | 'draft'
  | 'queued'
  | 'preparing'
  | 'building'
  | 'signing'
  | 'completed'
  | 'failed'
  | 'cancelled';

export type BuildAdapterType =
  | 'development_adapter'
  | 'github_actions'
  | 'dedicated_worker'
  | 'worker_android'
  | 'worker_ios'
  | 'worker_windows';

export type PlanId = 'free' | 'pro' | 'business';

export type ProjectInspectionStatus =
  | 'not_checked'
  | 'ssrf_verified_awaiting_phase2_crawler'
  | 'validation_failed';

export type ProjectStatus = 'draft' | 'configured' | 'archived';

export interface PlatformSettings {
  androidMinSdk: number;
  androidTargetSdk: number;
  androidNavigationBarColor: string;
  iosDeploymentTarget: string;
  iosOrientation: 'portrait' | 'landscape' | 'all';
  windowsWindowWidth: number;
  windowsWindowHeight: number;
  windowsAutoUpdate: boolean;
  enableDeepLinks: boolean;
  enablePullToRefresh: boolean;
}

export interface ProjectRecord {
  id: string;
  ownerId: string;
  projectName: string;
  websiteUrl: string;
  appName: string;
  appDescription: string;
  version: string;
  packageIdentifier: string;
  primaryColor: string;
  secondaryColor: string;
  appIconUrl?: string;
  splashScreenUrl?: string;
  selectedPlatforms: BuildFormat[];
  platformSettings: PlatformSettings;
  inspectionStatus: ProjectInspectionStatus;
  status: ProjectStatus;
  isSample: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface BuildJobRecord {
  id: string;
  userId: string;
  projectId: string;
  targetPlatform: TargetPlatform;
  buildFormat: BuildFormat;
  status: BuildStatus;
  progress: number;
  logs: string[];
  errorDetails: string;
  adapterType: BuildAdapterType;
  externalRunId?: string;
  externalRunUrl?: string;
  startedAt?: string;
  completedAt?: string;
  artifactDownloadUrl: string;
  createdAt: string;
  updatedAt: string;
}

export interface UserProfileRecord {
  uid: string;
  email: string;
  displayName: string;
  role: 'user' | 'admin';
  emailVerified: boolean;
  companyName?: string;
  status: 'active' | 'suspended';
  createdAt: string;
  updatedAt: string;
}

export interface SubscriptionPlan {
  id: PlanId;
  name: string;
  tagline: string;
  monthlyPriceNgn: number;
  maxActiveProjects: number;
  monthlyAndroidBuilds: number;
  iosBuildCreditsIncluded: number;
  windowsBuildCreditsIncluded: number;
  allowedFormats: BuildFormat[];
  allowCustomBranding: boolean;
  priorityQueue: boolean;
  teamCollaboration: boolean;
  isActive: boolean;
  updatedAt: string;
}

export interface UserSubscriptionRecord {
  userId: string;
  planId: PlanId;
  status: 'active' | 'past_due' | 'cancelled';
  billingProvider: 'none' | 'paystack' | 'admin_grant';
  paystackCustomerCode?: string;
  currentPeriodStart?: string;
  currentPeriodEnd?: string;
  updatedAt: string;
}

export interface BuildCreditBalance {
  userId: string;
  monthlyAndroidRemaining: number;
  monthlyAndroidLimit: number;
  iosCredits: number;
  windowsCredits: number;
  cycleResetAt?: string;
  updatedAt: string;
}

export interface PaymentRecord {
  id: string;
  userId: string;
  planId: PlanId;
  amountNgn: number;
  currency: 'NGN';
  provider: 'paystack' | 'manual_admin';
  reference: string;
  status: 'pending_checkout' | 'verified' | 'failed' | 'refunded';
  createdAt: string;
}

export interface NotificationRecord {
  id: string;
  userId: string;
  title: string;
  message: string;
  category: 'account' | 'build' | 'billing' | 'system';
  read: boolean;
  createdAt: string;
}

export interface SupportTicketRecord {
  id: string;
  userId: string;
  userEmail: string;
  subject: string;
  message: string;
  priority: 'low' | 'normal' | 'high';
  status: 'open' | 'in_progress' | 'resolved';
  adminResponse: string;
  createdAt: string;
  updatedAt: string;
}

export interface AdminSettingsRecord {
  id: string;
  androidEnabled: boolean;
  iosEnabled: boolean;
  windowsEnabled: boolean;
  maintenanceMode: boolean;
  paystackConfigured: boolean;
  defaultWorkerRegion: string;
  updatedAt: string;
}

export interface AuditLogRecord {
  id: string;
  actorId: string;
  actorEmail: string;
  action: string;
  targetCollection: string;
  targetId: string;
  details: string;
  createdAt: string;
}

export interface WorkerBlueprint {
  platform: TargetPlatform;
  label: string;
  formats: BuildFormat[];
  toolchain: string[];
  hostRequirement: string;
  signingModel: string;
  phaseStatus: string;
}
