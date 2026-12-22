import { describe, expect, it } from 'vitest';
import type { PredictionDetails, Profile, RevealedCollaboration } from '../src/api/types';
import { count, formatRank, formatScore } from '../src/lib/format';
import { explainPrediction, introduce, missedMention } from '../src/researcher/explain';

// Intl sépare les milliers par une espace insécable étroite.
const plain = (text: string) => text.replace(/\s/g, ' ');

const prediction = (changes: Partial<PredictionDetails>): PredictionDetails => ({
  id: 50,
  score: 1,
  rank: 1,
  tiedCount: 1,
  degree: 12,
  commonNeighbors: [{ id: 7, degree: 30 }, { id: 8, degree: 4 }],
  distance: 2,
  path: null,
  ...changes,
});
const profile = (method: Profile['method'], predictions: PredictionDetails[], total = 9): Profile => ({
  id: 1,
  year: 2017,
  method,
  firstYear: 2011,
  collaborators: { total, hidden: 0, shown: [{ id: 7, articles: 1, firstYear: 2011 }, { id: 8, articles: 1, firstYear: 2011 }] },
  edges: [],
  candidateCount: 235_858,
  predictions,
  history: [],
});
const explain = (method: Profile['method'], changes: Partial<PredictionDetails> = {}) =>
  explainPrediction(profile(method, [prediction(changes)]), prediction(changes)).map(plain);

describe('phrase d’introduction', () => {
  it('suit l’année T et le vrai nombre de prédictions', () => {
    const ten = Array.from({ length: 10 }, (_, i) => prediction({ id: 50 + i }));
    expect(introduce(profile('aa', ten))).toBe('En bleu, les 10 collaborations prédites pour 2018-2019.');
    expect(introduce({ ...profile('aa', ten.slice(0, 1)), year: 2009 })).toBe('En bleu, la collaboration prédite pour 2010-2011.');
    expect(introduce(profile('aa', []))).toBe('Aucune collaboration prédite pour 2018-2019.');
  });
});

describe('phrases d’explication', () => {
  it('suivent la formule de chaque méthode', () => {
    expect(explain('cn')).toEqual(['2 collaborateurs en commun.']);
    expect(explain('aa')).toEqual(['2 collaborateurs en commun.', 'Le plus sélectif est 8, avec 4 collaborateurs.']);
    // 9 + 12 - 2 voisins communs comptés deux fois.
    expect(explain('jaccard')[1]).toBe('À eux deux, ils en ont 19.');
    expect(explain('pa')[1]).toContain("9 collaborateurs d'un côté, 12 de l'autre");
  });

  it('disent quand des voisins communs ne sont pas à l’écran', () => {
    const commonNeighbors = [{ id: 7, degree: 3 }, { id: 99, degree: 3 }];
    expect(explain('cn', { commonNeighbors })[0]).toBe("2 collaborateurs en commun, dont 1 hors de l'écran.");
    expect(explain('cn', { commonNeighbors: [{ id: 99, degree: 3 }] })[0]).toBe("1 collaborateur en commun, hors de l'écran.");
  });

  it('décrivent le chemin quand il n’y a aucun voisin commun', () => {
    const sentences = explain('katz', { commonNeighbors: [], distance: 3, path: [1, 7, 60, 50] });
    expect(sentences).toEqual(['Aucun collaborateur en commun.', 'Le plus court chemin compte 3 liens, par 7 et 60.']);
  });

  it('signalent les ex æquo, et le tirage au sort seulement s’il a eu lieu', () => {
    expect(explain('cn', { tiedCount: 4 }).at(-1)).toBe('À égalité avec 3 autres auteurs, départagés par tirage au sort.');
    const both = [prediction({ tiedCount: 2 }), prediction({ id: 51, tiedCount: 2 })];
    expect(explainPrediction(profile('cn', both), both[0]).at(-1)).toBe('À égalité avec 1 autre auteur.');
  });
});

describe('mention d’une collaboration non prédite', () => {
  const missed = (changes: Partial<RevealedCollaboration>): RevealedCollaboration => ({
    id: 60, year: 2018, articles: 1, status: 'missed', rank: 24, tiedCount: 1, commonNeighbors: [], ...changes,
  });

  it('donne le rang, ou la raison de son absence', () => {
    expect(missedMention(missed({}), 10, true)).toBe('24e');
    expect(missedMention(missed({ tiedCount: 5 }), 10, true)).toBe('24e à égalité');
    expect(missedMention(missed({ rank: 2, tiedCount: 15 }), 10, true)).toBe('À égalité avec la 2e, écartée par tirage au sort');
    expect(missedMention(missed({ rank: 1, tiedCount: 15 }), 10, true)).toContain('la 1re');
    const unscored = missed({ status: 'unscored', rank: null, tiedCount: null });
    expect(missedMention(unscored, 10, true)).toBe('aucun voisin commun');
    expect(missedMention(unscored, 10, false)).toBe('score nul');
    expect(missedMention({ ...unscored, status: 'newcomer' }, 10, true)).toBe('nouvel auteur, impossible à prédire');
  });
});

describe('nombres', () => {
  it('s’écrivent à la française', () => {
    expect(formatRank(1)).toBe('1er');
    expect(plain(formatRank(5912))).toBe('5 912e');
    expect(formatScore(1.2)).toBe('1,20');
    expect(formatScore(4)).toBe('4');
    expect(count(1, 'collaborateur')).toBe('1 collaborateur');
    expect(count(3, 'autre auteur')).toBe('3 autres auteurs');
  });
});
