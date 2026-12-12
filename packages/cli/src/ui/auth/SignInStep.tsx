/**
 * @license
 * Copyright 2026 o1-code contributors
 * SPDX-License-Identifier: GPL-3.0-only
 */

import type React from 'react';
import { useContext, useEffect, useRef, useState } from 'react';
import os from 'node:os';
import { Box, Text } from 'ink';
import Link from 'ink-link';
import { AuthType } from '@organizaone/o1-code-core/core/contentGenerator.js';
import {
  checkProviderKey,
  type ProviderKeyCheck,
  type ProviderProtocol,
} from '@organizaone/o1-code-core/providers/model-discovery.js';
import type { ProviderConfig } from '@organizaone/o1-code-core/providers/types.js';
import {
  DeviceAuthError,
  abortableSleep,
  defaultDeviceName,
  formatUserCode,
  pollDeviceToken,
  startDeviceAuthorization,
  type DeviceAccess,
  type DeviceAuthorization,
  type DeviceConnectionGrant,
  type FetchLike,
} from '@organizaone/o1-code-core/providers/organizaone-device-auth.js';
import {
  checkO1ConnectStore,
  describeO1ConnectError,
  isO1ConnectError,
  o1ConnectBaseUrlFor,
  openO1Connect,
  setAsideUnreadableSecretStore,
  setupO1Connect,
  type SetupInfo,
} from '@organizaone/o1-code-core/providers/o1-connect/session.js';
import { organizaoneO1gwProvider } from '@organizaone/o1-code-core/providers/presets/organizaone.js';
import {
  openBrowserSecurely,
  shouldLaunchBrowser,
} from '@organizaone/o1-code-core/utils/secure-browser-launcher.js';
import { Spinner } from '../components/RespondingSpinner.js';
import { DescriptiveRadioButtonSelect } from '../components/shared/DescriptiveRadioButtonSelect.js';
import { TextInput } from '../components/shared/TextInput.js';
import { AppContext } from '../contexts/AppContext.js';
import { useKeypress } from '../hooks/useKeypress.js';
import { t } from '../../i18n/index.js';
import { extendedTheme, theme } from '../semantic-colors.js';
import { localizeO1ConnectDescription } from './o1-connect-message.js';
import type { ProviderSetupFlow } from './useProviderSetupFlow.js';

/**
 * What enter does on an error: run the failed stage again, or sign in
 * again from the start (with the access to ask for).
 */
type Recovery = { retry: () => void } | { signInAgain: DeviceAccess };

type Phase =
  | { kind: 'choose' }
  | { kind: 'starting' }
  | {
      kind: 'waiting';
      authorization: DeviceAuthorization;
      browser: boolean;
      access: DeviceAccess;
    }
  | { kind: 'checking' }
  | {
      kind: 'confirm';
      fingerprints: string[];
      info: SetupInfo;
      answer: (confirmed: boolean) => void;
    }
  | { kind: 'working'; message: string }
  | {
      kind: 'unreadable';
      message: string;
      filePath: string;
      retry: () => void;
    }
  | { kind: 'error'; message: string; recovery: Recovery };

function protocolOf(authType: AuthType): ProviderProtocol {
  if (authType === AuthType.USE_ANTHROPIC) return 'anthropic';
  if (authType === AuthType.USE_GEMINI) return 'gemini';
  return 'openai';
}

function errorText(error: unknown): string {
  return error instanceof DeviceAuthError || error instanceof Error
    ? error.message
    : String(error);
}

/**
 * "Sign in with your account": the proxy's device authorization. The step
 * asks how this app connects — directly, or through O1-Connect for a network
 * that inspects traffic — starts the flow, shows the code and the page,
 * opens the browser when there is one, and waits for the approval. What
 * comes back is decided by the approver, not by what was asked (contract
 * §2.3): a token is checked against the proxy's model list and handed to the
 * flow; a connection code goes straight to the tunnel's setup, whose
 * fingerprints the user compares with the approval page, and is never kept.
 * The password never comes through o1-code: it is typed on the proxy's page.
 */
