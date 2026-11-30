# ADR 0006 — Refonte du formulaire des dispositifs et collection `GeographicAreas`

**Date :** 2026-05-04
**Statut :** Accepté
**Décideurs :** PO, Tech Lead
**Supersede :** [ADR 0001 — Collection Programs](0001-programs-collection.md) (sections schéma — § Modèle d'éligibilité, Cycle de vie éditorial conservés)

---

## Contexte

L'ADR 0001 a fixé le schéma initial de la collection `Programs`, calé sur la structure JSON de `docs/sources/programs.json` héritée du POC. Ce schéma s'est révélé inadapté à l'usage métier :

- Champs alignés sur le format d'export (`accompanyingCost`, `accompanyingDuration`, `loanDuration`, `objectives`, `eligibilityConditions`, `eligibilityData`) au lieu d'être pensés pour la saisie par un opérateur.
- Pas de séparation visuelle dans le formulaire admin — tous les champs à plat, ce qui rend l'édition de 234 dispositifs difficile.
- Pas de modèle structuré pour les zones géographiques : ancien `eligibilityConditions.geographicArea` en texte libre, sans cohérence inter-dispositifs.
- Pas d'aide à la saisie (compteurs, labels de lignes, conditionnels par type d'aide).

Une nouvelle spec produit (avril 2026) a redéfini le formulaire. Cet ADR documente la refonte effectuée.

---

## Décisions

### 1. Réorganisation du formulaire en sections collapsibles

**Décision :** Le formulaire `Programs` est restructuré en sections via le type `collapsible` de Payload, dans cet ordre :

| Section | Contenu |
|---|---|
| **Sidebar** | `slug`, workflow (cf. ADR 0005), `_status`, `assignedContributors`, `metaTitle`, `metaDescription` |
| **Main** (à plat) | `title`, `operator`, `otherOperators`, `url`, `aidType` + montants/durées conditionnels, `promise`, `description` |
| Étapes pour en bénéficier | `steps[]` (array de `{ description, links[] }`) |
| Mode de contact | `contactMethods` (multi), `contactEmail` / `contactPageUrl` (conditionnels), `validityStart`, `validityEnd` |
| Projet | `themes` (multi), `linkedProjectsCounter` (UI), `linkedProjects` |
| Éligibilité | `companySizes` + `companySizeOther`, `geographicAreas` (relation) + `geographicAreaFeedback`, `activitySectors` + `activitySectorOther` + `nafCodeOther`, `otherCriteria[]` |
| `additionalInfo` (richText) | hors section, juste après Éligibilité |

**Justification :**
- Les sections collapsibles guident l'éditeur dans une saisie séquentielle (header → étapes → contact → projet → éligibilité).
- Les champs à plat de l'ancien schéma sont conservés à l'identique de leur usage métier réel quand ils restent pertinents (`fundingAmount`, `loanAmount`, etc.) — voir §3.
- Les champs hérités `temporarilyUnavailable`, `selfActivatable` et `excludeMicroentrepreneur` (anciennement regroupés dans une section « Champs à arbitrer ») sont supprimés du schéma — décision PO actée, leur utilité n'a pas été confirmée.

---

### 2. Nouveau type d'aide `diagnostic-etude` (remplace `etude`)

**Décision :** Renommer la valeur de `aidType` `etude` → `diagnostic-etude`, et faire passer `aidType` à 5 valeurs :

| Valeur | Label |
|---|---|
| `financement` | Financement |
| `pret` | Prêt |
| `avantage-fiscal` | Avantage fiscal |
| `formation` | Formation |
| `diagnostic-etude` | Diagnostic ou étude |

Chaque valeur active des champs de montant/durée spécifiques :

| `aidType` | Champs visibles |
|---|---|
| `financement` | `fundingAmount` |
| `pret` | `loanAmount`, `loanDuration` (ajouté le 2026-11-24) |
| `avantage-fiscal` | `taxBenefitAmount` |
| `formation` | `formationRemainingCost`, `formationDuration` |
| `diagnostic-etude` | `studyRemainingCost`, `studyDuration`, `fundingAmount` (financement-étude, ADR 0016) |

**Justification :** Le terme `étude` seul est ambigu (audit, diagnostic, étude technique). `diagnostic-etude` correspond à l'intitulé produit. Les champs `accompanyingCost` / `accompanyingDuration` / `loanDuration` de l'ancien schéma sont supprimés au profit de paires explicites par type d'aide.

