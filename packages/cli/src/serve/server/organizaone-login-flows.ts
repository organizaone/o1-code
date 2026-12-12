/**
 * @license
 * Copyright 2026 o1-code contributors
 * SPDX-License-Identifier: GPL-3.0-only
 */

import { randomUUID } from 'node:crypto';
import os from 'node:os';
import { AuthType } from '@organizaone/o1-code-core/utils/auth-type.js';
import type {
  ProviderKeyCheck,
  ProviderProtocol,
} from '@organizaone/o1-code-core/providers/model-discovery.js';
import type {
  ModelSpec,
  ProviderConfig,
} from '@organizaone/o1-code-core/providers/types.js';
import type {
  DeviceAuthorization,
  DeviceGrant,
  DeviceToken,
  FetchLike,
} from '@organizaone/o1-code-core/providers/organizaone-device-auth.js';
import { organizaoneO1gwProvider } from '@organizaone/o1-code-core/providers/presets/organizaone.js';
import type {
  O1ConnectErrorDescription,
  O1ConnectSession,
  SetupInfo,
} from '@organizaone/o1-code-core/providers/o1-connect/session.js';

/**
 * The OrganizaOne sign-ins of the Web Shell, run by the daemon: the account's
 * device authorization and the o1-gateway connection code. The browser only
 * starts a flow, answers its questions and picks the models; the token and
 * the device's key are made, checked and saved on the daemon host and never
 * leave it. One flow at a time: starting one cancels the one before.
 */

export type LoginFlowKind = 'sign-in' | 'connection';

export type LoginFlowState =
  | {
      status: 'waiting';
      userCode: string;
      verificationUri: string;
      verificationUriComplete: string;
      expiresAt: number;
    }
  | {
      status: 'confirm';
      device: string;
      url: string;
      fingerprints: string[];
    }
  | {
      status: 'working';
      stage: 'starting' | 'checking' | 'enrolling' | 'listing';
    }
  | { status: 'ready'; models: string[] }
  | {
      status: 'error';
      message: string;
      /** The same step may run again without starting over. */
      retry?: boolean;
      /** The secret store cannot be read; the user may set it aside. */
      unreadableStore?: boolean;
    };

export type LoginFlowSnapshot = {
  v: 1;
  flowId: string;
  kind: LoginFlowKind;
  providerId: string;
} & LoginFlowState;

/** What a finished flow hands to the provider install. */
export interface LoginFlowInstall {
  providerId: string;
  protocol: AuthType;
  /** The device token; empty for a tunnel, whose install writes a placeholder. */
  apiKey: string;
  credentialExtras?: { expiresAt?: string | null; deviceName?: string };
  discoveredModels?: readonly ModelSpec[];
}

export class LoginFlowError extends Error {
  constructor(
    readonly code:
      | 'flow_not_found'
      | 'flow_state'
      | 'unsupported_provider'
      | 'unsupported_protocol'
      | 'invalid_code',
    message: string,
  ) {
    super(message);
    this.name = 'LoginFlowError';
  }
}

/** Everything that reaches the network, the store or the clock. */
export interface LoginFlowDeps {
  startDeviceAuthorization(options: {
    baseUrl: string;
    deviceName: string;
    fetch: FetchLike;
    signal?: AbortSignal;
  }): Promise<DeviceAuthorization>;
  pollDeviceToken(options: {
    baseUrl: string;
    authorization: DeviceAuthorization;
    fetch: FetchLike;
    sleep: (ms: number, signal?: AbortSignal) => Promise<void>;
    signal?: AbortSignal;
  }): Promise<DeviceGrant>;
  sleep(ms: number, signal?: AbortSignal): Promise<void>;
  defaultDeviceName(hostname: string): string;
  checkProviderKey(options: {
    protocol: ProviderProtocol;
    baseUrl: string;
    apiKey: string;
    staticModels: readonly ModelSpec[];
    signal?: AbortSignal;
  }): Promise<ProviderKeyCheck>;
  checkO1ConnectStore(): Promise<void>;
  setupO1Connect(
    code: string,
    options: {
      onFingerprint(
        fingerprints: string[],
        info: SetupInfo,
      ): boolean | Promise<boolean>;
    },
  ): Promise<unknown>;
  openO1Connect(): Promise<O1ConnectSession>;
  setAsideUnreadableSecretStore(filePath: string): Promise<unknown>;
  describeO1ConnectError(
    error: unknown,
    context?: {
      stage?: 'setup' | 'open';
      code?: string;
      origin?: 'code' | 'sign-in';
    },
  ): O1ConnectErrorDescription;
  /** The library's error code, when the error is the library's. */
  o1ConnectErrorCode(error: unknown): string | undefined;
  o1ConnectBaseUrlFor(
    session: Pick<O1ConnectSession, 'baseUrl' | 'openaiBaseUrl'>,
    authType: AuthType | undefined,
  ): string;
  fetch: FetchLike;
  hostname(): string;
}

