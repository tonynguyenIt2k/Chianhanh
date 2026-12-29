import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, isTransientNetworkError, OperationType } from './firebase';
import { formatVND, getEffectiveSplitsForExpense } from './splitting';
import {
  EXPENSE_CATEGORY_LABELS,
  GROUP_CATEGORY_LABELS,
  PERMISSION_DESCRIPTIONS,
  ROLE_LABELS,
  SCHEMA_LIMITS,
  SHARE_MODE_LABELS,
  getDebtPaidAmount,
  getDebtRemainingAmount,
  getPermissionsForRole,
  roleFromShareMode,
  sanitizeStr,
  type ActivityAction,
  type ActivityChange,
  type DebtPayment,
  type DebtRecord,
  type Expense,
  type ExpenseCategory,
  type ExpenseSplit,
  type Group,
  type GroupCategory,
  type GroupFundEntry,
  type GroupFundEntryType,
  type GroupMember,
  type MemberPermissions,
  type MemberRole,
  type PendingChangePayload,
  type PendingChangeType,
  type PendingDeletePayload,
  type PendingExpensePayload,
  type PendingGroupChange,
  type PendingSettlementPayload,
  type RecurringCadence,
  type RecurringExpense,
  type Settlement,
  type SettlementMethod,
  type ShareAccessMode,
  type ShareLink,
  type SplitType,
  type UserProfile,
} from '../types/models';

export interface ActorInfo {
  uid: string;
  name: string;
}

export function generateSafeId(prefix: string, length = 14): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  let out = `${prefix}_`;
  for (let i = 0; i < length; i++) {
    out += chars[bytes[i] % chars.length];
  }
  return out;
}

function buildActivityPayload(params: {
  groupId: string;
  action: ActivityAction;
  actor: ActorInfo;
  targetId?: string;
  targetLabel?: string;
  summary: string;
  changes?: ActivityChange[];
}) {
  const cleanChanges = (params.changes || []).slice(0, SCHEMA_LIMITS.MAX_CHANGES).map((c) => ({
    field: sanitizeStr(c.field, 60),
    before: sanitizeStr(c.before, 160),
    after: sanitizeStr(c.after, 160),
  }));

  return {
    groupId: params.groupId,
    action: params.action,
    actorUid: params.actor.uid,
    actorName: sanitizeStr(params.actor.name || '', SCHEMA_LIMITS.MEMBER_NAME_MAX) || 'Thành viên',
    targetId: sanitizeStr(params.targetId || '', SCHEMA_LIMITS.MAX_ID_LEN),
    targetLabel: sanitizeStr(params.targetLabel || '', SCHEMA_LIMITS.ACTIVITY_LABEL_MAX),
    summary: sanitizeStr(params.summary, SCHEMA_LIMITS.ACTIVITY_SUMMARY_MAX),
    changes: cleanChanges,
    createdAt: serverTimestamp(),
  };
}

// =========================================================================
// User Profile
// =========================================================================

export async function ensureUserProfile(user: User): Promise<UserProfile> {
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      return snap.data() as UserProfile;
    }
    const payload = {
      uid: user.uid,
      displayName: sanitizeStr(user.displayName || user.email?.split('@')[0] || 'Người dùng', SCHEMA_LIMITS.MEMBER_NAME_MAX),
      email: sanitizeStr(user.email || 'user@example.com', 160),
      bankCode: '',
      bankAccount: '',
      bankAccountName: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(ref, payload);
    return {
      uid: payload.uid,
      displayName: payload.displayName,
      email: payload.email,
      bankCode: '',
      bankAccount: '',
      bankAccountName: '',
    };
  } catch (error) {
    if (isTransientNetworkError(error)) {
      return {
        uid: user.uid,
        displayName: sanitizeStr(
          user.displayName || user.email?.split('@')[0] || 'Người dùng',
          SCHEMA_LIMITS.MEMBER_NAME_MAX
        ),
        email: sanitizeStr(user.email || 'user@example.com', 160),
        bankCode: '',
        bankAccount: '',
        bankAccountName: '',
      };
    }
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateUserProfileBank(
  uid: string,
  updates: {
    displayName: string;
    bankCode: string;
    bankAccount: string;
    bankAccountName: string;
  }
): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      displayName: sanitizeStr(updates.displayName || 'Người dùng', SCHEMA_LIMITS.MEMBER_NAME_MAX),
      bankCode: sanitizeStr(updates.bankCode, SCHEMA_LIMITS.BANK_CODE_MAX),
      bankAccount: sanitizeStr(updates.bankAccount, SCHEMA_LIMITS.BANK_ACCOUNT_MAX),
      bankAccountName: sanitizeStr(updates.bankAccountName, SCHEMA_LIMITS.BANK_ACCOUNT_NAME_MAX),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// =========================================================================
// Groups
// =========================================================================

export async function createGroup(params: {
  name: string;
  description: string;
  category: GroupCategory;
  initialGuestNames: string[];
  user: User;
  profile: UserProfile | null;
}): Promise<string> {
  const groupId = generateSafeId('grp', 14);
  const ownerName = sanitizeStr(
    params.profile?.displayName || params.user.displayName || 'Người tạo',
    SCHEMA_LIMITS.MEMBER_NAME_MAX
  );
  const cleanName = sanitizeStr(params.name, SCHEMA_LIMITS.GROUP_NAME_MAX);
  const cleanDesc = sanitizeStr(params.description, SCHEMA_LIMITS.GROUP_DESC_MAX);

  const batch = writeBatch(db);
  const groupRef = doc(db, 'groups', groupId);
  const ownerMemberRef = doc(db, 'groups', groupId, 'members', params.user.uid);
  const membershipRef = doc(db, 'users', params.user.uid, 'memberships', groupId);
  const actRef = doc(db, 'groups', groupId, 'activities', generateSafeId('act', 14));

  batch.set(groupRef, {
    name: cleanName,
    description: cleanDesc,
    category: params.category,
    currency: 'VND',
    ownerId: params.user.uid,
    ownerName,
    totalExpense: 0,
    memberCount: 1,
    guestViewEnabled: false,
    guestTrackEnabled: false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(ownerMemberRef, {
    groupId,
    name: ownerName,
    linkedUid: params.user.uid,
    role: 'owner',
    permissions: getPermissionsForRole('owner'),
    bankCode: sanitizeStr(params.profile?.bankCode || '', SCHEMA_LIMITS.BANK_CODE_MAX),
    bankAccount: sanitizeStr(params.profile?.bankAccount || '', SCHEMA_LIMITS.BANK_ACCOUNT_MAX),
    bankAccountName: sanitizeStr(params.profile?.bankAccountName || '', SCHEMA_LIMITS.BANK_ACCOUNT_NAME_MAX),
    joinToken: '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(membershipRef, {
    groupId,
    groupName: cleanName,
    category: params.category,
    role: 'owner',
    joinedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(
    actRef,
    buildActivityPayload({
      groupId,
      action: 'group_created',
      actor: { uid: params.user.uid, name: ownerName },
      targetId: groupId,
      targetLabel: cleanName,
      summary: `${ownerName} đã tạo nhóm "${cleanName}" (${GROUP_CATEGORY_LABELS[params.category]})`,
    })
  );

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `groups/${groupId}`);
  }

  // Add initial guest participants in a second batch now that owner membership exists
  const validGuests = params.initialGuestNames
    .map((n) => sanitizeStr(n, SCHEMA_LIMITS.MEMBER_NAME_MAX))
    .filter((n) => n.length > 0)
    .slice(0, 20);

  if (validGuests.length > 0) {
    const guestBatch = writeBatch(db);
    for (const guestName of validGuests) {
      const guestId = generateSafeId('mem', 12);
      guestBatch.set(doc(db, 'groups', groupId, 'members', guestId), {
        groupId,
        name: guestName,
        linkedUid: '',
        role: 'viewer',
        permissions: getPermissionsForRole('viewer'),
        bankCode: '',
        bankAccount: '',
        bankAccountName: '',
        joinToken: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    guestBatch.update(groupRef, {
      memberCount: 1 + validGuests.length,
      updatedAt: serverTimestamp(),
    });
    guestBatch.set(
      doc(db, 'groups', groupId, 'activities', generateSafeId('act', 14)),
      buildActivityPayload({
        groupId,
        action: 'member_added',
        actor: { uid: params.user.uid, name: ownerName },
        targetId: groupId,
        targetLabel: validGuests.join(', '),
        summary: `${ownerName} đã thêm ${validGuests.length} thành viên: ${validGuests.join(', ')}`,
      })
    );
    try {
      await guestBatch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `groups/${groupId}/members`);
    }
  }

  return groupId;
}

export async function updateGroupDetails(
  group: Group,
  updates: { name: string; description: string; category: GroupCategory },
  actor: ActorInfo
): Promise<void> {
  const cleanName = sanitizeStr(updates.name, SCHEMA_LIMITS.GROUP_NAME_MAX);
  const cleanDesc = sanitizeStr(updates.description, SCHEMA_LIMITS.GROUP_DESC_MAX);
  const changes: ActivityChange[] = [];

  if (cleanName !== group.name) {
    changes.push({ field: 'Tên nhóm', before: group.name, after: cleanName });
  }
  if (cleanDesc !== group.description) {
    changes.push({
      field: 'Mô tả',
      before: group.description || '(Trống)',
      after: cleanDesc || '(Trống)',
    });
  }
  if (updates.category !== group.category) {
    changes.push({
      field: 'Phân loại',
      before: GROUP_CATEGORY_LABELS[group.category],
      after: GROUP_CATEGORY_LABELS[updates.category],
    });
  }
  if (changes.length === 0) return;

  const batch = writeBatch(db);
  batch.update(doc(db, 'groups', group.id), {
    name: cleanName,
    description: cleanDesc,
    category: updates.category,
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'users', actor.uid, 'memberships', group.id), {
    groupName: cleanName,
    category: updates.category,
    updatedAt: serverTimestamp(),
  });
  batch.set(
    doc(db, 'groups', group.id, 'activities', generateSafeId('act', 14)),
    buildActivityPayload({
      groupId: group.id,
      action: 'group_updated',
      actor,
      targetId: group.id,
      targetLabel: cleanName,
      summary: `${actor.name} đã cập nhật thông tin nhóm "${cleanName}"`,
      changes,
    })
  );

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `groups/${group.id}`);
  }
}

export async function updateGroupMetaQuick(
  groupId: string,
  previous: { name: string; category: GroupCategory },
  updates: { name: string; category: GroupCategory },
  actor: ActorInfo
): Promise<void> {
  const cleanName = sanitizeStr(updates.name, SCHEMA_LIMITS.GROUP_NAME_MAX);
  if (!cleanName) return;

  const changes: ActivityChange[] = [];
  if (cleanName !== previous.name) {
    changes.push({ field: 'Tên nhóm', before: previous.name, after: cleanName });
  }
  if (updates.category !== previous.category) {
    changes.push({
      field: 'Phân loại',
      before: GROUP_CATEGORY_LABELS[previous.category],
      after: GROUP_CATEGORY_LABELS[updates.category],
    });
  }
  if (changes.length === 0) return;

  const batch = writeBatch(db);
  batch.update(doc(db, 'groups', groupId), {
    name: cleanName,
    category: updates.category,
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'users', actor.uid, 'memberships', groupId), {
    groupName: cleanName,
    category: updates.category,
    updatedAt: serverTimestamp(),
  });
  batch.set(
    doc(db, 'groups', groupId, 'activities', generateSafeId('act', 14)),
    buildActivityPayload({
      groupId,
      action: 'group_updated',
      actor,
      targetId: groupId,
      targetLabel: cleanName,
      summary: `${actor.name} đã sửa thông tin nhóm "${cleanName}"`,
      changes,
    })
  );

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `groups/${groupId}`);
  }
}

export async function removeGroupFromMyList(uid: string, groupId: string, deleteGroupDoc: boolean): Promise<void> {
  try {
    await deleteDoc(doc(db, 'users', uid, 'memberships', groupId));
    if (deleteGroupDoc) {
      await deleteDoc(doc(db, 'groups', groupId));
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `groups/${groupId}`);
  }
}

// =========================================================================
// Members & Granular Permissions
// =========================================================================

export async function addGuestMember(
  groupId: string,
  currentMemberCount: number,
  memberInput: {
    name: string;
    role: Exclude<MemberRole, 'owner'>;
    permissions: MemberPermissions;
    bankCode: string;
    bankAccount: string;
    bankAccountName: string;
  },
  actor: ActorInfo
): Promise<string> {
  const memberId = generateSafeId('mem', 12);
  const cleanName = sanitizeStr(memberInput.name, SCHEMA_LIMITS.MEMBER_NAME_MAX);
  const batch = writeBatch(db);

  batch.set(doc(db, 'groups', groupId, 'members', memberId), {
    groupId,
    name: cleanName,
    linkedUid: '',
    role: memberInput.role,
    permissions: memberInput.permissions,
    bankCode: sanitizeStr(memberInput.bankCode, SCHEMA_LIMITS.BANK_CODE_MAX),
    bankAccount: sanitizeStr(memberInput.bankAccount, SCHEMA_LIMITS.BANK_ACCOUNT_MAX),
    bankAccountName: sanitizeStr(memberInput.bankAccountName, SCHEMA_LIMITS.BANK_ACCOUNT_NAME_MAX),
    joinToken: '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.update(doc(db, 'groups', groupId), {
    memberCount: Math.min(SCHEMA_LIMITS.MAX_MEMBERS, currentMemberCount + 1),
    updatedAt: serverTimestamp(),
  });

  batch.set(
    doc(db, 'groups', groupId, 'activities', generateSafeId('act', 14)),
    buildActivityPayload({
      groupId,
      action: 'member_added',
      actor,
      targetId: memberId,
      targetLabel: cleanName,
      summary: `${actor.name} đã thêm thành viên "${cleanName}" (${ROLE_LABELS[memberInput.role]})`,
    })
  );

  try {
    await batch.commit();
    return memberId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `groups/${groupId}/members/${memberId}`);
  }
}

