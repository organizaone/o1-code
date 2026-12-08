// @vitest-environment jsdom
/**
 * @license
 * Copyright 2026 o1-code contributors
 * SPDX-License-Identifier: GPL-3.0-only
 */

import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { I18nProvider } from '../i18n';
import { ConnectModelNotice } from './ConnectModelNotice';

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

let container: HTMLDivElement | undefined;
let root: Root | undefined;

afterEach(() => {
  act(() => root?.unmount());
  container?.remove();
  root = undefined;
  container = undefined;
});

describe('ConnectModelNotice', () => {
  it('opens the account sign-in first and the other ways second', () => {
    const onConnect = vi.fn();
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    act(() => {
      root?.render(
        <I18nProvider language="en">
          <ConnectModelNotice onConnect={onConnect} />
        </I18nProvider>,
      );
    });
    const buttons = Array.from(container.querySelectorAll('button'));
    expect(buttons.map((button) => button.textContent)).toEqual([
      'Sign in with OrganizaOne',
      'Other ways to connect',
    ]);
    act(() => buttons[0]?.click());
    act(() => buttons[1]?.click());
    expect(onConnect.mock.calls).toEqual([['organizaone-sign-in'], ['groups']]);
  });
});
