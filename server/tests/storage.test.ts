import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { openStorage, type Storage, type Trial } from '../src/storage/index.ts';
import { temporaryFolder } from './testServer.ts';

const trial = (researcher: number): Trial => ({
  researcher,
  year: 2017,
  method: 'aa',
  source: 'random',
  correct: 3,
  predictionCount: 10,
  createdAt: '2026-12-22T10:00:00.000Z',
});

/** Le même contrat pour les deux stockages. */
function describeStorage(name: string, open: () => Promise<Storage>, kind: Storage['kind']) {
  describe(name, () => {
    let storage: Storage;
    beforeAll(async () => {
      storage = await open();
      await storage.clearTrials();
    });
    afterAll(() => storage.close());

    it('est bien le stockage attendu', () => expect(storage.kind).toBe(kind));

    it('rend un résultat tel qu’il a été écrit, et remplace le précédent', async () => {
      await storage.writeResult('eigenvalues', { 2005: 1 });
      await storage.writeResult('eigenvalues', { 2005: 63.04835947585908, 2017: 152.96404372299983 });
      expect(await storage.readResult('eigenvalues')).toEqual({ 2005: 63.04835947585908, 2017: 152.96404372299983 });
      await storage.writeResult('successCases', { 2016: [], 2017: [4, 8] });
      expect(await storage.readResult('successCases')).toEqual({ 2016: [], 2017: [4, 8] });
    });

    it('garde les révélations, de la plus récente à la plus ancienne', async () => {
      for (const id of [1, 2, 3]) await storage.addTrial(trial(id));
      expect(await storage.listTrials()).toEqual([trial(3), trial(2), trial(1)]);
    });

    it('ne perd aucune révélation envoyée en même temps', async () => {
      await storage.clearTrials();
      await Promise.all(Array.from({ length: 20 }, (_, i) => storage.addTrial(trial(i))));
      expect(await storage.listTrials()).toHaveLength(20);
      await storage.clearTrials();
      expect(await storage.listTrials()).toEqual([]);
    });
  });
}

describeStorage('fichiers JSON, sans MONGO_URI', () => openStorage('', temporaryFolder()), 'json');

// Pour tester aussi MongoDB : définir MONGO_TEST_URI vers une base vide.
const testUri = process.env.MONGO_TEST_URI;
describe.runIf(testUri)('avec une base MongoDB', () => {
  describeStorage('MongoDB', () => openStorage(testUri), 'mongodb');
});

describe('stockage de secours', () => {
  it('passe aux fichiers JSON si MongoDB ne répond pas, sans montrer l’adresse', { timeout: 15_000 }, async () => {
    const warnings: string[] = [];
    const uri = 'mongodb://user:secret@127.0.0.1:1/collabs';
    const storage = await openStorage(uri, temporaryFolder(), (message) => warnings.push(message));
    expect(storage.kind).toBe('json');
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toContain('MongoDB ne répond pas');
    expect(warnings[0]).not.toContain('secret');
    await storage.addTrial(trial(1));
    expect(await storage.listTrials()).toHaveLength(1);
  });

  it('renvoie null tant que rien n’est calculé', async () => {
    const storage = await openStorage('', temporaryFolder());
    expect(await storage.readResult('evaluation')).toBeNull();
    expect(await storage.listTrials()).toEqual([]);
  });

  it('signale un fichier abîmé et dit quoi faire', async () => {
    const folder = temporaryFolder();
    writeFileSync(join(folder, 'evaluation.json'), '{"epochs": [');
    const storage = await openStorage('', folder);
    await expect(storage.readResult('evaluation')).rejects.toThrow(/abîmé.*npm run precompute/);
  });
});