export async function updateMemberPermissions(
  groupId: string,
  member: GroupMember,
  newRole: Exclude<MemberRole, 'owner'>,
  newPerms: MemberPermissions,
  actor: ActorInfo
): Promise<void> {
  const changes: ActivityChange[] = [];
  if (member.role !== newRole) {
    changes.push({
      field: 'Vai trò',
      before: ROLE_LABELS[member.role],
      after: ROLE_LABELS[newRole],
    });
  }
  for (const item of PERMISSION_DESCRIPTIONS) {
    if (member.permissions[item.key] !== newPerms[item.key]) {
      changes.push({
        field: item.label,
        before: member.permissions[item.key] ? 'Cho phép' : 'Tắt',
        after: newPerms[item.key] ? 'Cho phép' : 'Tắt',
      });
    }
  }
  if (changes.length === 0) return;

  const batch = writeBatch(db);
  batch.update(doc(db, 'groups', groupId, 'members', member.id), {
    role: newRole,
    permissions: newPerms,
    updatedAt: serverTimestamp(),
  });

  batch.set(
    doc(db, 'groups', groupId, 'activities', generateSafeId('act', 14)),
    buildActivityPayload({
      groupId,
      action: 'member_permissions_updated',
      actor,
      targetId: member.id,
      targetLabel: member.name,
      summary: `${actor.name} đã cập nhật phân quyền của ${member.name} (${ROLE_LABELS[newRole]})`,
      changes,
    })
  );

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `groups/${groupId}/members/${member.id}`);
  }
}

export async function updateMemberBankInfo(
  groupId: string,
  member: GroupMember,
  updates: {
    name: string;
    bankCode: string;
    bankAccount: string;
    bankAccountName: string;
  },
  actor: ActorInfo
): Promise<void> {
  const cleanName = sanitizeStr(updates.name || member.name, SCHEMA_LIMITS.MEMBER_NAME_MAX);
  const cleanCode = sanitizeStr(updates.bankCode, SCHEMA_LIMITS.BANK_CODE_MAX);
  const cleanAcc = sanitizeStr(updates.bankAccount, SCHEMA_LIMITS.BANK_ACCOUNT_MAX);
  const cleanAccName = sanitizeStr(updates.bankAccountName, SCHEMA_LIMITS.BANK_ACCOUNT_NAME_MAX);

  const changes: ActivityChange[] = [];
  if (cleanName !== member.name) {
    changes.push({ field: 'Tên hiển thị', before: member.name, after: cleanName });
  }
  if (cleanCode !== member.bankCode || cleanAcc !== member.bankAccount) {
    changes.push({
      field: 'Tài khoản nhận QR',
      before: member.bankCode ? `${member.bankCode} · ${member.bankAccount}` : '(Chưa cài)',
      after: cleanCode ? `${cleanCode} · ${cleanAcc}` : '(Đã xóa)',
    });
  }

  const batch = writeBatch(db);
  batch.update(doc(db, 'groups', groupId, 'members', member.id), {
    name: cleanName,
    bankCode: cleanCode,
    bankAccount: cleanAcc,
    bankAccountName: cleanAccName,
    updatedAt: serverTimestamp(),
  });

  batch.set(
    doc(db, 'groups', groupId, 'activities', generateSafeId('act', 14)),
    buildActivityPayload({
      groupId,
      action: 'member_bank_updated',
      actor,
      targetId: member.id,
      targetLabel: cleanName,
      summary: `${actor.name} đã cập nhật thông tin ngân hàng QR cho ${cleanName}`,
      changes,
    })
  );

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `groups/${groupId}/members/${member.id}`);
  }
}

