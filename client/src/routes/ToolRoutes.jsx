import React from "react";
import { Route } from "wouter";
import {
  ValuesFinderPage,
  BoundariesPage,
  MovementSnacksPage,
  CoherenceLadderPage,
  PerceptionRefinementPage,
  NervousSystemFloodingPage,
  PermacultureWellnessPage,
  SelfWorthReflectionPage,
  TwelveStepsPage,
  BehaviorChangePage,
  CompassionBreak,
  Reframe,
  UrgeSurf,
  GriefLetter,
  RepairScript,
  AweMicrodose,
  BodyScan,
  DigitalSunset,
  MeaningMap,
  CommunityCheckin,
  EmotionWheel,
  WeeklyReflection,
} from "./lazyRoutes.jsx";
import EducationalAckGate from "@/components/tools/EducationalAckGate";

function Gated({ children }) {
  return <EducationalAckGate>{children}</EducationalAckGate>;
}

export default function ToolRoutes({ WellnessRoute }) {
  return (
    <>
      <Route path="/tools/values"><WellnessRoute><Gated><ValuesFinderPage /></Gated></WellnessRoute></Route>
      <Route path="/tools/boundaries"><WellnessRoute><Gated><BoundariesPage /></Gated></WellnessRoute></Route>
      <Route path="/tools/movement-snacks"><WellnessRoute><Gated><MovementSnacksPage /></Gated></WellnessRoute></Route>
      <Route path="/tools/coherence"><WellnessRoute><Gated><CoherenceLadderPage /></Gated></WellnessRoute></Route>
      <Route path="/tools/perception-refinement"><WellnessRoute><Gated><PerceptionRefinementPage /></Gated></WellnessRoute></Route>
      <Route path="/tools/nervous-system-flooding"><WellnessRoute><Gated><NervousSystemFloodingPage /></Gated></WellnessRoute></Route>
      <Route path="/tools/permaculture"><WellnessRoute><Gated><PermacultureWellnessPage /></Gated></WellnessRoute></Route>
      <Route path="/tools/self-worth"><WellnessRoute><Gated><SelfWorthReflectionPage /></Gated></WellnessRoute></Route>
      <Route path="/tools/twelve-steps"><WellnessRoute><Gated><TwelveStepsPage /></Gated></WellnessRoute></Route>
      <Route path="/tools/behavior-change"><WellnessRoute><Gated><BehaviorChangePage /></Gated></WellnessRoute></Route>
      <Route path="/tools/compassion-break"><WellnessRoute><Gated><CompassionBreak /></Gated></WellnessRoute></Route>
      <Route path="/tools/reframe-tool"><WellnessRoute><Gated><Reframe /></Gated></WellnessRoute></Route>
      <Route path="/tools/urge-surf"><WellnessRoute><Gated><UrgeSurf /></Gated></WellnessRoute></Route>
      <Route path="/tools/grief-letter"><WellnessRoute><Gated><GriefLetter /></Gated></WellnessRoute></Route>
      <Route path="/tools/repair-script"><WellnessRoute><Gated><RepairScript /></Gated></WellnessRoute></Route>
      <Route path="/tools/awe-microdose"><WellnessRoute><Gated><AweMicrodose /></Gated></WellnessRoute></Route>
      <Route path="/tools/body-scan"><WellnessRoute><Gated><BodyScan /></Gated></WellnessRoute></Route>
      <Route path="/tools/digital-sunset"><WellnessRoute><Gated><DigitalSunset /></Gated></WellnessRoute></Route>
      <Route path="/tools/meaning-map"><WellnessRoute><Gated><MeaningMap /></Gated></WellnessRoute></Route>
      <Route path="/tools/community-checkin"><WellnessRoute><Gated><CommunityCheckin /></Gated></WellnessRoute></Route>
      <Route path="/tools/emotion-wheel"><WellnessRoute><Gated><EmotionWheel /></Gated></WellnessRoute></Route>
      <Route path="/tools/weekly-reflection"><WellnessRoute><Gated><WeeklyReflection /></Gated></WellnessRoute></Route>
    </>
  );
}
