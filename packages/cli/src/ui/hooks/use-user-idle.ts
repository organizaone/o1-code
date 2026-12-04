/**
 * Copyright 2026 o1-code contributors
 * SPDX-License-Identifier: GPL-3.0-only
 */

import { useEffect, useRef, useState } from 'react';
import { useKeypress } from './useKeypress.js';

/**
 * True once the user has pressed no key for `idleMs` while nothing was busy.
 * A key or a busy spell ends it at once. One timer, re-armed on activity: an
 * idle terminal schedules nothing after it turns idle.
 */
export function useUserIdle(idleMs: number, busy: boolean): boolean {
  const [idle, setIdle] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const arm = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      timer.current = undefined;
      setIdle(true);
    }, idleMs);
    timer.current.unref?.();
  };

  useEffect(() => {
    if (busy) {
      if (timer.current) clearTimeout(timer.current);
      timer.current = undefined;
      setIdle(false);
      return;
    }
    arm();
    return () => {
      if (timer.current) clearTimeout(timer.current);
      timer.current = undefined;
    };
    // `arm` reads only refs and the stable setter.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [busy, idleMs]);

  useKeypress(
    () => {
      setIdle(false);
      if (!busy) arm();
    },
    { isActive: true },
  );

  return idle;
}
