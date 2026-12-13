import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import { auth, googleProvider, isFirebaseConfigured } from '../lib/firebase';
import {
  ensureUserAccountRecords,
  fetchSubscriptionPlans,
  fetchUserBuilds,
  fetchUserNotifications,
  fetchUserProjects,
  fetchUserTickets,
} from '../lib/firestoreService';
import { INITIAL_CONFIGURABLE_PLANS } from '../lib/plans';
import type {
  BuildCreditBalance,
  BuildJobRecord,
  NotificationRecord,
  ProjectRecord,
  SubscriptionPlan,
  SupportTicketRecord,
  UserProfileRecord,
  UserSubscriptionRecord,
} from '../types/saas';

interface AuthContextValue {
  authReady: boolean;
  firebaseUser: User | null;
  profile: UserProfileRecord | null;
  subscription: UserSubscriptionRecord | null;
  credits: BuildCreditBalance | null;
  isAdmin: boolean;
  plans: SubscriptionPlan[];
  projects: ProjectRecord[];
  builds: BuildJobRecord[];
  notifications: NotificationRecord[];
  tickets: SupportTicketRecord[];
  loadingWorkspace: boolean;
  workspaceError: string | null;
  refreshWorkspace: () => Promise<void>;
  refreshPlans: () => Promise<void>;
  signInWithGoogle: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  registerWithEmail: (name: string, email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  resendVerificationEmail: () => Promise<void>;
  refreshEmailVerification: () => Promise<boolean>;
  requestPasswordReset: (email: string) => Promise<void>;
  getIdToken: () => Promise<string | null>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfileRecord | null>(null);
  const [subscription, setSubscription] = useState<UserSubscriptionRecord | null>(null);
  const [credits, setCredits] = useState<BuildCreditBalance | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [plans, setPlans] = useState<SubscriptionPlan[]>(INITIAL_CONFIGURABLE_PLANS);
  const [projects, setProjects] = useState<ProjectRecord[]>([]);
  const [builds, setBuilds] = useState<BuildJobRecord[]>([]);
  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);
  const [tickets, setTickets] = useState<SupportTicketRecord[]>([]);
  const [loadingWorkspace, setLoadingWorkspace] = useState(false);
  const [workspaceError, setWorkspaceError] = useState<string | null>(null);

  const refreshPlans = useCallback(async () => {
    const loadedPlans = await fetchSubscriptionPlans();
    setPlans(loadedPlans);
  }, []);

  const loadWorkspaceForUser = useCallback(async (user: User) => {
    if (!user.emailVerified) {
      setProfile(null);
      setSubscription(null);
      setCredits(null);
      setIsAdmin(false);
      setProjects([]);
      setBuilds([]);
      setNotifications([]);
      setTickets([]);
      return;
    }

    setLoadingWorkspace(true);
    setWorkspaceError(null);
    try {
      const account = await ensureUserAccountRecords({
        uid: user.uid,
        email: user.email || '',
        displayName: user.displayName || user.email?.split('@')[0] || 'User',
        emailVerified: user.emailVerified,
      });
      setProfile(account.profile);
      setSubscription(account.subscription);
      setCredits(account.credits);
      setIsAdmin(account.isAdminUser);

      const [userProjects, userBuilds, userNotifications, userTickets, loadedPlans] =
        await Promise.all([
          fetchUserProjects(user.uid),
          fetchUserBuilds(user.uid),
          fetchUserNotifications(user.uid),
          fetchUserTickets(user.uid),
          fetchSubscriptionPlans(),
        ]);

      setProjects(userProjects);
      setBuilds(userBuilds);
      setNotifications(userNotifications);
      setTickets(userTickets);
      setPlans(loadedPlans);
    } catch (err) {
      setWorkspaceError(
        err instanceof Error ? err.message : 'Unable to synchronize workspace records.'
      );
    } finally {
      setLoadingWorkspace(false);
    }
  }, []);

  useEffect(() => {
    refreshPlans();
    if (!isFirebaseConfigured || !auth) {
      setAuthReady(true);
      return;
    }

    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
      if (user) {
        await loadWorkspaceForUser(user);
      } else {
        setProfile(null);
        setSubscription(null);
        setCredits(null);
        setIsAdmin(false);
        setProjects([]);
        setBuilds([]);
        setNotifications([]);
        setTickets([]);
      }
    });

    return unsubscribe;
  }, [loadWorkspaceForUser, refreshPlans]);

  const refreshWorkspace = useCallback(async () => {
    if (firebaseUser) {
      await loadWorkspaceForUser(firebaseUser);
    }
  }, [firebaseUser, loadWorkspaceForUser]);

  const signInWithGoogle = useCallback(async () => {
    if (!isFirebaseConfigured) {
      throw new Error('Firebase is not configured.');
    }
    await signInWithPopup(auth, googleProvider);
  }, []);

  const signInWithEmail = useCallback(async (email: string, password: string) => {
    if (!isFirebaseConfigured) {
      throw new Error('Firebase is not configured.');
    }
    await signInWithEmailAndPassword(auth, email.trim(), password);
  }, []);

  const registerWithEmail = useCallback(async (name: string, email: string, password: string) => {
    if (!isFirebaseConfigured) {
      throw new Error('Firebase is not configured.');
    }
    const credential = await createUserWithEmailAndPassword(auth, email.trim(), password);
    if (name.trim()) {
      await updateProfile(credential.user, { displayName: name.trim() });
    }
    await sendEmailVerification(credential.user);
  }, []);

  const logout = useCallback(async () => {
    if (!isFirebaseConfigured) return;
    await signOut(auth);
  }, []);

  const resendVerificationEmail = useCallback(async () => {
    if (!auth.currentUser) throw new Error('No signed-in user.');
    await sendEmailVerification(auth.currentUser);
  }, []);

  const refreshEmailVerification = useCallback(async () => {
    if (!auth.currentUser) return false;
    await auth.currentUser.reload();
    const updatedUser = auth.currentUser;
    setFirebaseUser(updatedUser);
    if (updatedUser.emailVerified) {
      await loadWorkspaceForUser(updatedUser);
      return true;
    }
    return false;
  }, [loadWorkspaceForUser]);

  const requestPasswordReset = useCallback(async (email: string) => {
    if (!isFirebaseConfigured) {
      throw new Error('Firebase is not configured.');
    }
    await sendPasswordResetEmail(auth, email.trim());
  }, []);

  const getIdToken = useCallback(async () => {
    if (!auth.currentUser) return null;
    return auth.currentUser.getIdToken();
  }, []);

  return (
    <AuthContext.Provider
      value={{
        authReady,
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
        refreshPlans,
        signInWithGoogle,
        signInWithEmail,
        registerWithEmail,
        logout,
        resendVerificationEmail,
        refreshEmailVerification,
        requestPasswordReset,
        getIdToken,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
