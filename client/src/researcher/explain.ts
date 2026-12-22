import type { Collaborator, CommonNeighbor, PredictionDetails, Profile, RevealedCollaboration } from '@/api/types';
import { count, formatInteger, formatRank } from '@/lib/format';

/** Les phrases de l'écran, toujours construites sur les vrais nombres. */

/** Ce que montre le graphe avant la révélation. */
export function introduce({ predictions, year }: Profile): string {
  const period = `${year + 1}-${year + 2}`;
  if (predictions.length === 0) return `Aucune collaboration prédite pour ${period}.`;
  return predictions.length === 1
    ? `En bleu, la collaboration prédite pour ${period}.`
    : `En bleu, les ${predictions.length} collaborations prédites pour ${period}.`;
}

/** Pourquoi la méthode propose cet auteur. */
export function explainPrediction(profile: Profile, prediction: PredictionDetails): string[] {
  const { commonNeighbors, path, tiedCount, rank } = prediction;
  const sentences = [commonGround(profile, prediction)];

  if (commonNeighbors.length === 0) {
    sentences.push(
      path === null
        ? 'Aucun chemin ne les relie.'
        : `Le plus court chemin compte ${count(path.length - 1, 'lien')}, par ${enumerate(path.slice(1, -1))}.`,
    );
  }
  const detail = methodDetail(profile, prediction);
  if (detail) sentences.push(detail);

  if (tiedCount > 1) {
    const shown = profile.predictions.filter((other) => other.rank === rank).length;
    const others = `À égalité avec ${count(tiedCount - 1, 'autre auteur')}`;
    // Quand tous ne tiennent pas dans les 10, il faut dire comment ils ont été choisis.
    sentences.push(tiedCount > shown ? `${others}, départagés par tirage au sort.` : `${others}.`);
  }
  return sentences;
}

/** Ce qui les reliait avant de publier ensemble. */
export function explainArrival(profile: Profile, arrival: RevealedCollaboration): string[] {
  const first = `${count(arrival.articles, 'article')} ensemble, dès ${arrival.year}.`;
  if (arrival.status === 'newcomer') {
    return [first, `Cet auteur n'avait encore rien publié fin ${profile.year} : impossible à prédire.`];
  }
  const sentences = [first, commonGround(profile, arrival)];
  if (arrival.rank !== null) {
    const isTied = (arrival.tiedCount ?? 0) > 1;
    sentences.push(
      `Classé ${formatRank(arrival.rank)}${isTied ? ' à égalité' : ''} sur ${formatInteger(profile.candidateCount)}.`,
    );
  }
  return sentences;
}

export function explainCollaborator({ articles, firstYear }: Collaborator): string[] {
  return [`${count(articles, 'article')} ensemble, depuis ${firstYear}.`];
}

/** Le rang d'une collaboration manquée, ou la raison de son absence du classement. */
export function missedMention(
  { rank, tiedCount, status }: RevealedCollaboration,
  predictionCount: number,
  usesNeighborhood: boolean,
): string {
  if (status === 'newcomer') return 'nouvel auteur, impossible à prédire';
  if (rank === null) return usesNeighborhood ? 'aucun voisin commun' : 'score nul';
  if ((tiedCount ?? 1) === 1) return formatRank(rank);
  // Même score que des prédictions affichées, mais il n'y avait que 10 places.
  if (rank <= predictionCount) {
    return `À égalité avec la ${rank === 1 ? '1re' : formatRank(rank)}, écartée par tirage au sort`;
  }
  return `${formatRank(rank)} à égalité`;
}

/** « 4, 8 et 15 » */
const enumerate = (ids: readonly number[]) =>
  ids.length < 2 ? ids.join('') : `${ids.slice(0, -1).join(', ')} et ${ids.at(-1)}`;

function commonGround(profile: Profile, { commonNeighbors }: Pick<PredictionDetails, 'commonNeighbors'>): string {
  if (commonNeighbors.length === 0) return 'Aucun collaborateur en commun.';
  const shown = new Set(profile.collaborators.shown.map(({ id }) => id));
  const hidden = commonNeighbors.filter(({ id }) => !shown.has(id)).length;
  const total = `${count(commonNeighbors.length, 'collaborateur')} en commun`;
  if (hidden === 0) return `${total}.`;
  if (hidden === commonNeighbors.length) return `${total}, hors de l'écran.`;
  return `${total}, dont ${formatInteger(hidden)} hors de l'écran.`;
}

/** Le voisin commun qui pèse le plus lourd, pour les méthodes qui les distinguent. */
export function citedNeighbor(profile: Profile, { commonNeighbors }: PredictionDetails): CommonNeighbor | null {
  if (profile.method !== 'aa' && profile.method !== 'ra') return null;
  return [...commonNeighbors].sort((a, b) => a.degree - b.degree || a.id - b.id)[0] ?? null;
}

function methodDetail(profile: Profile, prediction: PredictionDetails): string | null {
  const { commonNeighbors, degree } = prediction;
  const { total } = profile.collaborators;
  if (profile.method === 'jaccard') {
    return `À eux deux, ils en ont ${formatInteger(total + degree - commonNeighbors.length)}.`;
  }
  if (profile.method === 'pa') {
    return `${count(total, 'collaborateur')} d'un côté, ${formatInteger(degree)} de l'autre : cette méthode ne regarde que cela.`;
  }
  const cited = citedNeighbor(profile, prediction);
  if (!cited) return null;
  const isShown = profile.collaborators.shown.some(({ id }) => id === cited.id);
  const size = count(cited.degree, 'collaborateur');
  return commonNeighbors.length === 1
    ? `C'est ${cited.id}, avec ${size}.`
    : `Le plus sélectif est ${cited.id}, avec ${size}${isShown ? '' : ", mais il est hors de l'écran"}.`;
}
