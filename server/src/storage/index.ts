import { fileURLToPath } from 'node:url';
import { JsonStorage } from './jsonStorage.ts';
import { MongoStorage } from './mongoStorage.ts';
import type { Storage } from './storage.ts';

export type { ResultName, Storage, StoredResults, Trial } from './storage.ts';

export const RESULTS_FOLDER = fileURLToPath(new URL('../../results/', import.meta.url));

/**
 * MongoDB si `MONGO_URI` est renseigné, sinon des fichiers JSON.
 *
 * Si la base ne répond pas, on passe aussi aux fichiers JSON, en le signalant :
 * la soutenance doit marcher sans Internet.
 */
export async function openStorage(
  uri: string | undefined = process.env.MONGO_URI,
  folder: string = RESULTS_FOLDER,
  warn: (message: string) => void = console.warn,
): Promise<Storage> {
  if (!uri) return new JsonStorage(folder);
  try {
    return await MongoStorage.connect(uri);
  } catch (error) {
    // Ne jamais afficher l'adresse : elle peut contenir un mot de passe.
    const reason = error instanceof Error ? error.name : 'erreur inconnue';
    warn(`MongoDB ne répond pas (${reason}). Les fichiers JSON locaux sont utilisés à la place.`);
    return new JsonStorage(folder);
  }
}
