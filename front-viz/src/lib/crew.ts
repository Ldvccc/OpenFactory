import type { Text } from "./i18n";

// The BID agent crew. Display names live here only; the OpenClaw ids (of-*) stay the same everywhere
// else (config, sessions, memory), so renaming never breaks an installed agent.

export type CrewMember = {
  id: string; // OpenClaw agent id
  name: string; // display name
  title: Text;
  mission: Text;
  owner?: string;
  usesTwin?: boolean;
  usesWeb?: boolean;
  live: boolean; // installed and wired; false = planned
};

export const CREW: CrewMember[] = [
  {
    id: "of-chief",
    name: "ATLAS",
    title: { en: "Plant Manager", fr: "Directeur d'usine", zh: "厂长" },
    mission: { en: "Runs the plant and makes the strategic calls.", fr: "Pilote l'usine et prend les décisions stratégiques.", zh: "统筹工厂运营，做出战略决策。" },
    owner: "Sacha",
    usesTwin: true,
    live: true,
  },
  {
    id: "of-market",
    name: "MERCURY",
    title: { en: "Procurement Manager", fr: "Achats", zh: "采购经理" },
    mission: { en: "Watches prices, suppliers and supply, on the web (Exa).", fr: "Surveille les prix, fournisseurs et approvisionnements, sur le web (Exa).", zh: "通过网络（Exa）关注价格、供应商与供应。" },
    owner: "Sacha",
    usesWeb: true,
    live: true,
  },
  {
    id: "of-machines",
    name: "TITAN",
    title: { en: "Operations Manager", fr: "Opérations machines", zh: "运营经理" },
    mission: { en: "Watches machines, stations and production flows.", fr: "Surveille les machines, les stations et les flux de production.", zh: "监控设备、工位与生产流。" },
    owner: "Antoine",
    usesTwin: true,
    live: true,
  },
  {
    id: "of-critic",
    name: "SENTINEL",
    title: { en: "Risk Manager", fr: "Gestion des risques", zh: "风险经理" },
    mission: { en: "Challenges decisions and spots risks.", fr: "Challenge les décisions et détecte les risques.", zh: "质疑决策，识别风险。" },
    owner: "Sacha",
    usesTwin: true,
    live: true,
  },
  {
    id: "of-coach",
    name: "ORACLE",
    title: { en: "Continuous Improvement", fr: "Amélioration continue", zh: "持续改进" },
    mission: { en: "Reviews incidents and turns mistakes into lessons.", fr: "Analyse les incidents et transforme les erreurs en apprentissages.", zh: "复盘事件，把错误变成经验。" },
    owner: "Sacha",
    live: true,
  },
];

export const CREW_PLANNED: CrewMember[] = [
  { id: "vigil", name: "VIGIL", title: { en: "Quality Manager", fr: "Qualité", zh: "质量经理" }, mission: { en: "Detects defects and controls quality.", fr: "Détecter les défauts et contrôler la qualité.", zh: "发现缺陷，把控质量。" }, live: false },
  { id: "pulse", name: "PULSE", title: { en: "Energy Manager", fr: "Énergie", zh: "能源经理" }, mission: { en: "Monitors energy and optimises consumption.", fr: "Surveiller l'énergie et optimiser la consommation.", zh: "监测能耗并优化。" }, live: false },
  { id: "logos", name: "LOGOS", title: { en: "Logistics Manager", fr: "Logistique", zh: "物流经理" }, mission: { en: "Manages stock, flows and deliveries.", fr: "Gérer les stocks, flux et livraisons.", zh: "管理库存、物流与交付。" }, live: false },
  { id: "nexus", name: "NEXUS", title: { en: "Data Analyst", fr: "Analyste data", zh: "数据分析师" }, mission: { en: "Analyses data and finds anomalies.", fr: "Analyser les données et identifier les anomalies.", zh: "分析数据，发现异常。" }, live: false },
  { id: "forge", name: "FORGE", title: { en: "Production Planner", fr: "Planification", zh: "生产计划" }, mission: { en: "Plans orders and optimises production.", fr: "Planifier les ordres et optimiser la production.", zh: "排产并优化生产。" }, live: false },
  { id: "medic", name: "MEDIC", title: { en: "Maintenance Specialist", fr: "Maintenance", zh: "维护专家" }, mission: { en: "Anticipates breakdowns and organises maintenance.", fr: "Anticiper les pannes et organiser la maintenance.", zh: "预判故障，安排维护。" }, live: false },
];

const BY_ID = new Map(CREW.map((c) => [c.id, c]));
/** Display name for an OpenClaw id ("of-chief" → "ATLAS"); unknown ids pass through. */
export const crewName = (id: string | undefined) => (id ? BY_ID.get(id)?.name ?? id : "agent");
export const crewMember = (id: string) => BY_ID.get(id);
