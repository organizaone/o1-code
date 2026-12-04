/**
 * @license
 * Copyright 2025 O1-Code
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  afterAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
  type Mock,
} from 'vitest';
import { render } from 'ink-testing-library';
import { Text } from 'ink';
import chalk from 'chalk';
import { DefaultAppLayout } from './DefaultAppLayout.js';
import { themeManager } from '../themes/theme-manager.js';
import { UIStateContext, type UIState } from '../contexts/UIStateContext.js';
import {
  UIActionsContext,
  type UIActions,
} from '../contexts/UIActionsContext.js';
import { useAgentViewState } from '../contexts/AgentViewContext.js';
import { StreamingState } from '../types.js';

const originalColorEnv = vi.hoisted(() => {
  const original = {
    force: process.env['FORCE_COLOR'],
    noColor: process.env['NO_COLOR'],
  };
  process.env['FORCE_COLOR'] = '3';
  delete process.env['NO_COLOR'];
  return original;
});
afterAll(() => {
  if (originalColorEnv.force === undefined) delete process.env['FORCE_COLOR'];
  else process.env['FORCE_COLOR'] = originalColorEnv.force;
  if (originalColorEnv.noColor === undefined) delete process.env['NO_COLOR'];
  else process.env['NO_COLOR'] = originalColorEnv.noColor;
});

const dialogManagerMockState = vi.hoisted(() => ({
  lineCount: 1,
  probe: false,
  backgroundOpen: false,
  columns: 80,
  authChrome: false,
}));
vi.mock('../contexts/BackgroundTaskViewContext.js', async (importOriginal) => ({
  ...(await importOriginal<
    typeof import('../contexts/BackgroundTaskViewContext.js')
  >()),
  useBackgroundTaskViewState: () => ({
    entries: [],
    selectedIndex: 0,
    dialogMode: dialogManagerMockState.backgroundOpen ? 'list' : 'closed',
    dialogOpen: dialogManagerMockState.backgroundOpen,
    pillFocused: false,
    livePanelFocused: false,
    livePanelSelectedIndex: 0,
  }),
}));

vi.mock('../components/MainContent.js', () => ({
  MainContent: () =>
    dialogManagerMockState.authChrome ? null : <Text>MainContent</Text>,
}));

vi.mock('../components/UpdateNotification.js', () => ({
  UpdateNotification: ({ message }: { message: string }) => (
    <Text>{`UpdateNotification: ${message}`}</Text>
  ),
}));

vi.mock('../components/DialogManager.js', () => ({
  DialogManager: () => (
    <Text wrap="truncate-end">
      {dialogManagerMockState.probe
        ? 'W'.repeat(106) + 'RIGHT_EDGE'
        : Array.from(
            { length: dialogManagerMockState.lineCount },
            (_, i) => `DialogManager ${i + 1}`,
          ).join('\n')}
    </Text>
  ),
}));

vi.mock('../components/Composer.js', () => ({
  Composer: () => <Text>Composer</Text>,
}));

vi.mock('../components/messages/BtwMessage.js', () => ({
  BtwMessage: () => <Text>BtwMessage</Text>,
}));

vi.mock('../components/StickyTodoList.js', () => ({
  StickyTodoList: () => <Text>StickyTodoList</Text>,
}));

vi.mock('../components/agent-view/AgentTabBar.js', () => ({
  AgentTabBar: () => <Text>AgentTabBar</Text>,
}));

vi.mock('../components/agent-view/AgentChatView.js', () => ({
  AgentChatView: () => <Text>AgentChatView</Text>,
}));

vi.mock('../components/agent-view/AgentComposer.js', () => ({
  AgentComposer: () => <Text>AgentComposer</Text>,
}));

vi.mock('../hooks/useTerminalSize.js', () => ({
  useTerminalSize: () => ({ columns: dialogManagerMockState.columns }),
}));

vi.mock('../components/AppHeader.js', () => ({
  AppHeader: () => (
    <Text>
      {Array.from(
        { length: dialogManagerMockState.authChrome ? 6 : 1 },
        () => 'AppHeader',
      ).join('\n')}
    </Text>
  ),
}));

vi.mock('../contexts/AppContext.js', () => ({
  useAppContext: () => ({ version: '0.1.0' }),
}));

vi.mock('../contexts/AgentViewContext.js', () => ({
  useAgentViewState: vi.fn(),
}));

const mockedUseAgentViewState = useAgentViewState as Mock;

const mockUIActions = {
  refreshStatic: vi.fn(),
} as unknown as UIActions;

const baseUIState: Partial<UIState> = {
  dialogsVisible: false,
  isFeedbackDialogOpen: false,
  mainControlsRef: { current: null },
  mainAreaWidth: 80,
  terminalWidth: 80,
  terminalHeight: 24,
  staticExtraHeight: 0,
  constrainHeight: true,
  streamingState: StreamingState.Responding,
  historyManager: {
    addItem: vi.fn(),
    history: [],
    updateItem: vi.fn(),
    clearItems: vi.fn(),
    loadHistory: vi.fn(),
    truncateToItem: vi.fn(),
    compactOldItems: vi.fn(),
  },
  stickyTodos: [
    {
      id: 'todo-1',
      content: 'Pinned task',
      status: 'pending',
    },
  ],
  btwItem: null,
};

const renderLayout = (uiState: Partial<UIState>) =>
  render(
    <UIActionsContext.Provider value={mockUIActions}>
      <UIStateContext.Provider value={uiState as UIState}>
        <DefaultAppLayout />
      </UIStateContext.Provider>
    </UIActionsContext.Provider>,
  );

function frameHeight(frame: string): number {
  return frame.length === 0 ? 0 : frame.split('\n').length;
}

describe('DefaultAppLayout', () => {
  beforeEach(() => {
    dialogManagerMockState.lineCount = 1;
    dialogManagerMockState.probe = false;
    dialogManagerMockState.backgroundOpen = false;
    dialogManagerMockState.columns = 80;
    dialogManagerMockState.authChrome = false;
  });

  it('paints the full viewport with the selected light theme', () => {
    const previousLevel = chalk.level;
    const previousTheme = themeManager.getActiveTheme().name;
    chalk.level = 3;
    themeManager.setActiveTheme('O1-Code Light');
    mockedUseAgentViewState.mockReturnValue({
      activeView: 'main',
      agents: new Map(),
    });
    try {
      const { lastFrame, unmount } = renderLayout({
        ...baseUIState,
        useTerminalBuffer: true,
        terminalHeight: 24,
      });
      const output = lastFrame() ?? '';
      expect(output).toContain('\u001b[48;2;247;249;252m');
      expect(output).toContain('\u001b[38;2;22;32;51m');
      expect(output).toContain('Composer');
      unmount();
    } finally {
      chalk.level = previousLevel;
      themeManager.setActiveTheme(previousTheme);
    }
  });

  it('keeps the theme canvas across the viewport while the theme dialog is open', () => {
    mockedUseAgentViewState.mockReturnValue({
      activeView: 'main',
      agents: new Map(),
    });
    dialogManagerMockState.authChrome = true;
    const previousTheme = themeManager.getActiveTheme().name;
    themeManager.setActiveTheme('O1-Code Light');
    try {
      const { lastFrame, unmount } = renderLayout({
        ...baseUIState,
        useTerminalBuffer: true,
        dialogsVisible: true,
        isThemeDialogOpen: true,
        terminalHeight: 24,
      });
      expect(frameHeight(lastFrame() ?? '')).toBe(24);
      unmount();
    } finally {
      themeManager.setActiveTheme(previousTheme);
    }
  });

  it('repaints the canvas when the active theme changes', () => {
    mockedUseAgentViewState.mockReturnValue({
      activeView: 'main',
      agents: new Map(),
    });
    const previousTheme = themeManager.getActiveTheme().name;
    const state = { ...baseUIState, useTerminalBuffer: true } as UIState;
    const tree = () => (
      <UIActionsContext.Provider value={mockUIActions}>
        <UIStateContext.Provider value={state}>
          <DefaultAppLayout />
        </UIStateContext.Provider>
      </UIActionsContext.Provider>
    );
    themeManager.setActiveTheme('O1-Code Light');
    const { lastFrame, rerender, unmount } = render(tree());
    try {
      expect(lastFrame()).toContain('\u001b[48;2;247;249;252m');
      themeManager.setActiveTheme('O1-Code Dark');
      rerender(tree());
      expect(lastFrame()).toContain('\u001b[48;2;10;18;32m');
    } finally {
      unmount();
      themeManager.setActiveTheme(previousTheme);
    }
  });

  it('does not paint a theme background in legacy mode or with NO_COLOR', () => {
    mockedUseAgentViewState.mockReturnValue({
      activeView: 'main',
      agents: new Map(),
    });
    const previousTheme = themeManager.getActiveTheme().name;
    themeManager.setActiveTheme('O1-Code Light');
    try {
      const legacy = renderLayout({ ...baseUIState, useTerminalBuffer: false });
      expect(legacy.lastFrame()).not.toContain('\u001b[48;2;247;249;252m');
      legacy.unmount();
      process.env['NO_COLOR'] = '1';
      const noColor = renderLayout({ ...baseUIState, useTerminalBuffer: true });
      expect(noColor.lastFrame()).not.toContain('\u001b[48;2;247;249;252m');
      noColor.unmount();
    } finally {
      delete process.env['NO_COLOR'];
      themeManager.setActiveTheme(previousTheme);
    }
  });

  it('does not clip the right edge of the wide agent dashboard to the old 100-column cap', () => {
    mockedUseAgentViewState.mockReturnValue({
      activeView: 'main',
      agents: new Map(),
    });
    dialogManagerMockState.probe = true;
    dialogManagerMockState.backgroundOpen = true;
    dialogManagerMockState.columns = 120;
    const { lastFrame } = renderLayout({
      ...baseUIState,
      terminalWidth: 120,
      mainAreaWidth: 100,
      dialogsVisible: true,
    });
    expect(lastFrame()).toContain('RIGHT_EDGE');
  });

  it('renders sticky todo list before the composer in the main view', () => {
    mockedUseAgentViewState.mockReturnValue({
      activeView: 'main',
      agents: new Map(),
    });

    const { lastFrame } = renderLayout(baseUIState);
    const output = lastFrame() ?? '';

    expect(output).toContain('StickyTodoList');
    expect(output.indexOf('StickyTodoList')).toBeGreaterThan(
      output.indexOf('MainContent'),
    );
    expect(output.indexOf('StickyTodoList')).toBeLessThan(
      output.indexOf('Composer'),
    );
  });

  it('renders an update that arrives after startup above the composer', () => {
    mockedUseAgentViewState.mockReturnValue({
      activeView: 'main',
      agents: new Map(),
    });

    const { lastFrame } = renderLayout({
      ...baseUIState,
      updateInfo: {
        message: 'Update successful!',
        update: {
          latest: '0.20.0',
          current: '0.19.12',
          type: 'latest',
          name: '@organizaone/o1-code',
        },
      },
    });
    const output = lastFrame() ?? '';

    expect(output).toContain('UpdateNotification: Update successful!');
    expect(output.indexOf('UpdateNotification')).toBeLessThan(
      output.indexOf('Composer'),
    );
  });

  it('does not render sticky todo list when dialogs are visible', () => {
    mockedUseAgentViewState.mockReturnValue({
      activeView: 'main',
      agents: new Map(),
    });

    const { lastFrame } = renderLayout({
      ...baseUIState,
      dialogsVisible: true,
    });

    const output = lastFrame() ?? '';
    expect(output).not.toContain('StickyTodoList');
    expect(output).toContain('DialogManager 1');
  });

  it('keeps a tall dialog within the terminal frame when it appears', () => {
    mockedUseAgentViewState.mockReturnValue({
      activeView: 'main',
      agents: new Map(),
    });
    dialogManagerMockState.lineCount = 20;
    const terminalHeight = 8;

    const { lastFrame } = renderLayout({
      ...baseUIState,
      dialogsVisible: true,
      terminalHeight,
    });

    const output = lastFrame() ?? '';
    expect(frameHeight(output)).toBeLessThanOrEqual(terminalHeight);
    expect(output).toContain('DialogManager 1');
    expect(output).not.toContain('DialogManager 20');
  });

  it('gives a compact update its actions instead of reserving the transcript rows', () => {
    mockedUseAgentViewState.mockReturnValue({
      activeView: 'main',
      agents: new Map(),
    });
    dialogManagerMockState.columns = 60;
    dialogManagerMockState.lineCount = 6;
    const { lastFrame } = renderLayout({
      ...baseUIState,
      dialogsVisible: true,
      useTerminalBuffer: true,
      terminalWidth: 60,
      terminalHeight: 12,
      staticExtraHeight: 6,
      applicationUpdate: { visible: true } as UIState['applicationUpdate'],
    });
    const frame = lastFrame() ?? '';
    expect(frame).toContain('DialogManager 6');
    expect(frame).not.toContain('MainContent');
    expect(frameHeight(frame)).toBeLessThanOrEqual(12);
  });

  it.each([
    [true, false],
    [false, true],
  ])(
    'replaces the transcript with an update dialog in full-screen %s',
    (useTerminalBuffer, transcriptShown) => {
      mockedUseAgentViewState.mockReturnValue({
        activeView: 'main',
        agents: new Map(),
      });
      dialogManagerMockState.lineCount = 6;
      const { lastFrame } = renderLayout({
        ...baseUIState,
        dialogsVisible: true,
        useTerminalBuffer,
        terminalHeight: 40,
        applicationUpdate: { visible: true } as UIState['applicationUpdate'],
      });
      const frame = lastFrame() ?? '';
      expect(frame).toContain('DialogManager 6');
      expect(frame.includes('MainContent')).toBe(transcriptShown);
    },
  );

  it.each([
    [true, false, false, 18],
    [false, false, false, 13],
    [true, true, false, 16],
    [true, true, true, 14],
  ] as const)(
    'sizes full-screen authentication %s with exit flags %s/%s',
    (isAuthDialogOpen, ctrlCPressedOnce, ctrlDPressedOnce, visibleRows) => {
      mockedUseAgentViewState.mockReturnValue({
        activeView: 'main',
        agents: new Map(),
      });
      dialogManagerMockState.lineCount = 18;
      dialogManagerMockState.authChrome = true;
      const { lastFrame } = renderLayout({
        ...baseUIState,
        dialogsVisible: true,
        terminalHeight: 24,
        staticExtraHeight: 3,
        useTerminalBuffer: true,
        ctrlCPressedOnce,
        ctrlDPressedOnce,
        auth: { isAuthDialogOpen, authError: null } as UIState['auth'],
      });
      expect(lastFrame()).toContain(`DialogManager ${visibleRows}`);
      if (!isAuthDialogOpen)
        expect(lastFrame()).not.toContain('DialogManager 18');
      if (visibleRows < 18)
        expect(lastFrame()).not.toContain(`DialogManager ${visibleRows + 1}`);
      expect(frameHeight(lastFrame() ?? '')).toBeLessThanOrEqual(24);
    },
  );

  it.each([
    ['resume', { isResumeDialogOpen: true }, false, 18],
    ['delete', { isDeleteDialogOpen: true }, false, 18],
    ['resume', { isResumeDialogOpen: true }, true, 16],
    ['model', { isModelDialogOpen: true }, false, 18],
    ['settings', { isSettingsDialogOpen: true }, false, 18],
    ['transcript-keeping', {}, false, 13],
  ] as const)(
    'sizes a %s dialog in full-screen mode (Ctrl+C pressed: %s)',
    (_name, pickerState, ctrlCPressedOnce, visibleRows) => {
      mockedUseAgentViewState.mockReturnValue({
        activeView: 'main',
        agents: new Map(),
      });
      dialogManagerMockState.lineCount = 18;
      dialogManagerMockState.authChrome = true;
      const { lastFrame } = renderLayout({
        ...baseUIState,
        ...pickerState,
        dialogsVisible: true,
        terminalHeight: 24,
        staticExtraHeight: 3,
        useTerminalBuffer: true,
        ctrlCPressedOnce,
      });
      const frame = lastFrame() ?? '';
      expect(frame).toContain(`DialogManager ${visibleRows}`);
      if (visibleRows < 18)
        expect(frame).not.toContain(`DialogManager ${visibleRows + 1}`);
      expect(frameHeight(frame)).toBeLessThanOrEqual(24);
    },
  );

  it('does not cap a tall dialog when height constraints are disabled', () => {
    mockedUseAgentViewState.mockReturnValue({
      activeView: 'main',
      agents: new Map(),
    });
    dialogManagerMockState.lineCount = 20;
    const terminalHeight = 8;

    const { lastFrame } = renderLayout({
      ...baseUIState,
      dialogsVisible: true,
      terminalHeight,
      constrainHeight: false,
    });

    const output = lastFrame() ?? '';
    expect(frameHeight(output)).toBeGreaterThan(terminalHeight);
    expect(output).toContain('DialogManager 20');
  });

  it('lets a short approval panel leave room for the conversation', () => {
    mockedUseAgentViewState.mockReturnValue({
      activeView: 'main',
      agents: new Map(),
    });
    const { lastFrame } = renderLayout({
      ...baseUIState,
      dialogsVisible: true,
      isApprovalModeDialogOpen: true,
      terminalHeight: 40,
    });
    const frame = lastFrame() ?? '';
    expect(frame).toContain('DialogManager 1');
    expect(frameHeight(frame)).toBeLessThan(10);
  });

  it('still clips a tall approval panel to the available terminal height', () => {
    mockedUseAgentViewState.mockReturnValue({
      activeView: 'main',
      agents: new Map(),
    });
    dialogManagerMockState.lineCount = 20;
    const { lastFrame } = renderLayout({
      ...baseUIState,
      dialogsVisible: true,
      isApprovalModeDialogOpen: true,
      terminalHeight: 8,
    });
    const frame = lastFrame() ?? '';
    expect(frameHeight(frame)).toBeLessThanOrEqual(8);
    expect(frame).not.toContain('DialogManager 20');
  });

  it('does not render sticky todo list while waiting for confirmation', () => {
    mockedUseAgentViewState.mockReturnValue({
      activeView: 'main',
      agents: new Map(),
    });

    const { lastFrame } = renderLayout({
      ...baseUIState,
      streamingState: StreamingState.WaitingForConfirmation,
    });

    const output = lastFrame() ?? '';
    expect(output).not.toContain('StickyTodoList');
    expect(output).toContain('Composer');
  });

  it('does not render sticky todo list when agent is idle', () => {
    mockedUseAgentViewState.mockReturnValue({
      activeView: 'main',
      agents: new Map(),
    });

    const { lastFrame } = renderLayout({
      ...baseUIState,
      streamingState: StreamingState.Idle,
    });

    const output = lastFrame() ?? '';
    expect(output).not.toContain('StickyTodoList');
    expect(output).toContain('Composer');
  });

  it('does not render sticky todo list when feedback dialog is open', () => {
    mockedUseAgentViewState.mockReturnValue({
      activeView: 'main',
      agents: new Map(),
    });

    const { lastFrame } = renderLayout({
      ...baseUIState,
      isFeedbackDialogOpen: true,
    });

    const output = lastFrame() ?? '';
    expect(output).not.toContain('StickyTodoList');
    expect(output).toContain('Composer');
  });

  it('does not render sticky todo list in an agent tab view', () => {
    mockedUseAgentViewState.mockReturnValue({
      activeView: 'agent-1',
      agents: new Map([['agent-1', {}]]),
    });

    const { lastFrame } = renderLayout(baseUIState);

    const output = lastFrame() ?? '';
    expect(output).not.toContain('StickyTodoList');
    expect(output).toContain('AgentChatView');
    expect(output).toContain('AgentComposer');
  });

  it('renders update notifications in an agent tab view', () => {
    mockedUseAgentViewState.mockReturnValue({
      activeView: 'agent-1',
      agents: new Map([['agent-1', {}]]),
    });

    const { lastFrame } = renderLayout({
      ...baseUIState,
      updateInfo: {
        message: 'Update successful!',
        update: {
          latest: '0.20.0',
          current: '0.19.12',
          type: 'latest',
          name: '@organizaone/o1-code',
        },
      },
    });
    const output = lastFrame() ?? '';

    expect(output).toContain('UpdateNotification: Update successful!');
    expect(output.indexOf('UpdateNotification')).toBeLessThan(
      output.indexOf('AgentComposer'),
    );
  });
  describe('pinned header', () => {
    const updateInfo = {
      message: 'update!',
      update: {
        latest: '0.1.1',
        current: '0.1.0',
        type: 'minor',
        name: 'o1-code',
      },
    };

    beforeEach(() => {
      mockedUseAgentViewState.mockReturnValue({
        activeView: 'main',
        agents: new Map(),
      });
    });

    it('pins the header above the conversation in the full-screen mode', () => {
      const frame =
        renderLayout({ ...baseUIState, useTerminalBuffer: true }).lastFrame() ??
        '';
      expect(frame).toContain('AppHeader');
      expect(frame.indexOf('AppHeader')).toBeLessThan(
        frame.indexOf('MainContent'),
      );
    });

    it('leaves the header to the scrolling history in the other modes', () => {
      expect(
        renderLayout({ ...baseUIState, useTerminalBuffer: false }).lastFrame(),
      ).not.toContain('AppHeader');
    });

    it('keeps the update box only when the header is not pinned', () => {
      expect(
        renderLayout({
          ...baseUIState,
          useTerminalBuffer: true,
          updateInfo,
        }).lastFrame(),
      ).not.toContain('UpdateNotification');
      expect(
        renderLayout({
          ...baseUIState,
          useTerminalBuffer: false,
          updateInfo,
        }).lastFrame(),
      ).toContain('UpdateNotification: update!');
    });
  });
});
