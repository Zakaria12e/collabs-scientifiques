import { Schema, type Connection } from 'mongoose';
import type { ResultName } from '../storage/storage.ts';

export interface ResultDocument {
  name: ResultName;
  value: unknown;
}

/** Collection `results` : un document par résultat précalculé. */
export function resultModel(connection: Connection) {
  const schema = new Schema<ResultDocument>(
    {
      name: { type: String, required: true, unique: true },
      value: { type: Schema.Types.Mixed, required: true },
    },
    { minimize: false, versionKey: false },
  );
  return connection.model<ResultDocument>('Result', schema, 'results');
}
