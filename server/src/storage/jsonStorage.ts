import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { ResultName, Storage, StoredResults, Trial } from './storage.ts';

/** Un fichier JSON par résultat, et un pour l'historique des révélations. */
export class JsonStorage implements Storage {
  readonly kind = 'json';
  private readonly folder: string;
  /** Les écritures attendent leur tour, sinon deux ajouts simultanés se perdraient. */
  private lastWrite: Promise<void> = Promise.resolve();

  constructor(folder: string) {
    this.folder = folder;
  }

  readResult<K extends ResultName>(name: K): Promise<StoredResults[K] | null> {
    return this.read<StoredResults[K]>(name);
  }

  writeResult<K extends ResultName>(name: K, value: StoredResults[K]): Promise<void> {
    return this.enqueue(() => this.write(name, value));
  }

  async listTrials(): Promise<Trial[]> {
    await this.lastWrite;
    return ((await this.read<Trial[]>('trials')) ?? []).reverse();
  }

  addTrial(trial: Trial): Promise<void> {
    return this.enqueue(async () => {
      const trials = (await this.read<Trial[]>('trials')) ?? [];
      await this.write('trials', [...trials, trial]);
    });
  }

  clearTrials(): Promise<void> {
    return this.enqueue(() => this.write('trials', []));
  }

  async close(): Promise<void> {
    await this.lastWrite;
  }

  private enqueue(action: () => Promise<void>): Promise<void> {
    const write = this.lastWrite.then(action);
    // Une écriture ratée est signalée à son auteur, sans bloquer les suivantes.
    this.lastWrite = write.catch(() => {});
    return write;
  }

  private async read<T>(name: string): Promise<T | null> {
    const file = this.pathOf(name);
    let text: string;
    try {
      text = await readFile(file, 'utf8');
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
      throw error;
    }
    try {
      return JSON.parse(text) as T;
    } catch {
      throw new Error(`Le fichier ${file} est abîmé. Supprimez-le, puis lancez : npm run precompute`);
    }
  }

  private async write(name: string, value: unknown): Promise<void> {
    await mkdir(this.folder, { recursive: true });
    // On écrit à côté puis on renomme : une coupure ne laisse jamais un fichier à moitié écrit.
    const temporary = `${this.pathOf(name)}.tmp`;
    await writeFile(temporary, JSON.stringify(value, null, 2));
    await rename(temporary, this.pathOf(name));
  }

  private pathOf(name: string): string {
    return join(this.folder, `${name}.json`);
  }
}
