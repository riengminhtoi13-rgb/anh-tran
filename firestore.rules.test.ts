/**
 * Verification specification for Firestore Security Rules (AI Math Video Studio).
 * Validates the 12 adversarial "Dirty Dozen" cases against firestore.rules.
 */

export interface RuleTestCase {
  id: string;
  description: string;
  collection: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  auth: { uid: string; email_verified: boolean; email?: string } | null;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED' | 'ALLOWED';
}

export const dirtyDozenCases: RuleTestCase[] = [
  {
    id: 'DD-01',
    description: 'Unauthenticated read on projects',
    collection: 'projects/proj_1',
    operation: 'get',
    auth: null,
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-02',
    description: 'Unverified email creating project',
    collection: 'projects/proj_1',
    operation: 'create',
    auth: { uid: 'user_a', email_verified: false },
    payload: { id: 'proj_1', ownerId: 'user_a', title: 'Test' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-03',
    description: 'Self-assigning admin role on user registration',
    collection: 'users/user_a',
    operation: 'create',
    auth: { uid: 'user_a', email_verified: true, email: 'a@example.com' },
    payload: { uid: 'user_a', displayName: 'A', email: 'a@example.com', role: 'admin' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-04',
    description: 'Escalating role to admin on user update',
    collection: 'users/user_a',
    operation: 'update',
    auth: { uid: 'user_a', email_verified: true, email: 'a@example.com' },
    payload: { role: 'admin' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-05',
    description: 'Cross-user PII read on users collection',
    collection: 'users/user_b',
    operation: 'get',
    auth: { uid: 'user_a', email_verified: true, email: 'a@example.com' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-06',
    description: 'Identity spoofing ownerId on project create',
    collection: 'projects/proj_1',
    operation: 'create',
    auth: { uid: 'user_a', email_verified: true },
    payload: { id: 'proj_1', ownerId: 'user_b', title: 'Spoofed' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-07',
    description: 'Ownership hijack on project update',
    collection: 'projects/proj_1',
    operation: 'update',
    auth: { uid: 'user_a', email_verified: true },
    payload: { ownerId: 'user_b' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-08',
    description: 'Shadow field injection on project create',
    collection: 'projects/proj_1',
    operation: 'create',
    auth: { uid: 'user_a', email_verified: true },
    payload: { id: 'proj_1', ownerId: 'user_a', isVerified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-09',
    description: 'Path variable poisoning with invalid characters',
    collection: 'projects/bad$id',
    operation: 'create',
    auth: { uid: 'user_a', email_verified: true },
    payload: { id: 'bad$id', ownerId: 'user_a' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-10',
    description: 'Forged timestamp bypassing request.time',
    collection: 'projects/proj_1',
    operation: 'create',
    auth: { uid: 'user_a', email_verified: true },
    payload: { id: 'proj_1', ownerId: 'user_a', createdAt: '2020-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-11',
    description: 'Unscoped list query across all users',
    collection: 'projects',
    operation: 'list',
    auth: { uid: 'user_a', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-12',
    description: 'Oversized title or scenes array > 12',
    collection: 'projects/proj_1',
    operation: 'create',
    auth: { uid: 'user_a', email_verified: true },
    payload: { id: 'proj_1', ownerId: 'user_a', title: 'x'.repeat(250), scenes: new Array(13).fill({}) },
    expected: 'PERMISSION_DENIED',
  },
];
