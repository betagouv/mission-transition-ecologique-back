# Tableurs INSEE de la NAF 2025

Copie versionnée des deux classeurs publiés par l'INSEE, dont `pnpm data:naf`
tire, sans accès réseau, les tables de `libs/format-adapters/src/naf/data/`
(ADR 0017) : deux modules TypeScript générés, `naf2025.ts` et
`nafrev2-naf2025.ts`, à ne pas modifier à la main.

| Fichier | Contenu | Taille |
|---|---|---|
| `Structure NAF 2025 Maj 2026-10.xlsx` | structure de la NAF 2025 (sections, divisions, groupes, classes, sous-classes) | 97 Ko |
| `Correspondances_NAFrev2-NAF2025.xlsx` | table de correspondance NAF rév. 2 → NAF 2025 (1 243 lignes) | 231 Ko |

Source : Insee, page « Vers une nouvelle nomenclature : la NAF 2025 »,
<https://www.insee.fr/fr/information/8181066>. Fichiers diffusés sous la
[Licence Ouverte / Open Licence version 2.0](https://www.etalab.gouv.fr/licence-ouverte-open-licence)
(Etalab), qui demande de citer la source et la date de dernière mise à jour :
chaque table générée les porte dans son bloc `source` (`file`, `url`, `sha256`,
`modifiedAt`, date de dernière modification inscrite par l'INSEE dans le classeur).

## Mettre à jour

1. Télécharger la nouvelle version depuis la page INSEE ci-dessus.
2. Remplacer le classeur concerné dans ce dossier. Le script retrouve chaque
   fichier par son nom (`Structure NAF 2025*.xlsx`,
   `Correspondances_NAFrev2-NAF2025*.xlsx`) et en exige un seul de chaque :
   supprimer l'ancien si l'INSEE a changé le nom (`Maj 2026-10`).
3. Lancer `pnpm data:naf` depuis la racine du dépôt.
4. Relire le diff de `src/naf/data/` (l'empreinte `sha256` et `modifiedAt`
   disent quel fichier a changé), lancer `pnpm test:libs`, mettre à jour le
   tableau ci-dessus, commiter le xlsx et les modules ensemble.

Relancer `pnpm data:naf` sans changer de classeur ne modifie aucun fichier.
