import type { Timestamp } from 'firebase/firestore';

export type GroupCategory = 'an_uong' | 'du_lich' | 'vui_choi' | 'khac';
export type ExpenseCategory = 'an_uong' | 'di_chuyen' | 'luu_tru' | 'vui_choi' | 'mua_sam' | 'khac';
export type MemberRole = 'owner' | 'editor' | 'tracker' | 'viewer';
export type ShareAccessMode = 'view' | 'track' | 'edit';
export type SplitType = 'equal' | 'percentage';
export type SettlementMethod = 'vietqr' | 'bank_transfer' | 'cash';

export type ActivityAction =
  | 'group_created'
  | 'group_updated'
  | 'expense_created'
  | 'expense_updated'
  | 'expense_deleted'
  | 'settlement_created'
  | 'settlement_deleted'
  | 'member_added'
  | 'member_permissions_updated'
  | 'member_removed'
  | 'member_joined_via_link'
  | 'member_bank_updated'
  | 'share_link_created'
  | 'share_link_revoked'
  | 'qr_reminder_sent'
  | 'debt_created'
  | 'debt_partial_paid'
  | 'debt_paid'
  | 'debt_deleted'
  | 'pending_change_approved'
  | 'pending_change_rejected'
  | 'recurring_created'
  | 'recurring_generated'
  | 'recurring_deleted'
  | 'fund_contributed'
  | 'fund_spent'
  | 'fund_deleted';

export type DebtStatus = 'unpaid' | 'paid';

