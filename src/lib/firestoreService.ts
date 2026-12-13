import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { db, isFirebaseConfigured, storage } from './firebase';
import { handleFirestoreError, OperationType } from './firestoreError';
import { INITIAL_CONFIGURABLE_PLANS } from './plans';
import type {
  AdminSettingsRecord,
  AuditLogRecord,
  BuildCreditBalance,
  BuildJobRecord,
  NotificationRecord,
  PaymentRecord,
  PlanId,
  ProjectRecord,
  SubscriptionPlan,
  SupportTicketRecord,
  UserProfileRecord,
  UserSubscriptionRecord,
} from '../types/saas';

function toIsoString(val: unknown): string {
  if (!val) return new Date().toISOString();
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (typeof val === 'string') return val;
  return new Date().toISOString();
}

export function createDocumentId(prefix: string): string {
  const randomPart =
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 14)
      : Math.random().toString(36).slice(2, 12);
  return `${prefix}_${Date.now().toString(36)}_${randomPart}`;
}

// --- Plans (Publicly readable, Admin-editable) ---

export async function fetchSubscriptionPlans(): Promise<SubscriptionPlan[]> {
  if (!isFirebaseConfigured) return INITIAL_CONFIGURABLE_PLANS;
  try {
    const q = query(collection(db, 'plans'), limit(10));
    const snap = await getDocs(q);
    if (snap.empty) {
      return INITIAL_CONFIGURABLE_PLANS;
    }
    const items = snap.docs.map((d) => {
      const data = d.data();
      return {
        ...(data as SubscriptionPlan),
        id: d.id as PlanId,
        updatedAt: toIsoString(data.updatedAt),
      };
    });
    const order: Record<string, number> = { free: 0, pro: 1, business: 2 };
    return items.sort((a, b) => (order[a.id] ?? 99) - (order[b.id] ?? 99));
  } catch {
    return INITIAL_CONFIGURABLE_PLANS;
  }
}

