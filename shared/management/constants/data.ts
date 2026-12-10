export interface AgentTemplate {
  id: string;
  name: string;
  description: string;
  category: string;
  icon: string;
  accent: string;
  iconBg: string;
  tag?: string;
  /** Overrides the ERP check deduced from `connections` (true = an active ERP connection is required). */
  requiresErp?: boolean;
  deployments: number;
  connections: string[];
  /** Points clés affichés sous la description de la carte (facultatif). */
  highlights?: string[];
}

export const AGENT_TEMPLATES: AgentTemplate[] = [
  //*****************added by hamdi*********************** */
  {
    id: 'prospection',
    name: 'Agent de Prospection',
    description: 'Recherche et contacte automatiquement de nouveaux prospects qualifiés à partir d’un jeu de données fourni afin de générer des leads.',
    category: 'Commercial · Ventes',
    icon: '🎯',
    accent: '#E01A59',
    iconBg: 'rgba(224, 26, 89, 0.12)',
    tag: 'new',
    requiresErp: false,
    deployments: 0,
    connections: ['tralis', 'Email', 'odoo']
  },
  {
    id: 'sourcing',
    name: 'Agent de Sourcing',
    description: 'Scrape et cherche de manière 100% autonome de nouveaux prospects sur Internet, puis engage le contact avec des emails hyper-personnalisés.',
    category: 'Commercial · Sourcing',
    icon: '🕵️',
    accent: '#00D1B2',
    iconBg: 'rgba(0, 209, 178, 0.12)',
    tag: 'new',
    deployments: 0,
    connections: ['LinkedIn', 'Email', 'Google']
  },
  //**************************

  {
    id: 'exploitation',
    name: 'Agent Exploitation & Transport',
    description: "Identifie les dossiers déficitaires, retards transporteurs/fournisseurs, expéditions non facturées et anomalies d'exploitation, puis envoie un rapport priorisé par e-mail.",
    category: 'Operations · Transport',
    icon: '📦',
    accent: '#00E5C8',
    iconBg: 'rgba(0,229,200,0.12)',
    tag: 'new',
    deployments: 0,
    connections: ['TraLIS', 'Odoo', 'Sage', 'SAP']
  },
  {
    id: 'recouvrement',
    name: 'Agent de Recouvrement',
    description: 'Relance automatique les clients en impayé via email, SMS ou WhatsApp selon un calendrier configurable.',
    category: 'Finance · Recouvrement',
    icon: '💳',
    accent: '#FF4757',
    iconBg: 'rgba(255,71,87,0.12)',
    tag: 'pop',
    deployments: 847,
    connections: ['TraLIS', 'Sage', 'Odoo']
  },
  {
    id: 'finance',
    name: 'Finance & Trésorerie',
    description: 'Analyse le CA facturé, la trésorerie clients et fournisseurs, détecte les écarts significatifs et envoie une synthèse par email.',
    category: 'Finance · Trésorerie',
    icon: '💰',
    accent: '#3DDC97',
    iconBg: 'rgba(61, 220, 151, 0.12)',
    tag: 'new',
    deployments: 0,
    connections: ['TraLIS', 'Email'],
    requiresErp: true
  },
  {
    id: 'direction_generale',
    name: 'Rapport Direction Générale',
    description: 'Réunit Finance & Trésorerie et Recouvrement en un seul rapport de direction : santé de l’entreprise, signaux croisés et décisions proposées.',
    category: 'Direction · Pilotage',
    icon: '🧭',
    accent: '#00E5C8',
    iconBg: 'rgba(0,229,200,0.1)',
    tag: 'new',
    deployments: 0,
    connections: ['TraLIS', 'Email'],
    requiresErp: true
  },
  {
    id: 'transport',
    name: 'Suivi Expéditions',
    description: 'Surveille les dossiers de transport, détecte les retards et notifie les responsables en temps réel.',
    category: 'Operations · Transport',
    icon: '🚛',
    accent: '#00BFA8',
    iconBg: 'rgba(0,191,168,0.1)',
    deployments: 231,
    connections: ['TraLIS']
  },
  {
    id: 'stock',
    name: "Alerte Rupture Stock",
    description: "Surveille les niveaux de stock, anticipe les ruptures et génère automatiquement des demandes d'achat.",
    category: 'Operations · Stocks',
    icon: '📦',
    accent: '#7B61FF',
    iconBg: 'rgba(123,97,255,0.1)',
    tag: 'beta',
    deployments: 187,
    connections: ['TraLIS', 'Odoo']
  },
  {
    id: 'supervisor',
    name: 'Superviseur Commercial',
    description: 'Supervise, audite et optimise en temps réel la cohérence et l\'alignement stratégique de toute votre flotte d\'agents commerciaux.',
    category: 'Commercial · Supervision',
    icon: '👁️',
    accent: '#9D4EDD',
    iconBg: 'rgba(157, 78, 221, 0.14)',
    tag: 'new',
    deployments: 8,
    connections: ['Pipeline', 'Audit', 'IA']
  },
  {
    id: 'facturation',
    name: 'Facturation BL Ouverts',
    description: 'Détecte les BL livrés non facturés et déclenche automatiquement la génération des factures dans l\'ERP.',
    category: 'Finance · Facturation',
    icon: '🧾',
    accent: '#00E676',
    iconBg: 'rgba(0,230,118,0.1)',
    deployments: 94,
    connections: ['TraLIS']
  },
  {
    id: 'fournisseurs',
    name: 'Relance Fournisseurs',
    description: 'Suit les commandes fournisseurs en retard et envoie des relances automatiques.',
    category: 'Achats',
    icon: '📧',
    accent: '#2196F3',
    iconBg: 'rgba(33,150,243,0.1)',
    deployments: 112, // Estimated
    connections: ['TraLIS', 'Odoo', 'Sage', 'SAP']
  },
  {
    id: 'anomalie',
    name: 'Alerte Anomalie Financière',
    description: 'Détecte les variations anormales dans les données financières et alerte la direction.',
    category: 'Finance · BI',
    icon: '⚠️',
    accent: '#FF4757',
    iconBg: 'rgba(255,71,87,0.1)',
    deployments: 85, // Estimated
    connections: ['TraLIS', 'BI']
  },
  {
    id: 'hebdo_ops',
    name: 'Rapport Hebdo Ops',
    description: 'Synthèse hebdomadaire des opérations envoyée chaque vendredi aux responsables.',
    category: 'Reporting · Ops',
    icon: '📅',
    accent: '#FFB800',
    iconBg: 'rgba(255,184,0,0.1)',
    deployments: 198, // Estimated
    connections: ['TraLIS', 'Odoo', 'Sage', 'SAP']
  },
  {
    id: 'achats_supply',
    name: 'Directeur des Achats et Supply Chain Amont',
    description: 'Surveille vos fournisseurs, commandes et dépenses, vous alerte quand un seuil est dépassé et vous propose les actions à faire, dans un rapport envoyé par email.',
    category: 'Achats · Supply Chain',
    icon: '🏭',
    accent: '#2196F3',
    iconBg: 'rgba(33,150,243,0.12)',
    tag: 'new',
    deployments: 0,
    connections: ['TraLIS', 'Email'],
    highlights: [
      'Commandes en retard et livraisons à l\'heure',
      'Dépenses et principaux fournisseurs',
      'Dettes fournisseurs et factures à traiter',
      'Alertes et actions recommandées'
    ]
  }
];

export const MY_AGENTS = [
  {
    id: '1',
    name: 'Yasmine — Recouvrement',
    type: 'Relances Client',
    status: 'running',
    progress: 65,
    icon: '💳',
    iconBg: 'rgba(255,71,87,0.12)'
  },
  {
    id: '2',
    name: 'Khalil — Transport',
    type: 'Suivi de Flotte',
    status: 'pending',
    progress: 0,
    icon: '🚛',
    iconBg: 'rgba(0,191,168,0.1)'
  },
  {
    id: '3',
    name: 'Amira — Facturation',
    type: 'Génération Factures',
    status: 'done',
    progress: 100,
    icon: '🧾',
    iconBg: 'rgba(0,230,118,0.1)'
  }
];