export interface MemberPermissions {
  canAddExpense: boolean;
  canEditExpense: boolean;
  canDeleteExpense: boolean;
  canSettleDebt: boolean;
  canManageMembers: boolean;
  canCreateShareLink: boolean;
  canViewActivityLog: boolean;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  bankCode: string;
  bankAccount: string;
  bankAccountName: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface UserMembership {
  groupId: string;
  groupName: string;
  category: GroupCategory;
  role: MemberRole;
  joinedAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Group {
  id: string;
  name: string;
  description: string;
  category: GroupCategory;
  currency: 'VND';
  ownerId: string;
  ownerName: string;
  totalExpense: number;
  memberCount: number;
  guestViewEnabled?: boolean;
  guestTrackEnabled?: boolean;
  guestEditEnabled?: boolean;
  requireEditApproval?: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface GroupMember {
  id: string;
  groupId: string;
  name: string;
  linkedUid: string;
  role: MemberRole;
  permissions: MemberPermissions;
  bankCode: string;
  bankAccount: string;
  bankAccountName: string;
  joinToken: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface ExpenseSplit {
  memberId: string;
  memberName: string;
  amount: number;
  percentage: number;
}

export interface Expense {
  id: string;
  groupId: string;
  title: string;
  amount: number;
  category: ExpenseCategory;
  paidByMemberId: string;
  paidByName: string;
  splitType: SplitType;
  splits: ExpenseSplit[];
  note: string;
  expenseDate: string;
  createdByUid: string;
  createdByName: string;
  lastEditedByUid: string;
  lastEditedByName: string;
  editCount: number;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Settlement {
  id: string;
  groupId: string;
  fromMemberId: string;
  fromMemberName: string;
  toMemberId: string;
  toMemberName: string;
  amount: number;
  method: SettlementMethod;
  paidDate?: string;
  note: string;
  recordedByUid: string;
  recordedByName: string;
  createdAt?: Timestamp;
}

export interface DebtPayment {
  id: string;
  amount: number;
  paidDate: string;
  note: string;
  recordedByUid: string;
  recordedByName: string;
}

export interface DebtRecord {
  id: string;
  groupId: string;
  title: string;
  debtorMemberId: string;
  debtorName: string;
  creditorMemberId: string;
  creditorName: string;
  amount: number;
  paidAmount?: number;
  payments?: DebtPayment[];
  dueDate: string;
  note: string;
  status: DebtStatus;
  reminderCount: number;
  createdByUid: string;
  createdByName: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export function getDebtPaidAmount(debt: Pick<DebtRecord, 'amount' | 'paidAmount' | 'status'>): number {
  if (debt.status === 'paid') return debt.amount;
  return Math.max(0, Math.min(debt.amount, Math.round(debt.paidAmount || 0)));
}

export function getDebtRemainingAmount(debt: Pick<DebtRecord, 'amount' | 'paidAmount' | 'status'>): number {
  return Math.max(0, Math.round(debt.amount - getDebtPaidAmount(debt)));
}

export type PersonalDebtDirection = 'they_owe_me' | 'i_owe_them';
export type PersonalDebtStatus = 'open' | 'settled';
export type PersonalDebtEntryType = 'add' | 'subtract';

export type PersonalDebtAddedBy = 'owner' | 'debtor';

export interface PersonalDebtLedger {
  id: string;
  ownerUid: string;
  personName: string;
  direction: PersonalDebtDirection;
  note: string;
  currentBalance: number;
  status: PersonalDebtStatus;
  entryCount: number;
  lastEntrySummary: string;
  shareToken: string;
  allowDebtorAdd?: boolean;
  pendingRequestCount?: number;
  dueDate?: string;
  reminderNote?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export type PersonalDebtPaymentRequestStatus = 'pending' | 'approved' | 'rejected';

export interface PersonalDebtPaymentRequest {
  id: string;
  tokenId: string;
  ownerUid: string;
  ledgerId: string;
  requestType?: PersonalDebtEntryType;
  amount: number;
  entryDate: string;
  note: string;
  status: PersonalDebtPaymentRequestStatus;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface PersonalDebtEntry {
  id: string;
  ledgerId: string;
  ownerUid: string;
  type: PersonalDebtEntryType;
  amount: number;
  entryDate: string;
  note: string;
  balanceAfter: number;
  addedBy?: PersonalDebtAddedBy;
  createdAt?: Timestamp;
}

export interface PersonalDebtSlipEntry {
  id: string;
  type: PersonalDebtEntryType;
  amount: number;
  entryDate: string;
  note: string;
  balanceAfter: number;
  addedBy?: PersonalDebtAddedBy;
}

export interface PersonalDebtSlip {
  tokenId: string;
  ownerUid: string;
  ownerName: string;
  ledgerId: string;
  personName: string;
  direction: PersonalDebtDirection;
  currentBalance: number;
  status: PersonalDebtStatus;
  active: boolean;
  allowDebtorAdd?: boolean;
  bankCode: string;
  bankAccount: string;
  bankAccountName: string;
  recentEntries: PersonalDebtSlipEntry[];
  dueDate?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface ActivityChange {
  field: string;
  before: string;
  after: string;
}

export interface ActivityLog {
  id: string;
  groupId: string;
  action: ActivityAction;
  actorUid: string;
  actorName: string;
  targetId: string;
  targetLabel: string;
  summary: string;
  changes: ActivityChange[];
  createdAt?: Timestamp;
}

export interface ShareLink {
  tokenId: string;
  groupId: string;
  groupName: string;
  groupCategory: GroupCategory;
  accessMode: ShareAccessMode;
  active: boolean;
  createdByUid: string;
  createdByName: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export type PendingChangeType =
  | 'expense_create'
  | 'expense_update'
  | 'expense_delete'
  | 'settlement_create';

export type PendingChangeStatus = 'pending' | 'approved' | 'rejected';

export interface PendingExpensePayload {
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

export interface PendingDeletePayload {
  title: string;
  amount: number;
}

export interface PendingSettlementPayload {
  fromMemberId: string;
  fromMemberName: string;
  toMemberId: string;
  toMemberName: string;
  amount: number;
  method: SettlementMethod;
  note: string;
}

export type PendingChangePayload =
  | PendingExpensePayload
  | PendingDeletePayload
  | PendingSettlementPayload;

export interface PendingGroupChange {
  id: string;
  groupId: string;
  changeType: PendingChangeType;
  status: PendingChangeStatus;
  shareToken: string;
  proposerUid: string;
  proposerName: string;
  targetExpenseId: string;
  summary: string;
  payload: PendingChangePayload;
  reviewedByUid: string;
  reviewedByName: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export type RecurringCadence = 'monthly' | 'weekly';

export interface RecurringExpense {
  id: string;
  groupId: string;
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
  lastGeneratedDate: string;
  active: boolean;
  note: string;
  createdByUid: string;
  createdByName: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export type GroupFundEntryType = 'contribute' | 'spend' | 'refund';

export interface GroupFundEntry {
  id: string;
  groupId: string;
  type: GroupFundEntryType;
  title: string;
  amount: number;
  memberId: string;
  memberName: string;
  category: ExpenseCategory;
  entryDate: string;
  note: string;
  createdByUid: string;
  createdByName: string;
  createdAt?: Timestamp;
}

// =========================================================================
// Validation Limits (Synchronized verbatim with firebase-blueprint.json)
// =========================================================================

export const SCHEMA_LIMITS = {
  ID_PATTERN: /^[a-zA-Z0-9_-]+$/,
  MAX_ID_LEN: 128,
  GROUP_NAME_MAX: 100,
  GROUP_DESC_MAX: 300,
  MEMBER_NAME_MAX: 80,
  BANK_CODE_MAX: 30,
  BANK_ACCOUNT_MAX: 40,
  BANK_ACCOUNT_NAME_MAX: 80,
  EXPENSE_TITLE_MAX: 120,
  EXPENSE_NOTE_MAX: 300,
  EXPENSE_AMOUNT_MAX: 10_000_000_000,
  SETTLEMENT_NOTE_MAX: 200,
  ACTIVITY_SUMMARY_MAX: 300,
  ACTIVITY_LABEL_MAX: 140,
  MAX_MEMBERS: 50,
  MAX_CHANGES: 20,
} as const;

export function sanitizeStr(value: string, maxLen: number): string {
  return value.trim().slice(0, maxLen);
}

export function getPermissionsForRole(role: MemberRole): MemberPermissions {
  switch (role) {
    case 'owner':
      return {
        canAddExpense: true,
        canEditExpense: true,
        canDeleteExpense: true,
        canSettleDebt: true,
        canManageMembers: true,
        canCreateShareLink: true,
        canViewActivityLog: true,
      };
    case 'editor':
      return {
        canAddExpense: true,
        canEditExpense: true,
        canDeleteExpense: false,
        canSettleDebt: true,
        canManageMembers: false,
        canCreateShareLink: false,
        canViewActivityLog: true,
      };
    case 'tracker':
      return {
        canAddExpense: false,
        canEditExpense: false,
        canDeleteExpense: false,
        canSettleDebt: false,
        canManageMembers: false,
        canCreateShareLink: false,
        canViewActivityLog: true,
      };
    case 'viewer':
    default:
      return {
        canAddExpense: false,
        canEditExpense: false,
        canDeleteExpense: false,
        canSettleDebt: false,
        canManageMembers: false,
        canCreateShareLink: false,
        canViewActivityLog: false,
      };
  }
}

export function roleFromShareMode(mode: ShareAccessMode): MemberRole {
  if (mode === 'edit') return 'editor';
  if (mode === 'track') return 'tracker';
  return 'viewer';
}

export const GROUP_CATEGORY_LABELS: Record<GroupCategory, string> = {
  an_uong: 'Ăn uống · Liên hoan',
  du_lich: 'Du lịch · Nghỉ dưỡng',
  vui_choi: 'Ăn chơi · Giải trí',
  khac: 'Khác',
};

export const EXPENSE_CATEGORY_LABELS: Record<ExpenseCategory, string> = {
  an_uong: 'Ăn uống',
  di_chuyen: 'Di chuyển',
  luu_tru: 'Lưu trú',
  vui_choi: 'Vui chơi',
  mua_sam: 'Mua sắm',
  khac: 'Khác',
};

export const ROLE_LABELS: Record<MemberRole, string> = {
  owner: 'Người tạo',
  editor: 'Chỉnh sửa',
  tracker: 'Theo dõi',
  viewer: 'Chỉ xem',
};

export const SHARE_MODE_LABELS: Record<ShareAccessMode, { label: string; desc: string }> = {
  view: {
    label: 'Chỉ xem',
    desc: 'Xem tổng chi tiêu, công nợ và mã VietQR ngay lập tức — không cần đăng nhập tài khoản.',
  },
  track: {
    label: 'Theo dõi',
    desc: 'Theo dõi trực tiếp mọi thay đổi, nhận thông báo tức thì và xem lịch sử hoạt động — không cần đăng nhập.',
  },
  edit: {
    label: 'Chỉnh sửa',
    desc: 'Không cần đăng nhập — được đề xuất thêm, sửa, xóa khoản chi và báo thanh toán, mọi thay đổi chờ trưởng nhóm duyệt.',
  },
};

export const PERMISSION_DESCRIPTIONS: {
  key: keyof MemberPermissions;
  label: string;
  desc: string;
}[] = [
  { key: 'canAddExpense', label: 'Thêm khoản chi', desc: 'Tạo khoản chi mới và chia tiền cho nhóm' },
  { key: 'canEditExpense', label: 'Sửa khoản chi', desc: 'Chỉnh sửa khoản chi hiện có (tự lưu dấu vết)' },
  { key: 'canDeleteExpense', label: 'Xóa khoản chi', desc: 'Xóa khoản chi hoặc bản ghi thanh toán' },
  { key: 'canSettleDebt', label: 'Thanh toán & Nhắc nợ', desc: 'Xác nhận đã chuyển khoản và gửi nhắc nợ QR' },
  { key: 'canManageMembers', label: 'Quản lý thành viên', desc: 'Thêm/xóa thành viên và điều chỉnh phân quyền' },
  { key: 'canCreateShareLink', label: 'Tạo link chia sẻ', desc: 'Tạo hoặc thu hồi link mời Chỉ xem / Theo dõi / Chỉnh sửa' },
  { key: 'canViewActivityLog', label: 'Xem lịch sử hoạt động', desc: 'Theo dõi nhật ký thao tác và dấu vết chỉnh sửa' },
];
