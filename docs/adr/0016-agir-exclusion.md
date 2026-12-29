# ADR 0016 : Aides de l'ADEME et formations exclues de l'export AGIR, dispositifs « Financement-étude »

**Date :** 2026-11-30, révisé le 2026-12-01, le 2026-12-14 et le 2026-12-29
**Statut :** Accepté
**Décideurs :** Yohann, JB (Baserow / produit)
**Complète :** [ADR 0007](0007-canonical-pivot-format.md) (format pivot), [ADR 0012](0012-production-persistence-postgres.md) (sync quotidienne, amont maître)

---

## Contexte

L'API AGIR (`/api/agir/programs`, `/:slug/detail`, `/:slug/pivot`) transmettait tous les dispositifs publiés, quel que soit leur opérateur ou leur type d'aide, archivés compris (en `en_prod`, l'archivage étant porté par `date_cloture`).

Règle validée par JB puis par Yohann le 2026-12-01 : **AGIR ne doit jamais recevoir les aides de l'ADEME de type « Financement » ou « Financement-étude »**, qu'elles soient actives ou archivées. Toutes les autres aides restent transmises, même expirées ou au statut « Archive » dans Baserow : celles des autres opérateurs, et les aides de l'ADEME d'un autre type (étude classique, formation...).

Une première version de cet ADR (2026-11-30) faisait l'inverse : elle restreignait AGIR aux seules aides de financement de l'ADEME, archivés exclus. Elle n'a pas été déployée.

Deux constats sur les données amont (copie versionnée `libs/format-adapters/static/upstream/programs.json`, commitée le 2026-11-24 et analysée le 2026-11-30 ; c'est la même copie qui sert aux comptes de la révision du §4) :

- **« Financement-étude » n'existe pas dans `programs.json`.** Baserow porte deux natures, « Étude » et « Financement-étude », pour afficher des informations financières différentes. Le script du front (dépôt TEE, `libs/data/src/program/programDto/programDto.ts`) les fusionne en `nature de l'aide: étude` ; un « Financement-étude » s'y reconnaît à sa clé `montant du financement` (ni coût ni durée de l'accompagnement). Origine : commit front `65d83ee1` du 2024-07-31, PR #928 (issue #224), déplacé tel quel par `a456dfdb` (PR #1091). L'export open data du front (PR #2221) le retraduit en `[Financement, Etude]`. Chez nous, `TeeImporter` en faisait une simple `etude` et `CanonicalToPayloadMapper` **abandonnait le montant** avec un avertissement : 53 fiches concernées, dont 31 de l'ADEME. Sans les reconnaître, l'exclusion laisserait passer ces 31 financements-études.
- **L'amont ne marquait pas les archivés.** Une fiche archivée dans Baserow qui a déjà été en ligne reste dans `programs.json` (`ProgramUtils.hasBeenInProd` côté front), sans marqueur. Seule la date de fin le dit, et `ProgramExpiry` archive déjà à la sync les dispositifs dont la date est passée (PR #74). Le front publie désormais `aide archivée: oui` sur ces fiches, sur le modèle de `aide temporairement indisponible: oui` (dépôt TEE, livré séparément).

Ordre de grandeur sur cette copie, compté sur les **282 dispositifs que le validateur pivot accepte** (283 fiches brutes) : 94 dispositifs ADEME (opérateur de contact), dont 49 financements, 31 financements-études, 7 études et 7 formations. 80 dispositifs sont donc exclus d'AGIR et 202 restent transmis. Compté sur les fiches brutes, on trouve 95 dispositifs ADEME, 50 financements et 81 exclus : l'écart d'une unité est `decarb-flash-artisan`, un financement de l'ADEME refusé par le validateur (lien d'étape invalide), qui n'atteint jamais le store ni AGIR.

## Décision

### 1. Financement-étude : `types_aides: ['financement', 'etude']`, sans nouveau type dans le CMS

- **Pivot** : un financement-étude porte `types_aides: ['financement', 'etude']` et son `montant` (`montant du financement`). `TypeAideMapper.isFinancedStudy` le reconnaît.
- **Lecture amont** : `TeeImporter` lit une `étude` dont le montant porte le libellé `montant du financement` (`UpstreamAmountLabels.montantLabels('financement')`) comme les deux types. Une étude avec un coût de l'accompagnement, ou sans montant, reste une `etude` seule. `TeeExporter` réécrit `nature de l'aide: étude` (aller-retour exact).
- **CMS** : pas de nouvelle option de `aidType`. Un financement-étude est un `diagnostic-etude` dont `fundingAmount` (« Montant du financement ») est renseigné ; le champ s'affiche désormais pour ce type aussi (`condition` de `Programs.fundingAmount`). Aucune migration : la colonne existe, seule la condition d'affichage change.
  - `CanonicalToPayloadMapper` : `['financement', 'etude']` donne `aidType: 'diagnostic-etude'`, et le montant de financement d'une étude va dans `fundingAmount` au lieu d'être abandonné.
  - `ProgramCanonicalMapper` : `diagnostic-etude` + `fundingAmount` non vide donne `['financement', 'etude']` et un montant `Montant du financement`, qui prime sur `studyRemainingCost` (le pivot ne porte qu'un montant). La durée de l'étude reste transmise.

Option écartée : un `aidType` `financement-etude`. Plus explicite dans l'admin, mais il fallait une migration, une option de plus dans tous les mappings et un choix pour les champs coût et durée, alors que l'amont lui-même n'a pas ce type.

### 2. Statut archivé lu en amont

`TeeImporter` lit `aide archivée: oui` en `statut_dispositif: 'archive'` (prioritaire sur l'indisponibilité temporaire). `CanonicalToPayloadMapper` en fait `workflowStatus: 'archive'`, par le même chemin que `ProgramExpiry` (écrit en version brouillon, publié d'abord par `ProgramImporter` s'il ne l'a jamais été, en création si ses liens sont invalides). `ProgramExpiry` reste pour les dates de fin passées. `TeeExporter` réécrit le marqueur. Un dispositif archivé reste transmis à AGIR en `en_prod`, sauf s'il est exclu (§3).

### 3. Exclusion AGIR : `AgirExclusionPolicy`

`AgirExportPolicy.isExportable` (seul filtre de l'index, des routes `detail`/`pivot` et des dispositifs cités par les projets) vaut : publié **et** statut exportable (`valide`, `temporairement_indisponible`, `remplace`, `archive`, ce dernier remonté en `en_prod` comme avant) **et non** `AgirExclusionPolicy.isExcluded`, qui désigne :

- **un opérateur de contact ADEME** : `operateurs.contact.nom`, sans casse, accents ni espaces autour, égal à `ademe` (`AgirVocabulary.OPERATEUR_EXCLU`). Les co-financeurs (`autres`) sont ignorés et une direction régionale nommée autrement n'est pas retenue. Le SIREN n'est pas utilisé (le pivot ne le porte pas de façon fiable) ;
- **et `financement` dans `types_aides`** : couvre « Financement » et « Financement-étude ». Une étude classique ou une formation de l'ADEME reste transmise.

Une aide exclue est absente de l'index, répond 404 sur `detail` et `pivot`, et n'apparaît pas dans les dispositifs d'un projet. Elle reste dans le store canonical et dans le CMS. Aucun contrôle de date n'est nécessaire côté AGIR : l'exclusion ne dépend pas du statut. L'export Grist (`SchemaExportPolicy`) ne change pas.

Un garde-fou (`AgirExclusionSnapshot.spec.ts`) vérifie sur le snapshot amont versionné que l'exclusion reconnaît toujours au moins un financement et un financement-étude de l'ADEME : un changement de libellé amont (opérateur, nature, clé de montant) ne doit pas renvoyer ces aides à AGIR en silence.

### 4. Révision du 2026-12-14 : toutes les aides de l'ADEME

Décision de Yohann : **AGIR ne reçoit plus aucune aide dont l'opérateur de contact est l'ADEME, quel que soit son type d'aide**, active ou archivée. La condition « `financement` dans `types_aides` » du §3 est retirée ; le reste du §3 est inchangé : l'opérateur retenu est toujours l'opérateur de contact (confirmé par Yohann), comparé par son nom normalisé, et les co-financeurs sont toujours ignorés (une aide d'un autre opérateur co-financée par l'ADEME reste transmise).

Seul compte l'**opérateur de contact général du dispositif** (`operateurs.contact`). Un opérateur de contact posé par une variante (modification `operateurs` d'une variante, ADR 0011) n'est pas regardé : une aide d'un autre opérateur dont une variante désignerait l'ADEME reste transmise, et une aide de l'ADEME dont une variante désignerait un autre opérateur reste exclue. C'est le cas le plus simple, décidé par Yohann ; aucun dispositif ne le rencontre aujourd'hui.

Le filtre reste `AgirExportPolicy.isExportable`, donc l'exclusion vaut pour les trois exports des dispositifs (index, `detail`, `pivot`, 404 pour une aide exclue) et pour les dispositifs cités par un projet (`AgirProjetReferences`).

Effet sur la même copie amont (`static/upstream/programs.json` du 2026-11-24), compté comme au §Contexte sur les 282 dispositifs valides : **94 aides exclues au lieu de 80**. Les 14 nouvelles exclusions sont les 7 études et les 7 formations de l'ADEME ; les 49 financements et 31 financements-études l'étaient déjà. 188 aides restent transmises au lieu de 202, dont 24 aides d'autres opérateurs qui citent l'ADEME parmi leurs co-financeurs. Le garde-fou `AgirExclusionSnapshot.spec.ts` vérifie désormais que l'exclusion reconnaît des aides de l'ADEME de chaque type (financement, financement-étude, étude, formation) et qu'au moins une aide co-financée par l'ADEME reste transmise.

La lecture des financements-études (§1) et des archivés (§2) est conservée : elle ne sert plus à l'exclusion, mais reste utile au pivot (`types_aides`, `montant`) et au statut transmis.

### 5. Révision du 2026-12-29 : toutes les formations

Décision de Yohann : **AGIR ne reçoit plus aucune aide dont `types_aides` contient `formation`, quel que soit son opérateur**, active ou archivée. La règle est « contient » et non « vaut » : une formation combinée à un autre type (par exemple `['financement', 'formation']`) est exclue aussi. Aucune aide ne porte aujourd'hui une telle combinaison (l'amont n'a qu'une nature par fiche, et le CMS ne produit deux types que pour un financement-étude), mais la règle la couvre si elle apparaît.

Cette règle s'ajoute à celle du §4, qui reste telle quelle : `AgirExclusionPolicy.isExcluded` vaut « opérateur de contact ADEME **ou** `formation` dans `types_aides` ». Le type exclu est porté par `AgirVocabulary.TYPES_AIDES_EXCLUS`. Le filtre reste `AgirExportPolicy.isExportable` : une formation est absente de l'index, répond 404 sur `detail` et `pivot`, n'apparaît pas dans les dispositifs cités par un projet, et reste dans le store canonical et dans le CMS. L'export Grist ne change pas.

Effet sur la même copie amont (`static/upstream/programs.json` du 2026-11-24), sur les 282 dispositifs valides : 27 formations, toutes de type « formation » seul. Les 7 de l'ADEME étaient déjà exclues ; **20 aides sont exclues en plus**, soit **114 aides exclues au lieu de 94** et 168 transmises au lieu de 188. Les 20 nouvelles exclusions viennent de 11 OPCO et organismes de formation (12 aides), de Bpifrance (2), des CCI (3), des CMA (1), du CNED (1) et de l'OFB (1). Une de ces formations cite l'ADEME parmi ses co-financeurs : 23 aides co-financées par l'ADEME restent transmises au lieu de 24.

Le garde-fou `AgirExclusionSnapshot.spec.ts` vérifie en plus qu'aucune formation n'est transmise et que l'exclusion atteint des formations d'autres opérateurs que l'ADEME.

## Conséquences

- La première sync après déploiement réécrit les 53 financements-études (montant ajouté, `types_aides` changé) : `date_mise_a_jour` change pour les 22 qui ne sont pas de l'ADEME.
- Les aides de l'ADEME disparaissent de l'index AGIR sans autre signal (les financements depuis le 2026-12-01, toutes depuis la révision du 2026-12-14), puis les formations de tous les opérateurs depuis la révision du 2026-12-29. AGIR doit traiter l'absence d'un identifiant comme un retrait (point à confirmer avec l'ADEME).
- Un dispositif `remplace` dont la cible est exclue (ou l'inverse) reste un point ouvert, non traité ici.
