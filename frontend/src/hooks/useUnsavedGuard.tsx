import { Text } from '@mantine/core';
import { modals } from '@mantine/modals';
import { useCallback, useEffect, useRef } from 'react';
import { useBlocker } from 'react-router-dom';

/**
 * Asks before leaving a form with unsaved changes: in-app navigation shows a confirm dialog,
 * closing or reloading the tab shows the browser's own prompt. Call allowLeave() just before
 * navigating away after a successful save.
 */
export function useUnsavedGuard(dirty: boolean) {
  const bypass = useRef(false);
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      dirty && !bypass.current && currentLocation.pathname !== nextLocation.pathname,
  );

  useEffect(() => {
    if (blocker.state !== 'blocked') return;
    let settled = false;
    modals.openConfirmModal({
      title: 'Leave without saving?',
      children: <Text size="sm">Your changes on this page haven’t been saved. If you leave now, they’ll be lost.</Text>,
      labels: { confirm: 'Leave without saving', cancel: 'Keep editing' },
      confirmProps: { color: 'red' },
      onConfirm: () => {
        settled = true;
        blocker.proceed();
      },
      // Mantine calls onClose while it renders the closing modal; reset the router a tick later.
      onClose: () => {
        if (!settled) setTimeout(() => blocker.reset?.(), 0);
      },
    });
  }, [blocker]);

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  return useCallback(() => {
    bypass.current = true;
  }, []);
}
