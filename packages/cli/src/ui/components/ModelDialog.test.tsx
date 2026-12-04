/**
 * @license
 * Copyright 2025 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 */
// @vitest-environment jsdom

import { render, cleanup, act } from '@testing-library/react';
import { render as renderInk } from 'ink-testing-library';
import { Box as InkBox } from 'ink';
import process from 'node:process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { writeCredential } from '@organizaone/o1-code-core/providers/credential-store.js';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  DetailRow,
  ModelDialog,
  encodeAuxModelSelector,
} from './ModelDialog.js';
import { useKeypress } from '../hooks/useKeypress.js';
import { DescriptiveRadioButtonSelect } from './shared/DescriptiveRadioButtonSelect.js';
import { ConfigContext } from '../contexts/ConfigContext.js';
import { SettingsContext } from '../contexts/SettingsContext.js';
import { UIStateContext, type UIState } from '../contexts/UIStateContext.js';
import { StreamingState } from '../types.js';
import type { Config } from '@organizaone/o1-code-core';
import type { Content } from '@google/genai';
import type { ContentGeneratorConfig } from '@organizaone/o1-code-core/core/contentGenerator.js';
import { AuthType, DEFAULT_O1CODE_MODEL } from '@organizaone/o1-code-core';
import type { LoadedSettings } from '../../config/settings.js';
import { SettingScope } from '../../config/settings.js';
import {
  registerGatewayTransferConfirmation,
  getGatewayAccountSelection,
  takeGatewayTransfer,
} from '@organizaone/o1-code-core/providers/gateway-transfer.js';

const DEFAULT_TEST_MODELS = [
  {
    id: DEFAULT_O1CODE_MODEL,
    label: DEFAULT_O1CODE_MODEL,
    description: 'Default model',
  },
];

vi.mock('../hooks/useKeypress.js', () => ({
  useKeypress: vi.fn(),
}));
const mockedUseKeypress = vi.mocked(useKeypress);

vi.mock('./shared/DescriptiveRadioButtonSelect.js', () => ({
  DescriptiveRadioButtonSelect: vi.fn(() => null),
}));

const reachesOrganizaOneMock = vi.hoisted(() => vi.fn());
const modelListEditDialogMock = vi.hoisted(() =>
  vi.fn((_props: { onClose: () => void; onSaved: () => void }) => null),
);

vi.mock(
  '@organizaone/o1-code-core/providers/presets/organizaone.js',
  async (importOriginal) => ({
    ...(await importOriginal<
      typeof import('@organizaone/o1-code-core/providers/presets/organizaone.js')
    >()),
    reachesOrganizaOne: reachesOrganizaOneMock,
  }),
);
vi.mock('../auth/ModelListEditDialog.js', () => ({
  ModelListEditDialog: modelListEditDialogMock,
}));

// Helper to create getAvailableModelsForAuthType mock
const createMockGetAvailableModelsForAuthType = () =>
  vi.fn((t: AuthType) => {
    if (t === AuthType.USE_ANTHROPIC) {
      return DEFAULT_TEST_MODELS.map((m) => ({
        id: m.id,
        label: m.label,
        authType: AuthType.USE_ANTHROPIC,
      }));
    }
    return [];
  });
const mockedSelect = vi.mocked(DescriptiveRadioButtonSelect);

const renderComponent = (
  props: Partial<React.ComponentProps<typeof ModelDialog>> = {},
  contextValue: Partial<Config> | undefined = undefined,
  settingsValue: Partial<LoadedSettings> | undefined = undefined,
  uiStateValue: Partial<UIState> = {},
) => {
  const defaultProps = {
    onClose: vi.fn(),
  };
  const combinedProps = { ...defaultProps, ...props };

  const mockSettings = {
    isTrusted: true,
    user: { settings: {} },
    workspace: { settings: {} },
    setValue: vi.fn(),
    ...(settingsValue ?? {}),
  } as unknown as LoadedSettings;

  const recordSlashCommand = vi.fn();

  const mockConfig = {
    // --- Functions used by ModelDialog ---
    getModel: vi.fn(() => DEFAULT_O1CODE_MODEL),
    setModel: vi.fn().mockResolvedValue(undefined),
    switchModel: vi.fn().mockResolvedValue(undefined),
    getAuthType: vi.fn(() => 'anthropic'),
    getAllConfiguredModels: vi.fn(() =>
      DEFAULT_TEST_MODELS.map((m) => ({
        id: m.id,
        label: m.label,
        description: m.description || '',
        authType: AuthType.USE_ANTHROPIC,
      })),
    ),
    getModelsConfig: vi.fn(() => ({
      getGenerationConfig: vi.fn(() => ({ baseUrl: undefined })),
    })),
    getActiveRuntimeModelSnapshot: vi.fn(() => undefined),
    getChatRecordingService: vi.fn(() => ({ recordSlashCommand })),

    // --- Functions used by ClearcutLogger ---
    getUsageStatisticsEnabled: vi.fn(() => true),
    getSessionId: vi.fn(() => 'mock-session-id'),
    getDebugMode: vi.fn(() => false),
    getContentGeneratorConfig: vi.fn(() => ({
      authType: AuthType.USE_ANTHROPIC,
      model: DEFAULT_O1CODE_MODEL,
    })),
    getUseModelRouter: vi.fn(() => false),
    getProxy: vi.fn(() => undefined),

    // --- Spread test-specific overrides ---
    ...(contextValue ?? {}),
  } as unknown as Config;

  const mockHistoryManager = {
    addItem: vi.fn(),
  } as unknown as UIState['historyManager'];

  const renderResult = render(
    <SettingsContext.Provider value={mockSettings}>
      <ConfigContext.Provider value={mockConfig}>
        <UIStateContext.Provider
          value={
            { historyManager: mockHistoryManager, ...uiStateValue } as UIState
          }
        >
          <ModelDialog {...combinedProps} />
        </UIStateContext.Provider>
      </ConfigContext.Provider>
    </SettingsContext.Provider>,
  );

  return {
    ...renderResult,
    props: combinedProps,
    mockConfig,
    mockSettings,
    mockHistoryManager,
    recordSlashCommand,
  };
};

describe('<DetailRow />', () => {
  it('aligns values for short Portuguese labels', () => {
    const frame =
      renderInk(
        <InkBox flexDirection="column">
          <DetailRow label="Modalidade" value="text" />
          <DetailRow label="Contexto" value="tokens" />
          <DetailRow label="Base URL" value="url" />
        </InkBox>,
      ).lastFrame() ?? '';
    const lines = frame.split('\n');
    expect(lines[0]?.indexOf('text')).toBe(lines[1]?.indexOf('tokens'));
    expect(lines[1]?.indexOf('tokens')).toBe(lines[2]?.indexOf('url'));
  });

  it('keeps a space between a long label and its value', () => {
    const frame = renderInk(
      <DetailRow label="Janela de Contexto" value="1,000,000 tokens" />,
    ).lastFrame();
    expect(frame).toContain('Janela de Contexto: 1,000,000 tokens');
  });
});

