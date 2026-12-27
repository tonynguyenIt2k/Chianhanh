import { useEffect, useMemo, useState } from 'react';
import {
  collection,
  limit,
  onSnapshot,
  orderBy,
  query,
} from 'firebase/firestore';
import { db, handleFirestoreError, isTransientNetworkError, OperationType } from '../lib/firebase';
import { useApp } from '../contexts/AppContext';
import { computeRunningEntries } from '../lib/personalDebtService';
import type { PersonalDebtEntry, PersonalDebtLedger } from '../types/models';

export function usePersonalDebts() {
  const { user, authReady } = useApp();
  const uid = user?.uid;

  const [ledgers, setLedgers] = useState<PersonalDebtLedger[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!authReady || !uid) {
      setLedgers([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    const path = `users/${uid}/personalDebts`;
    const q = query(
      collection(db, 'users', uid, 'personalDebts'),
      orderBy('updatedAt', 'desc'),
      limit(100)
    );

    const unsub = onSnapshot(
      q,
      (snap) => {
        setLedgers(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<PersonalDebtLedger, 'id'>),
          }))
        );
        setLoading(false);
      },
      (err) => {
        setLoading(false);
        if (isTransientNetworkError(err)) return;
        handleFirestoreError(err, OperationType.LIST, path);
      }
    );

    return unsub;
  }, [authReady, uid]);

  return { ledgers, loading };
}

export function usePersonalDebtEntries(ledgerId: string | null) {
  const { user, authReady } = useApp();
  const uid = user?.uid;

  const [rawEntries, setRawEntries] = useState<PersonalDebtEntry[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!authReady || !uid || !ledgerId) {
      setRawEntries([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    const path = `users/${uid}/personalDebts/${ledgerId}/entries`;
    const q = query(
      collection(db, 'users', uid, 'personalDebts', ledgerId, 'entries'),
      orderBy('entryDate', 'asc'),
      limit(200)
    );

    const unsub = onSnapshot(
      q,
      (snap) => {
        setRawEntries(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<PersonalDebtEntry, 'id'>),
          }))
        );
        setLoading(false);
      },
      (err) => {
        setLoading(false);
        if (isTransientNetworkError(err)) return;
        handleFirestoreError(err, OperationType.LIST, path);
      }
    );

    return unsub;
  }, [authReady, uid, ledgerId]);

  const { ordered, finalBalance } = useMemo(
    () => computeRunningEntries(rawEntries),
    [rawEntries]
  );

  return { entries: ordered, computedBalance: finalBalance, loading };
}
