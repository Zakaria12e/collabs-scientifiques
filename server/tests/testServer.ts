import { mkdtempSync, rmSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll } from 'vitest';
import { createApp } from '../src/app.ts';
import type { CollaborationHistory } from '../src/graph/history.ts';
import { JsonStorage } from '../src/storage/jsonStorage.ts';
import type { Storage } from '../src/storage/index.ts';

/** Un dossier temporaire : les tests ne touchent jamais à server/results. */
export function temporaryFolder(): string {
  const folder = mkdtempSync(join(tmpdir(), 'collabs-'));
  afterAll(() => rmSync(folder, { recursive: true, force: true }));
  return folder;
}

/** Démarre la vraie API sur un port libre, et l'arrête à la fin des tests. */
export async function startServer(
  history: CollaborationHistory,
  storage: Storage = new JsonStorage(temporaryFolder()),
) {
  const server = createApp(history, storage).listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  afterAll(() => new Promise((resolve) => server.close(resolve)));
  const { port } = server.address() as AddressInfo;

  const request = async (path: string, options?: { method: string; body?: unknown }) => {
    const response = await fetch(`http://localhost:${port}${path}`, {
      method: options?.method ?? 'GET',
      ...(options?.body !== undefined && {
        headers: { 'content-type': 'application/json' },
        body: typeof options.body === 'string' ? options.body : JSON.stringify(options.body),
      }),
    });
    const text = await response.text();
    return { status: response.status, text, body: JSON.parse(text) };
  };
  return { request, storage };
}