async function loadDefaultDeps(): Promise<LoginFlowDeps> {
  // Loaded on the first sign-in, not at daemon start: the tunnel library
  // and the device flow are not needed before then.
  const [deviceAuth, discovery, o1Connect] = await Promise.all([
    import('@organizaone/o1-code-core/providers/organizaone-device-auth.js'),
    import('@organizaone/o1-code-core/providers/model-discovery.js'),
    import('@organizaone/o1-code-core/providers/o1-connect/session.js'),
  ]);
  return {
    startDeviceAuthorization: deviceAuth.startDeviceAuthorization,
    pollDeviceToken: deviceAuth.pollDeviceToken,
    sleep: deviceAuth.abortableSleep,
    defaultDeviceName: deviceAuth.defaultDeviceName,
    checkProviderKey: (options) =>
      discovery.checkProviderKey({
        ...options,
        staticModels: [...options.staticModels],
      }),
    checkO1ConnectStore: () => o1Connect.checkO1ConnectStore(),
    setupO1Connect: (code, options) => o1Connect.setupO1Connect(code, options),
    openO1Connect: () => o1Connect.openO1Connect(),
    setAsideUnreadableSecretStore: o1Connect.setAsideUnreadableSecretStore,
    describeO1ConnectError: o1Connect.describeO1ConnectError,
    o1ConnectErrorCode: (error) =>
      o1Connect.isO1ConnectError(error) ? error.code : undefined,
    o1ConnectBaseUrlFor: o1Connect.o1ConnectBaseUrlFor,
    fetch: globalThis.fetch as unknown as FetchLike,
    hostname: () => os.hostname(),
  };
}

/** A connection code is short text; anything longer is not one. */
const MAX_CODE_LENGTH = 8 * 1024;
/** How long a fingerprint question waits for an answer. */
const CONFIRM_TIMEOUT_MS = 10 * 60_000;
/** How long a flow that stopped moving is kept, token included. */
const IDLE_FLOW_MS = 15 * 60_000;

interface Flow {
  id: string;
  kind: LoginFlowKind;
  provider: ProviderConfig;
  protocol: AuthType;
  baseUrl: string;
  controller: AbortController;
  state: LoginFlowState;
  token?: DeviceToken;
  discovered?: ModelSpec[];
  /** Answers the fingerprint question the library is waiting on. */
  answer?: (confirmed: boolean) => void;
  /** Runs the failed step again, when the error allows it. */
  retry?: () => void;
  unreadableFile?: string;
  completing?: boolean;
  /** The library is enrolling with the code; it cannot be aborted. */
  enrolling?: boolean;
  /** Cancelled while enrolling: dropped once the enrolment ends. */
  cancelRequested?: boolean;
  idleTimer?: ReturnType<typeof setTimeout>;
}

