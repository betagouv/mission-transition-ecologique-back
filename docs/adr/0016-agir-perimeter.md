# ADR 0016 : Périmètre de l'export AGIR et dispositifs « Financement-étude »

**Date :** 2026-11-30
**Statut :** Accepté
**Décideurs :** Yohann
**Complète :** [ADR 0007](0007-canonical-pivot-format.md) (format pivot), [ADR 0012](0012-production-persistence-postgres.md) (sync quotidienne, amont maître)
**Remplace en partie :** [ADR 0008](0008-canonical-persistence-ddd.md) et la fiche [feature 005](../features/005-cms-daily-sync.md), sur un seul point : « un dispositif archivé reste transmis à AGIR »

---

## Contexte

L'API AGIR (`/api/agir/programs`, `/:slug/detail`, `/:slug/pivot`) transmettait tous les dispositifs publiés, quel que soit leur opérateur ou leur type d'aide, archivés compris (en `en_prod`, l'archivage étant porté par `date_cloture`). AGIR n'attend que les **aides financières de l'ADEME** encore actives.

Deux constats sur les données amont (snapshot `libs/format-adapters/static/upstream/`, 2026-11-30) :

- **« Financement-étude » n'existe pas dans `programs.json`.** Baserow porte deux natures, « Étude » et « Financement-étude », pour afficher des informations financières différentes. Le script du front (dépôt TEE, `libs/data/src/program/programDto/programDto.ts`) les fusionne en `nature de l'aide: étude` ; un « Financement-étude » s'y reconnaît à sa clé `montant du financement` (ni coût ni durée de l'accompagnement). Origine : commit front `65d83ee1` du 2024-07-31, PR #928 (issue #224), déplacé tel quel par `a456dfdb` (PR #1091). L'export open data du front (PR #2221) le retraduit en `[Financement, Etude]`. Chez nous, `TeeImporter` en faisait une simple `etude` et `CanonicalToPayloadMapper` **abandonnait le montant** avec un avertissement : 53 fiches concernées, dont 31 de l'ADEME.
- **L'amont ne marque pas les archivés.** Une fiche archivée dans Baserow qui a déjà été en ligne reste dans `programs.json` (`ProgramUtils.hasBeenInProd` côté front), sans marqueur. Seule la date de fin le dit, et `ProgramExpiry` archive déjà à la sync les dispositifs dont la date est passée (PR #74). Le front va publier `aide archivée: oui` sur ces fiches, sur le modèle de `aide temporairement indisponible: oui` (travail confié à une autre session, dépôt TEE).

Ordre de grandeur sur le snapshot : 95 dispositifs ADEME (opérateur de contact), dont 50 financements, 31 financements-études, 7 études et 7 formations ; 80 financements ou financements-études valides au sens du pivot, dont 30 ont une date de fin passée. Environ 50 dispositifs sont donc exposés à AGIR.

## Décision

### 1. Financement-étude : `types_aides: ['financement', 'etude']`, sans nouveau type dans le CMS

- **Pivot** : un financement-étude porte `types_aides: ['financement', 'etude']` et son `montant` (`montant du financement`). `TypeAideMapper.isFinancedStudy` le reconnaît.
- **Lecture amont** : `TeeImporter` lit une `étude` dont le montant porte le libellé `montant du financement` (`UpstreamAmountLabels.montantLabels('financement')`) comme les deux types. Une étude avec un coût de l'accompagnement, ou sans montant, reste une `etude` seule. `TeeExporter` réécrit `nature de l'aide: étude` (aller-retour exact).
- **CMS** : pas de nouvelle option de `aidType`. Un financement-étude est un `diagnostic-etude` dont `fundingAmount` (« Montant du financement ») est renseigné ; le champ s'affiche désormais pour ce type aussi (`condition` de `Programs.fundingAmount`). Aucune migration : la colonne existe, seule la condition d'affichage change.
  - `CanonicalToPayloadMapper` : `['financement', 'etude']` donne `aidType: 'diagnostic-etude'`, et le montant de financement d'une étude va dans `fundingAmount` au lieu d'être abandonné.
  - `ProgramCanonicalMapper` : `diagnostic-etude` + `fundingAmount` non vide donne `['financement', 'etude']` et un montant `Montant du financement`, qui prime sur `studyRemainingCost` (le pivot ne porte qu'un montant). La durée de l'étude reste transmise.

Option écartée : un `aidType` `financement-etude`. Plus explicite dans l'admin, mais il fallait une migration, une option de plus dans tous les mappings et un choix pour les champs coût et durée, alors que l'amont lui-même n'a pas ce type.

### 2. Statut archivé lu en amont

`TeeImporter` lit `aide archivée: oui` en `statut_dispositif: 'archive'` (prioritaire sur l'indisponibilité temporaire). `CanonicalToPayloadMapper` en fait `workflowStatus: 'archive'`, par le même chemin que `ProgramExpiry` (écrit en version brouillon, publié d'abord par `ProgramImporter` s'il ne l'a jamais été, en création si ses liens sont invalides). `ProgramExpiry` reste pour les dates de fin passées. `TeeExporter` réécrit le marqueur. Tant que le front ne publie pas le marqueur, rien ne change.

### 3. Périmètre AGIR : `AgirPerimetrePolicy`

`AgirExportPolicy.isExportable` (seul filtre de l'index, des routes `detail`/`pivot` et des dispositifs cités par les projets) exige désormais, en plus de la publication :

- **un statut** `valide`, `temporairement_indisponible` ou `remplace` (`AgirEtatMapper`) : `archive` sort du périmètre (`archive: 'en_prod'` retiré d'`AgirVocabulary.ETAT`). `remplace` reste transmis : c'est le seul signal d'un changement de slug pour AGIR ;
- **un opérateur de contact ADEME** : `operateurs.contact.nom`, sans casse, accents ni espaces autour, égal à `ademe` (`AgirVocabulary.OPERATEUR_PERIMETRE`). Les co-financeurs (`autres`) sont ignorés et une direction régionale nommée autrement n'est pas retenue. Le SIREN n'est pas utilisé (décision de Yohann : le pivot ne le porte pas de façon fiable) ;
- **`financement` dans `types_aides`** : couvre « Financement » et « Financement-étude », exclut l'étude classique, la formation et les autres types.

Un dispositif hors périmètre est absent de l'index et répond 404 sur `detail` et `pivot`. Il reste dans le store canonical et dans le CMS. L'export Grist (`SchemaExportPolicy`) ne change pas.

Un garde-fou (`AgirPerimetreSnapshot.spec.ts`) vérifie sur le snapshot amont versionné qu'il reste au moins un financement et un financement-étude de l'ADEME dans le périmètre : un changement de libellé amont (opérateur, nature, clé de montant) ne doit pas vider l'index AGIR en silence.

## Conséquences

- La première sync après déploiement réécrit les 53 financements-études (montant ajouté, `types_aides` changé) : `date_mise_a_jour` change pour eux chez AGIR.
- L'index AGIR passe de la quasi-totalité des dispositifs publiés à environ 50.
- **Point ouvert à remonter à l'ADEME** : un dispositif qui sort du périmètre (archivé, changement d'opérateur ou de type) disparaît de l'index sans signal. AGIR doit traiter l'absence d'un identifiant comme un retrait.
- Le marqueur `aide archivée` dépend d'une évolution du front, livrée séparément.