export async function saveSubscriptionPlan(plan: SubscriptionPlan): Promise<void> {
  const path = `plans/${plan.id}`;
  try {
    await setDoc(doc(db, 'plans', plan.id), {
      ...plan,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function seedDefaultPlansIfAdmin(): Promise<void> {
  for (const plan of INITIAL_CONFIGURABLE_PLANS) {
    await saveSubscriptionPlan(plan);
  }
}

// --- User Onboarding & Profile ---

export async function ensureUserAccountRecords(params: {
  uid: string;
  email: string;
  displayName: string;
  emailVerified: boolean;
}): Promise<{
  profile: UserProfileRecord;
  subscription: UserSubscriptionRecord;
  credits: BuildCreditBalance;
  isAdminUser: boolean;
}> {
  const userRef = doc(db, 'users', params.uid);
  const subRef = doc(db, 'subscriptions', params.uid);
  const creditsRef = doc(db, 'buildCredits', params.uid);
  const adminRef = doc(db, 'admins', params.uid);

  let isAdminUser = params.emailVerified && params.email === 'johnmaduka2244@gmail.com';
  try {
    const adminSnap = await getDoc(adminRef);
    if (adminSnap.exists()) {
      isAdminUser = true;
    }
  } catch {
    // Non-admins do not need admin record access
  }

  let profileSnap;
  try {
    profileSnap = await getDoc(userRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `users/${params.uid}`);
  }

  let profile: UserProfileRecord;
  if (!profileSnap.exists()) {
    const newProfilePayload = {
      uid: params.uid,
      email: params.email,
      displayName: params.displayName || params.email.split('@')[0] || 'Builder',
      role: 'user' as const,
      emailVerified: params.emailVerified,
      status: 'active' as const,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    try {
      await setDoc(userRef, newProfilePayload);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `users/${params.uid}`);
    }
    profile = {
      ...newProfilePayload,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  } else {
    const d = profileSnap.data();
    profile = {
      uid: d.uid,
      email: d.email,
      displayName: d.displayName,
      role: d.role,
      emailVerified: d.emailVerified,
      companyName: d.companyName,
      status: d.status,
      createdAt: toIsoString(d.createdAt),
      updatedAt: toIsoString(d.updatedAt),
    };
    if (d.emailVerified !== params.emailVerified) {
      try {
        await updateDoc(userRef, {
          emailVerified: params.emailVerified,
          updatedAt: serverTimestamp(),
        });
        profile.emailVerified = params.emailVerified;
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `users/${params.uid}`);
      }
    }
  }

  let subSnap;
  try {
    subSnap = await getDoc(subRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `subscriptions/${params.uid}`);
  }

  let subscription: UserSubscriptionRecord;
  if (!subSnap.exists()) {
    const initialSub = {
      userId: params.uid,
      planId: 'free' as const,
      status: 'active' as const,
      billingProvider: 'none' as const,
      updatedAt: serverTimestamp(),
    };
    try {
      await setDoc(subRef, initialSub);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `subscriptions/${params.uid}`);
    }
    subscription = {
      userId: params.uid,
      planId: 'free',
      status: 'active',
      billingProvider: 'none',
      updatedAt: new Date().toISOString(),
    };
  } else {
    const d = subSnap.data();
    subscription = {
      userId: d.userId,
      planId: d.planId,
      status: d.status,
      billingProvider: d.billingProvider,
      paystackCustomerCode: d.paystackCustomerCode,
      currentPeriodStart: d.currentPeriodStart ? toIsoString(d.currentPeriodStart) : undefined,
      currentPeriodEnd: d.currentPeriodEnd ? toIsoString(d.currentPeriodEnd) : undefined,
      updatedAt: toIsoString(d.updatedAt),
    };
  }

  let creditSnap;
  try {
    creditSnap = await getDoc(creditsRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `buildCredits/${params.uid}`);
  }

  let credits: BuildCreditBalance;
  if (!creditSnap.exists()) {
    const initialCredits = {
      userId: params.uid,
      monthlyAndroidRemaining: 2,
      monthlyAndroidLimit: 2,
      iosCredits: 0,
      windowsCredits: 0,
      updatedAt: serverTimestamp(),
    };
    try {
      await setDoc(creditsRef, initialCredits);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `buildCredits/${params.uid}`);
    }
    credits = {
      userId: params.uid,
      monthlyAndroidRemaining: 2,
      monthlyAndroidLimit: 2,
      iosCredits: 0,
      windowsCredits: 0,
      updatedAt: new Date().toISOString(),
    };
  } else {
    const d = creditSnap.data();
    credits = {
      userId: d.userId,
      monthlyAndroidRemaining: d.monthlyAndroidRemaining,
      monthlyAndroidLimit: d.monthlyAndroidLimit,
      iosCredits: d.iosCredits,
      windowsCredits: d.windowsCredits,
      cycleResetAt: d.cycleResetAt ? toIsoString(d.cycleResetAt) : undefined,
      updatedAt: toIsoString(d.updatedAt),
    };
  }

  return { profile, subscription, credits, isAdminUser };
}

export async function updateOwnProfile(
  uid: string,
  updates: { displayName: string; companyName?: string }
): Promise<void> {
  const path = `users/${uid}`;
  try {
    const payload: Record<string, unknown> = {
      displayName: updates.displayName.trim(),
      updatedAt: serverTimestamp(),
    };
    if (typeof updates.companyName === 'string') {
      payload.companyName = updates.companyName.trim();
    }
    await updateDoc(doc(db, 'users', uid), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// --- Projects ---

export async function fetchUserProjects(uid: string): Promise<ProjectRecord[]> {
  const path = 'projects';
  try {
    const q = query(
      collection(db, 'projects'),
      where('ownerId', '==', uid),
      orderBy('updatedAt', 'desc'),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        ...(data as ProjectRecord),
        id: d.id,
        createdAt: toIsoString(data.createdAt),
        updatedAt: toIsoString(data.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createProject(
  uid: string,
  input: Omit<ProjectRecord, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>
): Promise<ProjectRecord> {
  const id = createDocumentId('proj');
  const path = `projects/${id}`;
  try {
    const payload: Record<string, unknown> = {
      id,
      ownerId: uid,
      projectName: input.projectName,
      websiteUrl: input.websiteUrl,
      appName: input.appName,
      appDescription: input.appDescription,
      version: input.version,
      packageIdentifier: input.packageIdentifier,
      primaryColor: input.primaryColor,
      secondaryColor: input.secondaryColor,
      selectedPlatforms: input.selectedPlatforms,
      platformSettings: input.platformSettings,
      inspectionStatus: input.inspectionStatus,
      status: input.status,
      isSample: input.isSample,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (input.appIconUrl) payload.appIconUrl = input.appIconUrl;
    if (input.splashScreenUrl) payload.splashScreenUrl = input.splashScreenUrl;

    await setDoc(doc(db, 'projects', id), payload);
    return {
      ...input,
      id,
      ownerId: uid,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateProject(
  projectId: string,
  updates: Partial<
    Pick<
      ProjectRecord,
      | 'projectName'
      | 'websiteUrl'
      | 'appName'
      | 'appDescription'
      | 'version'
      | 'packageIdentifier'
      | 'primaryColor'
      | 'secondaryColor'
      | 'appIconUrl'
      | 'splashScreenUrl'
      | 'selectedPlatforms'
      | 'platformSettings'
      | 'inspectionStatus'
      | 'status'
    >
  >
): Promise<void> {
  const path = `projects/${projectId}`;
  try {
    await updateDoc(doc(db, 'projects', projectId), {
      ...updates,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteProject(projectId: string): Promise<void> {
  const path = `projects/${projectId}`;
  try {
    await deleteDoc(doc(db, 'projects', projectId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// --- Storage Upload (with graceful fallback explanation if Storage is not initialized) ---

export async function uploadBrandAsset(
  uid: string,
  projectId: string,
  assetKind: 'icon' | 'splash',
  file: File
): Promise<string> {
  const ext = file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg';
  const storageRef = ref(storage, `users/${uid}/projects/${projectId}/${assetKind}_${Date.now()}.${ext}`);
  const snapshot = await uploadBytes(storageRef, file, { contentType: file.type });
  return getDownloadURL(snapshot.ref);
}

// --- Builds ---

export async function fetchUserBuilds(uid: string): Promise<BuildJobRecord[]> {
  const path = 'builds';
  try {
    const q = query(
      collection(db, 'builds'),
      where('userId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        ...(data as BuildJobRecord),
        id: d.id,
        startedAt: data.startedAt ? toIsoString(data.startedAt) : undefined,
        completedAt: data.completedAt ? toIsoString(data.completedAt) : undefined,
        createdAt: toIsoString(data.createdAt),
        updatedAt: toIsoString(data.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createBuildJob(
  uid: string,
  input: Omit<BuildJobRecord, 'id' | 'userId' | 'createdAt' | 'updatedAt' | 'startedAt' | 'completedAt'> & {
    id?: string;
  }
): Promise<BuildJobRecord> {
  const id = input.id || createDocumentId('bld');
  const path = `builds/${id}`;
  try {
    const payload: Record<string, unknown> = {
      id,
      userId: uid,
      projectId: input.projectId,
      targetPlatform: input.targetPlatform,
      buildFormat: input.buildFormat,
      status: input.status,
      progress: input.progress,
      logs: input.logs.slice(0, 50),
      errorDetails: input.errorDetails,
      adapterType: input.adapterType,
      artifactDownloadUrl: '',
      startedAt: serverTimestamp(),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (input.externalRunId) payload.externalRunId = input.externalRunId;
    if (input.externalRunUrl) payload.externalRunUrl = input.externalRunUrl;
    if (['completed', 'failed', 'cancelled'].includes(input.status)) {
      payload.completedAt = serverTimestamp();
    }

    await setDoc(doc(db, 'builds', id), payload);
    const now = new Date().toISOString();
    return {
      ...input,
      id,
      userId: uid,
      artifactDownloadUrl: '',
      startedAt: now,
      completedAt: ['completed', 'failed', 'cancelled'].includes(input.status) ? now : undefined,
      createdAt: now,
      updatedAt: now,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateBuildJobSync(
  buildId: string,
  updates: {
    status: BuildJobRecord['status'];
    progress: number;
    logs: string[];
    errorDetails: string;
    externalRunUrl?: string;
    artifactDownloadUrl: string;
  }
): Promise<void> {
  const path = `builds/${buildId}`;
  try {
    const payload: Record<string, unknown> = {
      status: updates.status,
      progress: updates.progress,
      logs: updates.logs.slice(0, 50),
      errorDetails: updates.errorDetails,
      artifactDownloadUrl: updates.artifactDownloadUrl,
      updatedAt: serverTimestamp(),
    };
    if (updates.externalRunUrl) {
      payload.externalRunUrl = updates.externalRunUrl;
    }
    if (['completed', 'failed', 'cancelled'].includes(updates.status)) {
      payload.completedAt = serverTimestamp();
    }
    await updateDoc(doc(db, 'builds', buildId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function cancelBuildJob(buildId: string): Promise<void> {
  const path = `builds/${buildId}`;
  try {
    await updateDoc(doc(db, 'builds', buildId), {
      status: 'cancelled',
      completedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// --- Notifications ---

export async function fetchUserNotifications(uid: string): Promise<NotificationRecord[]> {
  const path = 'notifications';
  try {
    const q = query(
      collection(db, 'notifications'),
      where('userId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(30)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        ...(data as NotificationRecord),
        id: d.id,
        createdAt: toIsoString(data.createdAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createUserNotification(
  uid: string,
  input: Omit<NotificationRecord, 'id' | 'userId' | 'read' | 'createdAt'>
): Promise<NotificationRecord> {
  const id = createDocumentId('ntf');
  const path = `notifications/${id}`;
  try {
    await setDoc(doc(db, 'notifications', id), {
      id,
      userId: uid,
      title: input.title,
      message: input.message,
      category: input.category,
      read: false,
      createdAt: serverTimestamp(),
    });
    return {
      ...input,
      id,
      userId: uid,
      read: false,
      createdAt: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function markNotificationRead(notificationId: string): Promise<void> {
  const path = `notifications/${notificationId}`;
  try {
    await updateDoc(doc(db, 'notifications', notificationId), { read: true });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// --- Support Tickets ---

export async function fetchUserTickets(uid: string): Promise<SupportTicketRecord[]> {
  const path = 'supportTickets';
  try {
    const q = query(
      collection(db, 'supportTickets'),
      where('userId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(30)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        ...(data as SupportTicketRecord),
        id: d.id,
        createdAt: toIsoString(data.createdAt),
        updatedAt: toIsoString(data.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createSupportTicket(params: {
  uid: string;
  userEmail: string;
  subject: string;
  message: string;
  priority: 'low' | 'normal' | 'high';
}): Promise<SupportTicketRecord> {
  const id = createDocumentId('tkt');
  const path = `supportTickets/${id}`;
  try {
    await setDoc(doc(db, 'supportTickets', id), {
      id,
      userId: params.uid,
      userEmail: params.userEmail,
      subject: params.subject,
      message: params.message,
      priority: params.priority,
      status: 'open',
      adminResponse: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    const now = new Date().toISOString();
    return {
      id,
      userId: params.uid,
      userEmail: params.userEmail,
      subject: params.subject,
      message: params.message,
      priority: params.priority,
      status: 'open',
      adminResponse: '',
      createdAt: now,
      updatedAt: now,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

// --- Audit Logs ---

export async function recordAuditLog(params: {
  actorId: string;
  actorEmail: string;
  action: string;
  targetCollection: string;
  targetId: string;
  details: string;
}): Promise<void> {
  const id = createDocumentId('log');
  const path = `auditLogs/${id}`;
  try {
    await setDoc(doc(db, 'auditLogs', id), {
      id,
      actorId: params.actorId,
      actorEmail: params.actorEmail,
      action: params.action.slice(0, 120),
      targetCollection: params.targetCollection.slice(0, 64),
      targetId: params.targetId.slice(0, 128),
      details: params.details.slice(0, 500),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

// --- Admin Queries & Mutations ---

export async function fetchAllUsersAdmin(): Promise<UserProfileRecord[]> {
  try {
    const snap = await getDocs(query(collection(db, 'users'), orderBy('createdAt', 'desc'), limit(100)));
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        ...(data as UserProfileRecord),
        createdAt: toIsoString(data.createdAt),
        updatedAt: toIsoString(data.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'users');
  }
}

export async function fetchAllProjectsAdmin(): Promise<ProjectRecord[]> {
  try {
    const snap = await getDocs(query(collection(db, 'projects'), orderBy('updatedAt', 'desc'), limit(100)));
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        ...(data as ProjectRecord),
        id: d.id,
        createdAt: toIsoString(data.createdAt),
        updatedAt: toIsoString(data.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'projects');
  }
}

export async function fetchAllBuildsAdmin(): Promise<BuildJobRecord[]> {
  try {
    const snap = await getDocs(query(collection(db, 'builds'), orderBy('createdAt', 'desc'), limit(100)));
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        ...(data as BuildJobRecord),
        id: d.id,
        startedAt: data.startedAt ? toIsoString(data.startedAt) : undefined,
        completedAt: data.completedAt ? toIsoString(data.completedAt) : undefined,
        createdAt: toIsoString(data.createdAt),
        updatedAt: toIsoString(data.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'builds');
  }
}

export async function fetchAllSubscriptionsAdmin(): Promise<UserSubscriptionRecord[]> {
  try {
    const snap = await getDocs(query(collection(db, 'subscriptions'), limit(100)));
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        ...(data as UserSubscriptionRecord),
        updatedAt: toIsoString(data.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'subscriptions');
  }
}

export async function fetchAllCreditsAdmin(): Promise<BuildCreditBalance[]> {
  try {
    const snap = await getDocs(query(collection(db, 'buildCredits'), limit(100)));
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        ...(data as BuildCreditBalance),
        updatedAt: toIsoString(data.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'buildCredits');
  }
}

export async function fetchAllPaymentsAdmin(): Promise<PaymentRecord[]> {
  try {
    const snap = await getDocs(query(collection(db, 'payments'), orderBy('createdAt', 'desc'), limit(100)));
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        ...(data as PaymentRecord),
        id: d.id,
        createdAt: toIsoString(data.createdAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'payments');
  }
}

export async function fetchAllTicketsAdmin(): Promise<SupportTicketRecord[]> {
  try {
    const snap = await getDocs(query(collection(db, 'supportTickets'), orderBy('createdAt', 'desc'), limit(100)));
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        ...(data as SupportTicketRecord),
        id: d.id,
        createdAt: toIsoString(data.createdAt),
        updatedAt: toIsoString(data.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'supportTickets');
  }
}

export async function fetchAuditLogsAdmin(): Promise<AuditLogRecord[]> {
  try {
    const snap = await getDocs(query(collection(db, 'auditLogs'), orderBy('createdAt', 'desc'), limit(100)));
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        ...(data as AuditLogRecord),
        id: d.id,
        createdAt: toIsoString(data.createdAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'auditLogs');
  }
}

export async function fetchAdminSettings(): Promise<AdminSettingsRecord> {
  const defaultSettings: AdminSettingsRecord = {
    id: 'global',
    androidEnabled: true,
    iosEnabled: true,
    windowsEnabled: true,
    maintenanceMode: false,
    paystackConfigured: false,
    defaultWorkerRegion: 'europe-west2',
    updatedAt: new Date().toISOString(),
  };
  try {
    const snap = await getDoc(doc(db, 'adminSettings', 'global'));
    if (!snap.exists()) return defaultSettings;
    const d = snap.data();
    return {
      ...(d as AdminSettingsRecord),
      id: snap.id,
      updatedAt: toIsoString(d.updatedAt),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, 'adminSettings/global');
  }
}

export async function saveAdminSettings(settings: AdminSettingsRecord): Promise<void> {
  try {
    await setDoc(doc(db, 'adminSettings', 'global'), {
      ...settings,
      id: 'global',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'adminSettings/global');
  }
}

export async function updateUserStatusAdmin(uid: string, status: 'active' | 'suspended'): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', uid), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function updateUserSubscriptionAdmin(
  userId: string,
  planId: PlanId,
  status: 'active' | 'past_due' | 'cancelled'
): Promise<void> {
  try {
    await setDoc(doc(db, 'subscriptions', userId), {
      userId,
      planId,
      status,
      billingProvider: 'admin_grant',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `subscriptions/${userId}`);
  }
}

export async function updateUserCreditsAdmin(
  userId: string,
  credits: Pick<BuildCreditBalance, 'monthlyAndroidRemaining' | 'monthlyAndroidLimit' | 'iosCredits' | 'windowsCredits'>
): Promise<void> {
  try {
    await setDoc(doc(db, 'buildCredits', userId), {
      userId,
      monthlyAndroidRemaining: credits.monthlyAndroidRemaining,
      monthlyAndroidLimit: credits.monthlyAndroidLimit,
      iosCredits: credits.iosCredits,
      windowsCredits: credits.windowsCredits,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `buildCredits/${userId}`);
  }
}

export async function updateSupportTicketAdmin(
  ticketId: string,
  status: 'open' | 'in_progress' | 'resolved',
  adminResponse: string
): Promise<void> {
  try {
    await updateDoc(doc(db, 'supportTickets', ticketId), {
      status,
      adminResponse,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `supportTickets/${ticketId}`);
  }
}
