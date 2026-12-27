import type { Expense, ExpenseSplit, GroupMember, Settlement } from '../types/models';

export interface MemberBalance {
  memberId: string;
  memberName: string;
  totalPaid: number;
  totalShare: number;
  settledOut: number;
  settledIn: number;
  netBalance: number; // > 0 means others owe them; < 0 means they owe others
}

export interface DebtTransfer {
  fromMemberId: string;
  fromMemberName: string;
  toMemberId: string;
  toMemberName: string;
  amount: number;
}

export function formatVND(amount: number): string {
  const rounded = Math.round(amount);
  return new Intl.NumberFormat('vi-VN').format(rounded) + ' ₫';
}

export function formatCompactVND(amount: number): string {
  const abs = Math.abs(amount);
  const sign = amount < 0 ? '-' : '';
  if (abs >= 1_000_000_000) {
    return `${sign}${(abs / 1_000_000_000).toFixed(1).replace(/\.0$/, '')} tỷ`;
  }
  if (abs >= 1_000_000) {
    return `${sign}${(abs / 1_000_000).toFixed(2).replace(/\.?0+$/, '')} tr`;
  }
  if (abs >= 1_000) {
    return `${sign}${Math.round(abs / 1_000)}k`;
  }
  return `${sign}${Math.round(abs)} ₫`;
}

/**
 * Automatically splits totalAmount evenly among participants, ensuring sum(splits) === totalAmount.
 */
export function computeEqualSplits(
  totalAmount: number,
  participants: { id: string; name: string }[]
): ExpenseSplit[] {
  if (participants.length === 0) return [];
  const total = Math.round(totalAmount);
  const baseShare = Math.floor(total / participants.length);
  const remainder = total - baseShare * participants.length;
  const basePct = Number((100 / participants.length).toFixed(2));

  return participants.map((p, index) => {
    const amount = baseShare + (index < remainder ? 1 : 0);
    const percentage =
      index === participants.length - 1
        ? Number((100 - basePct * (participants.length - 1)).toFixed(2))
        : basePct;
    return {
      memberId: p.id,
      memberName: p.name,
      amount,
      percentage: Math.max(0, Math.min(100, percentage)),
    };
  });
}

/**
 * Splits totalAmount strictly according to each member's percentage contribution.
 */
export function computePercentageSplits(
  totalAmount: number,
  entries: { memberId: string; memberName: string; percentage: number }[]
): ExpenseSplit[] {
  const active = entries.filter((e) => e.percentage > 0);
  if (active.length === 0) return [];

  const total = Math.round(totalAmount);
  let running = 0;

  return active.map((entry, idx) => {
    const isLast = idx === active.length - 1;
    const rawAmount = isLast ? total - running : Math.round((total * entry.percentage) / 100);
    const safeAmount = Math.max(0, rawAmount);
    running += safeAmount;
    return {
      memberId: entry.memberId,
      memberName: entry.memberName,
      amount: safeAmount,
      percentage: Number(entry.percentage.toFixed(2)),
    };
  });
}

/**
 * Computes net balance for every member across all expenses and recorded settlements.
 */
export function calculateMemberBalances(
  members: GroupMember[],
  expenses: Expense[],
  settlements: Settlement[]
): MemberBalance[] {
  const map = new Map<string, MemberBalance>();

  for (const m of members) {
    map.set(m.id, {
      memberId: m.id,
      memberName: m.name,
      totalPaid: 0,
      totalShare: 0,
      settledOut: 0,
      settledIn: 0,
      netBalance: 0,
    });
  }

  const ensureEntry = (id: string, name: string): MemberBalance => {
    let entry = map.get(id);
    if (!entry) {
      entry = {
        memberId: id,
        memberName: name,
        totalPaid: 0,
        totalShare: 0,
        settledOut: 0,
        settledIn: 0,
        netBalance: 0,
      };
      map.set(id, entry);
    }
    return entry;
  };

  for (const exp of expenses) {
    const payer = ensureEntry(exp.paidByMemberId, exp.paidByName);
    payer.totalPaid += exp.amount;

    const splitCount = exp.splits.length;
    if (splitCount === 0) continue;

    if (exp.splitType === 'equal') {
      const exactShare = exp.amount / splitCount;
      for (const s of exp.splits) {
        const target = ensureEntry(s.memberId, s.memberName);
        target.totalShare += exactShare;
      }
    } else if (exp.splitType === 'percentage') {
      const pctSum = exp.splits.reduce((sum, s) => sum + s.percentage, 0);
      const useExactPct = Math.abs(pctSum - 100) < 0.05;
      for (const s of exp.splits) {
        const target = ensureEntry(s.memberId, s.memberName);
        target.totalShare += useExactPct ? (exp.amount * s.percentage) / 100 : s.amount;
      }
    } else {
      for (const s of exp.splits) {
        const target = ensureEntry(s.memberId, s.memberName);
        target.totalShare += s.amount;
      }
    }
  }

  for (const st of settlements) {
    const from = ensureEntry(st.fromMemberId, st.fromMemberName);
    const to = ensureEntry(st.toMemberId, st.toMemberName);
    from.settledOut += st.amount;
    to.settledIn += st.amount;
  }

  const results: MemberBalance[] = [];
  for (const b of map.values()) {
    const rawNet = b.totalPaid - b.totalShare + b.settledOut - b.settledIn;
    b.totalShare = Math.round(b.totalShare);
    const roundedNet = Math.round(rawNet);
    b.netBalance = Math.abs(roundedNet) <= 1 ? 0 : roundedNet;
    results.push(b);
  }

  return results.sort((a, b) => b.netBalance - a.netBalance);
}

/**
 * Greedy minimum-transfer debt simplification algorithm.
 */
export function simplifyDebts(balances: MemberBalance[]): DebtTransfer[] {
  const debtors = balances
    .filter((b) => b.netBalance < -1)
    .map((b) => ({ ...b, remaining: Math.abs(b.netBalance) }))
    .sort((a, b) => b.remaining - a.remaining);

  const creditors = balances
    .filter((b) => b.netBalance > 1)
    .map((b) => ({ ...b, remaining: b.netBalance }))
    .sort((a, b) => b.remaining - a.remaining);

  const transfers: DebtTransfer[] = [];
  let i = 0;
  let j = 0;

  while (i < debtors.length && j < creditors.length) {
    const debtor = debtors[i];
    const creditor = creditors[j];
    const transferAmt = Math.min(debtor.remaining, creditor.remaining);

    if (transferAmt > 0) {
      transfers.push({
        fromMemberId: debtor.memberId,
        fromMemberName: debtor.memberName,
        toMemberId: creditor.memberId,
        toMemberName: creditor.memberName,
        amount: Math.round(transferAmt),
      });
    }

    debtor.remaining -= transferAmt;
    creditor.remaining -= transferAmt;

    if (debtor.remaining <= 1) i++;
    if (creditor.remaining <= 1) j++;
  }

  return transfers;
}
