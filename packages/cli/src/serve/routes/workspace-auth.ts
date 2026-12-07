/**
 * @license
 * Copyright 2025 Qwen Team
 * SPDX-License-Identifier: Apache-2.0
 */

import type { Application, RequestHandler, Response } from 'express';
import {
  ALL_PROVIDERS,
  probeLocalServers,
  ProviderInstallError,
  resolveModelProtocol,
  type ProviderConfig,
} from '@organizaone/o1-code-core';
import { writeStderrLine } from '../../utils/stdioHelpers.js';
import {
  buildAuthProviderCatalog,
  parseAuthProviderInstallRequest,
} from '../server/auth-provider-helpers.js';
import type { SendBridgeError } from '../server/error-response.js';
import {
  LoginFlowError,
  OrganizaOneLoginFlows,
  type LoginFlowSnapshot,
} from '../server/organizaone-login-flows.js';
import { safeBody } from '../server/request-helpers.js';
import { sendGenerationClosedError } from '../workspace-route-runtime.js';
import type {
  ServeAccountSignOutResult,
  ServeAccountStatus,
  ServeAuthProviderInstallResult,
  ServeAuthProviderPreparedInstall,
  ServeLocalServerProbe,
  ServeModelProviderRuntimeSyncResult,
} from '../types.js';

interface RegisterWorkspaceAuthRoutesDeps {
  mutate: (opts?: { strict?: boolean }) => RequestHandler;
  sendBridgeError: SendBridgeError;
  boundWorkspace: string;
  allowPrivateAuthBaseUrl: boolean;
  installAuthProvider?: (
    req: ServeAuthProviderPreparedInstall,
    assertGenerationOpen?: () => void,
  ) => Promise<ServeAuthProviderInstallResult>;
  syncModelProvidersRuntime?: () => Promise<ServeModelProviderRuntimeSyncResult>;
  captureGenerationAssertion?: () => (() => void) | undefined;
  /** The OrganizaOne sign-ins; tests inject one with fake network and store. */
  loginFlows?: OrganizaOneLoginFlows;
  /** Who the selected model is reached as; omitted by direct embeds. */
  describeAccount?: () => Promise<ServeAccountStatus>;
  /** Signs out as `/logout` does; omitted by direct embeds. */
  signOutAccount?: (assertGenerationOpen?: () => void) => Promise<void>;
}

