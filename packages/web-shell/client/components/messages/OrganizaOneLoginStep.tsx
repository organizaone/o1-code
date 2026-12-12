/**
 * @license
 * Copyright 2026 o1-code contributors
 * SPDX-License-Identifier: GPL-3.0-only
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  useWorkspaceActions,
  type DaemonAuthLoginFlow,
} from '@organizaone/o1-code-web-shell/daemon-react-sdk';
import { useI18n } from '../../i18n';
import { useExternalLinkOpener } from '../../hooks/useExternalLinkOpener';
import styles from './AuthMessage.module.css';

const POLL_MS = 2_000;

/** Groups of four, as the proxy's page shows the code. */
function formatUserCode(userCode: string): string {
  const plain = userCode.replace(/-/g, '').toUpperCase();
  return plain.length === 8
    ? `${plain.slice(0, 4)}-${plain.slice(4)}`
    : userCode;
}

function isHttpsUrl(value: string): boolean {
  try {
    return new URL(value).protocol === 'https:';
  } catch {
    return false;
  }
}

interface OrganizaOneLoginStepProps {
  kind: 'sign-in' | 'connection';
  providerId: string;
  protocol: string;
  /** The flow finished: its id, and the models the account lists. */
  onReady: (flowId: string, models: string[]) => void;
}

/**
 * The account sign-in and the connection code, as the daemon runs them: the
 * page starts the flow, shows what the daemon asks and answers it. The token
 * and the device's key never come here.
 */
