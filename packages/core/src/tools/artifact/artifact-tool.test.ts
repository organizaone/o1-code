/**
 * @license
 * Copyright 2025 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import type { Mock } from 'vitest';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { Config } from '../../config/config.js';
import { StandardFileSystemService } from '../../services/fileSystemService.js';
import { ToolErrorType } from '../tool-error.js';
import { ArtifactTool, type UrlOpener } from './artifact-tool.js';
import { LocalPublisher } from './local-publisher.js';
import { MAX_ARTIFACT_BYTES } from './html.js';
import { ARTIFACT_BASE_CSS } from './artifact-base-css.js';
import { readArtifactSnapshot } from './artifact-snapshots.js';

const signal = new AbortController().signal;

describe('ArtifactTool', () => {
  let workdir: string;
  let outDir: string;
  let openSpy: Mock<UrlOpener>;
  let tool: ArtifactTool;

  const makeConfig = (snapshots = true): Config =>
    ({
      getFileSystemService: () => new StandardFileSystemService(),
      getTargetDir: () => workdir,
      isArtifactSnapshotsEnabled: () => snapshots,
      getSessionId: () => 'artifact-session',
      storage: {
        getRuntimeBaseDir: () => path.join(outDir, 'runtime'),
      },
      shouldAutoOpenArtifact: () =>
        process.env['O1CODE_ARTIFACT_NO_AUTO_OPEN'] !== '1',
    }) as unknown as Config;

  const writeFragment = async (name: string, content: string) => {
    const p = path.join(workdir, name);
    await fs.writeFile(p, content, 'utf8');
    return p;
  };

  beforeEach(async () => {
    workdir = await fs.mkdtemp(path.join(os.tmpdir(), 'o1-code-art-src-'));
    outDir = await fs.mkdtemp(path.join(os.tmpdir(), 'o1-code-art-out-'));
    vi.stubEnv('O1CODE_RUNTIME_DIR', path.join(outDir, 'runtime'));
    openSpy = vi.fn<UrlOpener>(async () => {});
    tool = new ArtifactTool(makeConfig(), new LocalPublisher(outDir), openSpy);
  });

  afterEach(async () => {
    await fs.rm(workdir, { recursive: true, force: true });
    await fs.rm(outDir, { recursive: true, force: true });
    delete process.env['O1CODE_ARTIFACT_NO_AUTO_OPEN'];
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  it('describes browser opening as settings-dependent', () => {
    expect(tool.description).toContain('depending on settings');
    expect(tool.description).not.toContain('and opens it in the browser');
  });

  it('names only classes, states and variables the base theme defines', () => {
    const description = tool.description;
    const classes = [...description.matchAll(/class="([^"]+)"/g)].flatMap((m) =>
      m[1].split('|'),
    );
    expect(classes).toEqual(
      expect.arrayContaining([
        'o1-lede',
        'o1-stats',
        'o1-callout',
        'o1-status',
        'o1-diff',
      ]),
    );
    for (const name of classes) {
      expect(ARTIFACT_BASE_CSS).toMatch(new RegExp(`\\.${name}\\b`));
    }
    for (const [, attr, values] of description.matchAll(
      /(data-kind|data-state)="([^"]+)"/g,
    )) {
      for (const value of values.split('|')) {
        expect(ARTIFACT_BASE_CSS).toContain(`[${attr}=${value}]`);
      }
    }
    const variables = description.match(/--o1-[a-z0-9-]+/g) ?? [];
    expect(variables.length).toBeGreaterThan(0);
    for (const variable of variables) {
      expect(ARTIFACT_BASE_CSS).toContain(`${variable}:`);
    }
  });

  it('publishes a fragment, wraps it, and opens the url', async () => {
    const file = await writeFragment('page.html', '<h1>Report</h1>');
    const res = await tool
      .build({ file_path: file, title: 'My Report' })
      .execute(signal);

    expect(res.error).toBeUndefined();
    expect(res.llmContent).toMatch(/Published artifact/);
    expect(res.llmContent).toMatch(/file:\/\//);
    expect(openSpy).toHaveBeenCalledTimes(1);
    expect(res.artifacts).toMatchObject([
      {
        kind: 'html',
        storage: 'published',
        title: 'My Report',
        mimeType: 'text/html',
      },
      {
        kind: 'html',
        storage: 'published',
        title: 'My Report',
        metadata: { artifactType: 'web_preview_snapshot' },
      },
    ]);
    expect(res.artifacts?.[0]?.url).toMatch(/^file:\/\//);
    expect(res.artifacts?.[0]?.managedId).toBeTruthy();
    expect(res.artifacts?.[0]?.metadata?.['o1code.published.sha256']).toMatch(
      /^[0-9a-f]{64}$/,
    );

    expect(res.artifacts?.[1]?.metadata?.['publishedUrl']).toBe(
      res.artifacts?.[0]?.url,
    );
    const published = res.resultFilePaths?.[0];
    expect(published).toBeTruthy();
    const html = await fs.readFile(published!, 'utf8');
    expect(html).toMatch(/^<!doctype html>/i);
    expect(html).toContain('<title>My Report</title>');
    expect(html).toContain('<h1>Report</h1>');
  });

  it('redeploys the same source path to the same url', async () => {
    const file = await writeFragment('dash.html', '<p>v1</p>');
    const first = await tool.build({ file_path: file }).execute(signal);

    await fs.writeFile(file, '<p>v2</p>', 'utf8');
    const second = await tool.build({ file_path: file }).execute(signal);

    // Same source path → same published file (redeploy in place).
    expect(second.resultFilePaths?.[0]).toBe(first.resultFilePaths?.[0]);

    const html = await fs.readFile(second.resultFilePaths![0], 'utf8');
    expect(html).toContain('<p>v2</p>');
    expect(html).not.toContain('<p>v1</p>');
    expect(
      second.artifacts?.[0]?.metadata?.['o1code.published.sha256'],
    ).not.toBe(first.artifacts?.[0]?.metadata?.['o1code.published.sha256']);
    const firstSnapshot = first.artifacts![1]!;
    const secondSnapshot = second.artifacts![1]!;
    expect(firstSnapshot.managedId).not.toBe(secondSnapshot.managedId);
    await fs.unlink(file);
    await fs.unlink(second.resultFilePaths![0]);
    const runtime = path.join(outDir, 'runtime');
    await expect(
      readArtifactSnapshot(firstSnapshot, runtime),
    ).resolves.toContain('<p>v1</p>');
    await expect(
      readArtifactSnapshot(secondSnapshot, runtime),
    ).resolves.toContain('<p>v2</p>');
  });

  it('does not accumulate historical files without a managed artifact store', async () => {
    tool = new ArtifactTool(
      makeConfig(false),
      new LocalPublisher(outDir),
      openSpy,
    );
    const file = await writeFragment('page.html', '<h1>Report</h1>');
    const urls = new Set<string | undefined>();
    for (let i = 0; i < 5; i++) {
      const result = await tool.build({ file_path: file }).execute(signal);
      expect(result.error).toBeUndefined();
      expect(result.artifacts).toHaveLength(1);
      expect(result.llmContent).not.toContain('saved');
      urls.add(result.artifacts![0]!.url);
    }
    expect(urls.size).toBe(1);
    await expect(
      fs.stat(path.join(outDir, 'runtime', 'artifacts', 'snapshots')),
    ).rejects.toMatchObject({ code: 'ENOENT' });
  });

  it.each(['after publication', 'during snapshot write'])(
    'reclaims only the new snapshot when cancelled %s',
    async (abortPoint) => {
      const earlierFile = await writeFragment('earlier.html', '<p>Earlier</p>');
      const earlier = await tool
        .build({ file_path: earlierFile })
        .execute(signal);
      const priorSnapshot = earlier.artifacts![1]!;
      const runtime = path.join(outDir, 'runtime');
      const root = path.join(runtime, 'artifacts', 'snapshots');
      const beforeDirectories = await fs.readdir(root);
      const beforeHtml = await readArtifactSnapshot(priorSnapshot, runtime);
      const file = await writeFragment('cancel.html', '<p>Published</p>');
      const controller = new AbortController();
      if (abortPoint === 'after publication') {
        openSpy.mockImplementationOnce(async () => controller.abort());
      } else {
        const writeFile = fs.writeFile;
        vi.spyOn(fs, 'writeFile').mockImplementation(
          async (file, data, options) => {
            await writeFile(file, data, options);
            if (
              String(file).startsWith(root + path.sep) &&
              path.basename(String(file)) === 'index.html'
            ) {
              controller.abort();
            }
          },
        );
      }

      const result = await tool
        .build({ file_path: file })
        .execute(controller.signal);

      expect(controller.signal.aborted).toBe(true);
      expect(result.artifacts).toBeUndefined();
      expect(result.error).toBeUndefined();
      expect(result.llmContent).toContain('Published artifact');
      expect(result.llmContent).not.toContain(
        'Artifact publishing was cancelled',
      );
      expect(await fs.readFile(result.resultFilePaths![0], 'utf8')).toContain(
        '<p>Published</p>',
      );
      expect(await fs.readdir(root)).toEqual(beforeDirectories);
      await expect(readArtifactSnapshot(priorSnapshot, runtime)).resolves.toBe(
        beforeHtml,
      );
    },
  );

  it('reports a saved-version failure even when latest publication succeeded', async () => {
    const file = await writeFragment('page.html', '<p>Published</p>');
    await fs.writeFile(path.join(outDir, 'runtime'), 'not a directory');
    const result = await tool.build({ file_path: file }).execute(signal);
    expect(result.error).toBeUndefined();
    expect(result.llmContent).toContain(
      'historical version could not be saved',
    );
    expect(result.artifacts).toHaveLength(1);
    expect(await fs.readFile(result.resultFilePaths![0], 'utf8')).toContain(
      '<p>Published</p>',
    );
    expect(result.llmContent).toContain('Published artifact');
  });

  it('rejects a fragment with external references and does not publish', async () => {
    const file = await writeFragment(
      'bad.html',
      '<script src="https://cdn.example.com/x.js"></script>',
    );
    const res = await tool.build({ file_path: file }).execute(signal);

    expect(res.error?.type).toBe(ToolErrorType.EXECUTION_FAILED);
    expect(res.llmContent).toMatch(/self-contained/i);
    expect(openSpy).not.toHaveBeenCalled();
    await expect(fs.readdir(outDir)).resolves.toEqual([]);
  });

  it('rejects a full-document fragment', async () => {
    const file = await writeFragment(
      'full.html',
      '<!doctype html><html><body><p>x</p></body></html>',
    );
    const res = await tool.build({ file_path: file }).execute(signal);
    expect(res.error?.type).toBe(ToolErrorType.EXECUTION_FAILED);
    expect(res.llmContent).toMatch(/full-document/i);
  });

  it('returns FILE_NOT_FOUND for a missing source file', async () => {
    const res = await tool
      .build({ file_path: path.join(workdir, 'nope.html') })
      .execute(signal);
    expect(res.error?.type).toBe(ToolErrorType.FILE_NOT_FOUND);
  });

  it('forwards cancellation signals to source file reads', async () => {
    const file = path.join(workdir, 'page.html');
    const controller = new AbortController();
    const readTextFile = vi.fn(async () => ({ content: '<p>x</p>' }));
    const signalAwareTool = new ArtifactTool(
      {
        ...makeConfig(),
        getFileSystemService: () => ({ readTextFile }),
      } as unknown as Config,
      {
        kind: 'oss',
        publish: async () => ({ id: 'x', url: 'https://h/x' }),
      },
      openSpy as unknown as UrlOpener,
    );

    await signalAwareTool.build({ file_path: file }).execute(controller.signal);

    expect(readTextFile).toHaveBeenCalledWith({
      path: file,
      maxOutputBytes: MAX_ARTIFACT_BYTES,
      signal: controller.signal,
    });
  });

  it('returns EXECUTION_FAILED when the publisher throws', async () => {
    const file = await writeFragment('page.html', '<p>x</p>');
    const failingTool = new ArtifactTool(
      makeConfig(),
      {
        kind: 'oss',
        publish: async () => {
          throw new Error('network timeout');
        },
      },
      openSpy as unknown as UrlOpener,
    );

    const res = await failingTool.build({ file_path: file }).execute(signal);

    expect(res.error?.type).toBe(ToolErrorType.EXECUTION_FAILED);
    expect(res.llmContent).toContain('network timeout');
    expect(openSpy).not.toHaveBeenCalled();
  });

  it('rejects source fragments that exceed the artifact byte budget', async () => {
    const big = '<p>' + 'a'.repeat(MAX_ARTIFACT_BYTES) + '</p>';
    const file = await writeFragment('big.html', big);
    const res = await tool.build({ file_path: file }).execute(signal);
    expect(res.error?.type).toBe(ToolErrorType.FILE_TOO_LARGE);
    expect(res.error?.message).toContain('source exceeds');
    expect(res.error?.message).toContain(`${MAX_ARTIFACT_BYTES} byte limit`);
    expect(openSpy).not.toHaveBeenCalled();
  });

  it('enforces the published artifact size cap', async () => {
    const almostTooBig = 'a'.repeat(MAX_ARTIFACT_BYTES - 1);
    const file = await writeFragment('wrapped-big.html', almostTooBig);
    const res = await tool.build({ file_path: file }).execute(signal);
    expect(res.error?.type).toBe(ToolErrorType.FILE_TOO_LARGE);
    expect(res.error?.message).toContain('Artifact is too large');
    expect(openSpy).not.toHaveBeenCalled();
  });

  it('skips auto-open when O1CODE_ARTIFACT_NO_AUTO_OPEN=1', async () => {
    process.env['O1CODE_ARTIFACT_NO_AUTO_OPEN'] = '1';
    const file = await writeFragment('p.html', '<p>x</p>');
    const res = await tool.build({ file_path: file }).execute(signal);
    expect(res.error).toBeUndefined();
    expect(openSpy).not.toHaveBeenCalled();
  });

  it('skips auto-open when disabled by settings', async () => {
    const file = await writeFragment('p.html', '<p>x</p>');
    const noAutoOpenTool = new ArtifactTool(
      {
        ...makeConfig(),
        shouldAutoOpenArtifact: () => false,
      } as unknown as Config,
      new LocalPublisher(outDir),
      openSpy as unknown as UrlOpener,
    );

    const res = await noAutoOpenTool.build({ file_path: file }).execute(signal);

    expect(res.error).toBeUndefined();
    expect(openSpy).not.toHaveBeenCalled();
  });

  it('omits browser launch from confirmation when auto-open is disabled', async () => {
    const file = await writeFragment('p.html', '<p>x</p>');
    const noAutoOpenTool = new ArtifactTool(
      {
        ...makeConfig(),
        shouldAutoOpenArtifact: () => false,
      } as unknown as Config,
      new LocalPublisher(outDir),
      openSpy as unknown as UrlOpener,
    );

    const details = await noAutoOpenTool
      .build({ file_path: file })
      .getConfirmationDetails(signal);

    expect(details.type).toBe('info');
    if (details.type !== 'info') {
      throw new Error(`Unexpected confirmation type: ${details.type}`);
    }
    expect(details.prompt).toBe('Publish p.html as an interactive Artifact.');
  });

  it('reuses the confirmation auto-open decision during execution', async () => {
    const shouldAutoOpenArtifact = vi
      .fn()
      .mockReturnValueOnce(true)
      .mockReturnValueOnce(false);
    const consistentTool = new ArtifactTool(
      {
        ...makeConfig(),
        shouldAutoOpenArtifact,
      } as unknown as Config,
      new LocalPublisher(outDir),
      openSpy as unknown as UrlOpener,
    );
    const file = await writeFragment('p.html', '<p>x</p>');
    const invocation = consistentTool.build({ file_path: file });

    const details = await invocation.getConfirmationDetails(signal);
    const res = await invocation.execute(signal);

    expect(details.type).toBe('info');
    if (details.type !== 'info') {
      throw new Error(`Unexpected confirmation type: ${details.type}`);
    }
    expect(details.prompt).toContain('and open it in your browser');
    expect(res.error).toBeUndefined();
    expect(openSpy).toHaveBeenCalledTimes(1);
    expect(shouldAutoOpenArtifact).toHaveBeenCalledTimes(1);
  });

  it('rejects a relative file_path at build time', () => {
    expect(() => tool.build({ file_path: 'relative.html' })).toThrow(
      /absolute/i,
    );
  });

  it('derives a title from the filename when none is given', async () => {
    const file = await writeFragment('release-notes.html', '<p>x</p>');
    const res = await tool.build({ file_path: file }).execute(signal);
    const html = await fs.readFile(res.resultFilePaths![0], 'utf8');
    expect(html).toContain('<title>release-notes</title>');
  });

  it('tells the user a remote backend uploads, but a local one does not', async () => {
    const file = path.join(workdir, 'p.html');
    const remoteTool = new ArtifactTool(
      makeConfig(),
      { kind: 'oss', publish: async () => ({ id: 'x', url: 'https://h/x' }) },
      openSpy as unknown as UrlOpener,
    );
    const remote = await remoteTool
      .build({ file_path: file })
      .getConfirmationDetails(signal);
    expect((remote as { prompt: string }).prompt).toMatch(
      /remote host \(oss\)/i,
    );

    const hostTool = new ArtifactTool(
      makeConfig(),
      {
        kind: 'host',
        publish: async () => ({ id: 'x', url: 'https://h/x' }),
      },
      openSpy as unknown as UrlOpener,
    );
    const host = await hostTool
      .build({ file_path: file })
      .getConfirmationDetails(signal);
    expect((host as { prompt: string }).prompt).toMatch(
      /remote host \(custom upload\)/i,
    );

    const local = await tool
      .build({ file_path: file })
      .getConfirmationDetails(signal);
    expect((local as { prompt: string }).prompt).not.toMatch(/remote/i);
  });

  it('says a gateway page leaves the computer and stays private for 30 days', async () => {
    const file = path.join(workdir, 'p.html');
    const gatewayTool = new ArtifactTool(
      makeConfig(),
      {
        kind: 'gateway',
        resolveDestination: async () => ({
          kind: 'gateway',
          retentionDays: 30,
        }),
        publish: async () => ({ id: 'x', url: 'https://h/a/x' }),
      },
      openSpy as unknown as UrlOpener,
    );
    const details = await gatewayTool
      .build({ file_path: file })
      .getConfirmationDetails(signal);
    const prompt = (details as { prompt: string }).prompt;
    expect(prompt).toMatch(/leaves this computer/);
    expect(prompt).toMatch(/your account on the o1-gateway, private to you/);
    expect(prompt).toMatch(/30 days after its last publication/);
  });

  it('asks as for a local page when the gateway publisher will go local', async () => {
    const file = path.join(workdir, 'p.html');
    const gatewayTool = new ArtifactTool(
      makeConfig(),
      {
        kind: 'gateway',
        resolveDestination: async () => ({ kind: 'local' }),
        publish: async () => ({ id: 'x', url: 'file:///x' }),
      },
      openSpy as unknown as UrlOpener,
    );
    const details = await gatewayTool
      .build({ file_path: file })
      .getConfirmationDetails(signal);
    expect((details as { prompt: string }).prompt).toBe(
      'Publish p.html as an interactive Artifact and open it in your browser.',
    );
  });

  it('never uploads a page whose prompt said local', async () => {
    const file = await writeFragment('p.html', '<p>x</p>');
    const publish = vi.fn(
      async (input: { id: string; localOnly?: boolean }) => ({
        id: input.id,
        url: 'file:///x',
      }),
    );
    const destinations = [
      { kind: 'local' as const },
      { kind: 'gateway' as const },
    ];
    const gatewayTool = new ArtifactTool(
      makeConfig(false),
      {
        kind: 'gateway',
        resolveDestination: async () => destinations.shift()!,
        publish,
      },
      openSpy as unknown as UrlOpener,
    );
    const invocation = gatewayTool.build({ file_path: file });
    await invocation.getConfirmationDetails(signal);
    await invocation.execute(signal);
    expect(publish.mock.calls[0]![0].localOnly).toBe(true);
  });

  it('propagates a cancel while the destination is resolved', async () => {
    const file = path.join(workdir, 'p.html');
    const controller = new AbortController();
    const gatewayTool = new ArtifactTool(
      makeConfig(),
      {
        kind: 'gateway',
        resolveDestination: async () => {
          controller.abort();
          throw new Error('aborted');
        },
        publish: async () => ({ id: 'x', url: 'https://h/x' }),
      },
      openSpy as unknown as UrlOpener,
    );
    await expect(
      gatewayTool
        .build({ file_path: file })
        .getConfirmationDetails(controller.signal),
    ).rejects.toThrow(/aborted/);
  });

  it('says how long a gateway page stays', async () => {
    const file = await writeFragment('p.html', '<p>x</p>');
    const gatewayTool = new ArtifactTool(
      makeConfig(false),
      {
        kind: 'gateway',
        publish: async () => ({
          id: 'x',
          url: 'https://chat.example.test/a/a_1',
          destination: 'gateway',
          expiresAt: '2027-01-09T14:00:00.000Z',
        }),
      },
      openSpy as unknown as UrlOpener,
    );
    const res = await gatewayTool.build({ file_path: file }).execute(signal);
    expect(res.returnDisplay).toContain(
      'Private to you in your account on the o1-gateway until 2027-01-09; publishing again renews it.',
    );
  });

  it('shows why a page was saved locally', async () => {
    const file = await writeFragment('p.html', '<p>x</p>');
    const local = new LocalPublisher(outDir);
    const gatewayTool = new ArtifactTool(
      makeConfig(false),
      {
        kind: 'gateway',
        publish: async (input) => ({
          ...(await local.publish(input)),
          destination: 'local',
          notice: 'Artifact limit of the plan reached (x); saved locally.',
        }),
      },
      openSpy as unknown as UrlOpener,
    );
    const res = await gatewayTool.build({ file_path: file }).execute(signal);
    expect(res.error).toBeUndefined();
    expect(res.returnDisplay).toContain(
      'Artifact limit of the plan reached (x); saved locally.',
    );
    expect(res.llmContent).toContain('saved locally');
  });

  it('reports a cancellation when the publisher aborts', async () => {
    const file = await writeFragment('page.html', '<p>x</p>');
    const abortErr = Object.assign(new Error('aborted'), {
      name: 'AbortError',
    });
    const cancelTool = new ArtifactTool(
      makeConfig(),
      {
        kind: 'oss',
        publish: async () => {
          throw abortErr;
        },
      },
      openSpy as unknown as UrlOpener,
    );
    const res = await cancelTool.build({ file_path: file }).execute(signal);
    expect(res.error).toBeUndefined();
    expect(res.llmContent).toMatch(/cancelled/i);
    expect(openSpy).not.toHaveBeenCalled();
  });

  it('reports a cancellation for a Node abort error', async () => {
    const file = await writeFragment('page.html', '<p>x</p>');
    const abortErr = Object.assign(new Error('aborted'), {
      code: 'ABORT_ERR',
    });
    const cancelTool = new ArtifactTool(
      makeConfig(),
      {
        kind: 'oss',
        publish: async () => {
          throw abortErr;
        },
      },
      openSpy as unknown as UrlOpener,
    );
    const res = await cancelTool.build({ file_path: file }).execute(signal);
    expect(res.error).toBeUndefined();
    expect(res.llmContent).toMatch(/cancelled/i);
    expect(openSpy).not.toHaveBeenCalled();
  });

  it('reports a cancellation when the signal is aborted', async () => {
    const controller = new AbortController();
    controller.abort();
    const file = await writeFragment('page.html', '<p>x</p>');
    const cancelTool = new ArtifactTool(
      makeConfig(),
      {
        kind: 'oss',
        publish: async () => {
          throw new Error('network failure');
        },
      },
      openSpy as unknown as UrlOpener,
    );
    const res = await cancelTool
      .build({ file_path: file })
      .execute(controller.signal);
    expect(res.error).toBeUndefined();
    expect(res.llmContent).toMatch(/cancelled/i);
    expect(res.interruptedBeforeCompletion).toBe(true);
    expect(openSpy).not.toHaveBeenCalled();
  });
});
