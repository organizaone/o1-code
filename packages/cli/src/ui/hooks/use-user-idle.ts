/**
 * Copyright 2026 o1-code contributors
 * SPDX-License-Identifier: GPL-3.0-only
 */

import { useEffect, useRef, useState } from 'react';
import { useKeypressContext } from '../contexts/KeypressContext.js';
import { useKeypress } from './useKeypress.js';

/**
 * True once the user has pressed no key and used no mouse for `idleMs` while
 * nothing was busy. Input or a busy spell ends it at once. One timer,
 * re-armed on activity: an idle terminal schedules nothing after it turns
 * idle.
 */
export function useUserIdle(idleMs: number, busy: boolean): boolean {
  const [idle, setIdle] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const busyRef = useRef(busy);
  busyRef.current = busy;
  const { subscribeMouse, unsubscribeMouse } = useKeypressContext();

  const arm = useRef(() => {});
  arm.current = () => {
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
    arm.current();
    return () => {
      if (timer.current) clearTimeout(timer.current);
      timer.current = undefined;
    };
  }, [busy, idleMs]);

  const onActivity = useRef(() => {});
  onActivity.current = () => {
    setIdle(false);
    if (!busyRef.current) arm.current();
  };

  useKeypress(() => onActivity.current(), { isActive: true });

  useEffect(() => {
    const handler = () => onActivity.current();
    subscribeMouse(handler);
    return () => unsubscribeMouse(handler);
  }, [subscribeMouse, unsubscribeMouse]);

  return idle;
}