export async function removeMember(
  groupId: string,
  member: GroupMember,
  currentMemberCount: number,
  actor: ActorInfo,
  options?: {
    remainingMembers?: GroupMember[];
    expenses?: Expense[];
    canEditExpenses?: boolean;
  }
): Promise<void> {
  const remainingMembers = (options?.remainingMembers || []).filter((m) => m.id !== member.id);
  const activeMemberIds = new Set(remainingMembers.map((m) => m.id));
  const affectedExpenses =
    options?.canEditExpenses && options?.expenses && activeMemberIds.size > 0
      ? options.expenses.filter((exp) => exp.splits.some((s) => s.memberId === member.id))
      : [];

  const batch = writeBatch(db);
  batch.delete(doc(db, 'groups', groupId, 'members', member.id));
  batch.update(doc(db, 'groups', groupId), {
    memberCount: Math.max(1, currentMemberCount - 1),
    updatedAt: serverTimestamp(),
  });

  const actorName = sanitizeStr(actor.name || '', SCHEMA_LIMITS.MEMBER_NAME_MAX) || 'Thành viên';
  let updatedExpenseCount = 0;

  for (const exp of affectedExpenses) {
    if (updatedExpenseCount >= 400) break;
    const nextSplits = getEffectiveSplitsForExpense(exp, activeMemberIds, remainingMembers);
    if (nextSplits.length === 0) continue;
    batch.update(doc(db, 'groups', groupId, 'expenses', exp.id), {
      splits: nextSplits,
      lastEditedByUid: actor.uid,
      lastEditedByName: actorName,
      editCount: (exp.editCount || 0) + 1,
      updatedAt: serverTimestamp(),
    });
    updatedExpenseCount += 1;
  }

  const summary =
    updatedExpenseCount > 0
      ? `${actor.name} đã xóa thành viên "${member.name}" và tự chia lại ${updatedExpenseCount} khoản chi cho các thành viên còn lại`
      : `${actor.name} đã xóa thành viên "${member.name}" khỏi nhóm`;

  batch.set(
    doc(db, 'groups', groupId, 'activities', generateSafeId('act', 14)),
    buildActivityPayload({
      groupId,
      action: 'member_removed',
      actor,
      targetId: member.id,
      targetLabel: member.name,
      summary,
    })
  );

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `groups/${groupId}/members/${member.id}`);
  }
}

// =========================================================================
// Expenses (with Edit Trail & Field-by-Field Diff)
// =========================================================================

export interface ExpenseInput {
  title: string;
  amount: number;
  category: ExpenseCategory;
  paidByMemberId: string;
  paidByName: string;
  splitType: SplitType;
  splits: ExpenseSplit[];
  note: string;
  expenseDate: string;
}

export async function addExpense(
  groupId: string,
  currentTotalExpense: number,
  input: ExpenseInput,
  actor: ActorInfo
): Promise<string> {
  const expenseId = generateSafeId('exp', 14);
  const cleanTitle = sanitizeStr(input.title, SCHEMA_LIMITS.EXPENSE_TITLE_MAX);
  const cleanNote = sanitizeStr(input.note, SCHEMA_LIMITS.EXPENSE_NOTE_MAX);
  const amount = Math.round(input.amount);

  const cleanSplits = input.splits.slice(0, SCHEMA_LIMITS.MAX_MEMBERS).map((s) => ({
    memberId: s.memberId,
    memberName: sanitizeStr(s.memberName, SCHEMA_LIMITS.MEMBER_NAME_MAX),
    amount: Math.max(0, Math.round(s.amount)),
    percentage: Math.max(0, Math.min(100, Number(s.percentage.toFixed(2)))),
  }));

  const batch = writeBatch(db);
  batch.set(doc(db, 'groups', groupId, 'expenses', expenseId), {
    groupId,
    title: cleanTitle,
    amount,
    category: input.category,
    paidByMemberId: input.paidByMemberId,
    paidByName: sanitizeStr(input.paidByName, SCHEMA_LIMITS.MEMBER_NAME_MAX),
    splitType: input.splitType,
    splits: cleanSplits,
    note: cleanNote,
    expenseDate: sanitizeStr(input.expenseDate, 30),
    createdByUid: actor.uid,
    createdByName: sanitizeStr(actor.name, SCHEMA_LIMITS.MEMBER_NAME_MAX),
    lastEditedByUid: actor.uid,
    lastEditedByName: sanitizeStr(actor.name, SCHEMA_LIMITS.MEMBER_NAME_MAX),
    editCount: 0,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.update(doc(db, 'groups', groupId), {
    totalExpense: Math.max(0, Math.round(currentTotalExpense + amount)),
    updatedAt: serverTimestamp(),
  });

  const splitLabel = input.splitType === 'equal' ? 'chia đều' : 'theo %';
  batch.set(
    doc(db, 'groups', groupId, 'activities', generateSafeId('act', 14)),
    buildActivityPayload({
      groupId,
      action: 'expense_created',
      actor,
      targetId: expenseId,
      targetLabel: cleanTitle,
      summary: `${actor.name} đã thêm khoản chi "${cleanTitle}" (${formatVND(amount)}, ${splitLabel})`,
    })
  );

  try {
    await batch.commit();
    return expenseId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `groups/${groupId}/expenses/${expenseId}`);
  }
}

export async function updateExpense(
  groupId: string,
  currentTotalExpense: number,
  oldExpense: Expense,
  input: ExpenseInput,
  actor: ActorInfo
): Promise<void> {
  const cleanTitle = sanitizeStr(input.title, SCHEMA_LIMITS.EXPENSE_TITLE_MAX);
  const cleanNote = sanitizeStr(input.note, SCHEMA_LIMITS.EXPENSE_NOTE_MAX);
  const amount = Math.round(input.amount);

  const cleanSplits = input.splits.slice(0, SCHEMA_LIMITS.MAX_MEMBERS).map((s) => ({
    memberId: s.memberId,
    memberName: sanitizeStr(s.memberName, SCHEMA_LIMITS.MEMBER_NAME_MAX),
    amount: Math.max(0, Math.round(s.amount)),
    percentage: Math.max(0, Math.min(100, Number(s.percentage.toFixed(2)))),
  }));

  const changes: ActivityChange[] = [];
  if (cleanTitle !== oldExpense.title) {
    changes.push({ field: 'Tên khoản chi', before: oldExpense.title, after: cleanTitle });
  }
  if (amount !== oldExpense.amount) {
    changes.push({ field: 'Số tiền', before: formatVND(oldExpense.amount), after: formatVND(amount) });
  }
  if (input.category !== oldExpense.category) {
    changes.push({
      field: 'Danh mục',
      before: EXPENSE_CATEGORY_LABELS[oldExpense.category],
      after: EXPENSE_CATEGORY_LABELS[input.category],
    });
  }
  if (input.paidByMemberId !== oldExpense.paidByMemberId) {
    changes.push({
      field: 'Người chi trả',
      before: oldExpense.paidByName,
      after: input.paidByName,
    });
  }
  if (input.splitType !== oldExpense.splitType) {
    changes.push({
      field: 'Kiểu chia',
      before: oldExpense.splitType === 'equal' ? 'Chia đều' : 'Theo phần trăm',
      after: input.splitType === 'equal' ? 'Chia đều' : 'Theo phần trăm',
    });
  }
  if (input.expenseDate !== oldExpense.expenseDate) {
    changes.push({ field: 'Ngày chi', before: oldExpense.expenseDate, after: input.expenseDate });
  }
  if (cleanNote !== oldExpense.note) {
    changes.push({
      field: 'Ghi chú',
      before: oldExpense.note || '(Không có)',
      after: cleanNote || '(Không có)',
    });
  }

  const oldSplitSig = oldExpense.splits
    .map((s) => `${s.memberName}:${s.percentage}%`)
    .sort()
    .join(', ');
  const newSplitSig = cleanSplits
    .map((s) => `${s.memberName}:${s.percentage}%`)
    .sort()
    .join(', ');
  if (oldSplitSig !== newSplitSig) {
    changes.push({
      field: 'Phân bổ thành viên',
      before: oldSplitSig.slice(0, 155),
      after: newSplitSig.slice(0, 155),
    });
  }

  if (changes.length === 0) return;

  const batch = writeBatch(db);
  batch.update(doc(db, 'groups', groupId, 'expenses', oldExpense.id), {
    title: cleanTitle,
    amount,
    category: input.category,
    paidByMemberId: input.paidByMemberId,
    paidByName: sanitizeStr(input.paidByName, SCHEMA_LIMITS.MEMBER_NAME_MAX),
    splitType: input.splitType,
    splits: cleanSplits,
    note: cleanNote,
    expenseDate: sanitizeStr(input.expenseDate, 30),
    lastEditedByUid: actor.uid,
    lastEditedByName: sanitizeStr(actor.name, SCHEMA_LIMITS.MEMBER_NAME_MAX),
    editCount: oldExpense.editCount + 1,
    updatedAt: serverTimestamp(),
  });

  if (amount !== oldExpense.amount) {
    batch.update(doc(db, 'groups', groupId), {
      totalExpense: Math.max(0, Math.round(currentTotalExpense - oldExpense.amount + amount)),
      updatedAt: serverTimestamp(),
    });
  }

  batch.set(
    doc(db, 'groups', groupId, 'activities', generateSafeId('act', 14)),
    buildActivityPayload({
      groupId,
      action: 'expense_updated',
      actor,
      targetId: oldExpense.id,
      targetLabel: cleanTitle,
      summary: `${actor.name} đã sửa khoản chi "${cleanTitle}" (${changes.length} thay đổi)`,
      changes,
    })
  );

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `groups/${groupId}/expenses/${oldExpense.id}`);
  }
}

export async function deleteExpense(
  groupId: string,
  currentTotalExpense: number,
  expense: Expense,
  actor: ActorInfo
): Promise<void> {
  const batch = writeBatch(db);
  batch.delete(doc(db, 'groups', groupId, 'expenses', expense.id));
  batch.update(doc(db, 'groups', groupId), {
    totalExpense: Math.max(0, Math.round(currentTotalExpense - expense.amount)),
    updatedAt: serverTimestamp(),
  });
  batch.set(
    doc(db, 'groups', groupId, 'activities', generateSafeId('act', 14)),
    buildActivityPayload({
      groupId,
      action: 'expense_deleted',
      actor,
      targetId: expense.id,
      targetLabel: expense.title,
      summary: `${actor.name} đã xóa khoản chi "${expense.title}" (${formatVND(expense.amount)})`,
      changes: [
        {
          field: 'Khoản chi bị xóa',
          before: `${expense.title} · ${formatVND(expense.amount)}`,
          after: 'Đã xóa',
        },
      ],
    })
  );

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `groups/${groupId}/expenses/${expense.id}`);
  }
}