describe('<ModelDialog />', () => {
  it.each([
    [false, 'o1gw/account/copilot/3/auto', AuthType.USE_ANTHROPIC],
    [true, 'o1gw/account/copilot/3/auto', AuthType.USE_ANTHROPIC],
    [true, 'o1gw/account/copilot/3/gpt-5', AuthType.USE_ANTHROPIC],
    [true, 'o1gw/own/claude/7/sonnet', AuthType.USE_ANTHROPIC],
    [true, 'o1gw/account/codex/8/gpt-5', AuthType.USE_OPENAI],
    [true, 'o1gw/group/copilot/9/auto', AuthType.USE_ANTHROPIC],
  ] as const)(
    'asks only when the history would cross to another route (gateway contract v2): %s %s %s',
    async (authorize, destination, destinationAuthType) => {
      const source = 'o1gw/account/copilot/2/auto';
      const baseUrl = 'https://api.organizaone.com/v1';
      let current: ContentGeneratorConfig = {
        model: source,
        authType: AuthType.USE_ANTHROPIC,
        baseUrl,
      };
      reachesOrganizaOneMock.mockReturnValue(true);
      const { mockConfig, mockSettings } = renderComponent(
        {},
        {
          getModel: vi.fn(() => current.model),
          getSessionId: vi.fn(() => 'synthetic-session'),
          getContentGeneratorConfig: vi.fn(() => current),
          switchModel: vi.fn(async (authType, model) => {
            current = { ...current, model, authType };
          }),
          getLlmClient: vi.fn(() => ({
            getHistoryShallow: () => [
              { role: 'model', parts: [{ text: 'completed synthetic reply' }] },
            ],
          })) as unknown as Config['getLlmClient'],
          getAllConfiguredModels: vi.fn(() =>
            [source, destination].map((id, index) => ({
              id,
              label: 'Same label',
              authType:
                id === source ? AuthType.USE_ANTHROPIC : destinationAuthType,
              baseUrl,
              capabilities: {
                gateway: {
                  nativeModel: 'auto',
                  account: {
                    provider: 'copilot',
                    id: index + 2,
                    publicName: 'Same label',
                  },
                },
              },
            })),
          ),
        },
      );
      const consent = vi.fn(async () => authorize);
      const unregister = registerGatewayTransferConfirmation(
        mockConfig,
        consent,
      );
      try {
        const props = mockedSelect.mock.calls.at(-1)![0];
        const choice = props.items.find(
          (item) =>
            typeof item.value === 'string' && item.value.includes(destination),
        )!;
        await act(async () => props.onSelect(choice.value));
        // Same gateway route: no prompt, the gateway rebuilds from the history. Another route still asks.
        const crossesRoute = destinationAuthType !== AuthType.USE_ANTHROPIC;
        expect(consent).toHaveBeenCalledTimes(crossesRoute ? 1 : 0);
        expect(takeGatewayTransfer(mockConfig)).toBeUndefined();
        if (authorize || !crossesRoute) {
          expect(mockConfig.switchModel).toHaveBeenCalledWith(
            destinationAuthType,
            destination,
            { baseUrl },
          );
          expect(mockSettings.setValue).toHaveBeenCalled();
          if (crossesRoute)
            expect(getGatewayAccountSelection(mockConfig)).toMatchObject({
              sourceModel: source,
              destinationModel: destination,
            });
          else expect(getGatewayAccountSelection(mockConfig)).toBeUndefined();
        } else {
          expect(mockConfig.switchModel).not.toHaveBeenCalled();
          expect(mockSettings.setValue).not.toHaveBeenCalled();
          expect(getGatewayAccountSelection(mockConfig)).toBeUndefined();
        }
      } finally {
        unregister();
        reachesOrganizaOneMock.mockReturnValue(false);
      }
    },
  );

  it.each([
    'pending-tool',
    'streaming-response',
    'changed-session',
    'new-pending-tool',
  ])(
    'keeps the source account when selection becomes unsafe: %s',
    async (scenario) => {
      const source = 'o1gw/account/copilot/2/auto';
      const destination = 'o1gw/own/claude/7/sonnet';
      const baseUrl = 'https://api.organizaone.com/v1';
      const pendingTool: Content = {
        role: 'model',
        parts: [{ functionCall: { id: 'pending', name: 'shell', args: {} } }],
      };
      const history: Content[] = [
        { role: 'model', parts: [{ text: 'completed' }] },
        ...(scenario === 'pending-tool' ? [pendingTool] : []),
      ];
      let sessionId = 'session-before';
      reachesOrganizaOneMock.mockReturnValue(true);
      const { mockConfig } = renderComponent(
        {},
        {
          getModel: vi.fn(() => source),
          getSessionId: vi.fn(() => sessionId),
          getContentGeneratorConfig: vi.fn(() => ({
            model: source,
            authType: AuthType.USE_ANTHROPIC,
            baseUrl,
          })),
          getLlmClient: vi.fn(() => ({
            getHistoryShallow: () => history,
          })) as unknown as Config['getLlmClient'],
          // The destination crosses to another route, which still asks for consent (gateway contract v2).
          getAllConfiguredModels: vi.fn(() =>
            [source, destination].map((id) => ({
              id,
              label: id,
              authType:
                id === source ? AuthType.USE_ANTHROPIC : AuthType.USE_OPENAI,
              baseUrl,
            })),
          ),
        },
        undefined,
        {
          streamingState:
            scenario === 'streaming-response'
              ? StreamingState.Responding
              : StreamingState.Idle,
        },
      );
      const confirm = vi.fn(async () => {
        if (scenario === 'changed-session') sessionId = 'session-after';
        if (scenario === 'new-pending-tool') history.push(pendingTool);
        return true;
      });
      const unregister = registerGatewayTransferConfirmation(
        mockConfig,
        confirm,
      );
      try {
        const props = mockedSelect.mock.calls.at(-1)![0];
        const choice = props.items.find(
          (item) =>
            typeof item.value === 'string' && item.value.includes(destination),
        )!;
        await act(async () => props.onSelect(choice.value));
        expect(mockConfig.switchModel).not.toHaveBeenCalled();
        expect(getGatewayAccountSelection(mockConfig)).toBeUndefined();
        expect(confirm).toHaveBeenCalledTimes(
          scenario === 'pending-tool' || scenario === 'streaming-response'
            ? 0
            : 1,
        );
      } finally {
        unregister();
        reachesOrganizaOneMock.mockReturnValue(false);
      }
    },
  );

  it.each(['same', 'accept', 'cancel', 'stale', 'changed-during-consent'])(
    'binds runtime selection to the active snapshot identity: %s',
    async (scenario) => {
      const model = 'o1gw/account/copilot/2/auto';
      const snapshotId = `$runtime|${AuthType.USE_ANTHROPIC}|${model}`;
      const sourceBaseUrl = 'https://gateway-a.example/v1';
      const destinationBaseUrl =
        scenario === 'same' ? sourceBaseUrl : 'https://gateway-b.example/v1';
      let snapshot: ReturnType<Config['getActiveRuntimeModelSnapshot']> = {
        id: snapshotId,
        modelId: model,
        authType: AuthType.USE_ANTHROPIC,
        baseUrl: destinationBaseUrl,
        apiKey: 'synthetic-runtime-key',
        sources: {},
        createdAt: 0,
      };
      let current: ContentGeneratorConfig = {
        model,
        authType: AuthType.USE_ANTHROPIC,
        baseUrl: sourceBaseUrl,
      };
      reachesOrganizaOneMock.mockReturnValue(true);
      const { mockConfig, mockSettings, container } = renderComponent(
        {},
        {
          getModel: vi.fn(() => current.model),
          getContentGeneratorConfig: vi.fn(() => current),
          getActiveRuntimeModelSnapshot: vi.fn(() => snapshot),
          getAllConfiguredModels: vi.fn(() => [
            {
              id: model,
              label: model,
              authType: AuthType.USE_ANTHROPIC,
              isRuntimeModel: true,
              runtimeSnapshotId: snapshotId,
            },
          ]),
          getLlmClient: vi.fn(() => ({
            getHistoryShallow: () => [
              { role: 'user', parts: [{ text: 'existing conversation' }] },
            ],
          })) as unknown as Config['getLlmClient'],
          switchModel: vi.fn(async () => {
            current = {
              ...current,
              model: snapshot!.modelId,
              authType: snapshot!.authType,
              baseUrl: snapshot!.baseUrl,
              apiKey: snapshot!.apiKey,
            };
          }),
        },
      );
      if (scenario === 'stale') snapshot = undefined;
      const confirm = vi.fn(async () => {
        if (scenario === 'changed-during-consent')
          snapshot = {
            ...snapshot!,
            baseUrl: 'https://changed-gateway.example/v1',
          };
        return scenario !== 'cancel';
      });
      const unregister = registerGatewayTransferConfirmation(
        mockConfig,
        confirm,
      );
      try {
        const select = mockedSelect.mock.calls.at(-1)![0];
        await act(async () => select.onSelect(snapshotId));
        expect(confirm).toHaveBeenCalledTimes(
          scenario === 'same' || scenario === 'stale' ? 0 : 1,
        );
        if (scenario === 'same' || scenario === 'accept') {
          expect(mockConfig.switchModel).toHaveBeenCalledWith(
            AuthType.USE_ANTHROPIC,
            snapshotId,
            { baseUrl: destinationBaseUrl },
          );
          expect(current.baseUrl).toBe(destinationBaseUrl);
          if (scenario === 'accept')
            expect(getGatewayAccountSelection(mockConfig)).toMatchObject({
              destinationModel: model,
            });
        } else {
          expect(mockConfig.switchModel).not.toHaveBeenCalled();
          expect(mockSettings.setValue).not.toHaveBeenCalled();
          expect(getGatewayAccountSelection(mockConfig)).toBeUndefined();
          if (scenario !== 'cancel')
            expect(container.textContent).toContain(
              'Reopen the model selector',
            );
        }
      } finally {
        unregister();
        reachesOrganizaOneMock.mockReturnValue(false);
      }
    },
  );

  beforeEach(() => {
    vi.clearAllMocks();
    // Ensure env-based fallback models don't leak into this suite from the developer environment.
    delete process.env['OPENAI_MODEL'];
    delete process.env['ANTHROPIC_MODEL'];
  });

  afterEach(() => {
    cleanup();
  });

  it('renders the title', () => {
    const { getByText } = renderComponent();
    expect(getByText('Select Model')).toBeDefined();
  });

  it('says the current model is marked and shows the key hints', () => {
    const { getByText, container } = renderComponent();
    expect(getByText(/the current one is marked/)).toBeDefined();
    expect(container.textContent).toContain(
      '↑↓ navigate · ←→ effort · enter select · esc close',
    );
  });

  it('does not claim a mark when the current model is not listed', () => {
    const { queryByText } = renderComponent(
      {},
      {
        getModel: vi.fn(() => 'a-model-not-in-the-list'),
      },
    );
    expect(queryByText(/the current one is marked/)).toBeNull();
  });

  it('marks only the current model with a dot', () => {
    renderComponent(
      {},
      {
        getModel: vi.fn(() => DEFAULT_O1CODE_MODEL),
        getAvailableModelsForAuthType:
          createMockGetAvailableModelsForAuthType(),
      },
    );
    const props = mockedSelect.mock.calls[0][0];
    const titleText = (index: number) =>
      renderInk(<InkBox>{props.items[index].title}</InkBox>).lastFrame() ?? '';

    expect(titleText(props.initialIndex ?? 0)).toContain('●');
    props.items.forEach((_: unknown, index: number) => {
      if (index !== props.initialIndex) {
        expect(titleText(index)).not.toContain('●');
      }
    });
  });

  it('passes all model options to DescriptiveRadioButtonSelect', () => {
    renderComponent();
    expect(mockedSelect).toHaveBeenCalledTimes(1);

    const props = mockedSelect.mock.calls[0][0];
    expect(props.items).toHaveLength(DEFAULT_TEST_MODELS.length);
    // coder-model is the only model and it has vision capability
    expect(props.items[0].value).toBe(
      `${AuthType.USE_ANTHROPIC}::${DEFAULT_O1CODE_MODEL}`,
    );
    expect(props.showNumbers).toBe(true);
  });

  it.each([
    {},
    { isFastModelMode: true },
    { isVoiceModelMode: true },
    { isVisionModelMode: true },
    { isCompactionModelMode: true },
    { isImageModelMode: true },
  ])(
    'keeps provider labels and unique model keys without displaying protocols: %j',
    (mode) => {
      renderComponent(mode, {
        getAllConfiguredModels: vi.fn(() =>
          [AuthType.USE_OPENAI, AuthType.USE_ANTHROPIC].map((authType) => ({
            id: 'shared-model',
            label: '[OrganizaOne] Shared model',
            authType,
            supportsImageGeneration: true,
          })),
        ),
        resolveImageGenerationModel: vi.fn(() => ({})),
      } as unknown as Partial<Config>);
      const { items } = mockedSelect.mock.calls[0][0];
      expect(items.map(({ value }) => value)).toEqual([
        'openai::shared-model',
        'anthropic::shared-model',
      ]);
      for (const item of items) {
        const view = renderInk(<InkBox>{item.title}</InkBox>);
        const title = view.lastFrame() ?? '';
        expect(title).toContain('[OrganizaOne] Shared model');
        expect(title).toContain('(shared-model)');
        expect(title).not.toMatch(/\[(?:openai|anthropic)\]/);
        view.unmount();
      }
    },
  );

  it('keeps the runtime marker without displaying its protocol', () => {
    renderComponent({}, {
      getAllConfiguredModels: vi.fn(() => [
        {
          id: 'runtime-model',
          label: 'Temporary model',
          authType: AuthType.USE_ANTHROPIC,
          isRuntimeModel: true,
          runtimeSnapshotId: '$runtime|anthropic|runtime-model',
        },
      ]),
    } as unknown as Partial<Config>);
    const item = mockedSelect.mock.calls[0][0].items[0];
    const view = renderInk(<InkBox>{item.title}</InkBox>);
    expect(view.lastFrame()).toContain('Temporary model');
    expect(view.lastFrame()).toContain('(Runtime)');
    expect(view.lastFrame()).not.toContain('[anthropic]');
    expect(item.value).toBe('$runtime|anthropic|runtime-model');
    view.unmount();
  });

  it('caps visible model options to the available dialog height', () => {
    renderComponent(
      { availableTerminalHeight: 20 },
      {
        getModel: vi.fn(() => 'model-1'),
        getAuthType: vi.fn(() => AuthType.USE_OPENAI),
        getAllConfiguredModels: vi.fn(() =>
          Array.from({ length: 12 }, (_, i) => ({
            id: `model-${i + 1}`,
            label: `Model ${i + 1}`,
            description: '',
            authType: AuthType.USE_OPENAI,
          })),
        ),
      },
    );

    const props = mockedSelect.mock.calls[0][0];
    expect(props.items).toHaveLength(12);
    expect(props.maxItemsToShow).toBe(6);
    // The picker deliberately leaves the ▲/▼ scroll indicators off: they are
    // two always-rendered chrome rows better spent on two more entries.
    expect(props.showScrollArrows).toBeUndefined();
  });

  it('floors visible model options to 1 when the terminal is very short', () => {
    renderComponent(
      { availableTerminalHeight: 5 },
      {
        getModel: vi.fn(() => 'model-1'),
        getAuthType: vi.fn(() => AuthType.USE_OPENAI),
        getAllConfiguredModels: vi.fn(() =>
          Array.from({ length: 12 }, (_, i) => ({
            id: `model-${i + 1}`,
            label: `Model ${i + 1}`,
            description: '',
            authType: AuthType.USE_OPENAI,
          })),
        ),
      },
    );

    const props = mockedSelect.mock.calls[0][0];
    expect(props.maxItemsToShow).toBe(1);
  });

  it('accounts for the taller two-row option height when descriptions are present', () => {
    renderComponent(
      { availableTerminalHeight: 20 },
      {
        getModel: vi.fn(() => 'model-1'),
        getAuthType: vi.fn(() => AuthType.USE_OPENAI),
        getAllConfiguredModels: vi.fn(() =>
          Array.from({ length: 12 }, (_, i) => ({
            id: `model-${i + 1}`,
            label: `Model ${i + 1}`,
            description: `Description ${i + 1}`,
            authType: AuthType.USE_OPENAI,
          })),
        ),
      },
    );

    const props = mockedSelect.mock.calls[0][0];
    expect(props.maxItemsToShow).toBe(3);
  });

  it('falls back to the default max item count when no terminal height is given', () => {
    renderComponent(
      {},
      {
        getModel: vi.fn(() => 'model-1'),
        getAuthType: vi.fn(() => AuthType.USE_OPENAI),
        getAllConfiguredModels: vi.fn(() =>
          Array.from({ length: 12 }, (_, i) => ({
            id: `model-${i + 1}`,
            label: `Model ${i + 1}`,
            description: '',
            authType: AuthType.USE_OPENAI,
          })),
        ),
      },
    );

    const props = mockedSelect.mock.calls[0][0];
    expect(props.maxItemsToShow).toBe(10);
  });

  it('clamps visible model options to the default max when the terminal is tall', () => {
    renderComponent(
      { availableTerminalHeight: 100 },
      {
        getModel: vi.fn(() => 'model-1'),
        getAuthType: vi.fn(() => AuthType.USE_OPENAI),
        getAllConfiguredModels: vi.fn(() =>
          Array.from({ length: 12 }, (_, i) => ({
            id: `model-${i + 1}`,
            label: `Model ${i + 1}`,
            description: '',
            authType: AuthType.USE_OPENAI,
          })),
        ),
      },
    );

    // floor((100 - 14) / 1) = 86 rows of budget, clamped to the 10-item max.
    const props = mockedSelect.mock.calls[0][0];
    expect(props.maxItemsToShow).toBe(10);
  });

  it('lets a full-height dialog show more than the default max', () => {
    renderComponent(
      { availableTerminalHeight: 30, fillHeight: true },
      {
        getModel: vi.fn(() => 'model-1'),
        getAuthType: vi.fn(() => AuthType.USE_OPENAI),
        getAllConfiguredModels: vi.fn(() =>
          Array.from({ length: 20 }, (_, i) => ({
            id: `model-${i + 1}`,
            label: `Model ${i + 1}`,
            description: '',
            authType: AuthType.USE_OPENAI,
          })),
        ),
      },
    );

    // floor((30 - 14 - 3 spare) / 1) = 13 rows of budget, past the 10-item max.
    const props = mockedSelect.mock.calls[0][0];
    expect(props.maxItemsToShow).toBe(13);
  });

  it('shrinks visible model options to leave room for a displayed error message', async () => {
    const switchModel = vi.fn().mockRejectedValue(new Error('network down'));

    renderComponent(
      { availableTerminalHeight: 20 },
      {
        getModel: vi.fn(() => 'model-1'),
        getAuthType: vi.fn(() => AuthType.USE_OPENAI),
        switchModel,
        getAllConfiguredModels: vi.fn(() =>
          Array.from({ length: 12 }, (_, i) => ({
            id: `model-${i + 1}`,
            label: `Model ${i + 1}`,
            description: '',
            authType: AuthType.USE_OPENAI,
          })),
        ),
      },
    );

    const initialProps = mockedSelect.mock.calls[0][0];
    expect(initialProps.maxItemsToShow).toBe(6);

    await act(async () => {
      await initialProps.onSelect(initialProps.items[0].value);
    });

    const propsAfterError =
      mockedSelect.mock.calls[mockedSelect.mock.calls.length - 1][0];
    // errorMessage = "Failed to switch model to 'model-1'.\n\nnetwork down"
    // (3 lines) -> errorMessageRows = 2 + 3 = 5 ->
    // max(1, floor((20 - 14 - 5) / 1)) = 1.
    expect(propsAfterError.maxItemsToShow).toBe(1);
  });

  it('initializes with the model from ConfigContext', () => {
    const mockGetModel = vi.fn(() => DEFAULT_O1CODE_MODEL);
    renderComponent(
      {},
      {
        getModel: mockGetModel,
        getAvailableModelsForAuthType:
          createMockGetAvailableModelsForAuthType(),
      },
    );

    expect(mockGetModel).toHaveBeenCalled();
    // Calculate expected index dynamically based on model list
    const expectedIndex = DEFAULT_TEST_MODELS.findIndex(
      (m) => m.id === DEFAULT_O1CODE_MODEL,
    );
    expect(mockedSelect).toHaveBeenCalledWith(
      expect.objectContaining({
        initialIndex: expectedIndex,
      }),
      undefined,
    );
  });

  it('initializes with default coder model if context is not provided', () => {
    renderComponent({}, undefined);

    expect(mockedSelect).toHaveBeenCalledWith(
      expect.objectContaining({
        initialIndex: 0,
      }),
      undefined,
    );
  });

  it('initializes with default coder model if getModel returns undefined', () => {
    const mockGetModel = vi.fn(() => undefined as unknown as string);
    renderComponent(
      {},
      {
        getModel: mockGetModel,
        getAvailableModelsForAuthType:
          createMockGetAvailableModelsForAuthType(),
      },
    );

    expect(mockGetModel).toHaveBeenCalled();

    // When getModel returns undefined, preferredModel falls back to DEFAULT_O1CODE_MODEL
    // which has index 0, so initialIndex should be 0
    expect(mockedSelect).toHaveBeenCalledWith(
      expect.objectContaining({
        initialIndex: 0,
      }),
      undefined,
    );
    expect(mockedSelect).toHaveBeenCalledTimes(1);
  });

  it('notes the switch in one line with the context size', async () => {
    const { mockHistoryManager } = renderComponent({}, {
      getModel: vi.fn(() => 'gpt-4'),
      getAuthType: vi.fn(() => AuthType.USE_OPENAI),
      switchModel: vi.fn().mockResolvedValue(undefined),
      getAvailableModelsForAuthType: vi.fn((t: AuthType) =>
        t === AuthType.USE_OPENAI
          ? [{ id: 'gpt-4', label: 'GPT-4', authType: t }]
          : [],
      ),
      getAllConfiguredModels: vi.fn(() => [
        {
          id: 'gpt-4',
          label: 'GPT-4',
          description: 'GPT-4 model',
          authType: AuthType.USE_OPENAI,
        },
      ]),
      getContentGeneratorConfig: vi.fn(() => ({
        authType: AuthType.USE_OPENAI,
        model: 'gpt-4',
        contextWindowSize: 1_000_000,
      })),
    } as unknown as Partial<Config>);

    await mockedSelect.mock.calls[0][0].onSelect(
      `${AuthType.USE_OPENAI}::gpt-4`,
    );

    expect(mockHistoryManager.addItem).toHaveBeenCalledWith(
      { type: 'info', text: 'model switched to gpt-4 · 1M ctx' },
      expect.any(Number),
    );
  });

  it('calls config.switchModel and onClose when selecting a model', async () => {
    const switchModel = vi.fn().mockResolvedValue(undefined);
    const getAuthType = vi.fn(() => AuthType.USE_OPENAI);
    const getAvailableModelsForAuthType = vi.fn((t: AuthType) => {
      if (t === AuthType.USE_OPENAI) {
        return [{ id: 'gpt-4', label: 'GPT-4', authType: t }];
      }
      if (t === AuthType.USE_ANTHROPIC) {
        return DEFAULT_TEST_MODELS.map((m) => ({
          id: m.id,
          label: m.label,
          authType: AuthType.USE_ANTHROPIC,
        }));
      }
      return [];
    });

    const { props, mockSettings } = renderComponent({}, {
      getModel: vi.fn(() => 'gpt-4'),
      getAuthType,
      switchModel,
      getAvailableModelsForAuthType,
      getAllConfiguredModels: vi.fn(() => [
        ...DEFAULT_TEST_MODELS.map((m) => ({
          id: m.id,
          label: m.label,
          description: m.description || '',
          authType: AuthType.USE_ANTHROPIC,
        })),
        {
          id: 'gpt-4',
          label: 'GPT-4',
          description: 'GPT-4 model',
          authType: AuthType.USE_OPENAI,
        },
      ]),
      getContentGeneratorConfig: vi.fn(() => ({
        authType: AuthType.USE_OPENAI,
        model: 'gpt-4',
      })),
    } as unknown as Partial<Config>);

    const childOnSelect = mockedSelect.mock.calls[0][0].onSelect;
    expect(childOnSelect).toBeDefined();

    // Select the OpenAI model
    await childOnSelect(`${AuthType.USE_OPENAI}::gpt-4`);

    expect(switchModel).toHaveBeenCalledWith(AuthType.USE_OPENAI, 'gpt-4', {
      baseUrl: undefined,
    });
    expect(mockSettings.setValue).toHaveBeenCalledWith(
      SettingScope.User,
      'model.name',
      'gpt-4',
    );
    // The selected provider has no baseUrl, so the disambiguator must be
    // cleared with an empty-string tombstone (overrides any lower-scope value).
    expect(mockSettings.setValue).toHaveBeenCalledWith(
      SettingScope.User,
      'model.baseUrl',
      '',
    );
    expect(mockSettings.setValue).toHaveBeenCalledWith(
      SettingScope.User,
      'security.auth.selectedType',
      AuthType.USE_OPENAI,
    );
    expect(props.onClose).toHaveBeenCalledTimes(1);
  });

  it('persists model.baseUrl alongside model.name when the selected provider has a baseUrl', async () => {
    const switchModel = vi.fn().mockResolvedValue(undefined);
    const { props, mockSettings } = renderComponent({}, {
      getModel: vi.fn(() => 'qwen3.7-max'),
      getAuthType: vi.fn(() => AuthType.USE_OPENAI),
      switchModel,
      getAllConfiguredModels: vi.fn(() => [
        {
          id: 'qwen3.7-max',
          label: '[Token Plan] qwen3.7-max',
          description: '',
          authType: AuthType.USE_OPENAI,
          baseUrl: 'https://token-plan.example.com/v1',
          envKey: 'TOKEN_PLAN_KEY',
        },
        {
          id: 'qwen3.7-max',
          label: '[Acme] qwen3.7-max',
          description: '',
          authType: AuthType.USE_OPENAI,
          baseUrl: 'https://acme.example.com/v1',
          envKey: 'ACME_KEY',
        },
      ]),
      getContentGeneratorConfig: vi.fn(() => ({
        authType: AuthType.USE_OPENAI,
        model: 'qwen3.7-max',
        baseUrl: 'https://acme.example.com/v1',
      })),
    } as unknown as Partial<Config>);

    const childOnSelect = mockedSelect.mock.calls[0][0].onSelect;
    // Select the Acme entry (second provider with the same id).
    await childOnSelect(
      `${AuthType.USE_OPENAI}::qwen3.7-max\0https://acme.example.com/v1`,
    );

    expect(switchModel).toHaveBeenCalledWith(
      AuthType.USE_OPENAI,
      'qwen3.7-max',
      {
        baseUrl: 'https://acme.example.com/v1',
      },
    );
    expect(mockSettings.setValue).toHaveBeenCalledWith(
      SettingScope.User,
      'model.name',
      'qwen3.7-max',
    );
    expect(mockSettings.setValue).toHaveBeenCalledWith(
      SettingScope.User,
      'model.baseUrl',
      'https://acme.example.com/v1',
    );
    expect(props.onClose).toHaveBeenCalledTimes(1);
  });

  it('falls back to the picker entry baseUrl when switchModel does not propagate it', async () => {
    // Regression guard for the `after?.baseUrl ?? selectedEntry?.model.baseUrl`
    // fallback: if switchModel succeeds but getContentGeneratorConfig returns a
    // config WITHOUT baseUrl, the disambiguator must still be persisted from the
    // selected picker entry's baseUrl — otherwise an empty-string tombstone would
    // be written and the wrong same-id provider would resolve on next launch.
    const switchModel = vi.fn().mockResolvedValue(undefined);
    const { props, mockSettings } = renderComponent({}, {
      getModel: vi.fn(() => 'qwen3.7-max'),
      getAuthType: vi.fn(() => AuthType.USE_OPENAI),
      switchModel,
      getAllConfiguredModels: vi.fn(() => [
        {
          id: 'qwen3.7-max',
          label: '[Token Plan] qwen3.7-max',
          description: '',
          authType: AuthType.USE_OPENAI,
          baseUrl: 'https://token-plan.example.com/v1',
          envKey: 'TOKEN_PLAN_KEY',
        },
        {
          id: 'qwen3.7-max',
          label: '[Acme] qwen3.7-max',
          description: '',
          authType: AuthType.USE_OPENAI,
          baseUrl: 'https://acme.example.com/v1',
          envKey: 'ACME_KEY',
        },
      ]),
      // Resolved config has NO baseUrl, so `after?.baseUrl` is undefined and the
      // `?? selectedEntry?.model.baseUrl` fallback must supply the disambiguator.
      getContentGeneratorConfig: vi.fn(() => ({
        authType: AuthType.USE_OPENAI,
        model: 'qwen3.7-max',
      })),
    } as unknown as Partial<Config>);

    const childOnSelect = mockedSelect.mock.calls[0][0].onSelect;
    // Select the Acme entry (second provider with the same id).
    await childOnSelect(
      `${AuthType.USE_OPENAI}::qwen3.7-max\0https://acme.example.com/v1`,
    );

    expect(mockSettings.setValue).toHaveBeenCalledWith(
      SettingScope.User,
      'model.name',
      'qwen3.7-max',
    );
    // baseUrl comes from the picker entry, not the (baseUrl-less) resolved config.
    expect(mockSettings.setValue).toHaveBeenCalledWith(
      SettingScope.User,
      'model.baseUrl',
      'https://acme.example.com/v1',
    );
    expect(props.onClose).toHaveBeenCalledTimes(1);
  });

  it('shows MiniMax-M3 image + video modality and 1M context details', () => {
    const { getByText } = renderComponent({}, {
      getModel: vi.fn(() => 'MiniMax-M3'),
      getAuthType: vi.fn(() => AuthType.USE_OPENAI),
      getAllConfiguredModels: vi.fn(() => [
        {
          id: 'MiniMax-M3',
          label: '[MiniMax] MiniMax-M3',
          description: '',
          authType: AuthType.USE_OPENAI,
          baseUrl: 'https://api.minimaxi.com/v1',
          envKey: 'MINIMAX_API_KEY',
          modalities: { image: true, video: true },
          contextWindowSize: 1000000,
        },
      ]),
      getModelsConfig: vi.fn(() => ({
        getGenerationConfig: vi.fn(() => ({
          baseUrl: 'https://api.minimaxi.com/v1',
        })),
      })),
    } as unknown as Partial<Config>);

    expect(getByText('Modality:')).toBeDefined();
    expect(getByText('text · image · video')).toBeDefined();
    expect(getByText('Context:')).toBeDefined();
    expect(getByText('1,000,000 tokens')).toBeDefined();
  });

  it('exports the saved provider key into its variable before switching', async () => {
    const previousMinimaxKey = process.env['MINIMAX_API_KEY'];
    delete process.env['MINIMAX_API_KEY'];
    const previousHome = process.env['O1CODE_HOME'];
    const home = fs.mkdtempSync(path.join(os.tmpdir(), 'o1-model-dialog-'));
    process.env['O1CODE_HOME'] = home;
    writeCredential('minimax', { apiKey: 'sk-minimax-from-store' });

    try {
      const switchModel = vi.fn().mockImplementation(async () => {
        expect(process.env['MINIMAX_API_KEY']).toBe('sk-minimax-from-store');
      });

      renderComponent(
        {},
        {
          getModel: vi.fn(() => 'MiniMax-M2.7'),
          getAuthType: vi.fn(() => AuthType.USE_OPENAI),
          switchModel,
          getAllConfiguredModels: vi.fn(() => [
            {
              id: 'MiniMax-M3',
              label: '[MiniMax] MiniMax-M3',
              description: '',
              authType: AuthType.USE_OPENAI,
              baseUrl: 'https://api.minimaxi.com/v1',
              envKey: 'MINIMAX_API_KEY',
              modalities: { image: true, video: true },
              contextWindowSize: 1000000,
            },
          ]),
          getModelsConfig: vi.fn(() => ({
            getGenerationConfig: vi.fn(() => ({
              baseUrl: 'https://api.minimaxi.com/v1',
            })),
          })),
          getContentGeneratorConfig: vi.fn(() => ({
            authType: AuthType.USE_OPENAI,
            model: 'MiniMax-M3',
            apiKey: 'sk-minimax-from-settings',
            baseUrl: 'https://api.minimaxi.com/v1',
          })),
        } as unknown as Partial<Config>,
        {
          // A key in settings.env is no longer a key source.
          merged: {
            env: { MINIMAX_API_KEY: 'sk-minimax-from-settings' },
          },
        } as unknown as Partial<LoadedSettings>,
      );

      const selected = mockedSelect.mock.calls[0][0].items[0].value;
      await mockedSelect.mock.calls[0][0].onSelect(selected);

      expect(switchModel).toHaveBeenCalledWith(
        AuthType.USE_OPENAI,
        'MiniMax-M3',
        { baseUrl: 'https://api.minimaxi.com/v1' },
      );
    } finally {
      if (previousMinimaxKey === undefined) {
        delete process.env['MINIMAX_API_KEY'];
      } else {
        process.env['MINIMAX_API_KEY'] = previousMinimaxKey;
      }
      if (previousHome === undefined) delete process.env['O1CODE_HOME'];
      else process.env['O1CODE_HOME'] = previousHome;
      fs.rmSync(home, { recursive: true, force: true });
    }
  });

  it('stores authType-qualified selectors in fast model mode', async () => {
    const setFastModel = vi.fn();
    const { props, mockSettings, recordSlashCommand } = renderComponent(
      { isFastModelMode: true },
      {
        getAuthType: vi.fn(() => AuthType.USE_ANTHROPIC),
        getModel: vi.fn(() => 'claude-opus-4-7'),
        getAllConfiguredModels: vi.fn(() => [
          {
            id: 'deepseek-v4-flash',
            label: 'deepseek-v4-flash',
            authType: AuthType.USE_OPENAI,
          },
          {
            id: 'claude-opus-4-7',
            label: 'claude-opus-4-7',
            authType: AuthType.USE_ANTHROPIC,
          },
        ]),
        getContentGeneratorConfig: vi.fn(() => ({
          authType: AuthType.USE_ANTHROPIC,
          model: 'claude-opus-4-7',
        })),
        setFastModel,
      } as unknown as Partial<Config>,
    );

    const childOnSelect = mockedSelect.mock.calls[0][0].onSelect;
    await childOnSelect(`${AuthType.USE_OPENAI}::deepseek-v4-flash`);

    expect(mockSettings.setValue).toHaveBeenCalledWith(
      SettingScope.User,
      'fastModel',
      'openai:deepseek-v4-flash',
    );
    expect(setFastModel).toHaveBeenCalledWith('openai:deepseek-v4-flash');
    expect(recordSlashCommand).toHaveBeenCalledWith({
      phase: 'result',
      rawCommand: '/model',
      outputHistoryItems: [
        { type: 'success', text: 'Fast Model: openai:deepseek-v4-flash' },
      ],
    });
    expect(props.onClose).toHaveBeenCalledTimes(1);
  });

  it('stores authType-qualified selectors in vision model mode without switching models', async () => {
    const switchModel = vi.fn();
    const setVisionModel = vi.fn();
    const { props, mockSettings, recordSlashCommand } = renderComponent(
      { isVisionModelMode: true },
      {
        getAuthType: vi.fn(() => AuthType.USE_ANTHROPIC),
        getModel: vi.fn(() => 'claude-opus-4-7'),
        switchModel,
        getAllConfiguredModels: vi.fn(() => [
          {
            id: 'qwen-vl-max',
            label: 'qwen-vl-max',
            authType: AuthType.USE_OPENAI,
          },
          {
            id: 'claude-opus-4-7',
            label: 'claude-opus-4-7',
            authType: AuthType.USE_ANTHROPIC,
          },
        ]),
        getContentGeneratorConfig: vi.fn(() => ({
          authType: AuthType.USE_ANTHROPIC,
          model: 'claude-opus-4-7',
        })),
        isCurrentPrimaryModel: (m: { id: string; authType?: string }) =>
          m.id === 'claude-opus-4-7' && m.authType === AuthType.USE_ANTHROPIC,
        setVisionModel,
      } as unknown as Partial<Config>,
    );

    const childOnSelect = mockedSelect.mock.calls[0][0].onSelect;
    await childOnSelect(`${AuthType.USE_OPENAI}::qwen-vl-max`);

    expect(mockSettings.setValue).toHaveBeenCalledWith(
      SettingScope.User,
      'visionModel',
      'openai:qwen-vl-max',
    );
    expect(setVisionModel).toHaveBeenCalledWith('openai:qwen-vl-max');
    expect(recordSlashCommand).toHaveBeenCalledWith({
      phase: 'result',
      rawCommand: '/model',
      outputHistoryItems: [
        { type: 'success', text: 'Vision Model: openai:qwen-vl-max' },
      ],
    });
    expect(switchModel).not.toHaveBeenCalled();
    expect(mockSettings.setValue).not.toHaveBeenCalledWith(
      SettingScope.User,
      'model.name',
      expect.any(String),
    );
    expect(props.onClose).toHaveBeenCalledTimes(1);
  });

  it('stores compaction model selector without switching models', async () => {
    const switchModel = vi.fn();
    const setCompactionModel = vi.fn();
    const { props, mockSettings, recordSlashCommand } = renderComponent(
      { isCompactionModelMode: true },
      {
        getAuthType: vi.fn(() => AuthType.USE_OPENAI),
        getModel: vi.fn(() => 'gpt-4'),
        switchModel,
        getAllConfiguredModels: vi.fn(() => [
          {
            id: 'compaction-model',
            label: 'compaction-model',
            authType: AuthType.USE_OPENAI,
          },
          {
            id: 'gpt-4',
            label: 'gpt-4',
            authType: AuthType.USE_OPENAI,
          },
        ]),
        getContentGeneratorConfig: vi.fn(() => ({
          authType: AuthType.USE_OPENAI,
          model: 'gpt-4',
        })),
        isCurrentPrimaryModel: (m: { id: string; authType?: string }) =>
          m.id === 'gpt-4' && m.authType === AuthType.USE_OPENAI,
        setCompactionModel,
      } as unknown as Partial<Config>,
    );

    const childOnSelect = mockedSelect.mock.calls[0][0].onSelect;
    await childOnSelect(`${AuthType.USE_OPENAI}::compaction-model`);

    expect(mockSettings.setValue).toHaveBeenCalledWith(
      SettingScope.User,
      'compactionModel',
      'openai:compaction-model',
    );
    expect(setCompactionModel).toHaveBeenCalledWith('openai:compaction-model');
    expect(recordSlashCommand).toHaveBeenCalledWith({
      phase: 'result',
      rawCommand: '/model',
      outputHistoryItems: [
        {
          type: 'success',
          text: 'Compaction Model: openai:compaction-model',
        },
      ],
    });
    expect(switchModel).not.toHaveBeenCalled();
    expect(props.onClose).toHaveBeenCalledTimes(1);
  });

  it('shows only image-generation models and stores the exact provider route', async () => {
    const setImageModel = vi.fn().mockResolvedValue(undefined);
    const baseUrl = 'https://images.example.com/api/v1';
    const persisted = `openai:dual-role-model\0${baseUrl}`;
    const { props, mockSettings, getByText, recordSlashCommand } =
      renderComponent({ isImageModelMode: true }, {
        getAuthType: vi.fn(() => AuthType.USE_OPENAI),
        getAllConfiguredModels: vi.fn(() => [
          {
            id: 'qwen-plus',
            label: 'Qwen Plus',
            authType: AuthType.USE_OPENAI,
          },
          {
            id: 'dual-role-model',
            label: 'Dual-role model',
            authType: AuthType.USE_OPENAI,
            baseUrl,
            envKey: 'IMAGE_API_KEY',
            supportsImageGeneration: true,
          },
          {
            id: 'qwen-image-2.0',
            label: 'Qwen Image 2.0',
            authType: AuthType.USE_OPENAI,
            baseUrl: 'https://legacy-images.example.com/api/v1',
            envKey: 'IMAGE_API_KEY',
            imageOnly: true,
          },
          {
            id: 'vision-only-model',
            label: 'Vision-only model',
            authType: AuthType.USE_OPENAI,
            baseUrl: 'https://vision.example.com/api/v1',
            envKey: 'IMAGE_API_KEY',
            visionOnly: true,
            imageOnly: true,
          },
          {
            id: 'image-without-credentials',
            label: 'Image without credentials',
            authType: AuthType.USE_OPENAI,
            baseUrl: 'https://invalid.example.com/api/v1',
            imageOnly: true,
          },
        ]),
        resolveImageGenerationModel: vi.fn((selector: string) => {
          if (selector === persisted) {
            return {
              model: 'dual-role-model',
              baseUrl,
              apiKeyEnv: 'IMAGE_API_KEY',
            };
          }
          if (selector.includes('qwen-image-2.0')) {
            return {
              model: 'qwen-image-2.0',
              baseUrl: 'https://legacy-images.example.com/api/v1',
              apiKeyEnv: 'IMAGE_API_KEY',
            };
          }
          if (selector.includes('vision-only-model')) {
            return {
              model: 'vision-only-model',
              baseUrl: 'https://vision.example.com/api/v1',
              apiKeyEnv: 'IMAGE_API_KEY',
            };
          }
          return undefined;
        }),
        setImageModel,
      } as unknown as Partial<Config>);

    expect(getByText('Select Image Model')).toBeDefined();
    const selectProps = mockedSelect.mock.calls[0][0];
    expect(selectProps.items).toHaveLength(3);
    expect(selectProps.items).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          value: expect.stringContaining('vision-only-model'),
        }),
      ]),
    );
    await selectProps.onSelect(
      `${AuthType.USE_OPENAI}::dual-role-model\0${baseUrl}`,
    );

    expect(mockSettings.setValue).toHaveBeenCalledWith(
      SettingScope.User,
      'imageModel',
      persisted,
    );
    expect(setImageModel).toHaveBeenCalledWith(persisted);
    expect(recordSlashCommand).toHaveBeenCalledWith({
      phase: 'result',
      rawCommand: '/model',
      outputHistoryItems: [
        { type: 'success', text: 'Image Model: openai:dual-role-model' },
      ],
    });
    expect(props.onClose).toHaveBeenCalledTimes(1);
  });

  it('keeps dual-role models in the main dialog and excludes legacy image-only models', () => {
    renderComponent({}, {
      getAuthType: vi.fn(() => AuthType.USE_OPENAI),
      getAllConfiguredModels: vi.fn(() => [
        {
          id: 'dual-role-model',
          label: 'Dual-role model',
          authType: AuthType.USE_OPENAI,
          supportsImageGeneration: true,
        },
        {
          id: 'qwen-image-2.0',
          label: 'Qwen Image 2.0',
          authType: AuthType.USE_OPENAI,
          imageOnly: true,
        },
      ]),
    } as unknown as Partial<Config>);

    const items = mockedSelect.mock.calls[0][0].items;
    expect(items).toHaveLength(1);
    expect(items[0].value).toBe(`${AuthType.USE_OPENAI}::dual-role-model`);
  });

  it.each([
    ['fast', { isFastModelMode: true }],
    ['voice', { isVoiceModelMode: true }],
    ['vision', { isVisionModelMode: true }],
    ['compaction', { isCompactionModelMode: true }],
  ] as const)('keeps dual-role models in the %s dialog', (_mode, modeProps) => {
    renderComponent(modeProps, {
      getAuthType: vi.fn(() => AuthType.USE_OPENAI),
      getAllConfiguredModels: vi.fn(() => [
        {
          id: 'dual-role-model',
          label: 'Dual-role model',
          authType: AuthType.USE_OPENAI,
          supportsImageGeneration: true,
        },
        {
          id: 'qwen-image-2.0',
          label: 'Qwen Image 2.0',
          authType: AuthType.USE_OPENAI,
          imageOnly: true,
        },
      ]),
    } as unknown as Partial<Config>);

    const items = mockedSelect.mock.calls[0][0].items;
    expect(items).toHaveLength(1);
    expect(items[0].value).toBe(`${AuthType.USE_OPENAI}::dual-role-model`);
  });

  it('ignores duplicate input while an image model selection is in flight', async () => {
    let resolveSetImageModel: (() => void) | undefined;
    const setImageModel = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          resolveSetImageModel = resolve;
        }),
    );
    const baseUrl = 'https://images.example.com/api/v1';
    const persisted = `openai:qwen-image-2.0\0${baseUrl}`;
    const { props, mockSettings, mockHistoryManager, recordSlashCommand } =
      renderComponent({ isImageModelMode: true }, {
        getAuthType: vi.fn(() => AuthType.USE_OPENAI),
        getAllConfiguredModels: vi.fn(() => [
          {
            id: 'qwen-image-2.0',
            label: 'Qwen Image 2.0',
            authType: AuthType.USE_OPENAI,
            baseUrl,
            envKey: 'IMAGE_API_KEY',
            imageOnly: true,
          },
        ]),
        resolveImageGenerationModel: vi.fn(() => ({
          model: 'qwen-image-2.0',
          baseUrl,
          apiKeyEnv: 'IMAGE_API_KEY',
        })),
        setImageModel,
      } as unknown as Partial<Config>);

    const onSelect = mockedSelect.mock.calls[0][0].onSelect;
    const selection = onSelect(
      `${AuthType.USE_OPENAI}::qwen-image-2.0\0${baseUrl}`,
    );
    await onSelect(`${AuthType.USE_OPENAI}::qwen-image-2.0\0${baseUrl}`);
    mockedUseKeypress.mock.calls[0][0]({
      name: 'escape',
      ctrl: false,
      meta: false,
      shift: false,
      paste: false,
      sequence: '',
    });

    expect(setImageModel).toHaveBeenCalledTimes(1);
    expect(mockSettings.setValue).toHaveBeenCalledTimes(1);
    expect(mockHistoryManager.addItem).not.toHaveBeenCalled();
    expect(recordSlashCommand).not.toHaveBeenCalled();
    expect(props.onClose).not.toHaveBeenCalled();

    resolveSetImageModel?.();
    await selection;

    expect(setImageModel).toHaveBeenCalledTimes(1);
    expect(mockSettings.setValue).toHaveBeenCalledTimes(1);
    expect(mockHistoryManager.addItem).toHaveBeenCalledTimes(1);
    expect(recordSlashCommand).toHaveBeenCalledTimes(1);
    expect(props.onClose).toHaveBeenCalledTimes(1);
    expect(mockSettings.setValue).toHaveBeenCalledWith(
      SettingScope.User,
      'imageModel',
      persisted,
    );
  });

  it('keeps the selected baseUrl for same-provider duplicate vision model ids', async () => {
    const switchModel = vi.fn();
    const setVisionModel = vi.fn();
    const selectedBaseUrl = 'https://token-plan.example.com/v1';
    const { props, mockSettings } = renderComponent(
      { isVisionModelMode: true },
      {
        getAuthType: vi.fn(() => AuthType.USE_OPENAI),
        getModel: vi.fn(() => 'qwen3.7-max'),
        switchModel,
        getAllConfiguredModels: vi.fn(() => [
          {
            id: 'qwen3.7-plus',
            label: '[ModelStudio Standard] qwen3.7-plus',
            authType: AuthType.USE_OPENAI,
            baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
            modalities: { image: true, video: true },
          },
          {
            id: 'qwen3.7-plus',
            label: '[ModelStudio Token Plan] qwen3.7-plus',
            authType: AuthType.USE_OPENAI,
            baseUrl: selectedBaseUrl,
            modalities: { image: true, video: true },
          },
        ]),
        getContentGeneratorConfig: vi.fn(() => ({
          authType: AuthType.USE_OPENAI,
          model: 'qwen3.7-max',
          baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
        })),
        isCurrentPrimaryModel: (m: { id: string }) => m.id === 'qwen3.7-max',
        setVisionModel,
      } as unknown as Partial<Config>,
    );

    const childOnSelect = mockedSelect.mock.calls[0][0].onSelect;
    await childOnSelect(
      `${AuthType.USE_OPENAI}::qwen3.7-plus\0${selectedBaseUrl}`,
    );

    expect(mockSettings.setValue).toHaveBeenCalledWith(
      SettingScope.User,
      'visionModel',
      `openai:qwen3.7-plus\0${selectedBaseUrl}`,
    );
    expect(setVisionModel).toHaveBeenCalledWith(
      `openai:qwen3.7-plus\0${selectedBaseUrl}`,
    );
    expect(switchModel).not.toHaveBeenCalled();
    expect(props.onClose).toHaveBeenCalledTimes(1);
  });

  it('warns in the history when a pinned vision model is not image-capable', async () => {
    // qwen-plus is text-only by name default, so the pin is honored but flagged.
    // The primary is a different model so the pin isn't rejected as the primary.
    const setVisionModel = vi.fn();
    const { mockHistoryManager } = renderComponent(
      { isVisionModelMode: true },
      {
        getAuthType: vi.fn(() => AuthType.USE_OPENAI),
        getModel: vi.fn(() => 'qwen3.7-max'),
        getAllConfiguredModels: vi.fn(() => [
          {
            id: 'qwen-plus',
            label: 'qwen-plus',
            authType: AuthType.USE_OPENAI,
          },
        ]),
        getContentGeneratorConfig: vi.fn(() => ({
          authType: AuthType.USE_OPENAI,
          model: 'qwen3.7-max',
        })),
        isCurrentPrimaryModel: (m: { id: string }) => m.id === 'qwen3.7-max',
        setVisionModel,
      } as unknown as Partial<Config>,
    );

    const childOnSelect = mockedSelect.mock.calls[0][0].onSelect;
    await childOnSelect(`${AuthType.USE_OPENAI}::qwen-plus`);

    expect(setVisionModel).toHaveBeenCalledWith('openai:qwen-plus');
    expect(mockHistoryManager.addItem).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'success',
        text: expect.stringContaining('not a known image-capable model'),
      }),
      expect.any(Number),
    );
  });

  it('stores the plain model id in voice model mode without switching models', async () => {
    const switchModel = vi.fn();
    const setFastModel = vi.fn();
    const { props, mockSettings, recordSlashCommand } = renderComponent(
      { isVoiceModelMode: true },
      {
        getAuthType: vi.fn(() => AuthType.USE_OPENAI),
        getModel: vi.fn(() => 'qwen3.7-max'),
        switchModel,
        getAllConfiguredModels: vi.fn(() => [
          {
            id: 'qwen3-asr-flash',
            label: 'qwen3-asr-flash',
            authType: AuthType.USE_OPENAI,
            baseUrl: 'https://dashscope.example/v1',
          },
          {
            id: 'qwen3.7-max',
            label: 'qwen3.7-max',
            authType: AuthType.USE_OPENAI,
          },
        ]),
        getContentGeneratorConfig: vi.fn(() => ({
          authType: AuthType.USE_OPENAI,
          model: 'qwen3.7-max',
        })),
        setFastModel,
      } as unknown as Partial<Config>,
    );

    const selectProps = mockedSelect.mock.calls[0][0];
    await selectProps.onSelect(selectProps.items[0].value);

    expect(mockSettings.setValue).toHaveBeenCalledWith(
      SettingScope.User,
      'voiceModel',
      'qwen3-asr-flash',
    );
    expect(switchModel).not.toHaveBeenCalled();
    expect(setFastModel).not.toHaveBeenCalled();
    expect(recordSlashCommand).toHaveBeenCalledWith({
      phase: 'result',
      rawCommand: '/model',
      outputHistoryItems: [
        { type: 'success', text: 'Voice Model: qwen3-asr-flash' },
      ],
    });
    expect(mockSettings.setValue).not.toHaveBeenCalledWith(
      SettingScope.User,
      'model.name',
      expect.any(String),
    );
    expect(props.onClose).toHaveBeenCalledTimes(1);
  });

  it('does not store a voice model without a transcription baseUrl', async () => {
    const switchModel = vi.fn();
    const { props, mockSettings } = renderComponent(
      { isVoiceModelMode: true },
      {
        getAuthType: vi.fn(() => AuthType.USE_OPENAI),
        getModel: vi.fn(() => 'qwen3.7-max'),
        switchModel,
        getAllConfiguredModels: vi.fn(() => [
          {
            id: 'qwen3-coder',
            label: 'qwen3-coder',
            authType: AuthType.USE_OPENAI,
          },
        ]),
        getContentGeneratorConfig: vi.fn(() => ({
          authType: AuthType.USE_OPENAI,
          model: 'qwen3.7-max',
        })),
      } as unknown as Partial<Config>,
    );

    const childOnSelect = mockedSelect.mock.calls[0][0].onSelect;
    await childOnSelect(`${AuthType.USE_OPENAI}::qwen3-coder`);

    expect(mockSettings.setValue).not.toHaveBeenCalled();
    expect(switchModel).not.toHaveBeenCalled();
    expect(props.onClose).not.toHaveBeenCalled();
  });

  it('highlights the cross-auth row for a bare fast-model setting', () => {
    // `/model --fast deepseek-v4-flash` validates across all providers and
    // persists the bare model id. When the dialog re-opens, it must locate
    // the right row even though the setting carries no authType prefix —
    // otherwise the highlight falls back to the current auth's first row
    // and Enter would silently overwrite the setting.
    const mockSettings = {
      isTrusted: true,
      user: { settings: {} },
      workspace: { settings: {} },
      merged: { fastModel: 'deepseek-v4-flash' },
      setValue: vi.fn(),
    } as unknown as LoadedSettings;

    const allModels = [
      {
        id: 'claude-opus-4-7',
        label: 'claude-opus-4-7',
        description: '',
        authType: AuthType.USE_ANTHROPIC,
      },
      {
        id: 'deepseek-v4-flash',
        label: 'deepseek-v4-flash',
        description: '',
        authType: AuthType.USE_OPENAI,
      },
    ];

    render(
      <SettingsContext.Provider value={mockSettings}>
        <ConfigContext.Provider
          value={
            {
              getModel: vi.fn(() => 'claude-opus-4-7'),
              getAuthType: vi.fn(() => AuthType.USE_ANTHROPIC),
              getAllConfiguredModels: vi.fn(() => allModels),
              getContentGeneratorConfig: vi.fn(() => ({
                authType: AuthType.USE_ANTHROPIC,
                model: 'claude-opus-4-7',
              })),
              getModelsConfig: vi.fn(() => ({
                getGenerationConfig: vi.fn(() => ({ baseUrl: undefined })),
              })),
              getActiveRuntimeModelSnapshot: vi.fn(() => undefined),
              getUsageStatisticsEnabled: vi.fn(() => false),
              getSessionId: vi.fn(() => 'session'),
              getDebugMode: vi.fn(() => false),
              getUseModelRouter: vi.fn(() => false),
              getProxy: vi.fn(() => undefined),
            } as unknown as Config
          }
        >
          <ModelDialog onClose={vi.fn()} isFastModelMode={true} />
        </ConfigContext.Provider>
      </SettingsContext.Provider>,
    );

    const items = mockedSelect.mock.calls[0][0].items;
    const deepseekIndex = items.findIndex((item) =>
      String(item.value).includes('deepseek-v4-flash'),
    );
    expect(deepseekIndex).toBeGreaterThanOrEqual(0);
    expect(mockedSelect.mock.calls[0][0].initialIndex).toBe(deepseekIndex);
  });

  it('highlights the cross-auth row for a bare vision-model setting', () => {
    // `/model --vision qwen-vl-max` validates across all providers and persists
    // the bare model id. When the dialog re-opens in vision mode, the
    // preferred-entry resolution must locate that row even though the setting
    // carries no authType prefix — otherwise the highlight falls back to the
    // current auth's first row and Enter would silently overwrite the setting.
    const mockSettings = {
      isTrusted: true,
      user: { settings: {} },
      workspace: { settings: {} },
      merged: { visionModel: 'qwen-vl-max' },
      setValue: vi.fn(),
    } as unknown as LoadedSettings;

    const allModels = [
      {
        id: 'claude-opus-4-7',
        label: 'claude-opus-4-7',
        description: '',
        authType: AuthType.USE_ANTHROPIC,
      },
      {
        id: 'qwen-vl-max',
        label: 'qwen-vl-max',
        description: '',
        authType: AuthType.USE_OPENAI,
      },
    ];

    render(
      <SettingsContext.Provider value={mockSettings}>
        <ConfigContext.Provider
          value={
            {
              getModel: vi.fn(() => 'claude-opus-4-7'),
              getAuthType: vi.fn(() => AuthType.USE_ANTHROPIC),
              getAllConfiguredModels: vi.fn(() => allModels),
              getContentGeneratorConfig: vi.fn(() => ({
                authType: AuthType.USE_ANTHROPIC,
                model: 'claude-opus-4-7',
              })),
              getModelsConfig: vi.fn(() => ({
                getGenerationConfig: vi.fn(() => ({ baseUrl: undefined })),
              })),
              getActiveRuntimeModelSnapshot: vi.fn(() => undefined),
              getUsageStatisticsEnabled: vi.fn(() => false),
              getSessionId: vi.fn(() => 'session'),
              getDebugMode: vi.fn(() => false),
              getUseModelRouter: vi.fn(() => false),
              getProxy: vi.fn(() => undefined),
            } as unknown as Config
          }
        >
          <ModelDialog onClose={vi.fn()} isVisionModelMode={true} />
        </ConfigContext.Provider>
      </SettingsContext.Provider>,
    );

    const items = mockedSelect.mock.calls[0][0].items;
    const visionIndex = items.findIndex((item) =>
      String(item.value).includes('qwen-vl-max'),
    );
    expect(visionIndex).toBeGreaterThanOrEqual(0);
    expect(mockedSelect.mock.calls[0][0].initialIndex).toBe(visionIndex);
  });

  it('highlights the matching baseUrl for duplicate vision-model settings', () => {
    const selectedBaseUrl = 'https://token-plan.example.com/v1';
    const mockSettings = {
      isTrusted: true,
      user: { settings: {} },
      workspace: { settings: {} },
      merged: {
        visionModel: `openai:qwen3.7-plus\0${selectedBaseUrl}`,
      },
      setValue: vi.fn(),
    } as unknown as LoadedSettings;

    const allModels = [
      {
        id: 'qwen3.7-plus',
        label: '[ModelStudio Standard] qwen3.7-plus',
        description: '',
        authType: AuthType.USE_OPENAI,
        baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
      },
      {
        id: 'qwen3.7-plus',
        label: '[ModelStudio Token Plan] qwen3.7-plus',
        description: '',
        authType: AuthType.USE_OPENAI,
        baseUrl: selectedBaseUrl,
      },
    ];

    render(
      <SettingsContext.Provider value={mockSettings}>
        <ConfigContext.Provider
          value={
            {
              getModel: vi.fn(() => 'qwen3.7-max'),
              getAuthType: vi.fn(() => AuthType.USE_OPENAI),
              getAllConfiguredModels: vi.fn(() => allModels),
              getContentGeneratorConfig: vi.fn(() => ({
                authType: AuthType.USE_OPENAI,
                model: 'qwen3.7-max',
                baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
              })),
              getModelsConfig: vi.fn(() => ({
                getGenerationConfig: vi.fn(() => ({
                  baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
                })),
              })),
              getActiveRuntimeModelSnapshot: vi.fn(() => undefined),
              getUsageStatisticsEnabled: vi.fn(() => false),
              getSessionId: vi.fn(() => 'session'),
              getDebugMode: vi.fn(() => false),
              getUseModelRouter: vi.fn(() => false),
              getProxy: vi.fn(() => undefined),
            } as unknown as Config
          }
        >
          <ModelDialog onClose={vi.fn()} isVisionModelMode={true} />
        </ConfigContext.Provider>
      </SettingsContext.Provider>,
    );

    const items = mockedSelect.mock.calls[0][0].items;
    const visionIndex = items.findIndex(
      (item) =>
        String(item.value).includes('qwen3.7-plus') &&
        String(item.value).includes(selectedBaseUrl),
    );
    expect(visionIndex).toBeGreaterThanOrEqual(0);
    expect(mockedSelect.mock.calls[0][0].initialIndex).toBe(visionIndex);
  });

  it('passes onHighlight to DescriptiveRadioButtonSelect', () => {
    renderComponent();

    const childOnHighlight = mockedSelect.mock.calls[0][0].onHighlight;
    expect(childOnHighlight).toBeDefined();
    expect(typeof childOnHighlight).toBe('function');
  });

  it('reports the unchanged model when "escape" closes the primary picker', () => {
    const { props, mockHistoryManager } = renderComponent();

    expect(mockedUseKeypress).toHaveBeenCalled();

    const keyPressHandler = mockedUseKeypress.mock.calls[0][0];
    const options = mockedUseKeypress.mock.calls[0][1];

    expect(options).toEqual({ isActive: true });

    keyPressHandler({
      name: 'escape',
      ctrl: false,
      meta: false,
      shift: false,
      paste: false,
      sequence: '',
    });
    expect(mockHistoryManager.addItem).toHaveBeenCalledWith(
      {
        type: 'info',
        text: `Kept model as ${DEFAULT_O1CODE_MODEL}`,
      },
      expect.any(Number),
    );
    expect(props.onClose).toHaveBeenCalledTimes(1);

    // A second Escape byte in the same stdin chunk must not double-report.
    keyPressHandler({
      name: 'escape',
      ctrl: false,
      meta: false,
      shift: false,
      paste: false,
      sequence: '',
    });
    expect(mockHistoryManager.addItem).toHaveBeenCalledTimes(1);
    expect(props.onClose).toHaveBeenCalledTimes(1);

    keyPressHandler({
      name: 'a',
      ctrl: false,
      meta: false,
      shift: false,
      paste: false,
      sequence: '',
    });
    expect(mockHistoryManager.addItem).toHaveBeenCalledTimes(1);
    expect(props.onClose).toHaveBeenCalledTimes(1);
  });

  it('records dismissal feedback for resumed history', () => {
    const recordSlashCommand = vi.fn();
    const { mockHistoryManager } = renderComponent({}, {
      getChatRecordingService: vi.fn(() => ({ recordSlashCommand })),
    } as unknown as Partial<Config>);

    const keyPressHandler = mockedUseKeypress.mock.calls[0][0];
    keyPressHandler({
      name: 'escape',
      ctrl: false,
      meta: false,
      shift: false,
      paste: false,
      sequence: '',
    });

    expect(mockHistoryManager.addItem).toHaveBeenCalledTimes(1);
    expect(recordSlashCommand).toHaveBeenCalledWith({
      phase: 'result',
      rawCommand: '/model',
      outputHistoryItems: [
        { type: 'info', text: `Kept model as ${DEFAULT_O1CODE_MODEL}` },
      ],
    });
  });

  it('does not close the primary picker on "left"', () => {
    const { props, mockHistoryManager } = renderComponent();

    const keyPressHandler = mockedUseKeypress.mock.calls[0][0];
    keyPressHandler({
      name: 'left',
      ctrl: false,
      meta: false,
      shift: false,
      paste: false,
      sequence: '',
    });

    expect(mockHistoryManager.addItem).not.toHaveBeenCalled();
    expect(props.onClose).not.toHaveBeenCalled();
  });

  it.each([
    [{ isFastModelMode: true }, 'escape'],
    [{ isVoiceModelMode: true }, 'escape'],
    [{ isVisionModelMode: true }, 'escape'],
    [{ isCompactionModelMode: true }, 'escape'],
    [{ isImageModelMode: true }, 'escape'],
    [{ isFastModelMode: true }, 'left'],
    [{ isVoiceModelMode: true }, 'left'],
    [{ isVisionModelMode: true }, 'left'],
    [{ isCompactionModelMode: true }, 'left'],
    [{ isImageModelMode: true }, 'left'],
  ])(
    'does not report the primary model when closing an auxiliary picker (%j, %s)',
    (modeProps, keyName) => {
      const { props, mockHistoryManager } = renderComponent(modeProps);

      const keyPressHandler = mockedUseKeypress.mock.calls[0][0];
      keyPressHandler({
        name: keyName,
        ctrl: false,
        meta: false,
        shift: false,
        paste: false,
        sequence: '',
      });

      expect(mockHistoryManager.addItem).not.toHaveBeenCalled();
      expect(props.onClose).toHaveBeenCalledTimes(1);
    },
  );

  it('reports the active runtime model when closing the primary picker', () => {
    const { mockHistoryManager } = renderComponent({}, {
      getModel: vi.fn(() => 'configured-model'),
      getActiveRuntimeModelSnapshot: vi.fn(() => ({
        id: '$runtime|anthropic|runtime-model',
        authType: AuthType.USE_ANTHROPIC,
        modelId: 'runtime-model',
      })),
    } as unknown as Partial<Config>);

    const keyPressHandler = mockedUseKeypress.mock.calls[0][0];
    keyPressHandler({
      name: 'escape',
      ctrl: false,
      meta: false,
      shift: false,
      paste: false,
      sequence: '',
    });

    expect(mockHistoryManager.addItem).toHaveBeenCalledWith(
      { type: 'info', text: 'Kept model as runtime-model' },
      expect.any(Number),
    );
  });

  it('does not report the unchanged model when a selection is made', async () => {
    const switchModel = vi.fn().mockResolvedValue(undefined);
    const { props, mockHistoryManager } = renderComponent({}, {
      getModel: vi.fn(() => 'gpt-4'),
      getAuthType: vi.fn(() => AuthType.USE_OPENAI),
      switchModel,
      getAllConfiguredModels: vi.fn(() => [
        {
          id: 'gpt-4',
          label: 'GPT-4',
          description: 'GPT-4 model',
          authType: AuthType.USE_OPENAI,
        },
      ]),
      getContentGeneratorConfig: vi.fn(() => ({
        authType: AuthType.USE_OPENAI,
        model: 'gpt-4',
      })),
    } as unknown as Partial<Config>);

    const childOnSelect = mockedSelect.mock.calls[0][0].onSelect;
    await childOnSelect(`${AuthType.USE_OPENAI}::gpt-4`);

    expect(props.onClose).toHaveBeenCalledTimes(1);
    expect(mockHistoryManager.addItem).not.toHaveBeenCalledWith(
      expect.objectContaining({
        text: expect.stringContaining('Kept model as'),
      }),
      expect.any(Number),
    );

    const keyPressHandler = mockedUseKeypress.mock.calls[0][0];
    keyPressHandler({
      name: 'escape',
      ctrl: false,
      meta: false,
      shift: false,
      paste: false,
      sequence: '',
    });
    expect(props.onClose).toHaveBeenCalledTimes(1);
  });

  it('records successful model-switch feedback for resumed history', async () => {
    const recordSlashCommand = vi.fn();
    const { mockHistoryManager } = renderComponent({}, {
      getModel: vi.fn(() => 'gpt-4'),
      getAuthType: vi.fn(() => AuthType.USE_OPENAI),
      switchModel: vi.fn().mockResolvedValue(undefined),
      getAllConfiguredModels: vi.fn(() => [
        {
          id: 'gpt-4',
          label: 'GPT-4',
          authType: AuthType.USE_OPENAI,
        },
      ]),
      getContentGeneratorConfig: vi.fn(() => ({
        authType: AuthType.USE_OPENAI,
        model: 'gpt-4',
      })),
      getChatRecordingService: vi.fn(() => ({ recordSlashCommand })),
    } as unknown as Partial<Config>);

    await act(async () => {
      await mockedSelect.mock.calls[0][0].onSelect(
        `${AuthType.USE_OPENAI}::gpt-4`,
      );
    });

    const feedbackItem = vi.mocked(mockHistoryManager.addItem).mock.calls[0][0];
    expect(feedbackItem.text).toContain('model switched to gpt-4');
    expect(recordSlashCommand).toHaveBeenCalledWith({
      phase: 'result',
      rawCommand: '/model',
      outputHistoryItems: [feedbackItem],
    });
  });

  it('remains dismissible after a failed model switch', async () => {
    const { props, mockHistoryManager } = renderComponent({}, {
      getModel: vi.fn(() => 'gpt-4'),
      getAuthType: vi.fn(() => AuthType.USE_OPENAI),
      switchModel: vi.fn().mockRejectedValue(new Error('network down')),
      getAllConfiguredModels: vi.fn(() => [
        {
          id: 'gpt-4',
          label: 'GPT-4',
          authType: AuthType.USE_OPENAI,
        },
      ]),
    } as unknown as Partial<Config>);

    await act(async () => {
      await mockedSelect.mock.calls[0][0].onSelect(
        `${AuthType.USE_OPENAI}::gpt-4`,
      );
    });
    expect(props.onClose).not.toHaveBeenCalled();

    mockedUseKeypress.mock.calls[0][0]({
      name: 'escape',
      ctrl: false,
      meta: false,
      shift: false,
      paste: false,
      sequence: '',
    });

    expect(props.onClose).toHaveBeenCalledTimes(1);
    expect(mockHistoryManager.addItem).toHaveBeenCalledWith(
      { type: 'info', text: 'Kept model as gpt-4' },
      expect.any(Number),
    );
  });

  it('ignores escape while a model selection is in flight', async () => {
    let resolveSwitch: (() => void) | undefined;
    const switchModel = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          resolveSwitch = resolve;
        }),
    );
    const { props, mockHistoryManager } = renderComponent({}, {
      getModel: vi.fn(() => 'gpt-4'),
      getAuthType: vi.fn(() => AuthType.USE_OPENAI),
      switchModel,
      getAllConfiguredModels: vi.fn(() => [
        {
          id: 'gpt-4',
          label: 'GPT-4',
          description: 'GPT-4 model',
          authType: AuthType.USE_OPENAI,
        },
      ]),
      getContentGeneratorConfig: vi.fn(() => ({
        authType: AuthType.USE_OPENAI,
        model: 'gpt-4',
      })),
    } as unknown as Partial<Config>);

    const selection = mockedSelect.mock.calls[0][0].onSelect(
      `${AuthType.USE_OPENAI}::gpt-4`,
    );
    const keyPressHandler = mockedUseKeypress.mock.calls[0][0];
    keyPressHandler({
      name: 'escape',
      ctrl: false,
      meta: false,
      shift: false,
      paste: false,
      sequence: '',
    });

    expect(mockHistoryManager.addItem).not.toHaveBeenCalledWith(
      expect.objectContaining({
        text: expect.stringContaining('Kept model as'),
      }),
      expect.any(Number),
    );
    expect(props.onClose).not.toHaveBeenCalled();

    resolveSwitch?.();
    await selection;
    expect(props.onClose).toHaveBeenCalledTimes(1);
  });

  it('ignores a second selection while a model switch is in flight', async () => {
    let resolveSwitch: (() => void) | undefined;
    const switchModel = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          resolveSwitch = resolve;
        }),
    );
    const { props, mockHistoryManager, recordSlashCommand } = renderComponent(
      {},
      {
        getModel: vi.fn(() => 'gpt-4'),
        getAuthType: vi.fn(() => AuthType.USE_OPENAI),
        switchModel,
        getAllConfiguredModels: vi.fn(() => [
          {
            id: 'gpt-4',
            label: 'GPT-4',
            description: 'GPT-4 model',
            authType: AuthType.USE_OPENAI,
          },
        ]),
        getContentGeneratorConfig: vi.fn(() => ({
          authType: AuthType.USE_OPENAI,
          model: 'gpt-4',
        })),
      } as unknown as Partial<Config>,
    );

    const onSelect = mockedSelect.mock.calls[0][0].onSelect;
    const firstSelection = onSelect(`${AuthType.USE_OPENAI}::gpt-4`);
    await onSelect(`${AuthType.USE_OPENAI}::gpt-4`);

    expect(switchModel).toHaveBeenCalledTimes(1);

    resolveSwitch?.();
    await firstSelection;

    expect(switchModel).toHaveBeenCalledTimes(1);
    expect(props.onClose).toHaveBeenCalledTimes(1);
    expect(mockHistoryManager.addItem).toHaveBeenCalledTimes(1);
    expect(recordSlashCommand).toHaveBeenCalledTimes(1);
  });

  it('does not retry or report an unchanged model after persistence fails', async () => {
    const switchModel = vi.fn().mockResolvedValue(undefined);
    const setValue = vi.fn(() => {
      const error = new Error('settings are read-only');
      Object.assign(error, { code: 'EACCES' });
      throw error;
    });
    const { props, getByText, mockHistoryManager, recordSlashCommand } =
      renderComponent(
        {},
        {
          getModel: vi.fn(() => 'old-model'),
          getAuthType: vi.fn(() => AuthType.USE_OPENAI),
          switchModel,
          getAllConfiguredModels: vi.fn(() => [
            {
              id: 'gpt-4',
              label: 'GPT-4',
              description: 'GPT-4 model',
              authType: AuthType.USE_OPENAI,
            },
          ]),
          getContentGeneratorConfig: vi.fn(() => ({
            authType: AuthType.USE_OPENAI,
            model: 'gpt-4',
          })),
        } as unknown as Partial<Config>,
        { setValue },
      );

    const onSelect = mockedSelect.mock.calls[0][0].onSelect;
    await act(async () => {
      await onSelect(`${AuthType.USE_OPENAI}::gpt-4`);
    });

    expect(
      getByText((text) =>
        text.includes('Model switched, but the selection could not be saved.'),
      ),
    ).toBeDefined();

    await onSelect(`${AuthType.USE_OPENAI}::gpt-4`);
    mockedUseKeypress.mock.calls[0][0]({
      name: 'escape',
      ctrl: false,
      meta: false,
      shift: false,
      paste: false,
      sequence: '',
    });

    expect(switchModel).toHaveBeenCalledTimes(1);
    expect(setValue).toHaveBeenCalledTimes(1);
    expect(mockHistoryManager.addItem).not.toHaveBeenCalled();
    expect(recordSlashCommand).not.toHaveBeenCalled();
    expect(props.onClose).toHaveBeenCalledTimes(1);
  });

  it('updates initialIndex when config context changes', () => {
    const mockGetModel = vi.fn(() => DEFAULT_O1CODE_MODEL);
    const mockGetAuthType = vi.fn(() => 'anthropic');
    const mockGetModelsConfig = vi.fn(() => ({
      getGenerationConfig: vi.fn(() => ({ baseUrl: undefined })),
    }));
    const mockGetActiveRuntimeModelSnapshot = vi.fn(() => undefined);
    const mockSettings = {
      isTrusted: true,
      user: { settings: {} },
      workspace: { settings: {} },
      setValue: vi.fn(),
    } as unknown as LoadedSettings;
    const { rerender } = render(
      <SettingsContext.Provider value={mockSettings}>
        <ConfigContext.Provider
          value={
            {
              getModel: mockGetModel,
              getAuthType: mockGetAuthType,
              getAvailableModelsForAuthType:
                createMockGetAvailableModelsForAuthType(),
              getAllConfiguredModels: vi.fn(() =>
                DEFAULT_TEST_MODELS.map((m) => ({
                  id: m.id,
                  label: m.label,
                  description: m.description || '',
                  authType: AuthType.USE_ANTHROPIC,
                })),
              ),
              getModelsConfig: mockGetModelsConfig,
              getActiveRuntimeModelSnapshot: mockGetActiveRuntimeModelSnapshot,
            } as unknown as Config
          }
        >
          <ModelDialog onClose={vi.fn()} />
        </ConfigContext.Provider>
      </SettingsContext.Provider>,
    );

    // DEFAULT_O1CODE_MODEL (coder-model) is at index 0
    expect(mockedSelect.mock.calls[0][0].initialIndex).toBe(0);

    mockGetModel.mockReturnValue(DEFAULT_O1CODE_MODEL);
    const newMockConfig = {
      getModel: mockGetModel,
      getAuthType: mockGetAuthType,
      getAvailableModelsForAuthType: createMockGetAvailableModelsForAuthType(),
      getAllConfiguredModels: vi.fn(() =>
        DEFAULT_TEST_MODELS.map((m) => ({
          id: m.id,
          label: m.label,
          description: m.description || '',
          authType: AuthType.USE_ANTHROPIC,
        })),
      ),
      getModelsConfig: mockGetModelsConfig,
      getActiveRuntimeModelSnapshot: mockGetActiveRuntimeModelSnapshot,
    } as unknown as Config;

    rerender(
      <SettingsContext.Provider value={mockSettings}>
        <ConfigContext.Provider value={newMockConfig}>
          <ModelDialog onClose={vi.fn()} />
        </ConfigContext.Provider>
      </SettingsContext.Provider>,
    );

    // Should be called at least twice: initial render + re-render after context change
    expect(mockedSelect).toHaveBeenCalledTimes(2);
    // Calculate expected index for DEFAULT_O1CODE_MODEL dynamically
    const defaultModels = DEFAULT_TEST_MODELS;
    const expectedCoderIndex = defaultModels.findIndex(
      (m) => m.id === DEFAULT_O1CODE_MODEL,
    );
    expect(mockedSelect.mock.calls[1][0].initialIndex).toBe(expectedCoderIndex);
  });
});

