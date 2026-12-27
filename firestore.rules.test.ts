/**
 * Payload-First Security TDD Spec for ChiaNhanh Firestore Rules.
 * Verifies the "Dirty Dozen" adversarial payloads and expected PERMISSION_DENIED outcomes.
 */

export interface AdversarialTestCase {
  id: number;
  name: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  actor: {
    uid: string;
    emailVerified: boolean;
    roleInGroup?: 'owner' | 'editor' | 'tracker' | 'viewer' | 'none';
  };
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
  blockingRule: string;
}

export const dirtyDozenSecurityCases: AdversarialTestCase[] = [
  {
    id: 1,
    name: 'Identity Spoofing on Group Create',
    operation: 'create',
    path: '/groups/group_spoof_01',
    actor: { uid: 'attacker_uid', emailVerified: true, roleInGroup: 'none' },
    payload: { ownerId: 'victim_uid', name: 'Trip Đà Lạt', currency: 'VND', totalExpense: 0, memberCount: 1 },
    expected: 'PERMISSION_DENIED',
    blockingRule: 'incoming().ownerId == request.auth.uid',
  },
  {
    id: 2,
    name: 'Self-Privilege Escalation via View Share Link',
    operation: 'create',
    path: '/groups/group_01/members/attacker_uid',
    actor: { uid: 'attacker_uid', emailVerified: true, roleInGroup: 'none' },
    payload: {
      groupId: 'group_01',
      linkedUid: 'attacker_uid',
      role: 'editor',
      joinToken: 'view_only_token_123456',
      permissions: { canEditExpense: true },
    },
    expected: 'PERMISSION_DENIED',
    blockingRule: 'isValidShareLinkJoin() -> matchesAccessModePermissions()',
  },
  {
    id: 3,
    name: 'Shadow Field Injection on Expense Create',
    operation: 'create',
    path: '/groups/group_01/expenses/exp_shadow',
    actor: { uid: 'owner_uid', emailVerified: true, roleInGroup: 'owner' },
    payload: { title: 'Lẩu nướng', amount: 500000, isAdminApproved: true },
    expected: 'PERMISSION_DENIED',
    blockingRule: 'isValidExpense() -> data.keys().hasOnly([...])',
  },
  {
    id: 4,
    name: 'Unverified Email Bypass',
    operation: 'create',
    path: '/groups/group_01/expenses/exp_unverified',
    actor: { uid: 'owner_uid', emailVerified: false, roleInGroup: 'owner' },
    payload: { title: 'Cà phê', amount: 120000 },
    expected: 'PERMISSION_DENIED',
    blockingRule: 'isVerified() -> request.auth.token.email_verified == true',
  },
  {
    id: 5,
    name: 'PII Snooping on User Profile',
    operation: 'get',
    path: '/users/victim_uid',
    actor: { uid: 'attacker_uid', emailVerified: true },
    expected: 'PERMISSION_DENIED',
    blockingRule: 'isOwner(userId) -> request.auth.uid == userId',
  },
  {
    id: 6,
    name: 'Blanket Collection Scraping on Groups and ShareLinks',
    operation: 'list',
    path: '/groups',
    actor: { uid: 'attacker_uid', emailVerified: true },
    expected: 'PERMISSION_DENIED',
    blockingRule: 'allow list: if isVerified() && resource.data.ownerId == request.auth.uid',
  },
  {
    id: 7,
    name: 'Unauthorized Expense Edit by Viewer',
    operation: 'update',
    path: '/groups/group_01/expenses/exp_01',
    actor: { uid: 'viewer_uid', emailVerified: true, roleInGroup: 'viewer' },
    payload: { amount: 1000, editCount: 1 },
    expected: 'PERMISSION_DENIED',
    blockingRule: 'hasGroupPerm(groupId, "canEditExpense")',
  },
  {
    id: 8,
    name: 'Audit Trail Tampering on Activities',
    operation: 'delete',
    path: '/groups/group_01/activities/act_01',
    actor: { uid: 'owner_uid', emailVerified: true, roleInGroup: 'owner' },
    expected: 'PERMISSION_DENIED',
    blockingRule: 'allow update: if false; allow delete: if false;',
  },
  {
    id: 9,
    name: 'Resource Poisoning via Oversized / Malformed Path ID',
    operation: 'create',
    path: '/groups/group_01/expenses/invalid$id!with*bad#chars',
    actor: { uid: 'owner_uid', emailVerified: true, roleInGroup: 'owner' },
    expected: 'PERMISSION_DENIED',
    blockingRule: 'isValidId(expenseId)',
  },
  {
    id: 10,
    name: 'Client Timestamp Forgery',
    operation: 'create',
    path: '/groups/group_01/expenses/exp_backdated',
    actor: { uid: 'owner_uid', emailVerified: true, roleInGroup: 'owner' },
    payload: { createdAt: '2020-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
    blockingRule: 'incoming().createdAt == request.time',
  },
  {
    id: 11,
    name: 'Value Poisoning on Expense Update (Negative Amount)',
    operation: 'update',
    path: '/groups/group_01/expenses/exp_01',
    actor: { uid: 'owner_uid', emailVerified: true, roleInGroup: 'owner' },
    payload: { amount: -999999, editCount: 1 },
    expected: 'PERMISSION_DENIED',
    blockingRule: 'isValidExpense() -> data.amount > 0',
  },
  {
    id: 12,
    name: 'Owner Removal / Demotion by Member Manager',
    operation: 'delete',
    path: '/groups/group_01/members/owner_uid',
    actor: { uid: 'manager_uid', emailVerified: true, roleInGroup: 'editor' },
    expected: 'PERMISSION_DENIED',
    blockingRule: 'existing().role != "owner"',
  },
];