// =========================================================================
// Settlements & QR Reminders
// =========================================================================

export async function recordSettlement(
  groupId: string,
  input: {
    fromMemberId: string;
    fromMemberName: string;
    toMemberId: string;
    toMemberName: string;
    amount: number;
    method: SettlementMethod;
    paidDate?: string;
    note: string;
  },
  actor: ActorInfo
): Promise<string> {
  const settlementId = generateSafeId('stl', 14);
  const amount = Math.round(input.amount);
  const paidDate = sanitizeStr(input.paidDate || new Date().toISOString().slice(0, 10), 30);
  const batch = writeBatch(db);

  batch.set(doc(db, 'groups', groupId, 'settlements', settlementId), {
    groupId,
    fromMemberId: input.fromMemberId,
    fromMemberName: sanitizeStr(input.fromMemberName, SCHEMA_LIMITS.MEMBER_NAME_MAX),
    toMemberId: input.toMemberId,
    toMemberName: sanitizeStr(input.toMemberName, SCHEMA_LIMITS.MEMBER_NAME_MAX),
    amount,
    method: input.method,
    paidDate,
    note: sanitizeStr(input.note, SCHEMA_LIMITS.SETTLEMENT_NOTE_MAX),
    recordedByUid: actor.uid,
    recordedByName: sanitizeStr(actor.name, SCHEMA_LIMITS.MEMBER_NAME_MAX),
    createdAt: serverTimestamp(),
  });

  const methodLabel =
    input.method === 'vietqr'
      ? 'VietQR'
      : input.method === 'bank_transfer'
      ? 'Chuyển khoản'
      : 'Tiền mặt';

  batch.set(
    doc(db, 'groups', groupId, 'activities', generateSafeId('act', 14)),
    buildActivityPayload({
      groupId,
      action: 'settlement_created',
      actor,
      targetId: settlementId,
      targetLabel: `${input.fromMemberName} -> ${input.toMemberName}`,
      summary: `${actor.name} ghi nhận ${input.fromMemberName} trả ${input.toMemberName} ${formatVND(amount)} ngày ${paidDate} (${methodLabel})`,
    })
  );

  try {
    await batch.commit();
    return settlementId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `groups/${groupId}/settlements/${settlementId}`);
  }
}

export async function deleteSettlement(
  groupId: string,
  settlement: Settlement,
  actor: ActorInfo
): Promise<void> {
  const batch = writeBatch(db);
  batch.delete(doc(db, 'groups', groupId, 'settlements', settlement.id));
  batch.set(
    doc(db, 'groups', groupId, 'activities', generateSafeId('act', 14)),
    buildActivityPayload({
      groupId,
      action: 'settlement_deleted',
      actor,
      targetId: settlement.id,
      targetLabel: `${settlement.fromMemberName} -> ${settlement.toMemberName}`,
      summary: `${actor.name} đã hủy bản ghi thanh toán ${formatVND(settlement.amount)} (${settlement.fromMemberName} -> ${settlement.toMemberName})`,
    })
  );

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `groups/${groupId}/settlements/${settlement.id}`);
  }
}

export async function logQrReminderActivity(
  groupId: string,
  transfer: { fromMemberName: string; toMemberName: string; amount: number },
  actor: ActorInfo
): Promise<void> {
  const actId = generateSafeId('act', 14);
  try {
    await setDoc(
      doc(db, 'groups', groupId, 'activities', actId),
      buildActivityPayload({
        groupId,
        action: 'qr_reminder_sent',
        actor,
        targetId: groupId,
        targetLabel: `Nhắc nợ ${transfer.fromMemberName}`,
        summary: `${actor.name} đã tạo nhắc nợ VietQR ${formatVND(transfer.amount)} cho ${transfer.fromMemberName} (gửi tới ${transfer.toMemberName})`,
      })
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `groups/${groupId}/activities/${actId}`);
  }
}

// =========================================================================
// Share Links (View / Track / Edit)
// =========================================================================

