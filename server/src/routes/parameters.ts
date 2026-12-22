import { z } from 'zod';
import type { TrialSource } from '../apiTypes.ts';
import type { CollaborationHistory, Past } from '../graph/history.ts';
import { predictors, type MethodId, type Predictor } from '../predictors/index.ts';
import { FIRST_YEAR, LAST_YEAR } from '../timeline.ts';
import { ApiError } from './errors.ts';

/** Un nombre entier écrit avec des chiffres. `Number('')` vaudrait 0. */
const digits = z.string().regex(/^\d{1,9}$/).transform(Number);
const yearSchema = digits.pipe(z.number().min(FIRST_YEAR).max(LAST_YEAR));
const methodIds = predictors.map(({ id }) => id) as [MethodId, ...MethodId[]];
const methodSchema = z.enum(methodIds);

/** L'année T demandée. Sans précision, la dernière de la frise. */
export function readYear(value: unknown): number {
  const { success, data } = yearSchema.default(LAST_YEAR).safeParse(value);
  if (success) return data;
  throw new ApiError(
    400,
    'invalid_year',
    `L'année demandée n'est pas disponible. Choisissez une année entre ${FIRST_YEAR} et ${LAST_YEAR}.`,
  );
}

/** La méthode demandée. Sans précision, Adamic-Adar. */
export function readMethod(value: unknown): Predictor {
  const { success, data } = methodSchema.default('aa').safeParse(value);
  if (success) return predictors.find(({ id }) => id === data)!;
  throw new ApiError(
    400,
    'invalid_method',
    `Cette méthode n'existe pas. Choisissez parmi : ${methodIds.join(', ')}.`,
  );
}

/** Le numéro d'un chercheur qui avait déjà publié à la fin de l'année T. */
export function readResearcher(value: unknown, history: CollaborationHistory, past: Past): number {
  const { success, data } = digits.safeParse(value);
  if (!success || data >= history.authorCount) {
    throw new ApiError(
      404,
      'unknown_researcher',
      `Le chercheur ${String(value).slice(0, 20)} n'existe pas. Choisissez un numéro entre 0 et ${history.authorCount - 1}.`,
    );
  }
  if (!past.graph.isPresent(data)) {
    // Ne pas donner l'année de sa première publication : elle est après T.
    throw new ApiError(
      404,
      'not_yet_published',
      `Le chercheur ${data} n'a encore rien publié fin ${past.year}. Avancez dans la frise pour le voir apparaître.`,
    );
  }
  return data;
}

const trialSchema = z.strictObject({
  researcher: z.number().int().nonnegative(),
  year: z.number().int(),
  method: z.string(),
  source: z.enum(['random', 'success']),
});

/** Le client n'envoie que ces quatre champs : c'est le serveur qui calcule le résultat. */
export function readTrialRequest(body: unknown): {
  researcher: string;
  year: string;
  method: string;
  source: TrialSource;
} {
  const { success, data } = trialSchema.safeParse(body);
  if (!success) {
    throw new ApiError(
      400,
      'invalid_body',
      'Envoyez exactement quatre champs : researcher, year, method et source (random ou success). Le serveur calcule le résultat.',
    );
  }
  const { researcher, year, method, source } = data;
  return { researcher: String(researcher), year: String(year), method, source };
}
