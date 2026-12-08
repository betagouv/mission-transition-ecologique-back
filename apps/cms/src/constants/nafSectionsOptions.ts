/** NAF 2025 sections (ADR 0017), labels from the INSEE structure. */
export const NAF_SECTIONS_OPTIONS = [
  { label: 'A : Agriculture, sylviculture et pêche', value: 'A' },
  { label: 'B : Industries extractives', value: 'B' },
  { label: 'C : Industrie manufacturière', value: 'C' },
  {
    label: "D : Production et distribution d'électricité, de gaz, de vapeur et d'air conditionné",
    value: 'D',
  },
  {
    label:
      "E : Production et distribution d'eau ; assainissement, gestion des déchets et dépollution",
    value: 'E',
  },
  { label: 'F : Construction', value: 'F' },
  { label: 'G : Commerce', value: 'G' },
  { label: 'H : Transports et entreposage', value: 'H' },
  { label: 'I : Hébergement et restauration', value: 'I' },
  { label: 'J : Édition, diffusion et production de contenu', value: 'J' },
  {
    label: "K : Télécommunications, programmation informatique, conseil et autres services d'information",
    value: 'K',
  },
  { label: "L : Activités financières et d'assurance", value: 'L' },
  { label: 'M : Activités immobilières', value: 'M' },
  { label: 'N : Activités spécialisées, scientifiques et techniques', value: 'N' },
  { label: 'O : Activités de service administratif et de soutien', value: 'O' },
  { label: 'P : Administration publique et défense ; sécurité sociale obligatoire', value: 'P' },
  { label: 'Q : Enseignement', value: 'Q' },
  { label: "R : Santé humaine et activités d'action sociale", value: 'R' },
  { label: 'S : Arts, sports et activités récréatives', value: 'S' },
  { label: 'T : Autres activités de services', value: 'T' },
  { label: "U : Activités des ménages en tant qu'employeurs", value: 'U' },
  { label: 'V : Activités des organismes extraterritoriaux', value: 'V' },
] as const

export type NafSection = (typeof NAF_SECTIONS_OPTIONS)[number]['value']
