import { Schema, type Connection } from 'mongoose';
import type { Trial } from '../storage/storage.ts';

/** Collection `trials` : une révélation faite pendant la démo par document. */
export function trialModel(connection: Connection) {
  const schema = new Schema<Trial>(
    {
      researcher: { type: Number, required: true },
      year: { type: Number, required: true },
      method: { type: String, required: true },
      source: { type: String, required: true, enum: ['random', 'success'] },
      correct: { type: Number, required: true },
      predictionCount: { type: Number, required: true },
      createdAt: { type: String, required: true },
    },
    { versionKey: false },
  );
  return connection.model<Trial>('Trial', schema, 'trials');
}