**Révision du 2026-11-24 :** `loanDuration` (« Durée du prêt ») revient comme champ propre au type `pret`. L'amont porte une durée pour 12 prêts (clé `durée du prêt`) ; sans champ, la sync la perdait et elle n'arrivait plus dans le pivot AGIR. Migration `20261124_133458_loan_duration` : colonne texte sur `programs` et `_programs_v`. Le champ entre dans l'empreinte `upstreamFingerprint` (écrit à `null` pour les autres types d'aide) : la première sync après déploiement réécrit tous les dispositifs, pas seulement les prêts, et `date_mise_a_jour` change donc une fois pour tous chez AGIR. La thématique ADEME (ADR 0015) provoque la même réécriture complète : déployées ensemble, une seule sync absorbe les deux. L'export Grist gagne une ligne « Durée du prêt : … » dans la colonne `description` des prêts (`DescriptionTextBuilder`).

---

### 3. Nouvelle collection `GeographicAreas`

**Décision :** Créer une collection dédiée `geographic-areas` (slug Payload), référencée par `Programs.geographicAreas` (`relationship`, `hasMany`).

**Schéma :**

| Champ | Type | Contraintes |
|---|---|---|
| `name` | text | required |
| `coverageType` | select | required — `region` / `departement` / `commune` / `epci` / `autre` |
| `inseeCode` | text | optional — code INSEE officiel |
| `isOverseas` | checkbox | optional (défaut `false`) — marque une zone d'outre-mer (DROM, COM ou autre collectivité) |
| `parentArea` | relationship → geographic-areas | hiérarchie (commune → EPCI → département → région) |

**Accès :** collection masquée dans l'admin sauf pour `super-admin` (`admin.hidden`). L'édition centralisée évite la dérive des libellés.

**Seed :** `apps/cms/src/scripts/seed/geographic-areas/` — 25 zones de type région (13 métropole + 12 outre-mer : 5 DROM + 7 COM) + 101 départements (96 métropole + 5 outre-mer), fixtures avec code INSEE, drapeau `isOverseas` et lien `parentArea`. Lancé via `pnpm seed`.

**Drapeau `isOverseas` :** distingue métropole et outre-mer pour la sélection groupée du champ `geographicAreas` (voir composant `SelectAllAreasButtons` ci-dessous). Toute zone outre-mer ajoutée ultérieurement doit cocher ce champ.

**Champ de feedback :** `geographicAreaFeedback` (text libre) sur `Programs` permet à l'éditeur de signaler une zone manquante sans bloquer la saisie.

**Justification :** Remplace l'ancien `eligibilityConditions.geographicArea` en texte libre. Permet de filtrer les dispositifs par zone côté frontend, et de garantir la cohérence des libellés.

---

### 4. Composants admin custom pour la saisie

**Décision :** Trois composants React injectés dans `admin.components` :

