// @vitest-environment jsdom
/**
 * @license
 * Copyright 2026 o1-code contributors
 * SPDX-License-Identifier: GPL-3.0-only
 */

import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { DaemonAuthAccount } from '@organizaone/o1-code-sdk/daemon';
import { I18nProvider } from '../../i18n';
import { WebShellThemeId } from '../../themeContext';
import { AccountMenu, type AccountMenuProps } from './AccountMenu';

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

let container: HTMLDivElement | undefined;
let root: Root | undefined;

afterEach(() => {
  act(() => root?.unmount());
  container?.remove();
  document.body.innerHTML = '';
  root = undefined;
  container = undefined;
});

const signedIn: DaemonAuthAccount = {
  v: 1,
  signedIn: true,
  provider: 'OrganizaOne',
  organizaOne: true,
  via: 'sign-in',
  modelId: 'gpt-5',
  deviceName: 'laptop',
  savedKey: true,
  accountUrl: 'https://example.test/account',
};

function render(overrides: Partial<AccountMenuProps> = {}) {
  const props: AccountMenuProps = {
    account: signedIn,
    collapsed: false,
    language: 'en',
    onLanguageChange: vi.fn(),
    theme: WebShellThemeId.Light,
    onThemeChange: vi.fn(),
    onConnect: vi.fn(),
    onOpenExternal: vi.fn(),
    onSignOut: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  };
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => {
    root?.render(
      <I18nProvider language="en">
        <AccountMenu {...props} />
      </I18nProvider>,
    );
  });
  return props;
}

async function openMenu() {
  await act(async () => {
    container
      ?.querySelector('button')
      ?.dispatchEvent(
        new MouseEvent('pointerdown', { bubbles: true, button: 0 }),
      );
  });
  const menu = document.body.querySelector('[role="menu"]');
  expect(menu).not.toBeNull();
  return menu as HTMLElement;
}

function item(menu: HTMLElement, label: string): HTMLElement {
  const found = Array.from(
    menu.querySelectorAll<HTMLElement>('[role="menuitem"]'),
  ).find((el) => el.textContent?.includes(label));
  expect(found).toBeDefined();
  return found as HTMLElement;
}

describe('AccountMenu', () => {
  it('names the signed-in account and its device on the trigger', () => {
    render();
    const trigger = container?.querySelector('button');
    expect(trigger?.getAttribute('aria-label')).toContain('laptop');
    expect(trigger?.textContent).toContain('O');
  });

  it('offers sign-out only when signed in', async () => {
    render({ account: { v: 1, signedIn: false } });
    const menu = await openMenu();
    expect(menu.textContent).not.toContain('Sign out');
    expect(menu.textContent).toContain('Connect');
  });

  it('opens the account page through the external opener', async () => {
    const props = render();
    const menu = await openMenu();
    await act(async () => item(menu, 'Manage account').click());
    expect(props.onOpenExternal).toHaveBeenCalledWith(
      'https://example.test/account',
    );
  });

  it('does not offer an account page that is not https', async () => {
    render({ account: { ...signedIn, accountUrl: 'javascript:alert(1)' } });
    const menu = await openMenu();
    expect(menu.textContent).not.toContain('Manage account');
  });

  it('confirms before signing out and closes once the daemon answered', async () => {
    const props = render();
    const menu = await openMenu();
    await act(async () => item(menu, 'Sign out').click());
    const dialog = document.body.querySelector('[role="alertdialog"]');
    expect(dialog).not.toBeNull();
    expect(props.onSignOut).not.toHaveBeenCalled();
    const confirm = Array.from(dialog?.querySelectorAll('button') ?? []).find(
      (button) => button.textContent === 'Sign out',
    );
    await act(async () => confirm?.click());
    expect(props.onSignOut).toHaveBeenCalledTimes(1);
    expect(document.body.querySelector('[role="alertdialog"]')).toBeNull();
  });

  it('keeps the confirmation open with the reason when sign-out fails', async () => {
    const props = render({
      onSignOut: vi.fn().mockRejectedValue(new Error('locked')),
    });
    const menu = await openMenu();
    await act(async () => item(menu, 'Sign out').click());
    const dialog = document.body.querySelector('[role="alertdialog"]');
    const confirm = Array.from(dialog?.querySelectorAll('button') ?? []).find(
      (button) => button.textContent === 'Sign out',
    );
    await act(async () => confirm?.click());
    expect(props.onSignOut).toHaveBeenCalledTimes(1);
    expect(
      document.body.querySelector('[role="alertdialog"] [role="alert"]')
        ?.textContent,
    ).toBe('locked');
  });
});
