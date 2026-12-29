import { useEffect, useMemo, useRef, useState } from 'react';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, isTransientNetworkError, OperationType } from '../lib/firebase';
import { useApp } from '../contexts/AppContext';
import {
  getPermissionsForRole,
  type ActivityLog,
  type DebtRecord,
  type Expense,
  type Group,
  type GroupFundEntry,
  type GroupMember,
  type MemberPermissions,
  type PendingGroupChange,
  type RecurringExpense,
  type Settlement,
  type ShareLink,
  type UserMembership,
} from '../types/models';

export interface LiveNotification {
  id: string;
  summary: string;
  actorName: string;
  action: string;
  targetId: string;
  createdAtMs: number;
  read: boolean;
}

export interface GuestAccessConfig {
  mode: 'view' | 'track' | 'edit';
  tokenId: string;
}

export function useMemberships() {
  const { user, authReady } = useApp();
  const [memberships, setMemberships] = useState<UserMembership[]>([]);
  const [loading, setLoading] = useState(true);

  const uid = user?.uid;

  useEffect(() => {
    if (!authReady || !uid) {
      setMemberships([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    const path = `users/${uid}/memberships`;
    const q = query(
      collection(db, 'users', uid, 'memberships'),
      orderBy('updatedAt', 'desc'),
      limit(40)
    );

    const unsubscribe = onSnapshot(
      q,
      (snap) => {
        const items: UserMembership[] = snap.docs.map((d) => d.data() as UserMembership);
        setMemberships(items);
        setLoading(false);
      },
      (err) => {
        setLoading(false);
        if (isTransientNetworkError(err)) return;
        handleFirestoreError(err, OperationType.LIST, path);
      }
    );

    return unsubscribe;
  }, [authReady, uid]);

  return { memberships, loading };
}

export function useGroupWorkspace(
  groupId: string | null,
  guestAccess: GuestAccessConfig | null = null
) {
  const { user, authReady, pushToast } = useApp();
  const uid = user?.uid;
  const isGuestMode = !uid && Boolean(guestAccess);
  const canSubscribe = authReady && Boolean(groupId) && (Boolean(uid) || Boolean(guestAccess));

  const [group, setGroup] = useState<Group | null>(null);
  const [members, setMembers] = useState<GroupMember[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [settlements, setSettlements] = useState<Settlement[]>([]);
  const [debts, setDebts] = useState<DebtRecord[]>([]);
  const [activities, setActivities] = useState<ActivityLog[]>([]);
  const [shareLinks, setShareLinks] = useState<ShareLink[]>([]);
  const [pendingChanges, setPendingChanges] = useState<PendingGroupChange[]>([]);
  const [recurringExpenses, setRecurringExpenses] = useState<RecurringExpense[]>([]);
  const [fundEntries, setFundEntries] = useState<GroupFundEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [accessDenied, setAccessDenied] = useState(false);
  const [notifications, setNotifications] = useState<LiveNotification[]>([]);
  const [browserAlertsEnabled, setBrowserAlertsEnabled] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('chianhanh_browser_alerts');
      if (typeof window !== 'undefined' && window.ChiaNhanhAndroid?.hasNotificationPermission) {
        if (saved === 'false') return false;
        return Boolean(window.ChiaNhanhAndroid.hasNotificationPermission());
      }
      return saved === 'true';
    } catch {
      return false;
    }
  });

  const seenActivityIdsRef = useRef<Set<string>>(new Set());
  const activitiesBootstrappedRef = useRef(false);
  const seenExpenseVersionsRef = useRef<Map<string, number>>(new Map());
  const expensesBootstrappedRef = useRef(false);
  const groupNameRef = useRef<string>('');
  groupNameRef.current = group?.name || '';

  // Reset refs when switching groups or modes
  useEffect(() => {
    seenActivityIdsRef.current = new Set();
    activitiesBootstrappedRef.current = false;
    seenExpenseVersionsRef.current = new Map();
    expensesBootstrappedRef.current = false;
    setAccessDenied(false);
    setNotifications([]);
  }, [groupId, guestAccess?.tokenId]);

  // 0. Live monitor the guest share link so revoking immediately ends guest session
  useEffect(() => {
    if (!isGuestMode || !guestAccess?.tokenId) return;
    const ref = doc(db, 'shareLinks', guestAccess.tokenId);
    const unsub = onSnapshot(
      ref,
      (snap) => {
        if (!snap.exists()) {
          setAccessDenied(true);
          return;
        }
        const data = snap.data() as ShareLink;
        if (!data.active) {
          setAccessDenied(true);
        }
      },
      (err) => {
        if (err.code === 'permission-denied') {
          setAccessDenied(true);
        }
      }
    );
    return unsub;
  }, [isGuestMode, guestAccess?.tokenId]);

  const myMember = useMemo(() => {
    if (!uid) return null;
    return members.find((m) => m.id === uid || m.linkedUid === uid) || null;
  }, [members, uid]);

  const myPermissions: MemberPermissions = useMemo(() => {
    if (isGuestMode && guestAccess) {
      if (guestAccess.mode === 'edit') {
        return {
          canAddExpense: true,
          canEditExpense: true,
          canDeleteExpense: true,
          canSettleDebt: true,
          canManageMembers: false,
          canCreateShareLink: false,
          canViewActivityLog: true,
        };
      }
      return getPermissionsForRole(guestAccess.mode === 'track' ? 'tracker' : 'viewer');
    }
    if (!myMember) return getPermissionsForRole('viewer');
    if (myMember.role === 'owner') return getPermissionsForRole('owner');
    return myMember.permissions;
  }, [isGuestMode, guestAccess, myMember]);

  const isOwnerUser = Boolean(
    !isGuestMode &&
      uid &&
      (myMember?.role === 'owner' || (group && group.ownerId === uid))
  );

  // No-login guests ALWAYS require owner approval; signed-in non-owners require approval when group setting is ON (default true)
  const requiresApproval = Boolean(
    isGuestMode || (!isOwnerUser && (group?.requireEditApproval ?? true))
  );

  const canViewActivityLog = Boolean(
    (isGuestMode && (guestAccess?.mode === 'track' || guestAccess?.mode === 'edit')) ||
      (myMember && (myMember.role === 'owner' || myMember.permissions.canViewActivityLog))
  );
  const canCreateShareLink = Boolean(
    !isGuestMode &&
      myMember &&
      (myMember.role === 'owner' || myMember.permissions.canCreateShareLink)
  );

  // 1. Subscribe to group document
  useEffect(() => {
    if (!canSubscribe || !groupId) {
      setGroup(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    const ref = doc(db, 'groups', groupId);
    const unsub = onSnapshot(
      ref,
      (snap) => {
        if (snap.exists()) {
          setGroup({ id: snap.id, ...(snap.data() as Omit<Group, 'id'>) });
          setAccessDenied(false);
        } else {
          setGroup(null);
        }
        setLoading(false);
      },
      (err) => {
        setLoading(false);
        if (err.code === 'permission-denied') {
          setAccessDenied(true);
          return;
        }
        if (isTransientNetworkError(err)) return;
        handleFirestoreError(err, OperationType.GET, `groups/${groupId}`);
      }
    );
    return unsub;
  }, [canSubscribe, groupId]);

  // 2. Subscribe to members subcollection
  useEffect(() => {
    if (!canSubscribe || !groupId) {
      setMembers([]);
      return;
    }
    const q = query(
      collection(db, 'groups', groupId, 'members'),
      orderBy('createdAt', 'asc'),
      limit(50)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        setMembers(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<GroupMember, 'id'>),
          }))
        );
      },
      (err) => {
        if (err.code === 'permission-denied') {
          setAccessDenied(true);
          return;
        }
        if (isTransientNetworkError(err)) return;
        handleFirestoreError(err, OperationType.LIST, `groups/${groupId}/members`);
      }
    );
    return unsub;
  }, [canSubscribe, groupId]);

  // 3. Subscribe to expenses subcollection
  useEffect(() => {
    if (!canSubscribe || !groupId) {
      setExpenses([]);
      return;
    }
    const q = query(
      collection(db, 'groups', groupId, 'expenses'),
      orderBy('createdAt', 'desc'),
      limit(120)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list: Expense[] = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<Expense, 'id'>),
        }));
        setExpenses(list);

        if (!expensesBootstrappedRef.current) {
          list.forEach((e) => seenExpenseVersionsRef.current.set(e.id, e.editCount));
          expensesBootstrappedRef.current = true;
        } else if (!canViewActivityLog) {
          snap.docChanges().forEach((change) => {
            const data = change.doc.data() as Omit<Expense, 'id'>;
            const prevEdit = seenExpenseVersionsRef.current.get(change.doc.id);
            if (change.type === 'added' && prevEdit === undefined) {
              seenExpenseVersionsRef.current.set(change.doc.id, data.editCount);
              pushToast({
                title: 'Khoản chi mới vừa được thêm',
                description: `${data.title} · ${data.paidByName}`,
                tone: 'info',
              });
            } else if (change.type === 'modified' && prevEdit !== data.editCount) {
              seenExpenseVersionsRef.current.set(change.doc.id, data.editCount);
              pushToast({
                title: 'Khoản chi vừa được chỉnh sửa',
                description: `${data.title} · cập nhật bởi ${data.lastEditedByName}`,
                tone: 'info',
              });
            }
          });
        }
      },
      (err) => {
        if (err.code === 'permission-denied' || isTransientNetworkError(err)) return;
        handleFirestoreError(err, OperationType.LIST, `groups/${groupId}/expenses`);
      }
    );
    return unsub;
  }, [canSubscribe, groupId, canViewActivityLog, pushToast]);

  // 4. Subscribe to settlements subcollection
  useEffect(() => {
    if (!canSubscribe || !groupId) {
      setSettlements([]);
      return;
    }
    const q = query(
      collection(db, 'groups', groupId, 'settlements'),
      orderBy('createdAt', 'desc'),
      limit(100)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        setSettlements(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<Settlement, 'id'>),
          }))
        );
      },
      (err) => {
        if (err.code === 'permission-denied' || isTransientNetworkError(err)) return;
        handleFirestoreError(err, OperationType.LIST, `groups/${groupId}/settlements`);
      }
    );
    return unsub;
  }, [canSubscribe, groupId]);

  // 4b. Subscribe to direct debts (Ghi nợ) subcollection
  useEffect(() => {
    if (!canSubscribe || !groupId) {
      setDebts([]);
      return;
    }
    const q = query(
      collection(db, 'groups', groupId, 'debts'),
      orderBy('createdAt', 'desc'),
      limit(100)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        setDebts(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<DebtRecord, 'id'>),
          }))
        );
      },
      (err) => {
        if (err.code === 'permission-denied' || isTransientNetworkError(err)) return;
        handleFirestoreError(err, OperationType.LIST, `groups/${groupId}/debts`);
      }
    );
    return unsub;
  }, [canSubscribe, groupId]);

  // 5. Subscribe to activities subcollection (Live audit trail + Instant notifications for members & no-login trackers)
  useEffect(() => {
    if (!canSubscribe || !groupId || !canViewActivityLog) {
      setActivities([]);
      return;
    }
    const q = query(
      collection(db, 'groups', groupId, 'activities'),
      orderBy('createdAt', 'desc'),
      limit(120)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list: ActivityLog[] = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<ActivityLog, 'id'>),
        }));
        setActivities(list);

        if (!activitiesBootstrappedRef.current) {
          list.forEach((a) => seenActivityIdsRef.current.add(a.id));
          activitiesBootstrappedRef.current = true;
          return;
        }

        const freshEntries: LiveNotification[] = [];
        for (const item of list) {
          if (!seenActivityIdsRef.current.has(item.id)) {
            seenActivityIdsRef.current.add(item.id);
            const isFromOther = !uid || item.actorUid !== uid;
            freshEntries.push({
              id: item.id,
              summary: item.summary,
              actorName: item.actorName,
              action: item.action,
              targetId: item.targetId,
              createdAtMs: item.createdAt?.toMillis() || Date.now(),
              read: !isFromOther,
            });

            if (isFromOther) {
              pushToast({
                title: `Cập nhật mới từ ${item.actorName}`,
                description: item.summary,
                tone: 'info',
              });

              if (browserAlertsEnabled) {
                if (typeof window !== 'undefined' && window.ChiaNhanhAndroid?.showNativeNotification) {
                  try {
                    window.ChiaNhanhAndroid.showNativeNotification(
                      `ChiaNhanh · ${groupNameRef.current || 'Cập nhật nhóm'}`,
                      item.summary,
                      'mode=group'
                    );
                  } catch {
                    // ignore native notification errors
                  }
                } else if (
                  typeof Notification !== 'undefined' &&
                  Notification.permission === 'granted'
                ) {
                  try {
                    new Notification('ChiaNhanh · Thay đổi dữ liệu', {
                      body: item.summary,
                    });
                  } catch {
                    // ignore notification errors in restricted iframes
                  }
                }
              }
            }
          }
        }

        if (freshEntries.length > 0) {
          setNotifications((prev) => [...freshEntries, ...prev].slice(0, 30));
        }
      },
      (err) => {
        if (err.code === 'permission-denied' || isTransientNetworkError(err)) return;
        handleFirestoreError(err, OperationType.LIST, `groups/${groupId}/activities`);
      }
    );
    return unsub;
  }, [canSubscribe, uid, groupId, canViewActivityLog, browserAlertsEnabled, pushToast]);

  // 6. Subscribe to creator's shareLinks for this group (authenticated managers only)
  useEffect(() => {
    if (!authReady || !uid || !groupId || !canCreateShareLink) {
      setShareLinks([]);
      return;
    }
    const q = query(
      collection(db, 'shareLinks'),
      where('createdByUid', '==', uid),
      limit(50)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as ShareLink)
          .filter((l) => l.groupId === groupId)
          .sort((a, b) => (b.createdAt?.toMillis() || 0) - (a.createdAt?.toMillis() || 0));
        setShareLinks(list);
      },
      (err) => {
        if (err.code === 'permission-denied' || isTransientNetworkError(err)) return;
        handleFirestoreError(err, OperationType.LIST, 'shareLinks');
      }
    );
    return unsub;
  }, [authReady, uid, groupId, canCreateShareLink]);

  // 7. Subscribe to pendingChanges approval queue
  useEffect(() => {
    const canReadPending =
      canSubscribe &&
      Boolean(groupId) &&
      (!isGuestMode || guestAccess?.mode === 'edit');
    if (!canReadPending || !groupId) {
      setPendingChanges([]);
      return;
    }
    const q = query(
      collection(db, 'groups', groupId, 'pendingChanges'),
      orderBy('createdAt', 'desc'),
      limit(60)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        setPendingChanges(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<PendingGroupChange, 'id'>),
          }))
        );
      },
      (err) => {
        if (err.code === 'permission-denied' || isTransientNetworkError(err)) return;
        handleFirestoreError(err, OperationType.LIST, `groups/${groupId}/pendingChanges`);
      }
    );
    return unsub;
  }, [canSubscribe, groupId, isGuestMode, guestAccess?.mode]);

  // 8. Subscribe to recurringExpenses subcollection
  useEffect(() => {
    if (!canSubscribe || !groupId) {
      setRecurringExpenses([]);
      return;
    }
    const q = query(
      collection(db, 'groups', groupId, 'recurringExpenses'),
      orderBy('createdAt', 'desc'),
      limit(40)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        setRecurringExpenses(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<RecurringExpense, 'id'>),
          }))
        );
      },
      (err) => {
        if (err.code === 'permission-denied' || isTransientNetworkError(err)) return;
        handleFirestoreError(err, OperationType.LIST, `groups/${groupId}/recurringExpenses`);
      }
    );
    return unsub;
  }, [canSubscribe, groupId]);

  // 9. Subscribe to fundEntries (Shared Group Fund) subcollection
  useEffect(() => {
    if (!canSubscribe || !groupId) {
      setFundEntries([]);
      return;
    }
    const q = query(
      collection(db, 'groups', groupId, 'fundEntries'),
      orderBy('createdAt', 'desc'),
      limit(120)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        setFundEntries(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<GroupFundEntry, 'id'>),
          }))
        );
      },
      (err) => {
        if (err.code === 'permission-denied' || isTransientNetworkError(err)) return;
        handleFirestoreError(err, OperationType.LIST, `groups/${groupId}/fundEntries`);
      }
    );
    return unsub;
  }, [canSubscribe, groupId]);

  const markAllNotificationsRead = () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  };

  const toggleBrowserAlerts = async () => {
    if (browserAlertsEnabled) {
      setBrowserAlertsEnabled(false);
      try {
        localStorage.setItem('chianhanh_browser_alerts', 'false');
      } catch {
        // ignore
      }
      pushToast({
        title: 'Đã tắt thông báo',
        description: 'Bạn vẫn có thể xem cập nhật trong biểu tượng chuông.',
        tone: 'info',
      });
      return;
    }

    // Real native Android app notifications via NotificationManager
    if (typeof window !== 'undefined' && window.ChiaNhanhAndroid?.requestNotificationPermission) {
      const finishNativeGrant = (granted: boolean) => {
        if (granted) {
          setBrowserAlertsEnabled(true);
          try {
            localStorage.setItem('chianhanh_browser_alerts', 'true');
          } catch {
            // ignore
          }
          try {
            window.ChiaNhanhAndroid?.showNativeNotification?.(
              'ChiaNhanh · Đã bật thông báo',
              'Mọi khoản chi mới và thay đổi trong nhóm sẽ báo trực tiếp trên điện thoại.',
              'mode=group'
            );
          } catch {
            // ignore
          }
          pushToast({
            title: 'Đã bật thông báo ứng dụng',
            description: 'Thông báo sẽ hiện trực tiếp trên thanh trạng thái điện thoại.',
            tone: 'success',
          });
        } else {
          pushToast({
            title: 'Chưa cấp quyền thông báo',
            description: 'Hãy bật quyền thông báo cho ChiaNhanh trong Cài đặt ứng dụng Android.',
            tone: 'warning',
          });
        }
      };

      if (window.ChiaNhanhAndroid.hasNotificationPermission?.()) {
        finishNativeGrant(true);
        return;
      }

      window.__onChiaNhanhNotifPermission = (granted: boolean) => {
        delete window.__onChiaNhanhNotifPermission;
        finishNativeGrant(granted);
      };
      window.ChiaNhanhAndroid.requestNotificationPermission();
      return;
    }

    if (typeof Notification === 'undefined') {
      pushToast({
        title: 'Thiết bị chưa hỗ trợ thông báo hệ thống',
        description: 'Bạn vẫn nhận thông báo tức thì ngay trên màn hình ứng dụng.',
        tone: 'warning',
      });
      return;
    }
    const result = await Notification.requestPermission();
    if (result === 'granted') {
      setBrowserAlertsEnabled(true);
      try {
        localStorage.setItem('chianhanh_browser_alerts', 'true');
      } catch {
        // ignore
      }
      pushToast({
        title: 'Đã bật thông báo',
        description: 'Mọi thay đổi trong nhóm sẽ báo ngay lập tức.',
        tone: 'success',
      });
    } else {
      pushToast({
        title: 'Chưa cấp quyền thông báo',
        description: 'Thông báo tức thì trong ứng dụng vẫn hoạt động bình thường.',
        tone: 'warning',
      });
    }
  };

  const pendingApprovalList = useMemo(
    () => pendingChanges.filter((c) => c.status === 'pending'),
    [pendingChanges]
  );

  return {
    group,
    members,
    expenses,
    settlements,
    debts,
    activities,
    shareLinks,
    pendingChanges,
    pendingApprovalList,
    pendingApprovalCount: pendingApprovalList.length,
    recurringExpenses,
    fundEntries,
    myMember,
    myPermissions,
    isGuestMode,
    requiresApproval,
    loading,
    accessDenied,
    notifications,
    unreadCount: notifications.filter((n) => !n.read).length,
    markAllNotificationsRead,
    browserAlertsEnabled,
    toggleBrowserAlerts,
  };
}
