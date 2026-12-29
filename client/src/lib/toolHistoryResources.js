// Explicit usual-tool bindings. No dynamic browser-storage discovery.
export const toolHistoryResources = {
  PhilosophicalAtlas: { key: "glp_atlas_paths", field: "activePath" },
  AutodidactForge: { key: "glp_autodidact_plans", field: "activePlan", list: "plans" },
  DecisionArchitecture: { key: "glp_decision_frames", field: "activeFrame", list: "frames" },
  DialecticalInquiry: { key: "glp_dialectical_sessions", fields: {topic: "topic", responses: null} },
  JourneyComposer: { key: "glp_journey_flows", field: "activeJourney", list: "savedJourneys" },
  LogicLatticeLab: { key: "glp_logic_sessions", field: "activeSession", list: "sessions" },
  MetaCognitionStudio: { key: "glp_metacognition_sessions", fields: {} },
  ParadoxCartographer: { key: "glp_paradox_maps", field: "activeSession", list: "sessions" },
  SemanticMapping: { key: "glp_semantic_maps", field: "activeMap", list: "maps" },
  SynthesisCollider: { key: "glp_synthesis_sessions", field: "activeSession", list: "sessions" },
  SystemsResonance: { key: "glp_system_models", field: "activeModel", list: "models" },
  KnowledgeWeaveMap: { key: "glp_knowledge_weaves", field: "activeWeave", list: "weaves" },
};