export function SignInStep({
  config,
  flow,
}: {
  config: ProviderConfig;
  flow: ProviderSetupFlow;
}): React.JSX.Element {
  const clientVersion = useContext(AppContext)?.version;
  const [phase, setPhase] = useState<Phase>({ kind: 'choose' });
  const [initialAccess, setInitialAccess] = useState<DeviceAccess>('direct');
  const [answer, setAnswer] = useState('');
  // Set once the tunnel met a key that is not pinned: a possible
  // interception, so on this network the step no longer offers, nor takes,
  // the direct way (contract §3.2).
  const [intercepted, setIntercepted] = useState(false);
  const interceptedRef = useRef(false);
  const controllerRef = useRef<AbortController | null>(null);
  // The fingerprint question the library waits on, so leaving the step
  // ends that setup instead of leaving it waiting.
  const pendingAnswerRef = useRef<((confirmed: boolean) => void) | null>(null);
  const flowRef = useRef(flow);
  flowRef.current = flow;

  useEffect(
    () => () => {
      controllerRef.current?.abort();
      pendingAnswerRef.current?.(false);
    },
    [],
  );

  const noteInterception = (error: unknown) => {
    if (isO1ConnectError(error) && error.code === 'identity_mismatch') {
      interceptedRef.current = true;
      setIntercepted(true);
    }
  };

  const begin = (): AbortSignal => {
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    return controller.signal;
  };

  /** Opens the tunnel just set up and lists the models through it. */
  const listModels = () => {
    const signal = begin();
    const authType = flowRef.current.state.protocol;
    const run = async () => {
      setPhase({
        kind: 'working',
        message: t('Saved. Opening the tunnel and listing your models…'),
      });
      const session = await openO1Connect();
      let check: ProviderKeyCheck | undefined;
      try {
        if (signal.aborted) return;
        check = await checkProviderKey({
          protocol: protocolOf(authType),
          baseUrl: o1ConnectBaseUrlFor(session, authType),
          apiKey: session.apiKey,
          staticModels: config.models ?? [],
          signal,
          clientVersion,
        });
      } finally {
        await session.close().catch(() => undefined);
      }
      if (signal.aborted) return;
      flowRef.current.submitConnection(
        check.status === 'rejected' ? undefined : check,
        organizaoneO1gwProvider,
      );
    };
    void run().catch((error: unknown) => {
      if (signal.aborted) return;
      noteInterception(error);
      // The code is spent by now: only the tunnel is tried again.
      const described = describeO1ConnectError(error, { stage: 'open' });
      setPhase({
        kind: 'error',
        message: localizeO1ConnectDescription(described),
        recovery:
          isO1ConnectError(error) && error.code === 'tunnel_unavailable'
            ? { retry: listModels }
            : { signInAgain: 'tunnel' },
      });
    });
  };

  /**
   * Enrols this machine with the code the approval handed over. The code
   * lives only in this closure: a retry within its 30 minutes reuses it, and
   * nothing writes it anywhere.
   */
  const setUpTunnel = (grant: DeviceConnectionGrant) => {
    const signal = begin();
    // Set once the fingerprints were confirmed: from there the library
    // enrols, and a failure to save comes after the code's one use.
    let enrolling = false;
    const run = async () => {
      setPhase({ kind: 'working', message: t('Checking the secret store…') });
      // Before the code is used: a store that cannot be read is set aside
      // first, while the code still works.
      await checkO1ConnectStore();
      if (signal.aborted) return;
      await setupO1Connect(grant.connectionCode, {
        onFingerprint: (fingerprints, info) =>
          new Promise<boolean>((resolve) => {
            if (signal.aborted) {
              resolve(false);
              return;
            }
            setAnswer('');
            const settleAnswer = (confirmed: boolean) => {
              if (pendingAnswerRef.current !== settleAnswer) return;
              pendingAnswerRef.current = null;
              resolve(confirmed);
            };
            pendingAnswerRef.current = settleAnswer;
            setPhase({
              kind: 'confirm',
              fingerprints,
              info,
              answer: (confirmed) => {
                if (pendingAnswerRef.current !== settleAnswer) return;
                if (confirmed) {
                  enrolling = true;
                  setPhase({
                    kind: 'working',
                    message: t(
                      'Making this device’s key and enrolling it through the tunnel…',
                    ),
                  });
                }
                settleAnswer(confirmed);
              },
            });
          }),
      });
      if (signal.aborted) return;
      listModels();
    };
    void run().catch((error: unknown) => {
      if (signal.aborted) return;
      noteInterception(error);
      const described = describeO1ConnectError(error, {
        stage: 'setup',
        origin: 'sign-in',
      });
      if (described.unreadableSecretFile && !enrolling) {
        setAnswer('');
        setPhase({
          kind: 'unreadable',
          message: localizeO1ConnectDescription(described),
          filePath: described.unreadableSecretFile,
          retry: () => setUpTunnel(grant),
        });
        return;
      }
      const codeWasSpent =
        enrolling && isO1ConnectError(error) && error.code === 'store_failed';
      setPhase({
        kind: 'error',
        message: codeWasSpent
          ? `${localizeO1ConnectDescription(described)} ${t(
              'The code was used by this attempt and nothing was saved: sign in again.',
            )}`
          : localizeO1ConnectDescription(described),
        // A possible interception never leads back to the direct way: the
        // next attempt asks for the tunnel again.
        recovery:
          !codeWasSpent && described.retrySameCode
            ? { retry: () => setUpTunnel(grant) }
            : { signInAgain: 'tunnel' },
      });
    });
  };

  const signIn = (access: DeviceAccess) => {
    const signal = begin();
    const fetch = globalThis.fetch as unknown as FetchLike;
    const baseUrl = flowRef.current.state.baseUrl;
    const protocol = protocolOf(flowRef.current.state.protocol);
    setInitialAccess(access);

    const run = async () => {
      setPhase({ kind: 'starting' });
      const authorization = await startDeviceAuthorization({
        baseUrl,
        deviceName: defaultDeviceName(os.hostname()),
        access,
        fetch,
        signal,
      });
      if (signal.aborted) return;
      let browser = false;
      if (shouldLaunchBrowser()) {
        browser = true;
        void openBrowserSecurely(authorization.verificationUriComplete).catch(
          () => {
            if (!signal.aborted) {
              setPhase((current) =>
                current.kind === 'waiting'
                  ? { ...current, browser: false }
                  : current,
              );
            }
          },
        );
      }
      setPhase({ kind: 'waiting', authorization, browser, access });
      const grant = await pollDeviceToken({
        baseUrl,
        authorization,
        fetch,
        sleep: abortableSleep,
        signal,
      });
      if (signal.aborted) return;
      // The approver's choice, which may not be the one asked for.
      if (grant.access === 'tunnel') {
        setUpTunnel(grant);
        return;
      }
      if (interceptedRef.current) {
        // A token is what an intercepting network would read: it is not
        // used, and the device the page made is left for the user to remove.
        setPhase({
          kind: 'error',
          message: t(
            'The page approved a direct connection, but this network presented a key that is not pinned, so this app does not use one here. On your account page (/account › My devices), use Disconnect on this device, then sign in again through O1-Connect.',
          ),
          recovery: { signInAgain: 'tunnel' },
        });
        return;
      }
      setPhase({ kind: 'checking' });
      const check = await checkProviderKey({
        protocol,
        baseUrl,
        apiKey: grant.accessToken,
        staticModels: config.models ?? [],
        signal,
        clientVersion,
      });
      if (signal.aborted) return;
      flowRef.current.submitSignIn(
        grant,
        check.status === 'rejected' ? undefined : check,
      );
    };

    run().catch((error: unknown) => {
      if (signal.aborted) return;
      setPhase({
        kind: 'error',
        message: errorText(error),
        recovery: { retry: () => signIn(access) },
      });
    });
  };

  const submitAnswer = (value: string) => {
    if (phase.kind !== 'confirm') return;
    // Anything but yes saves nothing: the library then fails the setup with
    // `fingerprint_rejected`, which the error phase explains.
    phase.answer(value.trim().toLowerCase() === 'yes');
  };

  const submitReplace = (value: string) => {
    if (phase.kind !== 'unreadable') return;
    if (value.trim().toLowerCase() !== 'replace') {
      setPhase({
        kind: 'error',
        message: t('Nothing was moved: the secret store was left as it was.'),
        recovery: { signInAgain: 'tunnel' },
      });
      return;
    }
    const { filePath, retry } = phase;
    setPhase({ kind: 'working', message: t('Checking the secret store…') });
    void setAsideUnreadableSecretStore(filePath).then(retry, (error: unknown) =>
      setPhase({
        kind: 'error',
        message: errorText(error),
        recovery: { signInAgain: 'tunnel' },
      }),
    );
  };

  useKeypress(
    (key) => {
      if (key.name === 'escape') {
        controllerRef.current?.abort();
        flowRef.current.goBack();
        return;
      }
      if (key.name === 'return' && phase.kind === 'error') {
        setAnswer('');
        if ('retry' in phase.recovery) {
          phase.recovery.retry();
          return;
        }
        setInitialAccess(phase.recovery.signInAgain);
        setPhase({ kind: 'choose' });
      }
    },
    // The choice, the fingerprint answer and the store question have their
    // own keys; there the dialog's escape goes back, and leaving the step
    // answers a pending fingerprint question with no.
    {
      isActive:
        phase.kind !== 'choose' &&
        phase.kind !== 'confirm' &&
        phase.kind !== 'unreadable',
    },
  );

  const allAccessItems = [
    {
      key: 'direct',
      title: t('Direct'),
      label: t('Direct'),
      description: (
        <Text color={theme.text.secondary}>
          {t('This app gets a key for your account.')}
        </Text>
      ),
      value: 'direct' as const,
    },
    {
      key: 'tunnel',
      title: t('Through O1-Connect (for networks that inspect traffic)'),
      label: t('Through O1-Connect (for networks that inspect traffic)'),
      description: (
        <Text color={theme.text.secondary}>
          {t(
            'A pinned tunnel; you compare its fingerprints with the approval page.',
          )}
        </Text>
      ),
      value: 'tunnel' as const,
    },
  ];
  const accessItems = intercepted
    ? allAccessItems.filter((item) => item.value === 'tunnel')
    : allAccessItems;

  return (
    <Box marginTop={1} flexDirection="column">
      {phase.kind === 'choose' && (
        <>
          <Text>{t('How should this app connect?')}</Text>
          <Box marginTop={1}>
            <DescriptiveRadioButtonSelect
              items={accessItems}
              initialIndex={!intercepted && initialAccess === 'tunnel' ? 1 : 0}
              onSelect={signIn}
              itemGap={1}
            />
          </Box>
          <Box marginTop={1}>
            <Text color={theme.text.secondary}>
              {t('Enter to select, ↑↓ to navigate, Esc to go back')}
            </Text>
          </Box>
        </>
      )}
      {phase.kind === 'starting' && (
        <Box>
          <Box marginRight={1}>
            <Spinner color={extendedTheme.ui.brand} />
          </Box>
          <Text color={extendedTheme.text.muted}>
            {t('Asking OrganizaOne for a sign-in code…')}
          </Text>
        </Box>
      )}
      {phase.kind === 'waiting' && (
        <>
          <Box>
            <Text>{t('Your code')}: </Text>
            <Text bold color={extendedTheme.ui.brand}>
              {formatUserCode(phase.authorization.userCode)}
            </Text>
          </Box>
          <Box marginTop={1} flexDirection="column">
            <Text color={extendedTheme.text.muted}>
              {phase.browser
                ? t(
                    'The sign-in page is opening in your browser. Elsewhere, open:',
                  )
                : t(
                    'Open this address on any device, sign in and enter the code:',
                  )}
            </Text>
            <Link
              url={phase.authorization.verificationUriComplete}
              fallback={false}
            >
              <Text color={theme.text.link}>
                {phase.authorization.verificationUriComplete}
              </Text>
            </Link>
          </Box>
          {phase.access === 'tunnel' && (
            <Box marginTop={1}>
              <Text color={theme.status.warning}>
                {t(
                  'Keep the approval page open: you will compare fingerprints',
                )}
              </Text>
            </Box>
          )}
          <Box marginTop={1}>
            <Box marginRight={1}>
              <Spinner color={extendedTheme.ui.brand} />
            </Box>
            <Text color={extendedTheme.text.muted}>
              {t('Waiting for your approval…')}
            </Text>
          </Box>
          <Box marginTop={1}>
            <Text color={extendedTheme.text.muted}>{t('esc cancel')}</Text>
          </Box>
        </>
      )}
      {phase.kind === 'checking' && (
        <Box>
          <Box marginRight={1}>
            <Spinner color={extendedTheme.ui.brand} />
          </Box>
          <Text color={extendedTheme.text.muted}>
            {t('Approved. Listing your models…')}
          </Text>
        </Box>
      )}
      {phase.kind === 'confirm' && (
        <>
          <Text>
            {t('Approved through O1-Connect.')} {t('Device')}{' '}
            <Text bold>{phase.info.device}</Text> {t('at')}{' '}
            <Text bold>{phase.info.url}</Text>
          </Text>
          <Box marginTop={1} flexDirection="column">
            {phase.fingerprints.map((fingerprint, index) => (
              <Text key={fingerprint}>
                {t('Proxy key {{n}}', { n: String(index + 1) })}{' '}
                <Text color={extendedTheme.ui.brand}>{fingerprint}</Text>
              </Text>
            ))}
          </Box>
          <Box marginTop={1}>
            <Text color={extendedTheme.text.muted}>
              {t(
                'Compare every fingerprint with the approval page, open on a device off this network (your phone). Type yes if they all match:',
              )}
            </Text>
          </Box>
          <Box marginTop={1}>
            <TextInput
              key="sign-in-fingerprint-answer"
              value={answer}
              onChange={setAnswer}
              onSubmit={submitAnswer}
              placeholder="yes"
              isActive
            />
          </Box>
          <Box marginTop={1}>
            <Text color={extendedTheme.text.muted}>{t('esc cancel')}</Text>
          </Box>
        </>
      )}
      {phase.kind === 'working' && (
        <Box>
          <Box marginRight={1}>
            <Spinner color={extendedTheme.ui.brand} />
          </Box>
          <Text color={extendedTheme.text.muted}>{phase.message}</Text>
        </Box>
      )}
      {phase.kind === 'unreadable' && (
        <>
          <Text color={theme.status.error}>{phase.message}</Text>
          <Box marginTop={1}>
            <Text color={extendedTheme.text.muted}>
              {t(
                'The old file stays beside it as a .bak. Type replace to set it aside and save the connection:',
              )}
            </Text>
          </Box>
          <Box marginTop={1}>
            <TextInput
              key="sign-in-unreadable-answer"
              value={answer}
              onChange={setAnswer}
              onSubmit={submitReplace}
              placeholder="replace"
              isActive
            />
          </Box>
          <Box marginTop={1}>
            <Text color={extendedTheme.text.muted}>{t('esc cancel')}</Text>
          </Box>
        </>
      )}
      {phase.kind === 'error' && (
        <Box flexDirection="column">
          <Text color={theme.status.error}>{phase.message}</Text>
          <Box marginTop={1}>
            <Text color={extendedTheme.text.muted}>
              {'retry' in phase.recovery
                ? t('enter try again · esc back')
                : t('enter sign in again · esc back')}
            </Text>
          </Box>
        </Box>
      )}
    </Box>
  );
}
