'use client';

import { useCallback, useEffect, useState } from 'react';
import { EMPTY_PROGRESS, PROGRESS_KEY, parseProgress, type QuestProgress } from './progress';

/** Reads and writes guest progress; stays in sync across tabs. Renders EMPTY_PROGRESS on the server. */
export function useQuestProgress() {
  const [progress, setProgress] = useState<QuestProgress>(EMPTY_PROGRESS);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const read = () => {
      try {
        setProgress(parseProgress(window.localStorage.getItem(PROGRESS_KEY)));
      } catch {
        setProgress(EMPTY_PROGRESS);
      }
    };
    read();
    setReady(true);
    const onStorage = (event: StorageEvent) => {
      if (event.key === PROGRESS_KEY) read();
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const update = useCallback((change: (current: QuestProgress) => QuestProgress) => {
    setProgress((current) => {
      const next = change(current);
      if (next !== current) {
        try {
          window.localStorage.setItem(PROGRESS_KEY, JSON.stringify(next));
        } catch {
          /* private mode or storage full: progress just isn't kept */
        }
      }
      return next;
    });
  }, []);

  return { progress, ready, update };
}