describe('encodeAuxModelSelector', () => {
  it('encodes the "authType::modelId" key, dropping the baseUrl', () => {
    expect(
      encodeAuxModelSelector('openai::gpt-4o\0https://api.example.com'),
    ).toBe('openai:gpt-4o');
    expect(encodeAuxModelSelector('openai::gpt-4o')).toBe('openai:gpt-4o');
  });

  it('encodes the "$runtime|authType|modelId" key by positional split', () => {
    expect(encodeAuxModelSelector('$runtime|openai|gpt-4o')).toBe(
      'openai:gpt-4o',
    );
  });

  it('passes a bare id (and a malformed runtime key) through unchanged', () => {
    expect(encodeAuxModelSelector('gpt-4o')).toBe('gpt-4o');
    expect(encodeAuxModelSelector('$runtime|openai')).toBe('$runtime|openai');
  });
});

describe('<ModelDialog /> model list editing', () => {
  beforeEach(() => {
    reachesOrganizaOneMock.mockReset();
    reachesOrganizaOneMock.mockReturnValue(false);
    modelListEditDialogMock.mockClear();
    modelListEditDialogMock.mockReturnValue(null);
    mockedUseKeypress.mockClear();
  });

  const accountConfig = {
    getContentGeneratorConfig: vi.fn(() => ({
      authType: AuthType.USE_ANTHROPIC,
      model: DEFAULT_O1CODE_MODEL,
      apiKey: 'device-token',
    })),
  } as unknown as Partial<Config>;

  // The real hook keeps only the latest handler; the mock keeps every render's.
  const latestKeyHandler = () => mockedUseKeypress.mock.calls.at(-1)![0];

  const pressE = () => {
    act(() => {
      latestKeyHandler()({
        name: 'e',
        ctrl: false,
        meta: false,
        shift: false,
        paste: false,
        sequence: 'e',
      });
    });
  };

  // The picker's frame comes from an Ink render; the RTL render above only
  // drives the mocks and the interaction.
  const pickerFrame = (
    mockConfig: Config,
    mockSettings: LoadedSettings,
    mockHistoryManager: UIState['historyManager'],
  ): string =>
    renderInk(
      <SettingsContext.Provider value={mockSettings}>
        <ConfigContext.Provider value={mockConfig}>
          <UIStateContext.Provider
            value={{ historyManager: mockHistoryManager } as unknown as UIState}
          >
            <ModelDialog onClose={vi.fn()} />
          </UIStateContext.Provider>
        </ConfigContext.Provider>
      </SettingsContext.Provider>,
    ).lastFrame() ?? '';

  it('opens the account model list editor on e', () => {
    reachesOrganizaOneMock.mockReturnValue(true);
    renderComponent({}, accountConfig);

    pressE();

    expect(reachesOrganizaOneMock).toHaveBeenCalledWith(
      expect.objectContaining({ apiKey: 'device-token' }),
    );
    expect(modelListEditDialogMock).toHaveBeenCalledTimes(1);
    expect(modelListEditDialogMock.mock.calls[0][0].onClose).toEqual(
      expect.any(Function),
    );
    expect(modelListEditDialogMock.mock.calls[0][0].onSaved).toEqual(
      expect.any(Function),
    );
  });

  it.each([
    { ctrl: true, meta: false, paste: false },
    { ctrl: false, meta: true, paste: false },
    { ctrl: false, meta: false, paste: true },
  ])('does not open the editor for modified or pasted e: %o', (modifiers) => {
    reachesOrganizaOneMock.mockReturnValue(true);
    renderComponent({}, accountConfig);
    act(() => {
      latestKeyHandler()({
        name: 'e',
        shift: false,
        sequence: 'e',
        ...modifiers,
      });
    });
    expect(modelListEditDialogMock).not.toHaveBeenCalled();
  });

  it.each([
    {
      authType: AuthType.USE_ANTHROPIC,
      baseUrl: 'https://api.organizaone.com',
    },
    {
      authType: AuthType.USE_OPENAI,
      baseUrl: 'https://api.organizaone.com/v1',
    },
    {
      authType: AuthType.USE_OPENAI_RESPONSES,
      baseUrl: 'https://api.organizaone.com/v1',
    },
    {
      authType: AuthType.USE_ANTHROPIC,
      baseUrl: 'http://127.0.0.1:9876',
      connection: 'o1-connect',
    },
    {
      authType: AuthType.USE_OPENAI,
      baseUrl: 'http://127.0.0.1:9876/v1',
      connection: 'o1-connect',
    },
  ])(
    'offers editing for an OrganizaOne API key or tunnel: $authType $baseUrl',
    async (generator) => {
      const actual = await vi.importActual<
        typeof import('@organizaone/o1-code-core/providers/presets/organizaone.js')
      >('@organizaone/o1-code-core/providers/presets/organizaone.js');
      reachesOrganizaOneMock.mockImplementation(actual.reachesOrganizaOne);
      renderComponent({}, {
        getContentGeneratorConfig: () => ({
          ...generator,
          model: DEFAULT_O1CODE_MODEL,
          apiKey: 'api-key-without-expiration',
        }),
      } as Partial<Config>);
      pressE();
      expect(modelListEditDialogMock).toHaveBeenCalledOnce();
    },
  );

  it('keeps e quiet without an OrganizaOne connection', () => {
    renderComponent({}, accountConfig);

    pressE();

    expect(modelListEditDialogMock).not.toHaveBeenCalled();
  });

  it('shows the e hint for an OrganizaOne connection and hides it otherwise', () => {
    reachesOrganizaOneMock.mockReturnValue(true);
    const first = renderComponent({}, accountConfig);
    expect(
      pickerFrame(
        first.mockConfig,
        first.mockSettings,
        first.mockHistoryManager,
      ),
    ).toContain('e edit list');

    reachesOrganizaOneMock.mockReturnValue(false);
    const second = renderComponent({}, accountConfig);
    expect(
      pickerFrame(
        second.mockConfig,
        second.mockSettings,
        second.mockHistoryManager,
      ),
    ).not.toContain('e edit list');
  });

  it('keeps the picker open on escape while the editor is showing', () => {
    reachesOrganizaOneMock.mockReturnValue(true);
    const { props } = renderComponent({}, accountConfig);
    pressE();

    act(() => {
      latestKeyHandler()({
        name: 'escape',
        ctrl: false,
        meta: false,
        shift: false,
        paste: false,
        sequence: '',
      });
    });

    expect(props.onClose).not.toHaveBeenCalled();
  });

  it('returns to the picker when the editor closes', () => {
    reachesOrganizaOneMock.mockReturnValue(true);
    renderComponent({}, accountConfig);
    pressE();
    mockedSelect.mockClear();

    act(() => {
      modelListEditDialogMock.mock.calls[0][0].onClose();
    });

    expect(mockedSelect).toHaveBeenCalled();
  });

  it('re-reads the configured models after the editor saves', () => {
    reachesOrganizaOneMock.mockReturnValue(true);
    const { mockConfig } = renderComponent({}, accountConfig);
    pressE();
    const reads = mockConfig.getAllConfiguredModels as ReturnType<typeof vi.fn>;
    const callsBeforeSave = reads.mock.calls.length;

    act(() => {
      modelListEditDialogMock.mock.calls[0][0].onSaved();
    });

    expect(reads.mock.calls.length).toBeGreaterThan(callsBeforeSave);
  });

  it('reports the saved list in the conversation', () => {
    reachesOrganizaOneMock.mockReturnValue(true);
    const { mockHistoryManager } = renderComponent({}, accountConfig);
    pressE();

    act(() => {
      modelListEditDialogMock.mock.calls[0][0].onSaved();
    });

    expect(mockHistoryManager.addItem).toHaveBeenCalledWith(
      { type: 'success', text: 'Model list updated.' },
      expect.any(Number),
    );
  });
});