export function registerWorkspaceAuthRoutes(
  app: Application,
  deps: RegisterWorkspaceAuthRoutesDeps,
): void {
  const {
    mutate,
    sendBridgeError,
    boundWorkspace,
    allowPrivateAuthBaseUrl,
    installAuthProvider,
    syncModelProvidersRuntime,
    captureGenerationAssertion,
    describeAccount,
    signOutAccount,
  } = deps;

  // Ownership classification: primary runtime. The account is the one the
  // daemon's user settings select, as the terminal's /logout reads it.
  app.get('/workspace/auth/account', async (_req, res) => {
    if (!describeAccount) {
      res.status(501).json({
        error: 'Account status is not implemented by this daemon',
        code: 'not_implemented',
      });
      return;
    }
    try {
      res.status(200).json(await describeAccount());
    } catch (err) {
      sendBridgeError(res, err, { route: 'GET /workspace/auth/account' });
    }
  });

  app.post(
    '/workspace/auth/sign-out',
    mutate({ strict: true }),
    async (_req, res) => {
      const route = 'POST /workspace/auth/sign-out';
      if (!describeAccount || !signOutAccount) {
        res.status(501).json({
          error: 'Sign-out is not implemented by this daemon',
          code: 'not_implemented',
        });
        return;
      }
      try {
        const assertGenerationOpen = captureGenerationAssertion?.();
        assertGenerationOpen?.();
        await signOutAccount(assertGenerationOpen);
        let runtimeSync: ServeModelProviderRuntimeSyncResult | undefined;
        if (syncModelProvidersRuntime) {
          try {
            runtimeSync = await syncModelProvidersRuntime();
          } catch (syncError) {
            if (sendGenerationClosedError(res, syncError)) return;
            writeStderrLine(
              `o1-code serve: ${route} runtime sync failed after persistence`,
            );
            runtimeSync = { status: 'failed' };
          }
        }
        const result: ServeAccountSignOutResult = {
          v: 1,
          account: await describeAccount(),
          ...(runtimeSync ? { runtimeSync } : {}),
        };
        res.status(200).json(result);
      } catch (err) {
        sendBridgeError(res, err, { route });
      }
    },
  );

  app.get('/workspace/auth/status', (_req, res) => {
    res.status(200).json({
      v: 1,
      workspaceCwd: boundWorkspace,
      providers: [],
    });
  });

  app.get('/workspace/auth/providers', (_req, res) => {
    res.status(200).json(buildAuthProviderCatalog(boundWorkspace));
  });

  // Ownership classification: process-global. The browser cannot reach the
  // daemon host's loopback, so the daemon asks Ollama and LM Studio on their
  // ports; no runtime, workspace or session is involved. A probe never fails:
  // a server that does not answer reads as not running.
  app.get('/workspace/auth/local-servers', async (_req, res) => {
    try {
      const servers: ServeLocalServerProbe[] = await probeLocalServers();
      res.status(200).json(servers);
    } catch (err) {
      sendBridgeError(res, err, {
        route: 'GET /workspace/auth/local-servers',
      });
    }
  });

  app.post(
    '/workspace/auth/provider',
    mutate({ strict: true }),
    async (req, res) => {
      if (!installAuthProvider) {
        res.status(501).json({
          error: 'Auth provider installation is not implemented by this daemon',
          code: 'not_implemented',
        });
        return;
      }
      const parsed = parseAuthProviderInstallRequest(safeBody(req), {
        allowPrivateBaseUrl: allowPrivateAuthBaseUrl,
      });
      if (!parsed.ok) {
        res.status(400).json({
          error: parsed.error,
          code: parsed.code,
        });
        return;
      }
      const installRequest = parsed.value;
      const knownProvider = findKnownProvider(installRequest.providerId);
      if (!knownProvider) {
        res.status(400).json({
          error: `Unsupported auth provider: ${installRequest.providerId}`,
          code: 'unsupported_provider',
        });
        return;
      }
      if (
        knownProvider.comingSoon ||
        knownProvider.signIn ||
        knownProvider.connection
      ) {
        res.status(400).json({
          error: 'This provider requires a dedicated connection flow',
          code: 'unsupported_provider',
        });
        return;
      }
      if (installRequest.protocol) {
        const allowedProtocols =
          knownProvider.protocolOptions && knownProvider.protocolOptions.length
            ? knownProvider.protocolOptions
            : [knownProvider.protocol];
        if (!allowedProtocols.includes(installRequest.protocol)) {
          res.status(400).json({
            error: `protocol must be one of: ${allowedProtocols.join(', ')}`,
            code: 'unsupported_protocol',
          });
          return;
        }
      }
      try {
        resolveModelProtocol(
          installRequest.protocol ?? knownProvider.protocol,
          {
            wireApi: installRequest.wireApi,
          },
        );
      } catch (error) {
        res.status(400).json({
          error: error instanceof Error ? error.message : String(error),
          code: 'invalid_api',
        });
        return;
      }
      await runInstall(
        res,
        installRequest,
        installAuthProvider,
        'POST /workspace/auth/provider',
      );
    },
  );

  // Ownership classification: process-global. The OrganizaOne sign-ins run
  // on the daemon host: the device token and the device's key are saved in
  // this user's credential store and never sent to the page, which only reads
  // the flow's state. The install they end in binds the primary workspace,
  // as `POST /workspace/auth/provider` does. Every route is strict: a flow
  // holds a token in memory, and its code is a sign-in to approve.
  const flows =
    deps.loginFlows ??
    new OrganizaOneLoginFlows({ findProvider: findKnownProvider });
  // A sign-in still polling when the daemon stops is aborted with it.
  app.locals['stopOrganizaOneLoginFlows'] = () => flows.dispose();

  app.post('/workspace/auth/sign-in', mutate({ strict: true }), (req, res) => {
    const body = safeBody(req);
    sendFlowResult(res, 'POST /workspace/auth/sign-in', () =>
      flows.startSignIn({
        providerId: stringField(body, 'providerId') ?? '',
        protocol: stringField(body, 'protocol'),
      }),
    );
  });

  app.post(
    '/workspace/auth/connection',
    mutate({ strict: true }),
    (req, res) => {
      const body = safeBody(req);
      sendFlowResult(res, 'POST /workspace/auth/connection', () =>
        flows.startConnection({
          providerId: stringField(body, 'providerId') ?? '',
          protocol: stringField(body, 'protocol'),
          code: body['code'],
        }),
      );
    },
  );

  app.get(
    '/workspace/auth/login-flows/:flowId',
    mutate({ strict: true }),
    (req, res) => {
      sendFlowResult(res, 'GET /workspace/auth/login-flows/:flowId', () =>
        flows.get(String(req.params['flowId'])),
      );
    },
  );

  app.post(
    '/workspace/auth/login-flows/:flowId/confirm',
    mutate({ strict: true }),
    (req, res) => {
      const confirmed = safeBody(req)['confirmed'];
      if (typeof confirmed !== 'boolean') {
        res.status(400).json({
          error: '`confirmed` must be a boolean',
          code: 'invalid_request',
        });
        return;
      }
      sendFlowResult(
        res,
        'POST /workspace/auth/login-flows/:flowId/confirm',
        () => flows.confirm(String(req.params['flowId']), confirmed),
      );
    },
  );

  app.post(
    '/workspace/auth/login-flows/:flowId/retry',
    mutate({ strict: true }),
    (req, res) => {
      sendFlowResult(
        res,
        'POST /workspace/auth/login-flows/:flowId/retry',
        () => flows.retry(String(req.params['flowId'])),
      );
    },
  );

  app.post(
    '/workspace/auth/login-flows/:flowId/set-aside-store',
    mutate({ strict: true }),
    (req, res) => {
      sendFlowResult(
        res,
        'POST /workspace/auth/login-flows/:flowId/set-aside-store',
        () => flows.setAsideStore(String(req.params['flowId'])),
      );
    },
  );

  app.delete(
    '/workspace/auth/login-flows/:flowId',
    mutate({ strict: true }),
    (req, res) => {
      flows.cancel(String(req.params['flowId']));
      res.status(204).end();
    },
  );

  app.post(
    '/workspace/auth/login-flows/:flowId/complete',
    mutate({ strict: true }),
    async (req, res) => {
      if (!installAuthProvider) {
        res.status(501).json({
          error: 'Auth provider installation is not implemented by this daemon',
          code: 'not_implemented',
        });
        return;
      }
      const body = safeBody(req);
      const modelIds = parseModelIds(body['modelIds']);
      if (!modelIds) {
        res.status(400).json({
          error: '`modelIds` must list at least one model id',
          code: 'invalid_request',
        });
        return;
      }
      const wireApi = body['wireApi'];
      if (
        wireApi !== undefined &&
        wireApi !== 'chat-completions' &&
        wireApi !== 'responses'
      ) {
        res.status(400).json({
          error: '`wireApi` must be chat-completions or responses',
          code: 'invalid_api',
        });
        return;
      }
      const route = 'POST /workspace/auth/login-flows/:flowId/complete';
      try {
        await flows.complete(String(req.params['flowId']), async (prepared) => {
          resolveModelProtocol(prepared.protocol, { wireApi });
          const installed = await runInstall(
            res,
            {
              ...prepared,
              ...(wireApi ? { wireApi } : {}),
              modelIds,
            },
            installAuthProvider,
            route,
          );
          // A failed install keeps the flow ready, so the save can be tried
          // again without signing in again.
          if (!installed) throw new InstallNotSaved();
        });
      } catch (err) {
        if (err instanceof InstallNotSaved) return;
        if (err instanceof LoginFlowError) {
          sendLoginFlowError(res, err);
          return;
        }
        res.status(400).json({
          error: err instanceof Error ? err.message : String(err),
          code: 'invalid_api',
        });
      }
    },
  );

  /** Installs and syncs the runtime; false when the response is an error. */
  async function runInstall(
    res: Response,
    installRequest: ServeAuthProviderPreparedInstall,
    install: NonNullable<
      RegisterWorkspaceAuthRoutesDeps['installAuthProvider']
    >,
    route: string,
  ): Promise<boolean> {
    try {
      const assertGenerationOpen = captureGenerationAssertion?.();
      assertGenerationOpen?.();
      const result = assertGenerationOpen
        ? await install(installRequest, assertGenerationOpen)
        : await install(installRequest);
      assertGenerationOpen?.();
      let runtimeSync: ServeModelProviderRuntimeSyncResult | undefined;
      if (syncModelProvidersRuntime) {
        try {
          runtimeSync = await syncModelProvidersRuntime();
        } catch (syncError) {
          if (sendGenerationClosedError(res, syncError)) return false;
          writeStderrLine(
            `o1-code serve: ${route} runtime sync failed after persistence`,
          );
          runtimeSync = { status: 'failed' };
        }
      }
      assertGenerationOpen?.();
      res.status(200).json({
        ...result,
        ...(runtimeSync ? { runtimeSync } : {}),
      });
      return true;
    } catch (err) {
      if (err instanceof ProviderInstallError && err.step === 'modelPurpose') {
        res
          .status(400)
          .json({ error: err.message, code: 'model_purpose_conflict' });
        return false;
      }
      sendBridgeError(res, err, {
        route,
        providerId: installRequest.providerId,
      });
      return false;
    }
  }

  function sendFlowResult(
    res: Response,
    route: string,
    action: () => LoginFlowSnapshot,
  ): boolean {
    try {
      res.status(200).json(action());
      return true;
    } catch (err) {
      if (err instanceof LoginFlowError) {
        sendLoginFlowError(res, err);
      } else {
        sendBridgeError(res, err, { route });
      }
      return false;
    }
  }
}

class InstallNotSaved extends Error {}

function findKnownProvider(id: string): ProviderConfig | undefined {
  return ALL_PROVIDERS.find((provider) => provider.id === id);
}

function stringField(
  body: Record<string, unknown>,
  name: string,
): string | undefined {
  const value = body[name];
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

const MAX_MODEL_IDS = 500;
const MAX_MODEL_ID_LENGTH = 512;

function parseModelIds(value: unknown): string[] | undefined {
  if (!Array.isArray(value) || value.length > MAX_MODEL_IDS) return undefined;
  const ids = value
    .map((item) => (typeof item === 'string' ? item.trim() : ''))
    .filter((item) => item.length > 0 && item.length <= MAX_MODEL_ID_LENGTH);
  return ids.length > 0 ? [...new Set(ids)] : undefined;
}

function sendLoginFlowError(res: Response, err: LoginFlowError): void {
  const status =
    err.code === 'flow_not_found' ? 404 : err.code === 'flow_state' ? 409 : 400;
  res.status(status).json({ error: err.message, code: err.code });
}
