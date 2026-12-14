import type { CollectionConfig, FieldAccess } from 'payload'
import { ProgramAccessPolicy } from '@/services/access/ProgramAccessPolicy'
import { beforeChangeWorkflow } from '@/hooks/shared/beforeChangeWorkflow'
import { workflowHistoryField } from '@/collections/fields/workflowHistoryField'
import { assignCreatorOnCreate } from '@/hooks/programs/assignCreatorOnCreate'
import { normalizeGeographicCoverage } from '@/hooks/programs/normalizeGeographicCoverage'
import { trackLastModifiedBy } from '@/hooks/programs/trackLastModifiedBy'
import { assignCanonicalId } from '@/hooks/shared/assignCanonicalId'
import { clearUpstreamFingerprint } from '@/hooks/shared/clearUpstreamFingerprint'
import { assignCopySlug } from '@/hooks/shared/assignCopySlug'
import { assignCopyTitle } from '@/hooks/shared/assignCopyTitle'
import { duplicateAsDraft } from '@/hooks/shared/duplicateAsDraft'
import { readLinkedProjects } from '@/hooks/programs/readLinkedProjects'
import { syncCanonicalOnPublish } from '@/hooks/programs/syncCanonicalOnPublish'
import { syncLinkedProjects } from '@/hooks/programs/syncLinkedProjects'
import { removeCanonicalOnDelete } from '@/hooks/programs/removeCanonicalOnDelete'
import { THEMES_OPTIONS } from '@/constants/themesOptions'
import { COMPANY_SIZE_OPTIONS } from '@/constants/companySizeOptions'
import { ACTIVITY_SECTOR_OPTIONS } from '@/constants/activitySectorOptions'
import { NAF_SECTIONS_OPTIONS } from '@/constants/nafSectionsOptions'
import { NafCodeValidator } from '@/utils/NafCodeValidator'
import { CONTACT_METHOD_OPTIONS } from '@/constants/contactMethodOptions'
import { AID_TYPE_OPTIONS } from '@/constants/aidTypeOptions'
import { GEOGRAPHIC_COVERAGE_OPTIONS, coverageAreaTypes } from '@/constants/geographicCoverageOptions'
import {
  CONDITION_TYPE_OPTIONS,
  MODIFIABLE_FIELD_OPTIONS,
} from '@/constants/variantOptions'
import { UserRole, type UserRoleValue } from '@/utils/user/UserRole'
import { UrlValidator } from '@/utils/UrlValidator'
import { IntegerValidator } from '@/utils/IntegerValidator'
import { SlugValidator } from '@/utils/SlugValidator'
import { RequiredRichTextValidator } from '@/utils/RequiredRichTextValidator'
import { RequiredTextValidator } from '@/utils/RequiredTextValidator'
import { RelationshipValidator } from '@/utils/RelationshipValidator'
import { GeographicAreasValidator } from '@/utils/GeographicAreasValidator'
import { ProgramFieldAccessPolicy } from '@/services/access/ProgramFieldAccessPolicy'

// Modifiable fields whose new value is plain text (the others, operators, use a
// relationship picker into the Operators collection).
const TEXT_VALUE_MODIFICATION_FIELDS = [
  'montant',
  'duree',
  'urlSource',
  'eligibiliteEffectif',
  'autresCriteres',
]

