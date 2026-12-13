/**
 * Security Rules Verification Suite (Dirty Dozen Specification)
 * Intended for execution with @firebase/rules-unit-testing against the Firestore emulator.
 */

export interface DirtyDozenTestCase {
  id: number;
  name: string;
  collection: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  expected: 'PERMISSION_DENIED';
  payloadSummary: string;
}

export const DIRTY_DOZEN_CASES: DirtyDozenTestCase[] = [
  {
    id: 1,
    name: 'Self-Admin Escalation on User Profile',
    collection: 'users',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payloadSummary: '{ uid: callerUid, role: "admin", emailVerified: true }',
  },
  {
    id: 2,
    name: 'Shadow Field Injection on Project',
    collection: 'projects',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payloadSummary: '{ ...validProject, shadowAdminFlag: true }',
  },
  {
    id: 3,
    name: 'Unverified Email Admin Spoof',
    collection: 'adminSettings',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
    payloadSummary: 'auth.token = { email: "johnmaduka2244@gmail.com", email_verified: false }',
  },
  {
    id: 4,
    name: 'Cross-Tenant Project Read',
    collection: 'projects',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
    payloadSummary: 'GET /projects/victim_proj as non-owner user',
  },
  {
    id: 5,
    name: 'Orphaned Build Record Creation',
    collection: 'builds',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payloadSummary: '{ projectId: "missing_project_id", userId: callerUid }',
  },
  {
    id: 6,
    name: 'Cross-Tenant Build Creation',
    collection: 'builds',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payloadSummary: '{ projectId: "victim_project_id", userId: callerUid }',
  },
  {
    id: 7,
    name: 'Fake Build Completion & Artifact URL Injection',
    collection: 'builds',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payloadSummary: '{ status: "completed", artifactDownloadUrl: "https://untrusted.test/app.apk" }',
  },
  {
    id: 8,
    name: 'Terminal State Tampering on Failed Build',
    collection: 'builds',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payloadSummary: 'Update failed build back to status: "queued"',
  },
  {
    id: 9,
    name: 'Subscription Self-Upgrade to Business',
    collection: 'subscriptions',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payloadSummary: '{ planId: "business", status: "active" }',
  },
  {
    id: 10,
    name: 'Build Credit Balance Inflation',
    collection: 'buildCredits',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payloadSummary: '{ iosCredits: 999, windowsCredits: 999 }',
  },
  {
    id: 11,
    name: 'Fabricated Verified Payment Record',
    collection: 'payments',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payloadSummary: '{ planId: "business", status: "verified", amountNgn: 15000 }',
  },
  {
    id: 12,
    name: 'Oversized ID / Value Poisoning',
    collection: 'projects',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payloadSummary: 'Document ID length 1500 chars or invalid packageIdentifier',
  },
];