export function OrganizaOneLoginStep({
  kind,
  providerId,
  protocol,
  onReady,
}: OrganizaOneLoginStepProps) {
  const { t } = useI18n();
  const openExternalLink = useExternalLinkOpener();
  const actions = useWorkspaceActions();
  const [flow, setFlow] = useState<DaemonAuthLoginFlow | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [code, setCode] = useState('');
  const flowIdRef = useRef<string | null>(null);
  // The flow handed to the parent is the parent's to save or cancel.
  const handedOffRef = useRef(false);
  const onReadyRef = useRef(onReady);
  onReadyRef.current = onReady;

  const show = useCallback((next: DaemonAuthLoginFlow) => {
    if (flowIdRef.current !== next.flowId) return;
    setFlow(next);
    if (next.status === 'ready' && !handedOffRef.current) {
      handedOffRef.current = true;
      onReadyRef.current(next.flowId, next.models);
    }
  }, []);

  // Only the latest start may set the flow: an answer that arrives after the
  // step was left, or after another start, is not this step's.
  const startRef = useRef(0);
  const begin = useCallback(
    (start: () => Promise<DaemonAuthLoginFlow>) => {
      const operation = ++startRef.current;
      setBusy(true);
      setError(null);
      handedOffRef.current = false;
      start()
        .then((next) => {
          if (startRef.current !== operation) {
            // The daemon ignores a cancel for a flow a newer one replaced.
            void actions
              .cancelAuthLoginFlow(next.flowId)
              .catch(() => undefined);
            return;
          }
          flowIdRef.current = next.flowId;
          show(next);
        })
        .catch((err: unknown) => {
          if (startRef.current !== operation) return;
          setError(err instanceof Error ? err.message : String(err));
        })
        .finally(() => {
          if (startRef.current === operation) setBusy(false);
        });
    },
    [actions, show],
  );

  // The sign-in starts as soon as the step opens; a code waits for its text.
  useEffect(() => {
    if (kind !== 'sign-in') return;
    begin(() => actions.startAuthSignIn({ providerId, protocol }));
  }, [actions, begin, kind, protocol, providerId]);

  // Leaving the step before the flow was handed over stops it on the daemon.
  useEffect(
    () => () => {
      startRef.current += 1;
      const flowId = flowIdRef.current;
      flowIdRef.current = null;
      if (flowId && !handedOffRef.current) {
        void actions.cancelAuthLoginFlow(flowId).catch(() => undefined);
      }
    },
    [actions],
  );

  const status = flow?.status;
  const flowId = flow?.flowId;
  useEffect(() => {
    if (!flowId || (status !== 'waiting' && status !== 'working')) return;
    const timer = setTimeout(() => {
      actions
        .getAuthLoginFlow(flowId)
        .then(show)
        .catch((err: unknown) => {
          if (flowIdRef.current !== flowId) return;
          setError(err instanceof Error ? err.message : String(err));
          setFlow(null);
        });
    }, POLL_MS);
    return () => clearTimeout(timer);
  }, [actions, flow, flowId, show, status]);

  const act = (call: (id: string) => Promise<DaemonAuthLoginFlow>) => {
    if (!flowId) return;
    setBusy(true);
    setError(null);
    call(flowId)
      .then(show)
      .catch((err: unknown) =>
        setError(err instanceof Error ? err.message : String(err)),
      )
      .finally(() => setBusy(false));
  };

  const submitCode = () => {
    const text = code.trim();
    if (!text || busy) return;
    begin(() =>
      actions.startAuthConnection({ providerId, protocol, code: text }),
    );
  };

  const restart = () => {
    const previous = flowIdRef.current;
    setFlow(null);
    flowIdRef.current = null;
    if (previous && !handedOffRef.current) {
      void actions.cancelAuthLoginFlow(previous).catch(() => undefined);
    }
    if (kind === 'sign-in') {
      begin(() => actions.startAuthSignIn({ providerId, protocol }));
    } else {
      setCode('');
    }
  };

  const working = (message: string) => (
    <div className={styles.muted} role="status">
      {message}
    </div>
  );

  const body = (() => {
    if (!flow) {
      if (kind === 'sign-in') {
        return error ? null : working(t('auth.login.starting'));
      }
      return (
        <>
          <div className={styles.text}>{t('auth.connection.prompt')}</div>
          <input
            className={styles.input}
            type="password"
            value={code}
            aria-label={t('auth.step.connectionCode')}
            autoComplete="off"
            spellCheck={false}
            disabled={busy}
            placeholder="o1gw2.…"
            onChange={(event) => {
              setCode(event.target.value);
              setError(null);
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                event.stopPropagation();
                submitCode();
              }
            }}
            autoFocus
          />
          <div className={styles.muted}>{t('auth.connection.hint')}</div>
          <button
            type="button"
            className={styles.actionButton}
            disabled={busy || !code.trim()}
            onClick={submitCode}
          >
            {t('common.next')}
          </button>
        </>
      );
    }
    switch (flow.status) {
      case 'waiting': {
        const link = isHttpsUrl(flow.verificationUriComplete)
          ? flow.verificationUriComplete
          : undefined;
        return (
          <>
            <div className={styles.text}>
              {t('auth.login.code')}:{' '}
              <strong data-testid="auth-login-user-code">
                {formatUserCode(flow.userCode)}
              </strong>
            </div>
            <div className={styles.muted}>{t('auth.login.open')}</div>
            {link && (
              <a
                className={styles.link}
                href={link}
                target="_blank"
                rel="noreferrer noopener"
                onClick={(event) => openExternalLink(event, link)}
              >
                {link}
              </a>
            )}
            {working(t('auth.login.waiting'))}
          </>
        );
      }
      case 'confirm':
        return (
          <>
            <div className={styles.text}>
              {t('auth.connection.device', {
                device: flow.device,
                url: flow.url,
              })}
            </div>
            <ul className={styles.text}>
              {flow.fingerprints.map((fingerprint, index) => (
                <li key={fingerprint}>
                  {t('auth.connection.proxyKey', { n: index + 1 })}{' '}
                  <code>{fingerprint}</code>
                </li>
              ))}
            </ul>
            <div className={styles.muted}>
              {kind === 'sign-in'
                ? t('auth.login.confirmHint')
                : t('auth.connection.confirmHint')}
            </div>
            <div className={styles.actions}>
              <button
                type="button"
                className={styles.actionButton}
                disabled={busy}
                onClick={() =>
                  act((id) => actions.confirmAuthLoginFlow(id, false))
                }
              >
                {t('auth.connection.reject')}
              </button>
              <button
                type="button"
                className={styles.actionButton}
                disabled={busy}
                onClick={() =>
                  act((id) => actions.confirmAuthLoginFlow(id, true))
                }
              >
                {t('auth.connection.confirm')}
              </button>
            </div>
          </>
        );
      case 'working':
        return working(
          flow.stage === 'checking'
            ? t('auth.login.checking')
            : flow.stage === 'enrolling'
              ? t('auth.connection.enrolling')
              : flow.stage === 'listing'
                ? t('auth.connection.listing')
                : kind === 'sign-in'
                  ? t('auth.login.starting')
                  : t('auth.connection.checkingStore'),
        );
      case 'ready':
        return working(t('auth.login.checking'));
      case 'error':
        return (
          <>
            <div className={styles.error} role="alert">
              {flow.message}
            </div>
            <div className={styles.actions}>
              {flow.unreadableStore && (
                <button
                  type="button"
                  className={styles.actionButton}
                  disabled={busy}
                  onClick={() =>
                    act((id) => actions.setAsideAuthLoginFlowStore(id))
                  }
                >
                  {t('auth.connection.setAside')}
                </button>
              )}
              {flow.retry && (
                <button
                  type="button"
                  className={styles.actionButton}
                  disabled={busy}
                  onClick={() => act((id) => actions.retryAuthLoginFlow(id))}
                >
                  {t('auth.login.tryAgain')}
                </button>
              )}
              <button
                type="button"
                className={styles.actionButton}
                disabled={busy}
                onClick={restart}
              >
                {kind === 'sign-in'
                  ? t('auth.login.startOver')
                  : t('auth.connection.another')}
              </button>
            </div>
          </>
        );
    }
  })();

  return (
    <>
      {body}
      {error && (
        <>
          <div className={styles.error} role="alert">
            {error}
          </div>
          {kind === 'sign-in' && !flow && (
            <button
              type="button"
              className={styles.actionButton}
              disabled={busy}
              onClick={restart}
            >
              {t('auth.login.tryAgain')}
            </button>
          )}
        </>
      )}
    </>
  );
}
