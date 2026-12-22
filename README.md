# Prédire des collaborations scientifiques

Une machine à remonter le temps : on se place à la fin d'une année T, on prédit avec qui un chercheur va publier, puis on révèle les deux années suivantes et on compare.

Mini-projet du module Théorie des graphes, Master IDLD, Université Mohammed V de Rabat.
Équipe : Aghazzaf Hamza, El Bidali Zakaria, Jabellah Ali.

## Lancer le projet

Il faut Node.js 22 ou plus récent. Tout marche ensuite sans Internet.

```
npm install
npm run precompute
npm run dev
```

L'application s'ouvre sur http://localhost:5173. `precompute` prend environ 5 à 7 minutes et n'est à lancer qu'une fois.

| Commande | Rôle |
|---|---|
| `npm run build`, puis `npm start` | sert toute l'application sur un seul port, http://localhost:3000 |
| `npm test` | tous les tests |
| `npm run stats -- 2009` | mesures du graphe à la fin de 2009 |
| `npm run report` | réaffiche les résultats de l'évaluation |
| `npm run bench` | temps de réponse de l'API |

MongoDB est facultatif : sans `MONGO_URI`, le serveur utilise des fichiers JSON. Voir `.env.example`.

## Les données

Le graphe est `ogbl-collab`, de l'Open Graph Benchmark, issu du Microsoft Academic Graph. Un sommet est un auteur, une arête relie deux auteurs qui ont publié ensemble. Fin 2017, il compte 235 868 auteurs et 967 632 liens. Les auteurs sont anonymes : l'application n'affiche que leur numéro.

## Les méthodes

Γ(u) est l'ensemble des voisins de u, k(u) son degré et A la matrice d'adjacence du graphe à l'année T.

| Notion | Méthode | Score s(u, v) |
|---|---|---|
| Voisinage | Voisins communs | \|Γ(u) ∩ Γ(v)\| |
| Voisinage | Jaccard | \|Γ(u) ∩ Γ(v)\| / \|Γ(u) ∪ Γ(v)\| |
| Voisinage | Adamic-Adar | Σ 1 / ln k(w), pour w dans Γ(u) ∩ Γ(v) |
| Voisinage | Allocation de ressources | Σ 1 / k(w), pour w dans Γ(u) ∩ Γ(v) |
| Degrés | Attachement préférentiel | k(u) · k(v) |
| Marches | Katz | Σ βˡ (Aˡ)ᵤᵥ pour l de 1 à 8, avec β = 0,5 / λ₁ |
| Marche aléatoire | PageRank personnalisé | πᵤ(v) + πᵥ(u), probabilité de retour 0,15 |

(Aˡ)ᵤᵥ compte les marches de longueur l entre u et v. Une marche peut repasser par le même sommet, contrairement à un chemin.

Les algorithmes sont écrits à la main en TypeScript, sans bibliothèque de graphe ni modèle entraîné : voir `server/src/predictors`.

La page Méthodes les déroule pas à pas sur un petit graphe à 5 sommets. Elle appelle directement ces fichiers : ce qu'on y voit est le code qui fait les prédictions, pas une copie pour la démonstration.

## Le protocole

- **Ne jamais tricher avec le temps.** Une prédiction faite en année T n'utilise que les liens d'année T ou avant. Un test remplace tout l'avenir par de fausses données et vérifie que rien ne change.
- **Seulement du nouveau.** Une collaboration déjà connue en T ne compte pas comme une prédiction réussie.
- **Cinq époques** : T = 2009, 2011, 2013, 2015 et 2017, avec 500 chercheurs tirés au hasard à chaque fois, les mêmes pour toutes les méthodes.
- **Succès@10** : part des chercheurs pour qui au moins une des 10 prédictions est juste, parmi les chercheurs qui ont eu de nouvelles collaborations et qui avaient au moins 5 collaborateurs.
- **AUC** : probabilité qu'une nouvelle collaboration soit mieux classée qu'une paire non reliée prise au hasard.
- **Aucun gagnant sans preuve.** Chaque mesure a une marge d'erreur à 95 %. Deux méthodes dont l'écart est plus petit que la marge ne sont pas départagées.

Tous les résultats sont affichés par `npm run report` et dans la page Résultats.

## Qui est écarté, et pourquoi

La plupart des chercheurs n'ont aucune nouvelle collaboration dans les deux ans : pour eux, il n'y a rien à prédire, et toutes les méthodes échoueraient de la même façon. Le bouton « Au hasard » les écarte donc, comme l'évaluation.

| Année T | Chercheurs ayant 8 à 30 collaborateurs | Écartés du tirage |
|---|---|---|
| 2009 | 27 387 | 82,1 % |
| 2011 | 33 001 | 82,5 % |
| 2013 | 39 589 | 82,5 % |
| 2015 | 46 739 | 82,8 % |
| 2017 | 55 988 | 82,6 % |

Ces chiffres viennent de `npm run stats`. **Un succès@10 ne se lit donc jamais comme une chance de réussite pour n'importe quel chercheur.** Le choix du chercheur n'influence pas les prédictions : un test vérifie qu'elles sont identiques, qu'il soit tiré au hasard ou cherché par son numéro.

## Les limites

- Une prédiction non confirmée fin 2019 n'est pas forcément fausse : elle a pu se réaliser plus tard.
- Un score sert à classer. Ce n'est pas une probabilité.
- Un auteur qui n'avait encore rien publié en année T est impossible à prédire.
- Les marges d'erreur couvrent le tirage des chercheurs, pas les différences entre les périodes.