function protocolOf(authType: AuthType): ProviderProtocol {
  if (authType === AuthType.USE_ANTHROPIC) return 'anthropic';
  if (authType === AuthType.USE_GEMINI) return 'gemini';
  return 'openai';
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/**
 * Only an https page is handed to the browser as the approval link: the
 * address comes from the proxy, and the page puts it in an `href`.
 */
function isHttpsUrl(value: string): boolean {
  try {
    return new URL(value).protocol === 'https:';
  } catch {
    return false;
  }
}

export interface OrganizaOneLoginFlowsOptions {
  /** The providers a flow may be started for; the catalog's own by default. */
  findProvider(id: string): ProviderConfig | undefined;
  loadDeps?: () => Promise<LoginFlowDeps>;
}

export class OrganizaOneLoginFlows {
  private current: Flow | undefined;
  private deps: Promise<LoginFlowDeps> | undefined;

  constructor(private readonly options: OrganizaOneLoginFlowsOptions) {}

  private loadDeps(): Promise<LoginFlowDeps> {
    this.deps ??= (this.options.loadDeps ?? loadDefaultDeps)();
    // A failed load is tried again on the next flow.
    this.deps.catch(() => {
      this.deps = undefined;
    });
    return this.deps;
  }

  startSignIn(input: {
    providerId: string;
    protocol?: string;
  }): LoginFlowSnapshot {
    const flow = this.create('sign-in', input.providerId, input.protocol);
    this.runSignIn(flow);
    return this.snapshot(flow);
  }

  startConnection(input: {
    providerId: string;
    protocol?: string;
    code: unknown;
  }): LoginFlowSnapshot {
    // Only the code's text: a path typed in a browser would let the page
    // read files of the daemon host.
    if (
      typeof input.code !== 'string' ||
      input.code.trim().length === 0 ||
      input.code.length > MAX_CODE_LENGTH
    ) {
      throw new LoginFlowError('invalid_code', '`code` is required');
    }
    const code = input.code.trim();
    const flow = this.create('connection', input.providerId, input.protocol);
    this.runConnection(flow, code);
    return this.snapshot(flow);
  }

  get(flowId: string): LoginFlowSnapshot {
    const flow = this.find(flowId);
    // Picking the models may take a while: a page that still reads a ready
    // flow keeps it. Other states are bounded by their own clocks.
    if (flow.state.status === 'ready') this.touch(flow);
    return this.snapshot(flow);
  }

  confirm(flowId: string, confirmed: boolean): LoginFlowSnapshot {
    const flow = this.find(flowId);
    if (flow.state.status !== 'confirm' || !flow.answer) {
      throw new LoginFlowError(
        'flow_state',
        'Nothing is waiting for an answer',
      );
    }
    const answer = flow.answer;
    flow.answer = undefined;
    answer(confirmed);
    return this.snapshot(flow);
  }

  retry(flowId: string): LoginFlowSnapshot {
    const flow = this.find(flowId);
    if (flow.state.status !== 'error' || !flow.retry) {
      throw new LoginFlowError('flow_state', 'This step cannot be retried');
    }
    const retry = flow.retry;
    flow.retry = undefined;
    retry();
    return this.snapshot(flow);
  }

  /**
   * Keeps the unreadable secret file as a `.bak` and runs the failed step
   * again. The path is the one the store reported, never one from a request.
   */
  setAsideStore(flowId: string): LoginFlowSnapshot {
    const flow = this.find(flowId);
    const filePath = flow.unreadableFile;
    const retry = flow.retry;
    if (flow.state.status !== 'error' || !filePath || !retry) {
      throw new LoginFlowError('flow_state', 'No secret store to set aside');
    }
    flow.unreadableFile = undefined;
    flow.retry = undefined;
    this.update(flow, { status: 'working', stage: 'starting' });
    void this.loadDeps()
      .then((deps) => deps.setAsideUnreadableSecretStore(filePath))
      .then(retry, (error: unknown) => {
        if (this.current !== flow) return;
        this.update(flow, { status: 'error', message: errorMessage(error) });
      });
    return this.snapshot(flow);
  }

  /**
   * Installs what a ready flow produced. The flow, token included, is
   * forgotten once the install succeeded; a failed install leaves it ready,
   * so the models can be saved again without a new sign-in.
   */
  async complete<T>(
    flowId: string,
    install: (request: LoginFlowInstall) => Promise<T>,
  ): Promise<T> {
    const flow = this.find(flowId);
    if (flow.state.status !== 'ready' || flow.completing) {
      throw new LoginFlowError('flow_state', 'The sign-in is not finished');
    }
    flow.completing = true;
    try {
      const result = await install({
        providerId: flow.provider.id,
        protocol: flow.protocol,
        apiKey: flow.token?.accessToken ?? '',
        ...(flow.token
          ? {
              credentialExtras: {
                expiresAt: flow.token.expiresAt,
                ...(flow.token.deviceName
                  ? { deviceName: flow.token.deviceName }
                  : {}),
              },
            }
          : {}),
        ...(flow.discovered ? { discoveredModels: flow.discovered } : {}),
      });
      this.drop(flow);
      return result;
    } finally {
      flow.completing = false;
    }
  }

  cancel(flowId: string): void {
    const flow = this.current;
    if (flow?.id !== flowId) return;
    // The library takes no signal: an enrolment runs to its end, and the
    // device it saves stays on this host, as when the terminal's setup is
    // left at that point. The flow is dropped right after.
    if (flow.enrolling) {
      flow.cancelRequested = true;
      return;
    }
    this.drop(flow);
  }

  /** Stops every flow; the daemon is closing. */
  dispose(): void {
    if (this.current) this.drop(this.current);
  }

  private create(
    kind: LoginFlowKind,
    providerId: string,
    requestedProtocol: string | undefined,
  ): Flow {
    const provider = this.options.findProvider(providerId);
    const fits =
      kind === 'sign-in'
        ? provider?.signIn === 'organizaone-device'
        : provider?.connection === 'o1-connect';
    if (!provider || !fits) {
      throw new LoginFlowError(
        'unsupported_provider',
        `Unsupported provider for this flow: ${providerId}`,
      );
    }
    const allowed = provider.protocolOptions?.length
      ? provider.protocolOptions
      : [provider.protocol];
    const protocol = (requestedProtocol ?? provider.protocol) as AuthType;
    if (!allowed.includes(protocol)) {
      throw new LoginFlowError(
        'unsupported_protocol',
        `protocol must be one of: ${allowed.join(', ')}`,
      );
    }
    const baseUrl =
      provider.baseUrlByProtocol?.[protocol] ??
      (typeof provider.baseUrl === 'string' ? provider.baseUrl : '');
    if (!baseUrl) {
      throw new LoginFlowError(
        'unsupported_provider',
        `No address for this provider: ${providerId}`,
      );
    }
    // An enrolment spends the code and a save writes the credential: neither
    // can be stopped halfway, so a new flow waits for them.
    if (this.current?.enrolling || this.current?.completing) {
      throw new LoginFlowError(
        'flow_state',
        'Another sign-in is being saved; try again in a moment',
      );
    }
    if (this.current) this.drop(this.current);
    const flow: Flow = {
      id: randomUUID(),
      kind,
      provider,
      protocol,
      baseUrl,
      controller: new AbortController(),
      state: { status: 'working', stage: 'starting' },
    };
    this.current = flow;
    this.touch(flow);
    return flow;
  }

  private find(flowId: string): Flow {
    const flow = this.current;
    if (!flow || flow.id !== flowId) {
      throw new LoginFlowError('flow_not_found', 'No such sign-in');
    }
    return flow;
  }

  private snapshot(flow: Flow): LoginFlowSnapshot {
    return {
      v: 1,
      flowId: flow.id,
      kind: flow.kind,
      providerId: flow.provider.id,
      ...flow.state,
    };
  }

  private update(flow: Flow, state: LoginFlowState): void {
    if (this.current !== flow) return;
    flow.state = state;
    this.touch(flow);
  }

  /** A flow nobody moves for a while is dropped, with its token. */
  private touch(flow: Flow): void {
    if (flow.idleTimer) clearTimeout(flow.idleTimer);
    flow.idleTimer = setTimeout(() => {
      if (this.current === flow) this.drop(flow);
    }, IDLE_FLOW_MS);
    flow.idleTimer.unref?.();
  }

  private drop(flow: Flow): void {
    flow.controller.abort();
    flow.answer?.(false);
    flow.answer = undefined;
    flow.retry = undefined;
    flow.token = undefined;
    if (flow.idleTimer) clearTimeout(flow.idleTimer);
    if (this.current === flow) this.current = undefined;
  }

  private live(flow: Flow): boolean {
    return this.current === flow && !flow.controller.signal.aborted;
  }

  private runSignIn(flow: Flow): void {
    const { signal } = flow.controller;
    const run = async () => {
      const deps = await this.loadDeps();
      if (!this.live(flow)) return;
      const authorization = await deps.startDeviceAuthorization({
        baseUrl: flow.baseUrl,
        deviceName: deps.defaultDeviceName(deps.hostname()),
        fetch: deps.fetch,
        signal,
      });
      if (!this.live(flow)) return;
      if (
        !isHttpsUrl(authorization.verificationUri) ||
        !isHttpsUrl(authorization.verificationUriComplete)
      ) {
        throw new Error(
          'OrganizaOne answered the sign-in start with an address that is not https.',
        );
      }
      this.update(flow, {
        status: 'waiting',
        userCode: authorization.userCode,
        verificationUri: authorization.verificationUri,
        verificationUriComplete: authorization.verificationUriComplete,
        expiresAt: authorization.expiresAt,
      });
      const grant = await deps.pollDeviceToken({
        baseUrl: flow.baseUrl,
        authorization,
        fetch: deps.fetch,
        sleep: deps.sleep,
        signal,
      });
      if (!this.live(flow)) return;
      // The approver's choice, which may not be the one asked for: through
      // O1-Connect the code goes straight to the tunnel's setup, kept only
      // by that run, and what is installed is the tunnelled preset.
      if (grant.access === 'tunnel') {
        const tunnelled = this.options.findProvider(organizaoneO1gwProvider.id);
        if (tunnelled?.connection !== 'o1-connect') {
          throw new Error(
            'OrganizaOne approved this device through O1-Connect, which this daemon cannot set up.',
          );
        }
        flow.provider = tunnelled;
        this.runConnection(flow, grant.connectionCode, 'sign-in');
        return;
      }
      const token: DeviceToken = grant;
      flow.token = token;
      this.update(flow, { status: 'working', stage: 'checking' });
      const check = await deps.checkProviderKey({
        protocol: protocolOf(flow.protocol),
        baseUrl: flow.baseUrl,
        apiKey: token.accessToken,
        staticModels: flow.provider.models ?? [],
        signal,
      });
      if (!this.live(flow)) return;
      this.ready(flow, check);
    };
    run().catch((error: unknown) => {
      if (!this.live(flow)) return;
      flow.token = undefined;
      flow.retry = () => this.restart(flow, () => this.runSignIn(flow));
      this.update(flow, {
        status: 'error',
        message: errorMessage(error),
        retry: true,
      });
    });
  }

  private runConnection(
    flow: Flow,
    code: string,
    origin: 'code' | 'sign-in' = 'code',
  ): void {
    // Set once the fingerprints were confirmed: from there the library
    // enrols, and a store failure comes after the code's one use.
    let enrolling = false;
    let deps: LoginFlowDeps | undefined;
    const run = async () => {
      deps = await this.loadDeps();
      if (!this.live(flow)) return;
      // Before the code is used: a store that cannot be read is found while
      // the code still works.
      await deps.checkO1ConnectStore();
      if (!this.live(flow)) return;
      await deps
        .setupO1Connect(code, {
          onFingerprint: (fingerprints, info) =>
            new Promise<boolean>((resolve) => {
              if (!this.live(flow)) {
                resolve(false);
                return;
              }
              const timer = setTimeout(() => {
                if (flow.answer === answer) flow.answer = undefined;
                resolve(false);
              }, CONFIRM_TIMEOUT_MS);
              timer.unref?.();
              const answer = (confirmed: boolean) => {
                clearTimeout(timer);
                if (confirmed && this.live(flow)) {
                  enrolling = true;
                  flow.enrolling = true;
                  this.update(flow, { status: 'working', stage: 'enrolling' });
                }
                resolve(confirmed && this.live(flow));
              };
              flow.answer = answer;
              this.update(flow, {
                status: 'confirm',
                device: info.device,
                url: info.url,
                fingerprints: [...fingerprints],
              });
            }),
        })
        .finally(() => {
          flow.enrolling = false;
          // A cancel that came while the code was being spent takes effect now.
          if (flow.cancelRequested) this.drop(flow);
        });
      if (!this.live(flow)) return;
      this.listConnectionModels(flow);
    };
    this.update(flow, { status: 'working', stage: 'starting' });
    run().catch((error: unknown) => {
      if (!this.live(flow)) return;
      flow.answer = undefined;
      const described = deps
        ? deps.describeO1ConnectError(error, { stage: 'setup', code, origin })
        : { message: errorMessage(error) };
      const codeWasSpent =
        enrolling && deps?.o1ConnectErrorCode(error) === 'store_failed';
      const again = () =>
        this.restart(flow, () => this.runConnection(flow, code, origin));
      if (described.unreadableSecretFile && !codeWasSpent) {
        flow.unreadableFile = described.unreadableSecretFile;
        flow.retry = again;
        this.update(flow, {
          status: 'error',
          message: described.message,
          unreadableStore: true,
        });
        return;
      }
      const retry = !codeWasSpent && described.retrySameCode === true;
      flow.retry = retry ? again : undefined;
      this.update(flow, {
        status: 'error',
        message: codeWasSpent
          ? `${described.message} ${
              origin === 'sign-in'
                ? 'The code was used by this attempt and nothing was saved: sign in again.'
                : 'The code was used by this attempt and nothing was saved: make a new one.'
            }`
          : described.message,
        ...(retry ? { retry: true } : {}),
      });
    });
  }

  /** Opens the tunnel just saved and lists the models through it. */
  private listConnectionModels(flow: Flow): void {
    const { signal } = flow.controller;
    let deps: LoginFlowDeps | undefined;
    const run = async () => {
      deps = await this.loadDeps();
      // A cancel while the modules loaded must not open the tunnel at all.
      if (!this.live(flow)) return;
      this.update(flow, { status: 'working', stage: 'listing' });
      const session = await deps.openO1Connect();
      let check: ProviderKeyCheck;
      try {
        if (!this.live(flow)) return;
        check = await deps.checkProviderKey({
          protocol: protocolOf(flow.protocol),
          baseUrl: deps.o1ConnectBaseUrlFor(session, flow.protocol),
          apiKey: session.apiKey,
          staticModels: flow.provider.models ?? [],
          signal,
        });
      } finally {
        await session.close().catch(() => undefined);
      }
      if (!this.live(flow)) return;
      this.ready(flow, check);
    };
    run().catch((error: unknown) => {
      if (!this.live(flow)) return;
      // The code is spent: only the tunnel is tried again.
      const retry = deps?.o1ConnectErrorCode(error) === 'tunnel_unavailable';
      const described = deps
        ? deps.describeO1ConnectError(error, { stage: 'open' })
        : { message: errorMessage(error) };
      flow.retry = retry
        ? () => this.restart(flow, () => this.listConnectionModels(flow))
        : undefined;
      this.update(flow, {
        status: 'error',
        message: described.message,
        ...(retry ? { retry: true } : {}),
      });
    });
  }

  private ready(flow: Flow, check: ProviderKeyCheck): void {
    if (check.status === 'ok') flow.discovered = check.models;
    this.update(flow, {
      status: 'ready',
      models:
        check.status === 'ok' ? check.models.map((model) => model.id) : [],
    });
  }

  /** Runs a step again under a fresh signal, the flow id unchanged. */
  private restart(flow: Flow, step: () => void): void {
    if (this.current !== flow) return;
    flow.controller = new AbortController();
    this.update(flow, { status: 'working', stage: 'starting' });
    step();
  }
}
