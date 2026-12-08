/**
 * @license
 * Copyright 2026 o1-code contributors
 * SPDX-License-Identifier: GPL-3.0-only
 */

import { useState } from 'react';
import {
  ArrowLeftRightIcon,
  BoxesIcon,
  ExternalLinkIcon,
  LanguagesIcon,
  LogInIcon,
  LogOutIcon,
  MoonIcon,
  SettingsIcon,
  SunIcon,
} from 'lucide-react';
import type { DaemonAuthAccount } from '@organizaone/o1-code-sdk/daemon';
import {
  useI18n,
  WEB_SHELL_LANGUAGES,
  type WebShellLanguage,
} from '../../i18n';
import { WebShellThemeId, type WebShellTheme } from '../../themeContext';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '../ui/alert-dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from '../ui/dropdown-menu';
import styles from './AccountMenu.module.css';

const LANGUAGE_NAMES: Record<WebShellLanguage, string> = {
  en: 'English',
  'zh-CN': '中文',
};

const EXPIRY_WARNING_DAYS = 7;

export interface AccountMenuProps {
  /** `null` while the daemon has not answered, or cannot say. */
  account: DaemonAuthAccount | null;
  collapsed: boolean;
  language: WebShellLanguage;
  onLanguageChange: (language: WebShellLanguage) => void;
  theme: WebShellTheme;
  onThemeChange: (theme: WebShellTheme) => void;
  onConnect: () => void;
  onOpenModels?: () => void;
  onOpenSettings?: () => void;
  onOpenExternal: (url: string) => void;
  /** Signs out; rejects with the reason when the daemon refuses. */
  onSignOut: () => Promise<void>;
}

function initialOf(account: DaemonAuthAccount | null): string {
  const name = account?.signedIn ? account.provider : undefined;
  return name?.trim().charAt(0).toUpperCase() || '?';
}

/** The daemon already sends https only; a mismatched daemon may not. */
function httpsUrl(value: string | undefined): string | undefined {
  if (!value) return undefined;
  try {
    return new URL(value).protocol === 'https:' ? value : undefined;
  } catch {
    return undefined;
  }
}

function daysUntil(iso: string | undefined, now = Date.now()): number | null {
  if (!iso) return null;
  const at = Date.parse(iso);
  return Number.isFinite(at) ? (at - now) / 86_400_000 : null;
}

/**
 * The account at the foot of the sidebar: who the model is reached as, and
 * the things that go with it — the account page, the provider, the models,
 * language, color mode, settings and the sign-out.
 */