export async function createShareLink(
  group: Group,
  accessMode: ShareAccessMode,
  actor: ActorInfo
): Promise<ShareLink> {
  const tokenId = generateSafeId('lk', 20);
  const batch = writeBatch(db);

  const payload = {
    tokenId,
    groupId: group.id,
    groupName: sanitizeStr(group.name, SCHEMA_LIMITS.GROUP_NAME_MAX),
    groupCategory: group.category,
    accessMode,
    active: true,
    createdByUid: actor.uid,
    createdByName: sanitizeStr(actor.name, SCHEMA_LIMITS.MEMBER_NAME_MAX),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  batch.set(doc(db, 'shareLinks', tokenId), payload);

  if (accessMode === 'view') {
    batch.update(doc(db, 'groups', group.id), {
      guestViewEnabled: true,
      updatedAt: serverTimestamp(),
    });
  } else if (accessMode === 'track') {
    batch.update(doc(db, 'groups', group.id), {
      guestTrackEnabled: true,
      updatedAt: serverTimestamp(),
    });
  } else if (accessMode === 'edit') {
    batch.update(doc(db, 'groups', group.id), {
      guestEditEnabled: true,
      updatedAt: serverTimestamp(),
    });
  }

  batch.set(
    doc(db, 'groups', group.id, 'activities', generateSafeId('act', 14)),
    buildActivityPayload({
      groupId: group.id,
      action: 'share_link_created',
      actor,
      targetId: tokenId,
      targetLabel: SHARE_MODE_LABELS[accessMode].label,
      summary: `${actor.name} đã tạo liên kết chia sẻ quyền "${SHARE_MODE_LABELS[accessMode].label}"`,
    })
  );

  try {
    await batch.commit();
    return {
      tokenId,
      groupId: group.id,
      groupName: payload.groupName,
      groupCategory: group.category,
      accessMode,
      active: true,
      createdByUid: actor.uid,
      createdByName: payload.createdByName,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `shareLinks/${tokenId}`);
  }
}

export async function toggleShareLinkStatus(
  link: ShareLink,
  nextActive: boolean,
  allGroupLinks: ShareLink[],
  actor: ActorInfo
): Promise<void> {
  const batch = writeBatch(db);
  batch.update(doc(db, 'shareLinks', link.tokenId), {
    active: nextActive,
    updatedAt: serverTimestamp(),
  });

  if (link.accessMode === 'view' || link.accessMode === 'track' || link.accessMode === 'edit') {
    const remainingActiveForMode = allGroupLinks.some((item) => {
      if (item.accessMode !== link.accessMode) return false;
      if (item.tokenId === link.tokenId) return nextActive;
      return item.active;
    });

    if (link.accessMode === 'view') {
      batch.update(doc(db, 'groups', link.groupId), {
        guestViewEnabled: remainingActiveForMode,
        updatedAt: serverTimestamp(),
      });
    } else if (link.accessMode === 'track') {
      batch.update(doc(db, 'groups', link.groupId), {
        guestTrackEnabled: remainingActiveForMode,
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.update(doc(db, 'groups', link.groupId), {
        guestEditEnabled: remainingActiveForMode,
        updatedAt: serverTimestamp(),
      });
    }
  }

  batch.set(
    doc(db, 'groups', link.groupId, 'activities', generateSafeId('act', 14)),
    buildActivityPayload({
      groupId: link.groupId,
      action: nextActive ? 'share_link_created' : 'share_link_revoked',
      actor,
      targetId: link.tokenId,
      targetLabel: SHARE_MODE_LABELS[link.accessMode].label,
      summary: nextActive
        ? `${actor.name} đã kích hoạt lại link chia sẻ quyền "${SHARE_MODE_LABELS[link.accessMode].label}"`
        : `${actor.name} đã tắt link chia sẻ quyền "${SHARE_MODE_LABELS[link.accessMode].label}"`,
    })
  );

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `shareLinks/${link.tokenId}`);
  }
}

export async function deleteShareLink(
  link: ShareLink,
  allGroupLinks: ShareLink[],
  actor: ActorInfo
): Promise<void> {
  const batch = writeBatch(db);
  batch.delete(doc(db, 'shareLinks', link.tokenId));

  if (link.accessMode === 'view' || link.accessMode === 'track' || link.accessMode === 'edit') {
    const remainingActiveForMode = allGroupLinks.some((item) => {
      if (item.tokenId === link.tokenId) return false;
      return item.accessMode === link.accessMode && item.active;
    });

    if (link.accessMode === 'view') {
      batch.update(doc(db, 'groups', link.groupId), {
        guestViewEnabled: remainingActiveForMode,
        updatedAt: serverTimestamp(),
      });
    } else if (link.accessMode === 'track') {
      batch.update(doc(db, 'groups', link.groupId), {
        guestTrackEnabled: remainingActiveForMode,
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.update(doc(db, 'groups', link.groupId), {
        guestEditEnabled: remainingActiveForMode,
        updatedAt: serverTimestamp(),
      });
    }
  }

  batch.set(
    doc(db, 'groups', link.groupId, 'activities', generateSafeId('act', 14)),
    buildActivityPayload({
      groupId: link.groupId,
      action: 'share_link_revoked',
      actor,
      targetId: link.tokenId,
      targetLabel: SHARE_MODE_LABELS[link.accessMode].label,
      summary: `${actor.name} đã xóa link chia sẻ quyền "${SHARE_MODE_LABELS[link.accessMode].label}"`,
    })
  );

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `shareLinks/${link.tokenId}`);
  }
}

export async function fetchShareLinkByToken(tokenId: string): Promise<ShareLink | null> {
  if (!tokenId || tokenId.length < 12 || !SCHEMA_LIMITS.ID_PATTERN.test(tokenId)) {
    return null;
  }
  const path = `shareLinks/${tokenId}`;
  try {
    const snap = await getDoc(doc(db, 'shareLinks', tokenId));
    if (!snap.exists()) return null;
    return snap.data() as ShareLink;
  } catch (error: unknown) {
    const code = (error as { code?: string })?.code;
    if (code === 'permission-denied') {
      return null;
    }
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function joinGroupViaShareLink(
  link: ShareLink,
  user: User,
  profile: UserProfile | null
): Promise<string> {
  const memberRef = doc(db, 'groups', link.groupId, 'members', user.uid);
  const membershipRef = doc(db, 'users', user.uid, 'memberships', link.groupId);
  const groupRef = doc(db, 'groups', link.groupId);
  const displayName = sanitizeStr(
    profile?.displayName || user.displayName || user.email?.split('@')[0] || 'Thành viên',
    SCHEMA_LIMITS.MEMBER_NAME_MAX
  );

  const role = roleFromShareMode(link.accessMode);
  const permissions = getPermissionsForRole(role);

  try {
    const existingMemberSnap = await getDoc(memberRef);
    const existingMembershipSnap = await getDoc(membershipRef);

    if (existingMemberSnap.exists()) {
      const currentData = existingMemberSnap.data() as GroupMember;
      if (currentData.role === 'owner') {
        return link.groupId;
      }

      const batch = writeBatch(db);
      batch.update(memberRef, {
        role,
        permissions,
        joinToken: link.tokenId,
        updatedAt: serverTimestamp(),
      });

      if (existingMembershipSnap.exists()) {
        batch.update(membershipRef, {
          groupName: link.groupName,
          category: link.groupCategory,
          role,
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.set(membershipRef, {
          groupId: link.groupId,
          groupName: link.groupName,
          category: link.groupCategory,
          role,
          joinedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      batch.set(
        doc(db, 'groups', link.groupId, 'activities', generateSafeId('act', 14)),
        buildActivityPayload({
          groupId: link.groupId,
          action: 'member_joined_via_link',
          actor: { uid: user.uid, name: displayName },
          targetId: user.uid,
          targetLabel: displayName,
          summary: `${displayName} đã cập nhật quyền truy cập qua link (${SHARE_MODE_LABELS[link.accessMode].label})`,
        })
      );

      await batch.commit();
      return link.groupId;
    }

    // Brand-new member joining via share link
    const batch = writeBatch(db);
    batch.set(memberRef, {
      groupId: link.groupId,
      name: displayName,
      linkedUid: user.uid,
      role,
      permissions,
      bankCode: sanitizeStr(profile?.bankCode || '', SCHEMA_LIMITS.BANK_CODE_MAX),
      bankAccount: sanitizeStr(profile?.bankAccount || '', SCHEMA_LIMITS.BANK_ACCOUNT_MAX),
      bankAccountName: sanitizeStr(profile?.bankAccountName || '', SCHEMA_LIMITS.BANK_ACCOUNT_NAME_MAX),
      joinToken: link.tokenId,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(membershipRef, {
      groupId: link.groupId,
      groupName: link.groupName,
      category: link.groupCategory,
      role,
      joinedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.update(groupRef, {
      memberCount: increment(1),
      updatedAt: serverTimestamp(),
    });

    batch.set(
      doc(db, 'groups', link.groupId, 'activities', generateSafeId('act', 14)),
      buildActivityPayload({
        groupId: link.groupId,
        action: 'member_joined_via_link',
        actor: { uid: user.uid, name: displayName },
        targetId: user.uid,
        targetLabel: displayName,
        summary: `${displayName} đã tham gia nhóm qua link chia sẻ (${SHARE_MODE_LABELS[link.accessMode].label})`,
      })
    );

    await batch.commit();
    return link.groupId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `groups/${link.groupId}/members/${user.uid}`);
  }
}

function getPublicAppBaseUrl(): URL {
  const nativeBase =
    typeof window !== 'undefined' ? window.ChiaNhanhAndroid?.getPublicBaseUrl?.() : '';
  const url = new URL(
    nativeBase && /^https?:\/\//i.test(nativeBase) ? nativeBase : window.location.href
  );
  url.search = '';
  url.hash = '';
  return url;
}

export function buildShareUrl(tokenId: string): string {
  const url = getPublicAppBaseUrl();
  url.searchParams.set('share', tokenId);
  return url.toString();
}

export function buildDebtShareUrl(tokenId: string, debtId: string): string {
  const url = getPublicAppBaseUrl();
  url.searchParams.set('share', tokenId);
  url.searchParams.set('debt', debtId);
  return url.toString();
}

// =========================================================================
// Direct Debt Ledger (Ghi nợ & Phiếu báo nợ)
// =========================================================================

export async function addDebtRecord(
  groupId: string,
  input: {
    title: string;
    debtorMemberId: string;
    debtorName: string;
    creditorMemberId: string;
    creditorName: string;
    amount: number;
    dueDate: string;
    note: string;
  },
  actor: ActorInfo
): Promise<string> {
  const debtId = generateSafeId('dbt', 14);
  const cleanTitle = sanitizeStr(input.title, SCHEMA_LIMITS.EXPENSE_TITLE_MAX);
  const cleanNote = sanitizeStr(input.note, SCHEMA_LIMITS.EXPENSE_NOTE_MAX);
  const amount = Math.round(input.amount);
  const batch = writeBatch(db);

  batch.set(doc(db, 'groups', groupId, 'debts', debtId), {
    groupId,
    title: cleanTitle,
    debtorMemberId: input.debtorMemberId,
    debtorName: sanitizeStr(input.debtorName, SCHEMA_LIMITS.MEMBER_NAME_MAX),
    creditorMemberId: input.creditorMemberId,
    creditorName: sanitizeStr(input.creditorName, SCHEMA_LIMITS.MEMBER_NAME_MAX),
    amount,
    paidAmount: 0,
    payments: [],
    dueDate: sanitizeStr(input.dueDate, 30),
    note: cleanNote,
    status: 'unpaid',
    reminderCount: 0,
    createdByUid: actor.uid,
    createdByName: sanitizeStr(actor.name, SCHEMA_LIMITS.MEMBER_NAME_MAX),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(
    doc(db, 'groups', groupId, 'activities', generateSafeId('act', 14)),
    buildActivityPayload({
      groupId,
      action: 'debt_created',
      actor,
      targetId: debtId,
      targetLabel: cleanTitle,
      summary: `${actor.name} đã ghi nợ "${cleanTitle}": ${input.debtorName} nợ ${input.creditorName} ${formatVND(amount)}`,
    })
  );

  try {
    await batch.commit();
    return debtId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `groups/${groupId}/debts/${debtId}`);
  }
}

export async function recordDebtPayment(
  groupId: string,
  debt: DebtRecord,
  input: {
    amount: number;
    paidDate: string;
    note: string;
  },
  actor: ActorInfo
): Promise<{ nextPaidAmount: number; nextRemaining: number; fullyPaid: boolean }> {
  const debtRef = doc(db, 'groups', groupId, 'debts', debt.id);
  let liveDebt: DebtRecord = debt;
  try {
    const snap = await getDoc(debtRef);
    if (snap.exists()) {
      liveDebt = { id: snap.id, ...(snap.data() as Omit<DebtRecord, 'id'>) };
    }
  } catch {
    // Fall back to passed debt snapshot if transient read fails
  }

  if (liveDebt.status === 'paid') {
    return { nextPaidAmount: liveDebt.amount, nextRemaining: 0, fullyPaid: true };
  }

  const existingPaid = getDebtPaidAmount(liveDebt);
  const existingRemaining = getDebtRemainingAmount(liveDebt);
  const payAmount = Math.min(existingRemaining, Math.max(1, Math.round(input.amount)));
  if (payAmount <= 0 || existingRemaining <= 0) {
    return { nextPaidAmount: existingPaid, nextRemaining: 0, fullyPaid: true };
  }

  const rawDate = sanitizeStr(input.paidDate || '', 30);
  const paidDate = rawDate.length >= 8 ? rawDate : new Date().toISOString().slice(0, 10);
  const cleanNote = sanitizeStr(input.note || '', 160);
  const nextPaidAmount = Math.min(liveDebt.amount, existingPaid + payAmount);
  const nextRemaining = Math.max(0, liveDebt.amount - nextPaidAmount);
  const fullyPaid = nextRemaining === 0;

  const existingPayments: DebtPayment[] = Array.isArray(liveDebt.payments) ? liveDebt.payments : [];
  if (existingPayments.length >= 50) {
    throw new Error('Khoản nợ này đã đạt giới hạn tối đa 50 đợt thanh toán.');
  }

  const safeActorName = sanitizeStr(actor.name || '', SCHEMA_LIMITS.MEMBER_NAME_MAX) || 'Thành viên';
  const newPayment: DebtPayment = {
    id: generateSafeId('pay', 12),
    amount: payAmount,
    paidDate,
    note: cleanNote,
    recordedByUid: actor.uid,
    recordedByName: safeActorName,
  };

  // Prepend newest installment at index 0 so security rules validate payments[0] directly
  const nextPayments = [newPayment, ...existingPayments];

  const batch = writeBatch(db);
  batch.update(debtRef, {
    paidAmount: nextPaidAmount,
    payments: nextPayments,
    ...(fullyPaid ? { status: 'paid' as const } : {}),
    updatedAt: serverTimestamp(),
  });

  batch.set(
    doc(db, 'groups', groupId, 'activities', generateSafeId('act', 14)),
    buildActivityPayload({
      groupId,
      action: fullyPaid ? 'debt_paid' : 'debt_partial_paid',
      actor: { uid: actor.uid, name: safeActorName },
      targetId: liveDebt.id,
      targetLabel: liveDebt.title,
      summary: fullyPaid
        ? `${safeActorName} ghi nhận ${liveDebt.debtorName} trả ${formatVND(payAmount)} ngày ${paidDate} — đã tất toán "${liveDebt.title}"`
        : `${safeActorName} ghi nhận ${liveDebt.debtorName} trả dần ${formatVND(payAmount)} ngày ${paidDate} cho "${liveDebt.title}" (còn nợ ${formatVND(nextRemaining)})`,
      changes: [
        {
          field: `Trả ngày ${paidDate}`,
          before: `Còn nợ ${formatVND(existingRemaining)}`,
          after: fullyPaid ? 'Đã tất toán (0 ₫)' : `Còn nợ ${formatVND(nextRemaining)}`,
        },
      ],
    })
  );

  try {
    await batch.commit();
    return { nextPaidAmount, nextRemaining, fullyPaid };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `groups/${groupId}/debts/${liveDebt.id}`);
  }
}

export async function markDebtPaid(
  groupId: string,
  debt: DebtRecord,
  actor: ActorInfo,
  paidDate?: string
): Promise<void> {
  const remaining = getDebtRemainingAmount(debt);
  if (remaining <= 0) return;
  await recordDebtPayment(
    groupId,
    debt,
    {
      amount: remaining,
      paidDate: paidDate || new Date().toISOString().slice(0, 10),
      note: 'Tất toán phần còn lại',
    },
    actor
  );
}

export async function incrementDebtReminder(
  groupId: string,
  debt: DebtRecord,
  actor: ActorInfo
): Promise<void> {
  const remaining = getDebtRemainingAmount(debt);
  const batch = writeBatch(db);
  batch.update(doc(db, 'groups', groupId, 'debts', debt.id), {
    reminderCount: debt.reminderCount + 1,
    updatedAt: serverTimestamp(),
  });
  batch.set(
    doc(db, 'groups', groupId, 'activities', generateSafeId('act', 14)),
    buildActivityPayload({
      groupId,
      action: 'qr_reminder_sent',
      actor,
      targetId: debt.id,
      targetLabel: debt.title,
      summary: `${actor.name} đã gửi phiếu báo nợ "${debt.title}" (còn ${formatVND(remaining)}) cho ${debt.debtorName}`,
    })
  );

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `groups/${groupId}/debts/${debt.id}`);
  }
}

export async function deleteDebtRecord(
  groupId: string,
  debt: DebtRecord,
  actor: ActorInfo
): Promise<void> {
  const batch = writeBatch(db);
  batch.delete(doc(db, 'groups', groupId, 'debts', debt.id));
  batch.set(
    doc(db, 'groups', groupId, 'activities', generateSafeId('act', 14)),
    buildActivityPayload({
      groupId,
      action: 'debt_deleted',
      actor,
      targetId: debt.id,
      targetLabel: debt.title,
      summary: `${actor.name} đã xóa khoản ghi nợ "${debt.title}" (${formatVND(debt.amount)})`,
    })
  );

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `groups/${groupId}/debts/${debt.id}`);
  }
}

// =========================================================================
// Group Settings & Pending Change Approval Queue
// =========================================================================

export async function updateGroupSettings(
  groupId: string,
  patch: {
    requireEditApproval?: boolean;
    guestEditEnabled?: boolean;
  }
): Promise<void> {
  const updateData: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (typeof patch.requireEditApproval === 'boolean') {
    updateData.requireEditApproval = patch.requireEditApproval;
  }
  if (typeof patch.guestEditEnabled === 'boolean') {
    updateData.guestEditEnabled = patch.guestEditEnabled;
  }

  try {
    await updateDoc(doc(db, 'groups', groupId), updateData);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `groups/${groupId}`);
  }
}

export async function submitPendingGroupChange(params: {
  groupId: string;
  changeType: PendingChangeType;
  shareToken: string;
  proposerUid: string;
  proposerName: string;
  targetExpenseId?: string;
  summary: string;
  payload: PendingChangePayload;
}): Promise<string> {
  const changeId = generateSafeId('chg', 14);
  const cleanName = sanitizeStr(params.proposerName || 'Khách', SCHEMA_LIMITS.MEMBER_NAME_MAX) || 'Khách';
  const cleanSummary = sanitizeStr(params.summary, SCHEMA_LIMITS.ACTIVITY_SUMMARY_MAX) || 'Đề xuất thay đổi';

  let cleanPayload: Record<string, unknown>;
  if (params.changeType === 'expense_create' || params.changeType === 'expense_update') {
    const p = params.payload as PendingExpensePayload;
    cleanPayload = {
      title: sanitizeStr(p.title, SCHEMA_LIMITS.EXPENSE_TITLE_MAX),
      amount: Math.min(SCHEMA_LIMITS.EXPENSE_AMOUNT_MAX, Math.max(1, Math.round(p.amount))),
      category: p.category,
      paidByMemberId: p.paidByMemberId,
      paidByName: sanitizeStr(p.paidByName, SCHEMA_LIMITS.MEMBER_NAME_MAX),
      splitType: p.splitType,
      splits: p.splits.slice(0, SCHEMA_LIMITS.MAX_MEMBERS).map((s) => ({
        memberId: s.memberId,
        memberName: sanitizeStr(s.memberName, SCHEMA_LIMITS.MEMBER_NAME_MAX),
        amount: Math.max(0, Math.round(s.amount)),
        percentage: Math.max(0, Math.min(100, Number(s.percentage.toFixed(2)))),
      })),
      note: sanitizeStr(p.note || '', SCHEMA_LIMITS.EXPENSE_NOTE_MAX),
      expenseDate: sanitizeStr(p.expenseDate || new Date().toISOString().slice(0, 10), 30),
    };
  } else if (params.changeType === 'expense_delete') {
    const p = params.payload as PendingDeletePayload;
    cleanPayload = {
      title: sanitizeStr(p.title, SCHEMA_LIMITS.EXPENSE_TITLE_MAX),
      amount: Math.min(SCHEMA_LIMITS.EXPENSE_AMOUNT_MAX, Math.max(1, Math.round(p.amount))),
    };
  } else {
    const p = params.payload as PendingSettlementPayload;
    cleanPayload = {
      fromMemberId: p.fromMemberId,
      fromMemberName: sanitizeStr(p.fromMemberName, SCHEMA_LIMITS.MEMBER_NAME_MAX),
      toMemberId: p.toMemberId,
      toMemberName: sanitizeStr(p.toMemberName, SCHEMA_LIMITS.MEMBER_NAME_MAX),
      amount: Math.min(SCHEMA_LIMITS.EXPENSE_AMOUNT_MAX, Math.max(1, Math.round(p.amount))),
      method: p.method,
      note: sanitizeStr(p.note || '', SCHEMA_LIMITS.SETTLEMENT_NOTE_MAX),
    };
  }

  const ref = doc(db, 'groups', params.groupId, 'pendingChanges', changeId);
  try {
    await setDoc(ref, {
      id: changeId,
      groupId: params.groupId,
      changeType: params.changeType,
      status: 'pending',
      shareToken: sanitizeStr(params.shareToken || '', 64),
      proposerUid: sanitizeStr(params.proposerUid || '', 128),
      proposerName: cleanName,
      targetExpenseId: sanitizeStr(params.targetExpenseId || '', 128),
      summary: cleanSummary,
      payload: cleanPayload,
      reviewedByUid: '',
      reviewedByName: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return changeId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `groups/${params.groupId}/pendingChanges/${changeId}`);
  }
}

export async function approvePendingGroupChange(
  groupId: string,
  currentTotalExpense: number,
  change: PendingGroupChange,
  existingExpenses: Expense[],
  ownerActor: ActorInfo
): Promise<void> {
  const batch = writeBatch(db);
  const changeRef = doc(db, 'groups', groupId, 'pendingChanges', change.id);
  const reviewerName = sanitizeStr(ownerActor.name || 'Trưởng nhóm', SCHEMA_LIMITS.MEMBER_NAME_MAX) || 'Trưởng nhóm';

  batch.update(changeRef, {
    status: 'approved',
    reviewedByUid: ownerActor.uid,
    reviewedByName: reviewerName,
    updatedAt: serverTimestamp(),
  });

  if (change.changeType === 'expense_create') {
    const p = change.payload as PendingExpensePayload;
    const expenseId = generateSafeId('exp', 14);
    const nextTotal = Math.max(0, Math.round(currentTotalExpense + p.amount));
    batch.set(doc(db, 'groups', groupId, 'expenses', expenseId), {
      groupId,
      title: sanitizeStr(p.title, SCHEMA_LIMITS.EXPENSE_TITLE_MAX),
      amount: Math.round(p.amount),
      category: p.category,
      paidByMemberId: p.paidByMemberId,
      paidByName: sanitizeStr(p.paidByName, SCHEMA_LIMITS.MEMBER_NAME_MAX),
      splitType: p.splitType,
      splits: p.splits,
      note: sanitizeStr(p.note || '', SCHEMA_LIMITS.EXPENSE_NOTE_MAX),
      expenseDate: p.expenseDate,
      createdByUid: ownerActor.uid,
      createdByName: sanitizeStr(change.proposerName, SCHEMA_LIMITS.MEMBER_NAME_MAX),
      lastEditedByUid: ownerActor.uid,
      lastEditedByName: reviewerName,
      editCount: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'groups', groupId), {
      totalExpense: nextTotal,
      updatedAt: serverTimestamp(),
    });
  } else if (change.changeType === 'expense_update') {
    const p = change.payload as PendingExpensePayload;
    const existing = existingExpenses.find((e) => e.id === change.targetExpenseId);
    if (existing) {
      const nextTotal = Math.max(0, Math.round(currentTotalExpense - existing.amount + p.amount));
      batch.update(doc(db, 'groups', groupId, 'expenses', existing.id), {
        title: sanitizeStr(p.title, SCHEMA_LIMITS.EXPENSE_TITLE_MAX),
        amount: Math.round(p.amount),
        category: p.category,
        paidByMemberId: p.paidByMemberId,
        paidByName: sanitizeStr(p.paidByName, SCHEMA_LIMITS.MEMBER_NAME_MAX),
        splitType: p.splitType,
        splits: p.splits,
        note: sanitizeStr(p.note || '', SCHEMA_LIMITS.EXPENSE_NOTE_MAX),
        expenseDate: p.expenseDate,
        lastEditedByUid: ownerActor.uid,
        lastEditedByName: sanitizeStr(`${change.proposerName} (duyệt bởi ${reviewerName})`, SCHEMA_LIMITS.MEMBER_NAME_MAX),
        editCount: existing.editCount + 1,
        updatedAt: serverTimestamp(),
      });
      batch.update(doc(db, 'groups', groupId), {
        totalExpense: nextTotal,
        updatedAt: serverTimestamp(),
      });
    }
  } else if (change.changeType === 'expense_delete') {
    const existing = existingExpenses.find((e) => e.id === change.targetExpenseId);
    if (existing) {
      const nextTotal = Math.max(0, Math.round(currentTotalExpense - existing.amount));
      batch.delete(doc(db, 'groups', groupId, 'expenses', existing.id));
      batch.update(doc(db, 'groups', groupId), {
        totalExpense: nextTotal,
        updatedAt: serverTimestamp(),
      });
    }
  } else if (change.changeType === 'settlement_create') {
    const p = change.payload as PendingSettlementPayload;
    const settleId = generateSafeId('stl', 14);
    batch.set(doc(db, 'groups', groupId, 'settlements', settleId), {
      groupId,
      fromMemberId: p.fromMemberId,
      fromMemberName: sanitizeStr(p.fromMemberName, SCHEMA_LIMITS.MEMBER_NAME_MAX),
      toMemberId: p.toMemberId,
      toMemberName: sanitizeStr(p.toMemberName, SCHEMA_LIMITS.MEMBER_NAME_MAX),
      amount: Math.round(p.amount),
      method: p.method,
      paidDate: new Date().toISOString().slice(0, 10),
      note: sanitizeStr(p.note || `Đề xuất bởi ${change.proposerName}`, SCHEMA_LIMITS.SETTLEMENT_NOTE_MAX),
      recordedByUid: ownerActor.uid,
      recordedByName: reviewerName,
      createdAt: serverTimestamp(),
    });
  }

  batch.set(
    doc(db, 'groups', groupId, 'activities', generateSafeId('act', 14)),
    buildActivityPayload({
      groupId,
      action: 'pending_change_approved',
      actor: ownerActor,
      targetId: change.id,
      targetLabel: sanitizeStr(change.proposerName, SCHEMA_LIMITS.ACTIVITY_LABEL_MAX),
      summary: `${reviewerName} đã duyệt đề xuất của ${change.proposerName}: ${change.summary}`,
    })
  );

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `groups/${groupId}/pendingChanges/${change.id}`);
  }
}

export async function rejectPendingGroupChange(
  groupId: string,
  change: PendingGroupChange,
  ownerActor: ActorInfo
): Promise<void> {
  const batch = writeBatch(db);
  const reviewerName = sanitizeStr(ownerActor.name || 'Trưởng nhóm', SCHEMA_LIMITS.MEMBER_NAME_MAX) || 'Trưởng nhóm';

  batch.update(doc(db, 'groups', groupId, 'pendingChanges', change.id), {
    status: 'rejected',
    reviewedByUid: ownerActor.uid,
    reviewedByName: reviewerName,
    updatedAt: serverTimestamp(),
  });

  batch.set(
    doc(db, 'groups', groupId, 'activities', generateSafeId('act', 14)),
    buildActivityPayload({
      groupId,
      action: 'pending_change_rejected',
      actor: ownerActor,
      targetId: change.id,
      targetLabel: sanitizeStr(change.proposerName, SCHEMA_LIMITS.ACTIVITY_LABEL_MAX),
      summary: `${reviewerName} đã từ chối đề xuất của ${change.proposerName}: ${change.summary}`,
    })
  );

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `groups/${groupId}/pendingChanges/${change.id}`);
  }
}

// =========================================================================
// Recurring Expenses (Khoản chi định kỳ: tiền nhà, điện nước, Netflix...)
// =========================================================================

export function computeNextDueDate(
  currentDueDate: string,
  cadence: RecurringCadence,
  dayOfPeriod: number
): string {
  const base = /^\d{4}-\d{2}-\d{2}$/.test(currentDueDate)
    ? new Date(`${currentDueDate}T00:00:00`)
    : new Date();

  if (cadence === 'weekly') {
    const next = new Date(base.getTime());
    next.setDate(next.getDate() + 7);
    return next.toISOString().slice(0, 10);
  }

  // monthly
  const year = base.getFullYear();
  const month = base.getMonth() + 1; // next month
  const targetYear = year + Math.floor(month / 12);
  const targetMonth = month % 12;
  const maxDay = new Date(targetYear, targetMonth + 1, 0).getDate();
  const clampedDay = Math.max(1, Math.min(maxDay, Math.round(dayOfPeriod || base.getDate())));
  const mm = String(targetMonth + 1).padStart(2, '0');
  const dd = String(clampedDay).padStart(2, '0');
  return `${targetYear}-${mm}-${dd}`;
}

export async function addRecurringExpense(
  groupId: string,
  input: {
    title: string;
    amount: number;
    category: ExpenseCategory;
    paidByMemberId: string;
    paidByName: string;
    splitType: SplitType;
    splits: ExpenseSplit[];
    cadence: RecurringCadence;
    dayOfPeriod: number;
    nextDueDate: string;
    note: string;
  },
  actor: ActorInfo
): Promise<string> {
  const recId = generateSafeId('rec', 14);
  const cleanTitle = sanitizeStr(input.title, SCHEMA_LIMITS.EXPENSE_TITLE_MAX);
  const cleanNote = sanitizeStr(input.note || '', SCHEMA_LIMITS.EXPENSE_NOTE_MAX);
  const amount = Math.round(input.amount);
  const cleanSplits = input.splits.slice(0, SCHEMA_LIMITS.MAX_MEMBERS).map((s) => ({
    memberId: s.memberId,
    memberName: sanitizeStr(s.memberName, SCHEMA_LIMITS.MEMBER_NAME_MAX),
    amount: Math.max(0, Math.round(s.amount)),
    percentage: Math.max(0, Math.min(100, Number(s.percentage.toFixed(2)))),
  }));

  const batch = writeBatch(db);
  batch.set(doc(db, 'groups', groupId, 'recurringExpenses', recId), {
    groupId,
    title: cleanTitle,
    amount,
    category: input.category,
    paidByMemberId: input.paidByMemberId,
    paidByName: sanitizeStr(input.paidByName, SCHEMA_LIMITS.MEMBER_NAME_MAX),
    splitType: input.splitType,
    splits: cleanSplits,
    cadence: input.cadence,
    dayOfPeriod: Math.max(1, Math.min(31, Math.round(input.dayOfPeriod))),
    nextDueDate: sanitizeStr(input.nextDueDate || new Date().toISOString().slice(0, 10), 30),
    lastGeneratedDate: '',
    active: true,
    note: cleanNote,
    createdByUid: actor.uid,
    createdByName: sanitizeStr(actor.name || 'Thành viên', SCHEMA_LIMITS.MEMBER_NAME_MAX) || 'Thành viên',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  const cadenceLabel = input.cadence === 'monthly' ? 'hàng tháng' : 'hàng tuần';
  batch.set(
    doc(db, 'groups', groupId, 'activities', generateSafeId('act', 14)),
    buildActivityPayload({
      groupId,
      action: 'recurring_created',
      actor,
      targetId: recId,
      targetLabel: cleanTitle,
      summary: `${actor.name} đã tạo lịch chi định kỳ "${cleanTitle}" (${formatVND(amount)} · ${cadenceLabel})`,
    })
  );

  try {
    await batch.commit();
    return recId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `groups/${groupId}/recurringExpenses/${recId}`);
  }
}

export async function generateExpenseFromRecurring(
  groupId: string,
  currentTotalExpense: number,
  recurring: RecurringExpense,
  actor: ActorInfo,
  overrideAmount?: number
): Promise<string> {
  const expenseId = generateSafeId('exp', 14);
  const today = new Date().toISOString().slice(0, 10);
  const amount = Math.round(overrideAmount && overrideAmount > 0 ? overrideAmount : recurring.amount);
  const nextDue = computeNextDueDate(recurring.nextDueDate || today, recurring.cadence, recurring.dayOfPeriod);

  // Recalculate split amounts proportionally if overrideAmount differs
  const cleanSplits = recurring.splits.slice(0, SCHEMA_LIMITS.MAX_MEMBERS).map((s, idx, arr) => {
    if (amount === recurring.amount) {
      return {
        memberId: s.memberId,
        memberName: sanitizeStr(s.memberName, SCHEMA_LIMITS.MEMBER_NAME_MAX),
        amount: Math.max(0, Math.round(s.amount)),
        percentage: Math.max(0, Math.min(100, Number(s.percentage.toFixed(2)))),
      };
    }
    const share =
      idx === arr.length - 1
        ? Math.max(
            0,
            amount -
              arr
                .slice(0, -1)
                .reduce((sum, prev) => sum + Math.round((amount * prev.percentage) / 100), 0)
          )
        : Math.round((amount * s.percentage) / 100);
    return {
      memberId: s.memberId,
      memberName: sanitizeStr(s.memberName, SCHEMA_LIMITS.MEMBER_NAME_MAX),
      amount: Math.max(0, share),
      percentage: Math.max(0, Math.min(100, Number(s.percentage.toFixed(2)))),
    };
  });

  const cycleTag =
    recurring.cadence === 'monthly'
      ? `T${Number(today.slice(5, 7))}/${today.slice(0, 4)}`
      : `Tuần ${today.slice(8, 10)}/${today.slice(5, 7)}`;
  const expTitle = sanitizeStr(`${recurring.title} (${cycleTag})`, SCHEMA_LIMITS.EXPENSE_TITLE_MAX);
  const safeActorName = sanitizeStr(actor.name || 'Thành viên', SCHEMA_LIMITS.MEMBER_NAME_MAX) || 'Thành viên';

  const batch = writeBatch(db);
  batch.set(doc(db, 'groups', groupId, 'expenses', expenseId), {
    groupId,
    title: expTitle,
    amount,
    category: recurring.category,
    paidByMemberId: recurring.paidByMemberId,
    paidByName: sanitizeStr(recurring.paidByName, SCHEMA_LIMITS.MEMBER_NAME_MAX),
    splitType: recurring.splitType,
    splits: cleanSplits,
    note: sanitizeStr(recurring.note || 'Tạo tự động từ khoản chi định kỳ', SCHEMA_LIMITS.EXPENSE_NOTE_MAX),
    expenseDate: today,
    createdByUid: actor.uid,
    createdByName: safeActorName,
    lastEditedByUid: actor.uid,
    lastEditedByName: safeActorName,
    editCount: 0,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.update(doc(db, 'groups', groupId), {
    totalExpense: Math.max(0, Math.round(currentTotalExpense + amount)),
    updatedAt: serverTimestamp(),
  });

  batch.update(doc(db, 'groups', groupId, 'recurringExpenses', recurring.id), {
    nextDueDate: nextDue,
    lastGeneratedDate: today,
    updatedAt: serverTimestamp(),
  });

  batch.set(
    doc(db, 'groups', groupId, 'activities', generateSafeId('act', 14)),
    buildActivityPayload({
      groupId,
      action: 'recurring_generated',
      actor,
      targetId: expenseId,
      targetLabel: expTitle,
      summary: `${safeActorName} đã chốt kỳ khoản định kỳ "${expTitle}" (${formatVND(amount)})`,
    })
  );

  try {
    await batch.commit();
    return expenseId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `groups/${groupId}/expenses/${expenseId}`);
  }
}

export async function toggleRecurringExpenseActive(
  groupId: string,
  recurring: RecurringExpense,
  nextActive: boolean
): Promise<void> {
  try {
    await updateDoc(doc(db, 'groups', groupId, 'recurringExpenses', recurring.id), {
      active: nextActive,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `groups/${groupId}/recurringExpenses/${recurring.id}`);
  }
}

export async function deleteRecurringExpense(
  groupId: string,
  recurring: RecurringExpense,
  actor: ActorInfo
): Promise<void> {
  const batch = writeBatch(db);
  batch.delete(doc(db, 'groups', groupId, 'recurringExpenses', recurring.id));
  batch.set(
    doc(db, 'groups', groupId, 'activities', generateSafeId('act', 14)),
    buildActivityPayload({
      groupId,
      action: 'recurring_deleted',
      actor,
      targetId: recurring.id,
      targetLabel: recurring.title,
      summary: `${actor.name} đã xóa khoản chi định kỳ "${recurring.title}"`,
    })
  );
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `groups/${groupId}/recurringExpenses/${recurring.id}`);
  }
}

// =========================================================================
// Shared Group Fund (Quỹ chung nhóm — đóng quỹ trước & trừ dần)
// =========================================================================

export async function addGroupFundEntry(
  groupId: string,
  input: {
    type: GroupFundEntryType;
    title: string;
    amount: number;
    memberId: string;
    memberName: string;
    category: ExpenseCategory;
    entryDate: string;
    note: string;
  },
  actor: ActorInfo
): Promise<string> {
  const entryId = generateSafeId('fnd', 14);
  const cleanTitle = sanitizeStr(input.title, SCHEMA_LIMITS.EXPENSE_TITLE_MAX);
  const cleanNote = sanitizeStr(input.note || '', SCHEMA_LIMITS.EXPENSE_NOTE_MAX);
  const amount = Math.round(input.amount);
  const safeActorName = sanitizeStr(actor.name || 'Thành viên', SCHEMA_LIMITS.MEMBER_NAME_MAX) || 'Thành viên';

  const batch = writeBatch(db);
  batch.set(doc(db, 'groups', groupId, 'fundEntries', entryId), {
    groupId,
    type: input.type,
    title: cleanTitle,
    amount,
    memberId: sanitizeStr(input.memberId || '', SCHEMA_LIMITS.MAX_ID_LEN),
    memberName: sanitizeStr(input.memberName || '', SCHEMA_LIMITS.MEMBER_NAME_MAX),
    category: input.category,
    entryDate: sanitizeStr(input.entryDate || new Date().toISOString().slice(0, 10), 30),
    note: cleanNote,
    createdByUid: actor.uid,
    createdByName: safeActorName,
    createdAt: serverTimestamp(),
  });

  const action: ActivityAction =
    input.type === 'contribute' ? 'fund_contributed' : 'fund_spent';
  const summary =
    input.type === 'contribute'
      ? `${safeActorName} ghi nhận ${input.memberName || 'thành viên'} đóng quỹ chung ${formatVND(amount)} (${cleanTitle})`
      : input.type === 'refund'
      ? `${safeActorName} hoàn quỹ ${formatVND(amount)} cho ${input.memberName || 'thành viên'} (${cleanTitle})`
      : `${safeActorName} chi từ quỹ chung ${formatVND(amount)} cho "${cleanTitle}"`;

  batch.set(
    doc(db, 'groups', groupId, 'activities', generateSafeId('act', 14)),
    buildActivityPayload({
      groupId,
      action,
      actor,
      targetId: entryId,
      targetLabel: cleanTitle,
      summary,
    })
  );

  try {
    await batch.commit();
    return entryId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `groups/${groupId}/fundEntries/${entryId}`);
  }
}

export async function deleteGroupFundEntry(
  groupId: string,
  entry: GroupFundEntry,
  actor: ActorInfo
): Promise<void> {
  const batch = writeBatch(db);
  batch.delete(doc(db, 'groups', groupId, 'fundEntries', entry.id));
  batch.set(
    doc(db, 'groups', groupId, 'activities', generateSafeId('act', 14)),
    buildActivityPayload({
      groupId,
      action: 'fund_deleted',
      actor,
      targetId: entry.id,
      targetLabel: entry.title,
      summary: `${actor.name} đã xóa giao dịch quỹ chung "${entry.title}" (${formatVND(entry.amount)})`,
    })
  );
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `groups/${groupId}/fundEntries/${entry.id}`);
  }
}

export async function fetchGroupMembers(groupId: string): Promise<GroupMember[]> {
  try {
    const snap = await getDocs(collection(db, 'groups', groupId, 'members'));
    return snap.docs.map((d) => ({
      ...(d.data() as Omit<GroupMember, 'id'>),
      id: d.id,
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, `groups/${groupId}/members`);
  }
}

export async function fetchGroupTotalExpense(groupId: string): Promise<number> {
  try {
    const snap = await getDoc(doc(db, 'groups', groupId));
    if (!snap.exists()) return 0;
    const raw = snap.data()?.totalExpense;
    return typeof raw === 'number' && Number.isFinite(raw) ? raw : 0;
  } catch {
    return 0;
  }
}



