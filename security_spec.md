# Security Specification (AI Math Video Studio)

## 1. Data Invariants
1. Every document in `users/{userId}` can only be read or modified by the authenticated verified user matching `userId`, or an administrator. Self-assigned `role: 'admin'` on creation is strictly forbidden.
2. Every document in `characters/{characterId}` and `projects/{projectId}` must belong to an authenticated, email-verified user (`ownerId == request.auth.uid`), and `ownerId` and `createdAt` are immutable after creation.
3. All document IDs (`userId`, `characterId`, `projectId`) must match `^[a-zA-Z0-9_-]+$` and be at most 128 characters.
4. `list` queries on `characters` and `projects` enforce `resource.data.ownerId == request.auth.uid` directly in security rules (no client-delegated security).
5. All `createdAt` and `updatedAt` timestamps must equal `request.time`.
6. Bounded lists (`scenes.size() <= 12`) and strict string length caps prevent oversized document abuse.

## 2. The "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. Unauthenticated read or write to `/projects/proj_1`.
2. Authenticated user with `email_verified: false` creating `/projects/proj_1`.
3. User A creating `/users/userA` with `role: "admin"` (privilege escalation).
4. User A updating `/users/userA` with `role: "admin"` (role tampering).
5. User A reading `/users/userB` (PII cross-tenant read).
6. User A creating `/projects/proj_1` with `ownerId: "userB"` (identity spoofing).
7. User A updating `/projects/proj_1` to reassign `ownerId: "userB"` (ownership hijack).
8. User A creating `/projects/proj_1` with an extra shadow field `isVerified: true` (shadow field injection).
9. User A creating `/projects/bad$id` with invalid characters in document ID (path poisoning).
10. User A updating `/projects/proj_1` with `createdAt` modified or `updatedAt` forged in the past.
11. User A listing `/projects` without scoping to `ownerId == request.auth.uid`.
12. User A creating `/projects/proj_1` with `scenes` array exceeding 12 items or `title` exceeding 200 characters.
