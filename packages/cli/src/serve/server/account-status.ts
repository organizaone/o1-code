/**
 * @license
 * Copyright 2026 o1-code contributors
 * SPDX-License-Identifier: GPL-3.0-only
 */

import { findProviderByCredentials } from '@organizaone/o1-code-core/providers/all-providers.js';
import {
  credentialIdForProvider,
  isExportedCredentialEnv,
  isValidCredentialId,
  readCredential,
  withdrawExportedCredential,
} from '@organizaone/o1-code-core/providers/credential-store.js';
import { forgetO1Connect } from '@organizaone/o1-code-core/providers/o1-connect/session.js';
import { ORGANIZAONE_ACCOUNT_PATH } from '@organizaone/o1-code-core/providers/organizaone-device-state.js';
import { customProvider } from '@organizaone/o1-code-core/providers/presets/custom-provider.js';
import {
  ORGANIZAONE_ANTHROPIC_BASE_URL,
  isOrganizaOneBaseUrl,
  organizaoneProvider,
  reachesOrganizaOne,
} from '@organizaone/o1-code-core/providers/presets/organizaone.js';
import { logoutProvider, type LogoutSettings } from '../../commands/auth.js';
import { SettingScope } from '../../config/settings.js';
import type { ServeAccountStatus } from '../types.js';

/** The part of the merged settings the active login is read from. */
export interface AccountSettingsView {
  selectedType?: string;
  modelName?: string;
  modelProviders?: unknown;
}

interface ModelEntry {
  id?: unknown;
  baseUrl?: unknown;
  envKey?: unknown;
  credential?: unknown;
  connection?: unknown;
}

/** What a sign-out removes, beside what the page is shown. */
export interface ActiveAccount {
  status: ServeAccountStatus;
  credentialIds: string[];
  envKey?: string;
  tunnel: boolean;
}

function text(value: unknown): string | undefined {
  return typeof value === 'string' && value.length > 0 ? value : undefined;
}

function hostOf(baseUrl: string | undefined): string | undefined {
  if (!baseUrl) return undefined;
  try {
    return new URL(baseUrl).host;
  } catch {
    return undefined;
  }
}

function accountUrlFor(
  baseUrl: string | undefined,
  tunnel: boolean,
): string | undefined {
  const origin = tunnel
    ? ORGANIZAONE_ANTHROPIC_BASE_URL
    : isOrganizaOneBaseUrl(baseUrl)
      ? baseUrl
      : undefined;
  if (!origin) return undefined;
  try {
    const url = new URL(ORGANIZAONE_ACCOUNT_PATH, origin);
    return url.protocol === 'https:' ? url.toString() : undefined;
  } catch {
    return undefined;
  }
}

/**
 * The login of the model the settings select, as the terminal's sign-out
 * finds it: the entry of the selected model, its preset, and the saved keys it
 * reads. Nothing secret leaves here: no key, not even masked.
 */
export function describeActiveAccount(
  view: AccountSettingsView,
  env: NodeJS.ProcessEnv = process.env,
): ActiveAccount {
  const authType = view.selectedType;
  if (!authType) {
    return {
      status: { v: 1, signedIn: false },
      credentialIds: [],
      tunnel: false,
    };
  }
  const buckets =
    view.modelProviders && typeof view.modelProviders === 'object'
      ? (view.modelProviders as Record<string, unknown>)
      : {};
  const entries = Array.isArray(buckets[authType])
    ? (buckets[authType] as ModelEntry[])
    : [];
  const entry = entries.find(
    (candidate) =>
      candidate &&
      typeof candidate === 'object' &&
      candidate.id === view.modelName,
  );
  const baseUrl = text(entry?.baseUrl);
  const envKey = text(entry?.envKey);
  const tunnel = entry?.connection === 'o1-connect';
  const preset = findProviderByCredentials(baseUrl, envKey);
  const organizaOne = reachesOrganizaOne({
    baseUrl,
    connection: tunnel ? 'o1-connect' : undefined,
    model: view.modelName,
  });
  const credentialIds = [
    ...new Set([
      ...(text(entry?.credential) ? [text(entry?.credential)!] : []),
      ...(preset ? [credentialIdForProvider(preset.id)] : []),
    ]),
  ].filter((id) => isValidCredentialId(id) && readCredential(id));
  const saved = credentialIds[0] ? readCredential(credentialIds[0]) : undefined;
  const externalEnvKey =
    envKey && env[envKey] && !isExportedCredentialEnv(envKey)
      ? envKey
      : undefined;
  const local = preset?.uiGroup === 'local';
  const via: ServeAccountStatus['via'] = tunnel
    ? 'connection'
    : saved?.deviceName
      ? 'sign-in'
      : local
        ? 'local'
        : saved
          ? 'key'
          : externalEnvKey
            ? 'environment'
            : !preset || preset.id === customProvider.id
              ? 'custom'
              : 'key';
  const accountUrl = organizaOne ? accountUrlFor(baseUrl, tunnel) : undefined;
  return {
    status: {
      v: 1,
      signedIn: true,
      provider: organizaOne
        ? organizaoneProvider.label
        : preset && preset.id !== customProvider.id
          ? preset.label
          : (hostOf(baseUrl) ?? authType),
      organizaOne,
      via,
      ...(view.modelName ? { modelId: view.modelName } : {}),
      ...(saved?.deviceName ? { deviceName: saved.deviceName } : {}),
      ...(saved?.expiresAt ? { keyExpiresAt: saved.expiresAt } : {}),
      ...(accountUrl ? { accountUrl } : {}),
      ...(externalEnvKey ? { externalEnvKey } : {}),
      savedKey: credentialIds.length > 0,
      tunnel,
    },
    credentialIds,
    ...(envKey ? { envKey } : {}),
    tunnel,
  };
}

const SELECTED_AUTH_TYPE = 'security.auth.selectedType';

/**
 * Signs out as the terminal's `/logout` does: the saved keys and their
 * references, the copy exported to this process, the tunnel's configuration
 * and the choice of provider. Nothing is revoked at the provider, and a key
 * the environment holds is not o1-code's to remove.
 */
export async function signOutActiveAccount(
  account: ActiveAccount,
  settings: LogoutSettings,
  forgetTunnel: () => Promise<void> = forgetO1Connect,
): Promise<void> {
  for (const id of account.credentialIds) logoutProvider(id, settings);
  if (account.envKey) withdrawExportedCredential(account.envKey);
  for (const scope of [SettingScope.User, SettingScope.Workspace]) {
    const selected =
      settings.forScope(scope).originalSettings.security?.auth?.selectedType;
    if (selected !== undefined) {
      settings.setValue(scope, SELECTED_AUTH_TYPE, undefined);
    }
  }
  if (account.tunnel) await forgetTunnel();
}