export const Programs: CollectionConfig = {
  slug: 'programs',
  labels: {
    singular: 'Dispositif',
    plural: 'Dispositifs',
  },
  admin: {
    useAsTitle: 'title',
    defaultColumns: [
      'title',
      'operator',
      'aidType',
      'workflowStatus',
      'updatedAt',
    ],
    components: {
      edit: {
        PublishButton:
          '@/components/programs/WorkflowActionBar#WorkflowActionBar',
        SaveDraftButton:
          '@/components/programs/WorkflowHiddenControl#WorkflowHiddenControl',
        UnpublishButton:
          '@/components/programs/WorkflowHiddenControl#WorkflowHiddenControl',
        editMenuItems: [
          '@/components/programs/WorkflowEditMenuItems#WorkflowEditMenuItems',
        ],
        Status: '@/components/programs/WorkflowStatusBadge#WorkflowStatusBadge',
      },
      views: {
        edit: {
          // Custom versions list: same native experience (rows link to the
          // native version diff view) augmented with workflow columns
          // (Qui / Statut depuis / Statut vers).
          versions: {
            Component:
              '@/components/programs/versions/ProgramVersionsView#ProgramVersionsView',
          },
        },
      },
    },
  },
  hooks: {
    beforeOperation: [duplicateAsDraft],
    beforeValidate: [normalizeGeographicCoverage],
    beforeChange: [
      assignCanonicalId,
      clearUpstreamFingerprint,
      assignCreatorOnCreate,
      trackLastModifiedBy,
      beforeChangeWorkflow('programs'),
    ],
    afterChange: [syncCanonicalOnPublish, syncLinkedProjects],
    afterDelete: [removeCanonicalOnDelete],
  },
  access: {
    read: ProgramAccessPolicy.read,
    create: ProgramAccessPolicy.create,
    update: ProgramAccessPolicy.update,
    delete: ProgramAccessPolicy.delete,
  },
  versions: {
    drafts: true,
    maxPerDoc: 100,
  },
  // Prevents two editors from clobbering each other's work: Payload locks the
  // document for the active editor and releases it after `duration` of
  // inactivity. Enabled by default; set explicitly to document the intent.
  lockDocuments: {
    duration: 300,
  },
  fields: [
    // --- Main ---
    {
      name: 'title',
      type: 'text',
      label: 'Titre',
      required: true,
      validate: RequiredTextValidator.text,
      hooks: { beforeDuplicate: [assignCopyTitle] },
      admin: {
        description: 'Exemple : Visite Énergie (1 à 4 mots).',
      },
    },
    {
      name: 'operator',
      type: 'relationship',
      label: 'Opérateur principal',
      relationTo: 'operators',
      required: true,
      validate: RelationshipValidator.required,
      filterOptions: ({ user }) => {
        if (!user) return true
        if (UserRole.isAdmin(user as { role: UserRoleValue })) return true
        const operatorId = UserRole.getOperatorId(user)
        return operatorId ? { id: { equals: operatorId } } : true
      },
    },
    {
      name: 'otherOperators',
      type: 'relationship',
      label: 'Autres opérateurs',
      relationTo: 'operators',
      hasMany: true,
    },
    {
      name: 'url',
      type: 'text',
      label: 'Lien du dispositif',
      required: true,
      validate: UrlValidator.validate,
      admin: {
        description: 'Exemple : https://...',
      },
    },
    {
      name: 'aidType',
      type: 'select',
      label: 'Type de dispositif',
      required: true,
      options: [...AID_TYPE_OPTIONS],
    },
    {
      name: 'fundingAmount',
      type: 'text',
      label: 'Montant du financement',
      admin: {
        // A financed study (Baserow « Financement-étude ») is a diagnostic-etude carrying a funding amount.
        condition: (data) => data?.aidType === 'financement' || data?.aidType === 'diagnostic-etude',
        description:
          "Exemple : Jusqu'à 35% des dépenses, dans un maximum de 50 000 €.",
      },
    },
    {
      name: 'loanAmount',
      type: 'text',
      label: 'Montant du prêt',
      admin: {
        condition: (data) => data?.aidType === 'pret',
        description: 'Exemple : De 10 000 € à 75 000 €.',
      },
    },
    {
      name: 'loanDuration',
      type: 'text',
      label: 'Durée du prêt',
      admin: {
        condition: (data) => data?.aidType === 'pret',
        description: 'Exemple : De 3 à 7 ans, dont un différé de remboursement de 1 an.',
      },
    },
    {
      name: 'taxBenefitAmount',
      type: 'text',
      label: "Montant de l'avantage fiscal",
      admin: {
        condition: (data) => data?.aidType === 'avantage-fiscal',
        description: "Crédit d'impôt entre 20 à 60% selon localisation.",
      },
    },
    {
      name: 'formationRemainingCost',
      type: 'text',
      label: 'Coût restant à charge',
      admin: {
        condition: (data) => data?.aidType === 'formation',
        description: 'Exemple : 0 €.',
      },
    },
    {
      name: 'formationDuration',
      type: 'text',
      label: 'Durée de la formation',
      admin: {
        condition: (data) => data?.aidType === 'formation',
        description: 'Exemple : 3 heures.',
      },
    },
    {
      name: 'studyRemainingCost',
      type: 'text',
      label: 'Coût restant à charge',
      admin: {
        condition: (data) => data?.aidType === 'diagnostic-etude',
        description:
          "Exemple : entre 5 000€ et 7 000€ HT selon la taille d'entreprise.",
      },
    },
    {
      name: 'studyDuration',
      type: 'text',
      label: "Durée du diagnostic ou de l'étude",
      admin: {
        condition: (data) => data?.aidType === 'diagnostic-etude',
        description:
          'Exemple : 18 jours de prestation répartis sur 6 à 8 mois.',
      },
    },
    {
      name: 'promise',
      type: 'text',
      label: 'Promesse',
      required: true,
      validate: RequiredTextValidator.text,
      admin: {
        description:
          'Exemple : Réduisez et valorisez les déchets de votre entreprise (6 à 16 mots).',
      },
    },
    {
      name: 'description',
      type: 'richText',
      label: 'Description',
      required: true,
      validate: RequiredRichTextValidator.validate,
      admin: {
        description:
          "Exemple : Bénéficiez de l'accompagnement d'un expert CCI pour vous aider à évaluer la vulnérabilité climatique de votre entreprise (30 à 60 mots).",
      },
    },
    {
      type: 'row',
      fields: [
        {
          name: 'validityStart',
          type: 'date',
          label: 'Date de début de validité',
          admin: {
            width: '50%',
            date: { pickerAppearance: 'dayOnly', displayFormat: 'dd/MM/yyyy' },
          },
        },
        {
          name: 'validityEnd',
          type: 'date',
          label: 'Date de fin de validité',
          admin: {
            width: '50%',
            date: { pickerAppearance: 'dayOnly', displayFormat: 'dd/MM/yyyy' },
          },
        },
      ],
    },

    // --- How to benefit ---
    {
      type: 'collapsible',
      label: 'Étapes pour en bénéficier',
      admin: { initCollapsed: false },
      fields: [
        {
          name: 'steps',
          type: 'array',
          label: '',
          labels: { singular: 'une étape', plural: 'étapes' },
          admin: {
            components: {
              RowLabel: {
                path: '@/components/programs/NumberedRowLabel#NumberedRowLabel',
                clientProps: { singular: 'Étape' },
              },
            },
          },
          defaultValue: [
            { description: null, links: [{ url: '', linkLabel: '' }] },
            { description: null, links: [{ url: '', linkLabel: '' }] },
            { description: null },
          ],
          fields: [
            {
              name: 'description',
              type: 'richText',
              label: "Description de l'étape",
              required: true,
              validate: RequiredRichTextValidator.validate,
              admin: {
                description:
                  "Une étape courte et actionnable, dans l'ordre chronologique. Ex. étape 1 : « Consultez le document pour vérifier l'éligibilité de votre projet », étape 2 : « Déposez votre demande de financement via le formulaire », étape 3 : « Recevez votre aide financière et réalisez vos travaux ».",
              },
            },
            {
              name: 'links',
              type: 'array',
              label: '',
              labels: { singular: 'un lien', plural: 'liens' },
              admin: {
                components: {
                  RowLabel: {
                    path: '@/components/programs/NumberedRowLabel#NumberedRowLabel',
                    clientProps: { singular: 'Lien' },
                  },
                },
              },
              fields: [
                {
                  name: 'linkLabel',
                  type: 'text',
                  label: 'Titre du lien',
                  admin: {
                    description: 'Exemple : Document, Formulaire.',
                  },
                },
                {
                  name: 'url',
                  type: 'text',
                  label: 'URL',
                  validate: UrlValidator.validate,
                  admin: {
                    description: 'Lien de votre document au format https://...',
                  },
                },
              ],
            },
          ],
        },
      ],
    },

    // --- Contact ---
    {
      type: 'collapsible',
      label: 'Mode de contact en cas de question',
      admin: { initCollapsed: false },
      fields: [
        {
          name: 'contactMethod',
          type: 'select',
          label: 'Mode de contact',
          options: [...CONTACT_METHOD_OPTIONS],
        },
        {
          name: 'contactEmail',
          type: 'email',
          label: 'Adresse mail du conseiller',
          admin: {
            condition: (data) => data?.contactMethod === 'email',
          },
        },
        {
          name: 'contactPageUrl',
          type: 'text',
          label: 'URL',
          validate: UrlValidator.validate,
          admin: {
            condition: (data) => data?.contactMethod === 'url',
            description: 'Exemple : https://...',
          },
        },
      ],
    },

    // --- Project ---
    {
      type: 'collapsible',
      label: 'Projet',
      admin: { initCollapsed: false },
      fields: [
        {
          name: 'themes',
          type: 'select',
          label: 'Thématique',
          hasMany: true,
          options: THEMES_OPTIONS,
          admin: {
            description:
              'Thématiques du dispositif. Indicatif pour le rapprochement avec les projets.',
          },
        },
        {
          name: 'ademeThemes',
          type: 'relationship',
          label: 'Thématiques ADEME',
          relationTo: 'ademe-themes',
          hasMany: true,
          admin: {
            description:
              "Référentiel des thématiques ADEME, transmis à AGIR. Repris de l'amont à chaque synchronisation.",
          },
        },
        {
          name: 'linkedProjectsCounter',
          type: 'ui',
          label: '',
          admin: {
            components: {
              Field:
                '@/components/programs/LinkedProjectsCounter#LinkedProjectsCounter',
            },
          },
        },
        {
          // Not stored: the link lives in `Projects.programs`, read and written back there by the hooks.
          name: 'linkedProjects',
          type: 'relationship',
          label: 'Projet(s) lié(s) au dispositif',
          relationTo: 'projects',
          hasMany: true,
          virtual: true,
          // A copy would otherwise link itself to the projects of the original.
          disableDuplicate: true,
          // Applied to published projects at once, without review: admins only, as for the projects.
          access: {
            create: ({ req }) => UserRole.isAdmin(req.user as { role: UserRoleValue } | null),
            update: ({ req }) => UserRole.isAdmin(req.user as { role: UserRoleValue } | null),
          },
          hooks: { afterRead: [readLinkedProjects] },
          admin: {
            // Payload makes a virtual field read-only unless told otherwise.
            readOnly: false,
            description:
              'Même liaison que « Programmes associés » sur le projet. Appliquée dès l’enregistrement, y compris en brouillon.',
            // All projects offered, no thematic filtering (deliberate).
            sortOptions: 'title',
            // Disabled here: the project workflow stays separate from the program one.
            allowCreate: false,
          },
        },
      ],
    },

    // --- Eligibility ---
    {
      type: 'collapsible',
      label: 'Éligibilité',
      admin: { initCollapsed: false },
      fields: [
        {
          name: 'companySize',
          type: 'select',
          label: "Taille d'entreprise",
          options: [...COMPANY_SIZE_OPTIONS],
          defaultValue: 'all',
        },
        {
          type: 'row',
          admin: {
            condition: (data) => data?.companySize === 'specific',
          },
          fields: [
            {
              name: 'companySizeMin',
              type: 'number',
              label: 'Taille minimum',
              min: 0,
              validate: IntegerValidator.nonNegative,
              admin: {
                width: '50%',
                step: 1,
                description: 'Nombre de salariés minimum.',
              },
            },
            {
              name: 'companySizeMax',
              type: 'number',
              label: 'Taille maximum',
              min: 0,
              validate: IntegerValidator.nonNegative,
              admin: {
                width: '50%',
                step: 1,
                description: 'Nombre de salariés maximum.',
              },
            },
          ],
        },
        {
          name: 'openToPublicAdministration',
          type: 'checkbox',
          label: 'Ouvert aux administrations publiques',
          defaultValue: false,
          admin: {
            description:
              "À cocher si l'aide s'adresse aussi aux administrations publiques, en plus des entreprises.",
          },
        },
        {
          name: 'geographicCoverage',
          type: 'select',
          label: 'Couverture géographique',
          options: [...GEOGRAPHIC_COVERAGE_OPTIONS],
          admin: {
            description:
              "National : l'aide couvre tout le territoire, aucune zone à préciser. Régional / Départemental : sélectionnez les zones concernées ci-dessous. Régional et départemental : pour une aide ouverte à des régions entières et à des départements d'autres régions.",
          },
        },
        {
          name: 'selectAllAreasButtons',
          type: 'ui',
          label: '',
          admin: {
            condition: (data) =>
              data?.geographicCoverage === 'regional' ||
              data?.geographicCoverage === 'departemental',
            components: {
              Field:
                '@/components/programs/SelectAllAreasButtons#SelectAllAreasButtons',
            },
          },
        },
        {
          name: 'geographicAreas',
          type: 'relationship',
          label: "Zones géographiques couvertes par l'aide",
          relationTo: 'geographic-areas',
          hasMany: true,
          validate: GeographicAreasValidator.validate,
          admin: {
            className: 'field--geographic-areas',
            condition: (data) => coverageAreaTypes(data?.geographicCoverage).length > 0,
          },
          filterOptions: ({ data }) => {
            const types = coverageAreaTypes((data as { geographicCoverage?: string })?.geographicCoverage)
            return types.length > 0 ? { coverageType: { in: [...types] } } : false
          },
        },
        {
          name: 'geographicAreaOverlapWarning',
          type: 'ui',
          label: '',
          admin: {
            condition: (data) => data?.geographicCoverage === 'regional-departemental',
            components: {
              Field: '@/components/programs/GeographicAreaOverlapWarning#GeographicAreaOverlapWarning',
            },
          },
        },
        {
          name: 'geographicAreaFeedback',
          type: 'text',
          label: 'Vous ne trouvez pas de zone géographique appropriée ?',
          admin: {
            condition: (data) => coverageAreaTypes(data?.geographicCoverage).length > 0,
            description:
              'Décrivez librement la zone manquante, un administrateur pourra ensuite la créer.',
          },
        },
        {
          name: 'activitySector',
          type: 'select',
          label: "Secteur d'activité",
          options: [...ACTIVITY_SECTOR_OPTIONS],
          defaultValue: 'all',
        },
        {
          name: 'nafSections',
          type: 'select',
          label: 'Sections NAF 2025',
          hasMany: true,
          options: [...NAF_SECTIONS_OPTIONS],
          admin: {
            condition: (data) => data?.activitySector === 'naf-sections',
            description: 'Cochez les sections concernées.',
          },
        },
        {
          name: 'activitySectorDescription',
          type: 'text',
          label: "Description du secteur d'activité spécifique",
          admin: {
            condition: (data) => data?.activitySector === 'specific',
          },
        },
        {
          name: 'nafCode',
          type: 'text',
          label: "Code NAF du secteur d'activité associé",
          validate: NafCodeValidator.validate,
          admin: {
            condition: (data) => data?.activitySector === 'specific',
            description: 'Code NAF 2025 : une section (K) ou un code précis (62.10Y).',
          },
        },
        {
          name: 'otherCriteria',
          type: 'array',
          label: 'Autres critères',
          labels: { singular: 'un autre critère', plural: 'autres critères' },
          admin: {
            components: {
              RowLabel: {
                path: '@/components/programs/NumberedRowLabel#NumberedRowLabel',
                clientProps: { singular: "Autre critère d'éligibilité" },
              },
            },
          },
          fields: [
            {
              name: 'value',
              type: 'text',
              label: "Critère d'éligibilité",
              required: true,
              validate: RequiredTextValidator.text,
            },
          ],
        },
      ],
    },

    {
      name: 'additionalInfo',
      type: 'richText',
      label: 'Informations complémentaires',
    },

    // --- Variants ---
    {
      type: 'collapsible',
      label: "Conditions d'éligibilité variables selon le type de profil",
      admin: {
        initCollapsed: false,
        components: {
          Label: '@/components/programs/VariantsSectionLabel#VariantsSectionLabel',
        },
      },
      fields: [
        {
          name: 'variantsIntro',
          type: 'ui',
          label: '',
          admin: {
            components: {
              Field: '@/components/programs/VariantsSectionIntro#VariantsSectionIntro',
            },
          },
        },
        {
          name: 'variants',
          type: 'array',
          labels: { singular: 'variant', plural: 'variants' },
          admin: {
            components: {
              RowLabel: {
                path: '@/components/programs/NumberedRowLabel#NumberedRowLabel',
                clientProps: { singular: 'Variant' },
              },
            },
          },
          fields: [
            {
              name: 'conditions',
              type: 'array',
              minRows: 1,
              labels: { singular: 'une condition', plural: 'conditions' },
              label: "1. À quelles entreprises s'applique cette variante ?",
              admin: {
                description:
                  'Au moins une condition est requise. Ajoutez-en plusieurs si elles doivent toutes être vraies à la fois.',
                components: {
                  RowLabel: {
                    path: '@/components/programs/NumberedRowLabel#NumberedRowLabel',
                    clientProps: { singular: 'Condition' },
                  },
                },
              },
              fields: [
                {
                  name: 'etConnector',
                  type: 'ui',
                  label: '',
                  admin: {
                    components: {
                      Field:
                        '@/components/programs/VariantEtConnector#VariantEtConnector',
                    },
                  },
                },
                {
                  // Anonymous row: keeps "Type de condition" and "Valeur de la
                  // condition" side by side as in the mockup. A row carries no
                  // name, so child field paths are unchanged for the UI fields.
                  type: 'row',
                  fields: [
                    {
                      name: 'conditionType',
                      type: 'select',
                      label: 'Type de condition',
                      required: true,
                      options: [...CONDITION_TYPE_OPTIONS],
                      admin: { width: '50%' },
                    },
                    {
                      // Stored as JSON (a single column), not a `select hasMany`,
                      // on purpose: a multi-value field nested two arrays deep
                      // breaks Payload's version sub-table FK (it inserts the
                      // text row uuid into an integer parent_id). JSON keeps the
                      // multi-select on one column; the custom component renders
                      // the same chip picker as a native select.
                      name: 'companySizeValue',
                      type: 'json',
                      label: 'Valeur de la condition',
                      admin: {
                        width: '50%',
                        condition: (_data, siblingData) =>
                          siblingData?.conditionType === 'companySize',
                        components: {
                          Field:
                            '@/components/programs/CompanySizeMultiSelect#CompanySizeMultiSelect',
                        },
                      },
                    },
                    {
                      name: 'geographicAreaValue',
                      type: 'relationship',
                      label: 'Valeur de la condition',
                      relationTo: 'geographic-areas',
                      hasMany: true,
                      admin: {
                        width: '50%',
                        condition: (_data, siblingData) =>
                          siblingData?.conditionType === 'geographicArea',
                      },
                    },
                  ],
                },
                {
                  name: 'conditionReminder',
                  type: 'ui',
                  label: '',
                  admin: {
                    components: {
                      Field:
                        '@/components/programs/VariantConditionReminder#VariantConditionReminder',
                    },
                  },
                },
              ],
            },
            {
              name: 'modifications',
              type: 'array',
              minRows: 1,
              labels: {
                singular: 'un champ à modifier',
                plural: 'champs à modifier',
              },
              label: '2. Que faut-il modifier pour ces entreprises ?',
              admin: {
                description:
                  'La nouvelle valeur remplace la valeur générique, uniquement pour les entreprises mentionnées ci-dessus.',
                components: {
                  RowLabel: {
                    path: '@/components/programs/NumberedRowLabel#NumberedRowLabel',
                    clientProps: { singular: 'Champ à modifier' },
                  },
                },
              },
              fields: [
                {
                  type: 'row',
                  fields: [
                    {
                      name: 'field',
                      type: 'select',
                      label: 'Champ à modifier',
                      required: true,
                      options: [...MODIFIABLE_FIELD_OPTIONS],
                      admin: { width: '50%' },
                    },
                    {
                      name: 'newValue',
                      type: 'text',
                      label: 'Nouvelle valeur',
                      admin: {
                        width: '50%',
                        condition: (_data, siblingData) =>
                          TEXT_VALUE_MODIFICATION_FIELDS.includes(
                            siblingData?.field as string,
                          ),
                      },
                    },
                    {
                      name: 'contactOperator',
                      type: 'relationship',
                      relationTo: 'operators',
                      label: 'Nouvel opérateur de contact',
                      admin: {
                        width: '50%',
                        condition: (_data, siblingData) =>
                          siblingData?.field === 'contactOperateur',
                      },
                    },
                    {
                      name: 'otherOperators',
                      type: 'relationship',
                      relationTo: 'operators',
                      hasMany: true,
                      label: 'Nouveaux opérateurs',
                      admin: {
                        width: '50%',
                        condition: (_data, siblingData) =>
                          siblingData?.field === 'autresOperateurs',
                      },
                    },
                  ],
                },
                {
                  name: 'modReminder',
                  type: 'ui',
                  label: '',
                  admin: {
                    components: {
                      Field:
                        '@/components/programs/VariantModificationReminder#VariantModificationReminder',
                    },
                  },
                },
              ],
            },
            {
              name: 'ruleSummary',
              type: 'ui',
              label: '',
              admin: {
                components: {
                  Field:
                    '@/components/programs/VariantRuleSummary#VariantRuleSummary',
                },
              },
            },
          ],
        },
      ],
    },

    // --- Sidebar ---
    {
      // Machine identity carried into the pivot format. Generated automatically
      // by the assignCanonicalId hook, never edited by hand. Field access denies
      // create/update for everyone (admins included), so the value is read-only
      // through the UI and the REST/GraphQL API; only server-side writes with
      // overrideAccess (seed, hooks) populate it. Hidden from the admin UI but
      // still returned by the API and present in payload-types for the mapper.
      name: 'canonicalId',
      type: 'text',
      unique: true,
      index: true,
      // A copy gets its own id: Payload would otherwise duplicate it as "<id> - Copy".
      disableDuplicate: true,
      admin: { hidden: true, readOnly: true },
      access: {
        create: () => false,
        update: () => false,
      },
    },
    {
      // Fingerprint of the data the upstream sync last wrote: an unchanged
      // document is skipped. Locked like `canonicalId`, and cleared by any
      // other write (see `clearUpstreamFingerprint`).
      name: 'upstreamFingerprint',
      type: 'text',
      disableDuplicate: true,
      admin: { hidden: true, readOnly: true },
      access: {
        create: () => false,
        update: () => false,
      },
    },
    {
      name: 'slug',
      type: 'text',
      label: 'Identifiant',
      required: true,
      unique: true,
      validate: SlugValidator.validate,
      hooks: { beforeDuplicate: [assignCopySlug] },
      admin: {
        description: 'Identifiant unique du dispositif.',
        position: 'sidebar',
      },
    },
    {
      name: 'workflowStatus',
      type: 'select',
      label: 'Statut de workflow',
      defaultValue: 'en-creation',
      required: true,
      // A copy starts its own workflow: without this, Payload hands it the status
      // of the original and the copy of a published program is published at once.
      disableDuplicate: true,
      options: [
        { label: 'En création', value: 'en-creation' },
        { label: 'En relecture', value: 'en-relecture' },
        { label: 'En cours de publication', value: 'en-cours-publication' },
        { label: 'Publié', value: 'publie' },
        { label: 'En cours de modification', value: 'en-cours-modification' },
        { label: 'Importé', value: 'importe' },
        { label: 'Supprimé', value: 'annule' },
        { label: 'Archivé', value: 'archive' },
        { label: 'Remplacé', value: 'remplace' },
      ],
      admin: {
        position: 'sidebar',
        // The workflow status is driven by the WorkflowActionBar buttons; only
        // super-admins keep the raw select for manual overrides.
        condition: (_data, _siblingData, { user }) =>
          UserRole.isSuperAdmin(
            user as { role: UserRoleValue } | null | undefined,
          ),
        components: {
          Cell: '@/components/programs/WorkflowStatusCell#WorkflowStatusCell',
        },
      },
    },
    {
      name: 'replacedBy',
      type: 'relationship',
      label: 'Remplacé par',
      relationTo: 'programs',
      hasMany: false,
      disableDuplicate: true,
      admin: {
        position: 'sidebar',
        description:
          'Programme de remplacement. Requis lors du passage à l’état "Remplacé".',
        condition: (data) =>
          data?.workflowStatus === 'remplace' || Boolean(data?.replacedBy),
      },
      filterOptions: ({ id }) => ({
        id: { not_equals: id },
        workflowStatus: { not_in: ['annule', 'archive', 'remplace'] },
      }),
    },
    {
      name: 'temporarilyUnavailable',
      type: 'checkbox',
      label: 'Aide temporairement indisponible',
      defaultValue: false,
      admin: {
        position: 'sidebar',
        description: "L'aide reste publiée mais est signalée comme indisponible.",
      },
    },
    {
      name: 'lastModifiedBy',
      type: 'relationship',
      label: 'Dernière modification par',
      relationTo: 'users',
      hasMany: false,
      disableDuplicate: true,
      admin: {
        // Captured into each version snapshot to feed the "Qui" column of the
        // custom versions view. Not shown in the form.
        hidden: true,
        readOnly: true,
      },
    },
    workflowHistoryField,
    {
      name: '_status',
      type: 'select',
      label: 'Statut',
      // Payload merges this field with its own drafts `_status` and concatenates
      // options: redeclaring draft/published duplicates the Postgres enum values.
      options: [],
      admin: { position: 'sidebar' },
      access: {
        update: ProgramFieldAccessPolicy.adminOnly,
      },
    },
    {
      name: 'assignedContributors',
      type: 'relationship',
      label: 'Contributeurs assignés',
      relationTo: 'users',
      hasMany: true,
      // A copy belongs to whoever duplicates it (see assignCreatorOnCreate).
      disableDuplicate: true,
      admin: {
        position: 'sidebar',
        description: 'Contributeurs autorisés à éditer ce dispositif.',
        // No drawer to edit the linked user from within the program form.
        allowEdit: false,
        // Admins always edit this field; creators only see a read-only display
        // (access.update is false for them) when contributors are assigned.
        condition: (data, _siblingData, { user }) =>
          UserRole.isAdmin(user as { role: UserRoleValue } | null | undefined) ||
          (Array.isArray(data?.assignedContributors) &&
            data.assignedContributors.length > 0),
      },
      // The condition only hides the field in the UI; access locks API writes.
      access: {
        update: ProgramFieldAccessPolicy.adminOnly,
      },
    },

    // --- SEO (sidebar) ---
    {
      name: 'metaTitle',
      type: 'text',
      label: 'Titre SEO',
      admin: {
        position: 'sidebar',
        condition: (_data, _siblingData, { user }) =>
          UserRole.isAdmin(user as { role: UserRoleValue } | null | undefined),
      },
      // The condition only hides the field in the UI; access locks API writes.
      access: {
        create: (({ req: { user } }) =>
          UserRole.isAdmin(user)) satisfies FieldAccess,
        update: (({ req: { user } }) =>
          UserRole.isAdmin(user)) satisfies FieldAccess,
      },
    },
    {
      name: 'metaDescription',
      type: 'textarea',
      label: 'Description SEO',
      admin: {
        position: 'sidebar',
        condition: (_data, _siblingData, { user }) =>
          UserRole.isAdmin(user as { role: UserRoleValue } | null | undefined),
      },
      // The condition only hides the field in the UI; access locks API writes.
      access: {
        create: (({ req: { user } }) =>
          UserRole.isAdmin(user)) satisfies FieldAccess,
        update: (({ req: { user } }) =>
          UserRole.isAdmin(user)) satisfies FieldAccess,
      },
    },

    // --- Review comments (sidebar, under SEO) ---
    // UI-only field: data lives in the `review-comments` collection. The
    // thread component reads/creates comments there, so posting a comment never
    // updates the program (no workflow transition, no validation, no version).
    {
      name: 'reviewComments',
      type: 'ui',
      label: 'Commentaires de relecture',
      admin: {
        position: 'sidebar',
        components: {
          Field:
            '@/components/programs/ReviewCommentsThread#ReviewCommentsThread',
        },
      },
    },
  ],
};