| Composant | Rôle |
|---|---|
| `NumberedRowLabel` | Auto-numérote les lignes d'un `array` Payload (ex : "Étape 1", "Lien 2", "Autre critère d'éligibilité 3"). Le libellé singulier est passé en `clientProps.singular` côté field config — un seul composant pour les trois usages (`steps`, `steps.links`, `otherCriteria`). |
| `LinkedProjectsCounter` | Champ `type: 'ui'` qui affiche en live le nombre de projets matchant les `themes` sélectionnés (avant que l'éditeur ne choisisse `linkedProjects`). Depuis le 2026-10-02 : liste aussi ces projets en étiquettes cliquables (ajout ou retrait dans `linkedProjects`, projets déjà liés cochés) avec un bouton « Tout ajouter » ; le sélecteur natif de Payload ne permettant pas de marquer certaines options, la mise en avant se fait au-dessus de lui |
| `SelectAllAreasButtons` | Champ `type: 'ui'` (réservé aux admins, aligné sur `ProgramFieldAccessPolicy.adminOnly`) affiché au-dessus de `geographicAreas` quand la couverture est `regional` / `departemental`. Boutons de sélection groupée : « métropole seule », « métropole + outre-mer », « vider ». Récupère les zones via `/api/geographic-areas` filtrées sur `coverageType` (+ `isOverseas` pour exclure l'outre-mer) et pousse les IDs dans le champ. |

**Justification :** Sans `NumberedRowLabel`, les arrays Payload affichent des labels génériques ("Item 1") qui rendent la relecture pénible. La factorisation via `clientProps` évite la prolifération de composants thin-wrapper. `LinkedProjectsCounter` aide l'éditeur à anticiper la liste de projets à lier sans avoir à ouvrir un autre onglet. `SelectAllAreasButtons` évite de cocher 13 régions (ou 96 départements) une par une pour les dispositifs à large couverture, et gère explicitement le cas outre-mer.

---

### 5. Modèle d'éligibilité — consolidation autour de champs structurés

**Décision :** Suppression du double modèle `eligibilityConditions` (texte) + `eligibilityData` (structuré) introduit par l'ADR 0001. Les critères deviennent des champs typés directement éditables :

| Avant (ADR 0001) | Après |
|---|---|
| `eligibilityConditions.companySize: string[]` (texte libre) | `companySizes: select hasMany` (enum) + `companySizeOther` (texte conditionnel) |
| `eligibilityConditions.geographicArea: string[]` | `geographicAreas: relationship → geographic-areas` + `geographicAreaFeedback` |
| `eligibilityConditions.activitySector: string[]` | `activitySectors: select hasMany` + `activitySectorOther` + `nafCodeOther` |
| `eligibilityConditions.activityYears: string[]` | fusionné dans `otherCriteria[]` |
| `eligibilityConditions.otherCriteria: string[]` | `otherCriteria: array of { value: text }` |
| `eligibilityData.company.allowedNafSections` | retiré — couvert par `activitySectors` + `nafCodeOther` |
| `eligibilityData.company.minEmployees` / `maxEmployees` | retiré — couvert par `companySizes` |
| `eligibilityData.validity.start` / `end` | déplacé dans la section "Mode de contact" comme `validityStart` / `validityEnd` (proches de la saisie de contact) |
| `eligibilityData.priorityObjectives` | retiré — non utilisé en pratique |
| `eligibilityData.company.excludeMicroentrepreneur` | retiré — décision PO actée |

**Justification :** Le double modèle de l'ADR 0001 supposait deux cycles de vie distincts (texte humain vs. données machine). En pratique, l'éditeur saisissait deux fois la même information avec des risques de désync. Des enums + champs `*Other` conditionnels couvrent les deux usages — l'enum est lisible humainement *et* exploitable programmatiquement.

---

### 6. Conséquences sur le seed

`ProgramMapper` (et `ProjectMapper`, inchangé) sont adaptés au nouveau schéma. `pnpm seed` orchestre désormais : `GeographicAreasSeed` → `ProgramsSeed` (operators + programs depuis `docs/sources/programs.json`) → `ProjectsSeed` (depuis `docs/sources/projects.json`) → `UsersSeed`.

Mapping legacy `programs.json` → nouveau schéma — perte assumée :

- `nature de l'aide` "étude" → `aidType: 'diagnostic-etude'`. Les champs `coût/durée de l'accompagnement` sont aiguillés vers `formationRemainingCost`/`formationDuration` ou `studyRemainingCost`/`studyDuration` selon `aidType`.
- `objectifs[].liens[]` → `steps[].links[]` (renommage `lien` → `url`, `texte` → `linkLabel`).
- `contact question` parsée : `mailto:` → `contactMethods: ['email']` + `contactEmail` ; URL HTTP → `contactMethods: ['url']` + `contactPageUrl`.
- Libellés libres `taille de l'entreprise` / `secteur d'activité` matchés via regex sur les nouveaux enums (`COMPANY_SIZE_KEYWORDS` / `ACTIVITY_SECTOR_KEYWORDS` dans `ProgramMapper.ts`), fallback dans `*Other`.
- `secteur géographique` (texte) reporté dans `geographicAreaFeedback` ; la relation `geographicAreas` reste à recâbler manuellement par l'éditeur.
- `nombre d'années d'activité` fusionné dans `otherCriteria`.
- `aide temporairement indisponible`, `activable en autonomie`, `eligibilityData.company.excludeMicroentrepreneur` : ignorés (champs retirés du schéma — décision PO).
- `illustration`, `eligibilityData.company.allowedNafSections / minEmployees / maxEmployees`, `eligibilityData.priorityObjectives`, `publicodes` : ignorés (non couverts par le nouveau schéma).
- Le seed ne publie un dispositif (`_status: published`, `workflowStatus: publie`) que si son `url` principal **et** tous ses liens d'étapes sont valides (`UrlValidator.isValid`, appelé dans `ProgramMapper`) ; sinon il reste en draft / `en-creation`. Cela rend visibles à l'éditeur les dispositifs sans `url` source comme ceux dont un lien est cassé (ex : `file:///` ou URL imbriquée dans la source), pour complétion manuelle via l'admin. Le seed écrit en `draft: true`, donc la validation des champs n'est pas levée à l'import : c'est ce calcul de statut qui assure la visibilité.

Le seed reste idempotent (upsert par `slug`) — relancer `pnpm seed` après une mise à jour des sources ne crée pas de doublons.

Les outils one-shot d'export/restore depuis l'ancienne base (utilisés pendant la phase de migration) restent dans `local/PR-program-refacto/scripts/` (gitignored). Voir `local/PR-program-refacto/README.md`.

### 7. Ajustements UX/UI (ticket #6, PR 1)

**Décision :** Affiner la saisie du formulaire suite aux retours produit de la semaine du 15 juin.

- **Dates de validité** (`validityStart` / `validityEnd`) : `displayFormat: 'dd/MM/yyyy'` ajouté pour afficher l'année au format JJ/MM/AAAA.
- **Étapes** : `steps[].description` passe de `text` à `richText` (saisie multiligne et enrichie). Le seed convertit la source via `convertMarkdownToLexical` (`ProgramMapper.toRichText`).
- **Étapes, liens** : ordre des sous-champs inversé, `linkLabel` (Titre du lien) avant `url`.
- **Validation des URL** : `UrlValidator.validate` (`src/utils/UrlValidator.ts`, basé sur zod) appliqué au lien principal `url` et aux liens d'étapes `steps[].links[].url`. Schémas autorisés : `http:`, `https:` et `mailto:` (les liens de contact des étapes sont des `mailto:`) ; les autres schémas (`ftp:`, `javascript:`…) sont rejetés. Pour `http(s)`, l'hôte doit être réel (`localhost` ou un domaine avec point), ce qui écarte les chemins `file:///` collés derrière `https://` (parsés avec l'hôte `file`). Valeur vide tolérée, espaces de bord ignorés via `trim`.
- **Projets liés** (`linkedProjects`) : `admin.sortOptions: 'title'` (liste alphabétique de tous les projets, sans filtrage par thématique) et `admin.allowCreate: false` (le workflow projet reste séparé du workflow dispositif). **Révision du 2026-10-02** : la relation saisie à la main, que rien ne lisait et qui doublait `Projects.programs` dans l'autre sens, devient un champ `relationship` virtuel (`virtual: true`, sans colonne). La liaison n'est stockée que dans `Projects.programs` et se modifie des deux côtés :
  - lecture : `readLinkedProjects` (afterRead du champ) renvoie les projets qui citent le dispositif, lus sur leur dernière version ; non calculé dans les listes (`findMany`), une requête par dispositif étant trop coûteuse ;
  - écriture : `syncLinkedProjects` (afterChange de `Programs`) compare la sélection aux projets qui citent le dispositif et, via `ProgramProjectLinks` (`src/services/programs/`), ajoute ou retire le dispositif dans `Projects.programs` des seuls projets concernés. Un projet dont la dernière version est un brouillon (en cours de modification, remplacé, annulé) reçoit une nouvelle version brouillon : son contenu en attente n'est jamais publié par un changement de liaison ;
  - la liaison s'applique **dès l'enregistrement du dispositif, brouillon compris** : un champ virtuel n'est porté par aucune version. Elle touche des projets publiés sans relecture, le champ n'est donc modifiable que par les admins (`access.create` / `access.update`) ; `admin.readOnly: false` est posé explicitement, Payload passant d'office un champ virtuel en lecture seule dans l'admin ; `disableDuplicate: true`, une copie ne reprend pas les projets de l'original ;
  - **l'amont reste maître** : modifier la liaison, d'un côté ou de l'autre, efface `upstreamFingerprint` du projet, et la sync suivante le réécrit avec les dispositifs de l'amont ;
  - écartés : un champ `join` (lecture seule côté dispositif) et deux relations stockées synchronisées par des hooks croisés (les deux côtés peuvent diverger) ;
  - migration `20261002_123839_program_linked_projects` : colonnes `projects_id` de `programs_rels` et `_programs_v_rels` supprimées, les liaisons saisies à la main dans l'ancien champ sont perdues. Tests : `program-project-links.int.spec.ts`.
- **SEO** (`metaTitle` / `metaDescription`) : réservé aux administrateurs sur deux niveaux complémentaires : `admin.condition` masque les champs en UI pour le rôle `creator`, et `access.create` / `access.update` (`UserRole.isAdmin`) verrouillent l'écriture côté API, la condition ne protégeant que l'affichage. Même pattern que `assignedContributors` et `_status`.
- **Typographie richText** : règle CSS dans `dsfr-fields.scss` forçant Marianne (`--tee-font-family-sans`) sur l'éditeur Lexical, pour l'aligner sur les autres champs.

---

## Conséquences

- L'ADR 0001 reste la référence pour les décisions encore valides (deux collections `Programs` + `Operators`, exclusion de `publicodes`, type `date` natif Payload, cycle de vie via `versions/drafts`). Ses sections sur le double modèle d'éligibilité et le schéma de champs sont remplacées par cet ADR.
- Les composants `*RowLabel` et `LinkedProjectsCounter` sont spécifiques à ce formulaire — ne pas les généraliser sans ADR.

## Addendum du 01/10/2026 : couverture « Régional et départemental »

**Contexte :** l'amont liste pour certains dispositifs des régions et un département d'une autre région (`programme-marguerite` : cinq régions et les Bouches-du-Rhône). Avec un seul niveau par dispositif, le département partait dans `geographicAreaFeedback`.

**Décision :**

- `geographicCoverage` gagne la valeur `regional-departemental` (`src/constants/geographicCoverageOptions.ts`). Le champ `geographicAreas` accepte alors régions et départements.
- **Les régions priment** : un département et sa région ne sont jamais portés ensemble. À l'import amont, `CanonicalToPayloadMapper` retire le département déjà couvert. En saisie, `GeographicAreaOverlapWarning` avertit en direct et `GeographicAreasValidator` refuse le doublon à l'enregistrement (hors brouillon, comme toute validation Payload). La règle vit dans `GeographicAreaOverlap`, partagée client et serveur.
- `GeographicAreas.displayName` (calculé par `assignDisplayName`, « Guadeloupe (région) ») devient le titre des zones : un département d'outre-mer porte le nom de sa région, et les deux niveaux peuvent maintenant apparaître dans la même liste.
- Les boutons de sélection groupée restent réservés aux couvertures à un seul niveau.
- Migration `20261001_082515_mixed_geographic_coverage` : valeur ajoutée aux deux énumérations, colonne `display_name` et remplissage des lignes existantes (ajout manuel dans la migration générée).
- AGIR : `typeSecteur` = `Régional et départemental` pour ce mélange de niveaux.

Plan : `docs/features/007-mixed-geographic-coverage.md`.

## Addendum du 02/10/2026 : ouverture aux administrations publiques

**Contexte :** l'amont porte `eligibilityData.company.openToPublicAdministration` sur une soixantaine de dispositifs. Aucun lecteur ne le lisait : la valeur était perdue sans avertissement, pour le seed comme pour la sync quotidienne.

**Décision :**

- `Programs.openToPublicAdministration` (case à cocher de la section Éligibilité, sous la taille d'entreprise, `false` par défaut).
- Pivot : valeur `administration_publique` ajoutée au vocabulaire `CategorieLegale`, portée dans `eligibilite.categorie_legale.structure.autorise`. Aucun changement de forme du schéma.
- `TeeImporter` lit le drapeau amont, `TeeExporter` le réémet, `CanonicalToPayloadMapper` et `ProgramCanonicalMapper` font le lien avec la case. Le mapper écrit toujours un booléen : un drapeau retiré en amont décoche la case à la sync suivante.
- L'avertissement « restriction de catégorie légale (micro-entreprises) sans champ Payload » ne sort plus que pour une liste `interdit` : `excludeMicroentrepreneur` reste hors du CMS (décision PO ci-dessus).
- Migration `20261002_131830_program_open_to_public_administration` : colonne booléenne sur `programs` et `_programs_v`.
- Le champ entre dans l'empreinte `upstreamFingerprint` : la première sync après déploiement réécrit tous les dispositifs.
