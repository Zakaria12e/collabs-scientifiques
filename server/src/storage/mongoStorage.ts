import mongoose, { type Connection } from 'mongoose';
import { resultModel } from '../models/result.ts';
import { trialModel } from '../models/trial.ts';
import type { ResultName, Storage, StoredResults, Trial } from './storage.ts';

/** Au-delà, on considère que la base est injoignable. */
const CONNECTION_TIMEOUT_MS = 3_000;

export class MongoStorage implements Storage {
  readonly kind = 'mongodb';
  private readonly connection: Connection;
  private readonly results: ReturnType<typeof resultModel>;
  private readonly trials: ReturnType<typeof trialModel>;

  private constructor(connection: Connection) {
    this.connection = connection;
    this.results = resultModel(connection);
    this.trials = trialModel(connection);
  }

  /** Échoue si la base ne répond pas. */
  static async connect(uri: string): Promise<MongoStorage> {
    const connection = await mongoose
      .createConnection(uri, { serverSelectionTimeoutMS: CONNECTION_TIMEOUT_MS })
      .asPromise();
    return new MongoStorage(connection);
  }

  async readResult<K extends ResultName>(name: K): Promise<StoredResults[K] | null> {
    const document = await this.results.findOne({ name }).lean();
    return document ? (document.value as StoredResults[K]) : null;
  }

  async writeResult<K extends ResultName>(name: K, value: StoredResults[K]): Promise<void> {
    await this.results.replaceOne({ name }, { name, value }, { upsert: true });
  }

  async listTrials(): Promise<Trial[]> {
    // Les identifiants de MongoDB croissent avec le temps.
    const documents = await this.trials.find().sort({ _id: -1 }).lean();
    return documents.map(({ researcher, year, method, source, correct, predictionCount, createdAt }) => ({
      researcher,
      year,
      method,
      source,
      correct,
      predictionCount,
      createdAt,
    }));
  }

  async addTrial(trial: Trial): Promise<void> {
    await this.trials.create(trial);
  }

  async clearTrials(): Promise<void> {
    await this.trials.deleteMany({});
  }

  async close(): Promise<void> {
    await this.connection.close();
  }
}
