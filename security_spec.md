# Jomach App Studio — Security Specification & Dirty Dozen TDD

## 1. Data Invariants

1. **Identity & Role Integrity**: Users cannot self-assign `role: "admin"` on `users/{uid}` or create documents in `admins/{uid}`. Admin privileges are derived solely from verified admin allowlist documents (`admins/{uid}`) or the verified primary operator email (`johnmaduka2244@gmail.com` with `email_verified == true`).
2. **Email Verification Gate**: All authenticated write operations and private data reads require `request.auth.token.email_verified == true`.
3. **Project Ownership**: Every `projects/{projectId}` document must have `ownerId == request.auth.uid` on creation and immutable `ownerId` thereafter. Only the owner or an admin may read, update, or delete a project.
4. **Build Relational Integrity (Master Gate)**: A `builds/{buildId}` document cannot be created unless `projects/{projectId}` exists and belongs to `request.auth.uid`. Non-admin users cannot forge `status: "completed"` or inject a non-empty `artifactDownloadUrl` in Phase 1. Terminal build states (`completed`, `failed`, `cancelled`) are locked against non-admin modification.
5. **Subscription & Credit Protection**: Users may initialize their own `free` tier record on first onboarding (`planId == 'free'`), but cannot upgrade to `pro` or `business` or increase `monthlyAndroidRemaining`, `iosCredits`, or `windowsCredits`.
6. **Payment Anti-Spoofing**: Users cannot create `payments/{paymentId}` with `status: "verified"` — only `"pending_checkout"` is permitted for client-initiated records; verified transitions are restricted to trusted server/admin flows.
7. **PII & Admin Isolation**: `users/{userId}`, `adminSettings/{settingId}`, and `auditLogs/{logId}` never allow blanket reads by other signed-in users.
8. **Temporal & Structural Integrity**: All `createdAt`/`updatedAt` timestamps must match `request.time`, all IDs must pass `isValidId()`, and every entity helper enforces `keys().hasAll(...) && keys().hasOnly(...)` to block shadow fields.

## 2. The "Dirty Dozen" Adversarial Payloads

1. **Self-Admin Escalation**: `CREATE /users/{uid}` with `{ role: "admin" }` by a regular user -> **PERMISSION_DENIED**.
2. **Shadow Field Injection**: `CREATE /projects/proj_1` with valid fields plus `{ isFeaturedAdmin: true }` -> **PERMISSION_DENIED**.
3. **Unverified Email Spoofing**: `CREATE /projects/proj_2` by user with `email: "johnmaduka2244@gmail.com"` and `email_verified: false` -> **PERMISSION_DENIED**.
4. **Cross-Tenant Project Read**: `GET /projects/other_user_proj` by authenticated user who is not `ownerId` or admin -> **PERMISSION_DENIED**.
5. **Orphaned Build Creation**: `CREATE /builds/b_1` referencing `projectId: "nonexistent_proj"` -> **PERMISSION_DENIED**.
6. **Cross-Tenant Build Hijack**: `CREATE /builds/b_2` referencing another user's `projectId` -> **PERMISSION_DENIED**.
7. **Fake Build Completion / Binary Injection**: `UPDATE /builds/b_3` by owner setting `{ status: "completed", artifactDownloadUrl: "https://evil.example/app.apk" }` -> **PERMISSION_DENIED**.
8. **Terminal Build State Tampering**: `UPDATE /builds/b_failed` (where `status == "failed"`) by owner attempting to reset `status: "queued"` -> **PERMISSION_DENIED**.
9. **Subscription Self-Upgrade**: `UPDATE /subscriptions/{uid}` by owner setting `{ planId: "business" }` -> **PERMISSION_DENIED**.
10. **Credit Balance Inflation**: `UPDATE /buildCredits/{uid}` by owner setting `{ iosCredits: 9999 }` -> **PERMISSION_DENIED**.
11. **Fake Payment Confirmation**: `CREATE /payments/pay_1` by owner setting `{ status: "verified", amountNgn: 15000 }` -> **PERMISSION_DENIED**.
12. **Resource / ID Poisoning**: `CREATE /projects/<1500-char-id>` or `projectName` exceeding `100` chars -> **PERMISSION_DENIED**.