export function AccountMenu({
  account,
  collapsed,
  language,
  onLanguageChange,
  theme,
  onThemeChange,
  onConnect,
  onOpenModels,
  onOpenSettings,
  onOpenExternal,
  onSignOut,
}: AccountMenuProps) {
  const { t } = useI18n();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const signedIn = account?.signedIn === true;
  const accountUrl = signedIn ? httpsUrl(account.accountUrl) : undefined;

  const status = !account
    ? t('account.status.unknown')
    : !signedIn
      ? t('account.status.none')
      : account.deviceName
        ? t('account.status.device', { device: account.deviceName })
        : t(`account.via.${account.via ?? 'key'}`);
  const name = signedIn
    ? account.organizaOne && account.via === 'sign-in'
      ? t('account.organizaOne')
      : (account.provider ?? t('account.title'))
    : t('account.title');

  const left = daysUntil(account?.keyExpiresAt);
  const expiry =
    account?.keyExpiresAt && left !== null
      ? new Intl.DateTimeFormat(language, { dateStyle: 'medium' }).format(
          new Date(account.keyExpiresAt),
        )
      : null;

  const confirmSignOut = async () => {
    setBusy(true);
    setError(null);
    try {
      await onSignOut();
      setConfirming(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const removed =
    account?.via === 'local' || account?.tunnel
      ? t('account.signOut.removesConnection')
      : account?.savedKey
        ? t('account.signOut.removesKey')
        : t('account.signOut.disconnects');
  const kept = account?.externalEnvKey
    ? t('account.signOut.keepsEnv', { envKey: account.externalEnvKey })
    : account?.organizaOne && (account.savedKey || account.tunnel)
      ? t('account.signOut.keepsDevice')
      : account?.via === 'local'
        ? t('account.signOut.keepsServer')
        : account?.savedKey
          ? t('account.signOut.keepsKey')
          : t('account.signOut.noKey');

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            className={styles.trigger}
            aria-label={`${t('account.menu')}: ${name}, ${status}`}
            title={`${name} · ${status}`}
          >
            <span
              className={`${styles.avatar} ${signedIn ? '' : styles.avatarEmpty}`}
              aria-hidden="true"
            >
              {initialOf(account)}
            </span>
            {!collapsed && (
              <span className={styles.who}>
                <span className={styles.name}>{name}</span>
                <span className={styles.status}>{status}</span>
              </span>
            )}
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          side="top"
          align="start"
          className={styles.content}
        >
          <DropdownMenuLabel className={styles.header}>
            <span className={styles.headerName}>
              {signedIn ? account.provider : t('account.status.none')}
            </span>
            {signedIn && (
              <span className={styles.headerLine}>
                {t(`account.via.${account.via ?? 'key'}`)}
                {account.modelId ? ` · ${account.modelId}` : ''}
              </span>
            )}
            {signedIn && account.deviceName && (
              <span className={styles.headerLine}>
                {t('account.device', { device: account.deviceName })}
              </span>
            )}
            {expiry && left !== null && (
              <span
                className={
                  left <= EXPIRY_WARNING_DAYS
                    ? styles.headerWarning
                    : styles.headerLine
                }
                role={left <= EXPIRY_WARNING_DAYS ? 'status' : undefined}
              >
                {left <= 0
                  ? t('account.keyExpired', { date: expiry })
                  : t('account.keyExpires', { date: expiry })}
              </span>
            )}
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuGroup>
            {accountUrl && (
              <DropdownMenuItem onSelect={() => onOpenExternal(accountUrl)}>
                <ExternalLinkIcon />
                {t('account.manage')}
              </DropdownMenuItem>
            )}
            <DropdownMenuItem onSelect={onConnect}>
              {signedIn ? <ArrowLeftRightIcon /> : <LogInIcon />}
              {signedIn ? t('account.switch') : t('account.connect')}
            </DropdownMenuItem>
            {onOpenModels && (
              <DropdownMenuItem onSelect={onOpenModels}>
                <BoxesIcon />
                {t('account.models')}
              </DropdownMenuItem>
            )}
          </DropdownMenuGroup>
          <DropdownMenuSeparator />
          <DropdownMenuGroup>
            <DropdownMenuSub>
              <DropdownMenuSubTrigger>
                <LanguagesIcon />
                {t('account.language')}
                <span className={styles.subValue}>
                  {LANGUAGE_NAMES[language]}
                </span>
              </DropdownMenuSubTrigger>
              <DropdownMenuSubContent>
                <DropdownMenuRadioGroup
                  value={language}
                  onValueChange={(value) => {
                    const next = WEB_SHELL_LANGUAGES.find(
                      (code) => code === value,
                    );
                    if (next) onLanguageChange(next);
                  }}
                >
                  {WEB_SHELL_LANGUAGES.map((code) => (
                    <DropdownMenuRadioItem key={code} value={code}>
                      {LANGUAGE_NAMES[code]}
                    </DropdownMenuRadioItem>
                  ))}
                </DropdownMenuRadioGroup>
              </DropdownMenuSubContent>
            </DropdownMenuSub>
            <DropdownMenuSub>
              <DropdownMenuSubTrigger>
                {theme === WebShellThemeId.Dark ? <MoonIcon /> : <SunIcon />}
                {t('account.colorMode')}
              </DropdownMenuSubTrigger>
              <DropdownMenuSubContent>
                <DropdownMenuRadioGroup
                  value={theme}
                  onValueChange={(value) =>
                    onThemeChange(
                      value === WebShellThemeId.Dark
                        ? WebShellThemeId.Dark
                        : WebShellThemeId.Light,
                    )
                  }
                >
                  <DropdownMenuRadioItem value={WebShellThemeId.Light}>
                    {t('account.light')}
                  </DropdownMenuRadioItem>
                  <DropdownMenuRadioItem value={WebShellThemeId.Dark}>
                    {t('account.dark')}
                  </DropdownMenuRadioItem>
                </DropdownMenuRadioGroup>
              </DropdownMenuSubContent>
            </DropdownMenuSub>
            {onOpenSettings && (
              <DropdownMenuItem onSelect={onOpenSettings}>
                <SettingsIcon />
                {t('sidebar.settings')}
              </DropdownMenuItem>
            )}
          </DropdownMenuGroup>
          {signedIn && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                variant="destructive"
                onSelect={() => {
                  setError(null);
                  setConfirming(true);
                }}
              >
                <LogOutIcon />
                {t('account.signOut')}
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      <AlertDialog
        open={confirming}
        onOpenChange={(open) => {
          if (!open && !busy) setConfirming(false);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {t('account.signOut.title', {
                provider: account?.provider ?? '',
              })}
            </AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className={styles.confirm}>
                {account?.deviceName && (
                  <span>
                    {t('account.device', { device: account.deviceName })}
                  </span>
                )}
                <span>
                  {removed} {kept}
                </span>
                {error && (
                  <span className={styles.error} role="alert">
                    {error}
                  </span>
                )}
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>
              {t('account.signOut.cancel')}
            </AlertDialogCancel>
            <AlertDialogAction
              className="disabled:pointer-events-auto disabled:cursor-not-allowed"
              disabled={busy}
              onClick={(event) => {
                // Stay open until the daemon answered.
                event.preventDefault();
                void confirmSignOut();
              }}
            >
              {t('account.signOut')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
