import type { Collaborator, PredictionDetails, Profile, RevealedCollaboration } from '@/api/types';
import { count, formatInteger, formatRank } from '@/lib/format';

/** Les phrases de l'écran, toujours construites sur les vrais nombres. */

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
  // À égalité avec des prédictions affichées, mais non retenue par le tirage au sort.
  return rank <= predictionCount ? `${formatRank(rank)} à égalité, non tiré au sort` : `${formatRank(rank)} à égalité`;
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

function methodDetail(profile: Profile, { commonNeighbors, degree }: PredictionDetails): string | null {
  const { total } = profile.collaborators;
  if (profile.method === 'jaccard') {
    return `À eux deux, ils en ont ${formatInteger(total + degree - commonNeighbors.length)}.`;
  }
  if (profile.method === 'pa') {
    return `${count(total, 'collaborateur')} d'un côté, ${formatInteger(degree)} de l'autre : cette méthode ne regarde que cela.`;
  }
  if ((profile.method === 'aa' || profile.method === 'ra') && commonNeighbors.length > 0) {
    const [strongest] = [...commonNeighbors].sort((a, b) => a.degree - b.degree || a.id - b.id);
    return commonNeighbors.length === 1
      ? `C'est ${strongest.id}, avec ${count(strongest.degree, 'collaborateur')}.`
      : `Le plus sélectif est ${strongest.id}, avec ${count(strongest.degree, 'collaborateur')}.`;
  }
  return null;
}
