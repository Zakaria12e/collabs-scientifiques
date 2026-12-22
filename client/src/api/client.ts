import type {
  ApiFailure,
  EvaluationResponse,
  MethodId,
  NetworkResponse,
  Pick,
  Profile,
  Reveal,
  TrialSource,
  TrialSummary,
} from './types';

/** Un message du serveur, rédigé pour être affiché tel quel. */
export class ApiError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.code = code;
  }
}

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api${path}`, options);
  } catch {
    throw new ApiError('offline', 'Le serveur ne répond pas. Vérifiez que « npm run dev » tourne encore.');
  }
  const body: unknown = await response.json().catch(() => null);
  if (response.ok) return body as T;
  const failure = body as ApiFailure | null;
  throw new ApiError(
    failure?.error.code ?? 'offline',
    failure?.error.message ?? 'Le serveur ne répond pas. Vérifiez que « npm run dev » tourne encore.',
  );
}

/** Ce que montre l'écran : un chercheur, une année et une méthode. */
export interface View {
  /** Tel qu'il est écrit dans l'adresse. Le serveur le vérifie. */
  id: string;
  year: number;
  method: MethodId;
}

const viewQuery = ({ year, method }: Omit<View, 'id'>) => `year=${year}&method=${method}`;

export const fetchProfile = (view: View) =>
  request<Profile>(`/researchers/${encodeURIComponent(view.id)}?${viewQuery(view)}`);

/**
 * L'avenir. L'écran Chercheur ne l'appelle qu'au moment où l'on appuie sur
 * « Révéler la suite ». Le mode soutenance le charge d'avance, pour ne jamais
 * faire attendre, mais ne le montre qu'à la révélation.
 */
export const fetchReveal = (view: View) =>
  request<Reveal>(`/researchers/${encodeURIComponent(view.id)}/reveal?${viewQuery(view)}`);

export const pickResearcher = (mode: TrialSource, view: Omit<View, 'id'>) =>
  request<Pick>(`/researchers/pick?mode=${mode}&${viewQuery(view)}`);

export const fetchNetwork = (year: number) => request<NetworkResponse>(`/network?year=${year}`);

export const fetchEvaluation = () => request<EvaluationResponse>('/evaluation');

export const fetchTrials = () => request<TrialSummary>('/trials');

export const recordTrial = ({ id, year, method }: View, source: TrialSource) =>
  request<TrialSummary>('/trials', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ researcher: Number(id), year, method, source }),
  });

export const clearTrials = () => request<TrialSummary>('/trials', { method: 'DELETE' });
