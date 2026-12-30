import "./styles/phase58-visual-polish.css";
import { Switch, Route, Redirect } from "wouter";
import { Suspense, lazy } from "react";
import { QueryClientProvider } from "@tanstack/react-query";
import { queryClient } from "./lib/queryClient.js";
import { AuthProvider } from "./context/AuthContext.jsx";
import { PrivateHistoryProvider } from "./context/PrivateHistoryContext.jsx";
import CrisisSaveCard from "./components/CrisisSaveCard.jsx";
const PrivateHistoryPage = lazy(() => import("./pages/PrivateHistoryPage.jsx"));
import { EmotionProvider } from "./context/EmotionContext.jsx";
import ResponsiveWrapper from "./components/ResponsiveWrapper.jsx";
import EmotionBackgroundProvider from "./components/EmotionBackgroundProvider.jsx";
import LivingLumiAvatar from "./components/lumi/LivingLumiAvatar";
// v5.8.35 perf: GratitudePrompt lazy — global widget, mounts on every page but
// rarely used; no need to block initial render.
const GratitudePrompt = lazy(() => import("./components/GratitudePrompt.jsx"));
import { ReadingLevelProvider } from "./context/ReadingLevelContext.jsx";
import { ReducedMotionProvider } from "./components/a11y/ReducedMotionProvider.jsx";
import { GamificationProvider } from "./context/GamificationContext.jsx";
import RouteGuard from "./components/RouteGuard.jsx";
import { ErrorBoundary } from "./components/ErrorBoundary.jsx";
import { SafeBoundary } from "./components/SafeBoundary.jsx";
import SkipToContent from "./components/SkipToContent.jsx";
import HealingLibraryStarterGuide from "./pages/HealingLibraryStarterGuide.jsx";
import TglpNavbar from "./components/TglpNavbar.jsx";
import FunnelBeacon from "./components/FunnelBeacon.jsx";
import { MMHBAvatarRuntimeProvider } from "./avatar-life/components/MMHBAvatarRuntimeProvider.tsx";
const AutopilotPage = lazy(() =>
  import("./pages/_autopilot.jsx").then((m) => ({
    default: m.AutopilotPage || m.default,
  }))
);
import AgeConsentGate from "./components/AgeConsentGate.jsx";
import EmailPreferences from "./pages/EmailPreferences.jsx";
import EmailUnsubscribe from "./pages/EmailUnsubscribe.jsx";
import TermsAcceptanceGate from "./components/TermsAcceptanceGate.jsx";
import AdminGuard from "./components/AdminGuard.jsx";
import { routeKeyFromRoute } from "./utils/routeKey.js";
// v5.8.35 perf: defer heavy global widgets — none are needed for first paint.
const ConsentBanner = lazy(() => import("./components/ConsentBanner.jsx"));
const FeedbackWidget = lazy(() => import("./components/FeedbackWidget.jsx"));
const ReturnLoop = lazy(() => import("./components/ReturnLoop.jsx"));
const MicroWinPrompt = lazy(() => import("./components/MicroWinPrompt.jsx"));
import { FeatureFlagProvider } from "./contexts/FeatureFlagContext.jsx";
const ComingSoon = lazy(() => import("./pages/ComingSoon.jsx"));
// v5.8.35 perf: AnalyticsDashboard is admin-only — never needed eagerly.
const AnalyticsDashboard = lazy(() => import("./pages/admin/AnalyticsDashboard.jsx"));
import { usePageViewTracker } from "./hooks/useAnalytics.mjs";
// v5.8.35 perf: AICompanion (393 lines) + AccessibilityToolbar (208) deferred.
const AICompanion = lazy(() => import("./components/AICompanion.jsx"));
const AccessibilityToolbar = lazy(() => import("./components/AccessibilityToolbar.jsx"));
import ToastContainer from "./components/ui/toast-container";
import HubRoutes from "./routes/HubRoutes.jsx";
import ToolRoutes from "./routes/ToolRoutes.jsx";
import EducationalAckGate from "./components/tools/EducationalAckGate.jsx";
import AliasRedirectRoutes from "./routes/AliasRedirectRoutes.jsx";
import ConfigUtilityRoutes from "./routes/ConfigUtilityRoutes.jsx";
import AccountAdminRoutes from "./routes/AccountAdminRoutes.jsx";
import AdminRoutes from "./routes/AdminRoutes";
import CommunityRoutes from "./routes/CommunityRoutes.jsx";
import AdvancedGrowthRoutes from "./routes/AdvancedGrowthRoutes.jsx";
import './index.css'; // Your Tailwind import
// PHASE116Z28_FORCE_MAIN_JS_BUNDLE_PICKUP_MARKER 2026-06-24
import {
  WellnessDashboard,
  Login,
  LoginCallback,
  CanvaLanding,
  MeetLumi,
  AdminLogin,
  Start,
  Register,
  ForgotPassword,
  ResetPassword,
  BlogEditor,
  BlogPost,
  BlogIndex,
  MoodPage,
  StatePage,
  JournalPage,
  ReflectionPage,
  DailyReflection,
  AIChatPage,
  Analytics,
  CrisisResources,
  Settings,
  ReminderScheduler,
  VoiceSettings,
  Wellness,
  AffirmationWall,
  TalkTopics,
  Premium,
  SubscriberBenefitsPage,
  Admin,
  Contact,
  FAQPage,
  Privacy,
  WashingtonHealthPrivacy,
  Disclaimer,
  Invite,
  Upgrade,
  Onboarding,
  OnboardingFlow,
  AvatarLab,
  RigLab,
  MotionLab,
  Profile,
  DailyFlow,
  MirrorPage,
  DiscernmentDashboard,
  ProtocolBrowser,
  ProtocolSession,
  BiometricDashboard,
  AgentInteraction,
  WellnessToolsHub,
  DesignSystemV2,
  GAD7Assessment,
  PHQ9Assessment,
  CognitiveDistortionChecker,
  BreathPacer,
  BoundaryBuilderTool,
  ManipulationDetector,
  SleepQualityCalculator,
  NervousSystemCheck,
  ToolsIndex,
  CommunityPage,
  CommunityHub,
  CommunityCircle,
  InsightsDashboard,
  CelebrationRitual,
  DiscussionPage,
  ToolsPage,
  BreathTool,
  BreathingTool,
  CheckIn,
  CelebrationFlow,
  LumiV6Preview,
  DailyRitualPage,
  WisdomToolsPage,
  AdvancedToolsPage,
  MasteryToolsPage,
  AtlasDashboard,
  StrategyMapsPage,
  CollaborativeLabPage,
  ResilienceMetricsPage,
  AdaptiveCompanionPage,
  KnowledgeSynthesisPage,
  WisdomPracticesPage,
  GrowthAnalyticsPage,
  DailyPracticePage,
  RoutinesPage,
  GrowthPage,
  PeacescapePage,
  RecoveryPage,
  SelfLovePage,
  SleepHubPage,
  BoundariesHubPage,
  SelfWorthHubPage,
  ResilienceHubPage,
  AnxietyHubPage,
  RelationshipsHubPage,
  GriefHubPage,
  SelfCompassionHubPage,
  MindfulnessHubPage,
  StressHubPage,
  TraumaHealingHubPage,
  EmotionalIntelligenceHubPage,
  PersonalGrowthHubPage,
  InnerPeaceHubPage,
  HubsIndexPage,
  HealingJourneyHubPage,
  SelfCareHubPage,
  CopingSkillsHubPage,
  InnerWorkHubPage,
  BreathworkHubPage,
  JournalingHubPage,
  BodyMindHubPage,
  DailyPracticeHubPage,
  GratitudeHubPage,
  GratitudePractice,
  LearnHub,
  LearnGuides,
  LearnArticles,
  LearnGuideDetail,
  LearnArticleDetail,
  LearnLibraryIndex,
  LearnTopicPage,
  LearnConceptPage,
  LearnDownloads,
  BooksPage,
  ThoughtworkHubPage,
  LifePurposeHubPage,
  CommunicationHubPage,
  ForgivenessHubPage,
  EnergyManagementHubPage,
  HabitsHubPage,
  ConfidenceHubPage,
  AboutPage,
  FeaturesPage,
  HealingPage,
  WellbeingPage,
  MentalWellnessPage,
  SelfLoveCanonical,
  GrowthCanonical,
  MindfulnessCanonical,
  ResilienceCanonical,
  AnxietyCanonical,
  DepressionCanonical,
  TrustCenterPage,
  AITransparencyPage,
  FocusHubPage,
  SpiritualityHubPage,
  MotivationHubPage,
  AcceptanceHubPage,
  CreativityHubPage,
  SelfAwarenessHubPage,
  NervousSystemHubPage,
  PresenceHubPage,
  WisdomHubPage,
  SelfDiscoveryHubPage,
  TwelvePracticesPage,
  GuidedJournalingPage,
  InsightCardsPage,
  ProgressDashboardPage,
  WisdomSynthesisPage,
  CognitiveArchitecturePage,
  PhilosophicalInquiryPage,
  DailyWisdomOraclePage,
  SystemsThinkingPage,
  MetaLearningPage,
  ContentStudioPage,
  StudyVaultPage,
  EliteToolsDashboard,
  ContentAdminDashboard,
  CRMPage,
  DashboardOverview,
  AdminCommandCenter,
  AdminHealthDashboard,
  SocialDashboard,
  NarrativeOpsConsole,
  AdminSocial,
  SocialGenerator,
  SocialLibrary,
  SocialCalendar,
  SocialAnalytics,
  SocialHub,
  BillingViewer,
  Sessions,
  DeleteAccount,
  AccountProfile,
  AccountSecurity,
  AccountBilling,
  ValuesFinderPage,
  ValuesPage,
  AboutApproachPage,
  BoundariesPage,
  MovementSnacksPage,
  CoherenceLadderPage,
  PerceptionRefinementPage,
  NervousSystemFloodingPage,
  PermacultureWellnessPage,
  SelfWorthReflectionPage,
  Challenge,
  ChallengeDay,
  AlignmentPath,
  SystemMapPage,
  ReframePage,
  TwelveStepsPage,
  BehaviorChangePage,
  SavedLibrary,
  GentleProgressDashboard,
  TopicHubPage,
  PathwaysHome,
  GoalOnboarding,
  Favorites,
  ProgressStreaks,
  CalmPlan,
  ValuesToActions,
  ReflectionHistory,
  NotificationPreferences,
  SafetyPreferences,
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
  ContentStudioAdmin,
  SocialStudioAdmin,
  ContactMessages,
  NewsletterAdmin,
  FunnelAdmin,
  AdminPublishing,
  AdminPublishingToday,
  BlogDraftViewer,
  RevenueAdmin,
  Subscription,
  OrderHistory,
  PricingPage,
  PricingReal,
  EliteOnboarding,
  RefundHelp,
  LegalPage,
  SafetyCenter,
  SafetyPage,
  HealingLibraryPage,
  DataRetention,
  CommunityGuidelines,
  PublicRoadmap,
  CreatorProfile,
  PressKit,
  CourseCatalog,
  CourseDetail,
  WellnessGlossaryPage,
  PracticeLibrary,
  RolesPermissions,
  FeatureFlags,
  SystemAlerts,
  FeedbackAggregator,
  NarrativeDrafts,
  SecurityDashboard,
  AuditLogExplorer,
  EngagementDashboard,
  AdminUsers,
  AdminTools,
  UserProfile,
  WellnessGoals,
  MeditationPlayer,
  EmotionWheel,
  EmailDigest,
  AIPersonality,
  WeeklyReflection,
  Presence
} from "./routes/lazyRoutes.jsx";

const MMHBTermsPage = lazy(() => import("./pages/Terms"));
const PageNotFound = lazy(() => import("./pages/PageNotFound.jsx"));
const CalmingScenesPage = lazy(() => import("./pages/CalmingScenesPage.jsx"));
const OwnerCommandCenter = lazy(() => import("./pages/admin/OwnerCommandCenter.jsx"));

function ConfigRoute({ route }) {
  const routeKey = routeKeyFromRoute(route);
  return <AutopilotPage route={route} routeKey={routeKey} />;
}

function LoadingFallback() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-b from-background to-muted/30 page-entering">
      <div className="text-center space-y-6" role="status" aria-label="Loading page">
        <div className="relative mx-auto w-20 h-20">
          <svg
            viewBox="0 0 100 100"
            className="w-full h-full"
            style={{ animation: 'spin 8s linear infinite' }}
            aria-hidden="true"
          >
            <defs>
              <linearGradient id="loadingGradient" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#8fbf9f" />
                <stop offset="50%" stopColor="#d4af37" />
                <stop offset="100%" stopColor="#8fbf9f" />
              </linearGradient>
            </defs>
            {[0, 45, 90, 135, 180, 225, 270, 315].map((angle, i) => (
              <ellipse
                key={angle}
                cx="50"
                cy="50"
                rx="10"
                ry="24"
                fill="url(#loadingGradient)"
                fillOpacity={0.6 + (i % 3) * 0.1}
                transform={`rotate(${angle} 50 50) translate(0, -8)`}
              />
            ))}
            <circle cx="50" cy="50" r="8" fill="#d4af37" />
          </svg>
        </div>
        <div className="space-y-2">
          <p className="text-[#2f5d5d] dark:text-[#8fbf9f] font-medium font-serif">Preparing your space...</p>
          <p className="text-muted-foreground text-sm">A moment of peace is loading</p>
        </div>
      </div>
    </div>
  );
}

function ProtectedRoute({ children }) {
  return <RouteGuard><TermsAcceptanceGate>{children}</TermsAcceptanceGate></RouteGuard>;
}

function WellnessRoute({ children }) {
  return (
    <AgeConsentGate>
      <RouteGuard><TermsAcceptanceGate>{children}</TermsAcceptanceGate></RouteGuard>
    </AgeConsentGate>
  );
}

function PublicWellnessRoute({ children }) {
  return <AgeConsentGate>{children}</AgeConsentGate>;
}

function PageViewTracker() {
  usePageViewTracker();
  return null;
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ReducedMotionProvider>
      <AuthProvider>
        <PrivateHistoryProvider>
        <FeatureFlagProvider>
        <GamificationProvider>
        <EmotionProvider>
        <EmotionBackgroundProvider>
        <ResponsiveWrapper>
        <ReadingLevelProvider>
          <MMHBAvatarRuntimeProvider surfaceContext="buddy" defaultState="calmIdle">
          <ErrorBoundary>
            <PageViewTracker />
            <SkipToContent />
            {/* Phase 153: global navbar mount — single source of truth (TglpNavbar).
                Inline mounts removed from TalkTopics/SafetyPage/Newsletter/
                BlogIndex/BlogPost/BlogEditor to prevent double render.
                Phase 157: removed duplicate global <CanonicalNavbar /> that
                rendered a second sticky desktop navbar above TglpNavbar on
                every route. TglpNavbar is the single canonical navbar (mobile
                drawer + Tools from WELLNESS_HUB_TOOLS registry). */}
            <SafeBoundary label="Navbar">
              <TglpNavbar />
            </SafeBoundary>
            {/* v5.8.35 perf: ReturnLoop/MicroWinPrompt/WelcomeBackBanner are
                lazy now — wrap in Suspense so React doesn't throw "suspended
                outside of a Suspense boundary" on first hydration. */}
            <SafeBoundary label="ReturnLoop">
              <Suspense fallback={null}>
                <ReturnLoop />
              </Suspense>
            </SafeBoundary>
            <SafeBoundary label="MicroWinPrompt">
              <Suspense fallback={null}>
                <MicroWinPrompt />
              </Suspense>
            </SafeBoundary>
            <FunnelBeacon />
            <main id="main-content" tabIndex={-1}>
            <SafeBoundary label="Route">
            <Suspense fallback={<LoadingFallback />}>
            <Switch>
              <Route path="/account/private-history"><ProtectedRoute><PrivateHistoryPage /></ProtectedRoute></Route>
              {/* Landing & Public Pages */}
              <Route path="/">
                <CanvaLanding />
              </Route>
              {/* /home and /welcome are handled by server-side 301 redirects to "/" */}
              <Route path="/landing">{() => <ConfigRoute route="/landing" />}</Route>
              <Route path="/original-home">{() => <ConfigRoute route="/original-home" />}</Route>
              <Route path="/healing" component={HealingPage} />
              <Route path="/about" component={AboutPage} />
              <Route path="/about/approach" component={AboutApproachPage} />
              <Route path="/values" component={ValuesPage} />
              <Route path="/features" component={FeaturesPage} />
              {/* Testimonials hidden until real, consented member stories exist. */}
              <Route path="/testimonials">{() => <Redirect to="/" />}</Route>
              <Route path="/canva-landing" component={CanvaLanding} />
              <Route path="/lumi" component={MeetLumi} />
              <Route path="/meet-lumi">{() => <Redirect to="/lumi" />}</Route>
              <Route path="/start" component={Start} />
              <Route path="/pricing" component={PricingReal} />
              <Route path="/elite/onboarding"><ProtectedRoute><EliteOnboarding /></ProtectedRoute></Route>
              <Route path="/coming-soon">{() => <ComingSoon />}</Route>
              <Route path="/challenge" component={Challenge} />
              <Route path="/challenge/day/:dayNum" component={ChallengeDay} />

              {/* Auth Pages - Special Components */}
              <Route path="/login" component={Login} />
              <Route path="/login/callback" component={LoginCallback} />
              <Route path="/register" component={Register} />
              <Route path="/signup" component={Register} />
              <Route path="/signin" component={Login} />
              <Route path="/admin-login" component={AdminLogin} />
              <Route path="/sign-in" component={Login} />
              <Route path="/forgot-password" component={ForgotPassword} />
              <Route path="/reset-password" component={ResetPassword} />
              <Route path="/create-account" component={Register} />

              {/* Protected Core Routes - Special Components */}
              <Route path="/dashboard">
                <ProtectedRoute><DashboardOverview /></ProtectedRoute>
              </Route>
              <Route path="/today">
                <ProtectedRoute><DailyFlow /></ProtectedRoute>
              </Route>
              <Route path="/mood">
                <AgeConsentGate><MoodPage /></AgeConsentGate>
              </Route>
              <Route path="/state">
                <WellnessRoute><StatePage /></WellnessRoute>
              </Route>
              <Route path="/journal">
                <WellnessRoute><JournalPage /></WellnessRoute>
              </Route>
              <Route path="/chat">
                <WellnessRoute><AIChatPage /></WellnessRoute>
              </Route>
              <Route path="/ai-chat">
                <WellnessRoute><AIChatPage /></WellnessRoute>
              </Route>
              <Route path="/wellness-chat">
                <WellnessRoute><AIChatPage /></WellnessRoute>
              </Route>
              <Route path="/therapy">{() => <Redirect to="/wellness-chat" />}</Route>
              <Route path="/wellness-tools"><EducationalAckGate><ToolsPage /></EducationalAckGate></Route>
              <Route path="/therapy-tools">{() => <Redirect to="/wellness-tools" />}</Route>
              <Route path="/coach">
                <WellnessRoute><AIChatPage /></WellnessRoute>
              </Route>
              <Route path="/mentor">
                <WellnessRoute><AIChatPage /></WellnessRoute>
              </Route>
              <Route path="/sessions">
                <ProtectedRoute><ProgressDashboardPage /></ProtectedRoute>
              </Route>
              <Route path="/analytics">
                <ProtectedRoute><Analytics /></ProtectedRoute>
              </Route>
              <Route path="/crisis">
                <CrisisResources />
              </Route>
              <Route path="/settings">
                <ProtectedRoute><Settings /></ProtectedRoute>
              </Route>
              <Route path="/reminders">
                <ProtectedRoute><ReminderScheduler /></ProtectedRoute>
              </Route>
              <Route path="/voice-settings">
                <ProtectedRoute><VoiceSettings /></ProtectedRoute>
              </Route>
              <Route path="/library/saved">
                <ProtectedRoute><SavedLibrary /></ProtectedRoute>
              </Route>
              <Route path="/dashboard/progress">
                <ProtectedRoute><GentleProgressDashboard /></ProtectedRoute>
              </Route>
              <Route path="/gratitude">
                <WellnessRoute><GratitudePractice /></WellnessRoute>
              </Route>
              <Route path="/gratitude/hub">
                <WellnessRoute><GratitudeHubPage /></WellnessRoute>
              </Route>
              <Route path="/reflect">
                <WellnessRoute><DailyReflection /></WellnessRoute>
              </Route>
              <Route path="/daily-reflection">
                <WellnessRoute><DailyReflection /></WellnessRoute>
              </Route>
              <Route path="/reflections">
                <ProtectedRoute><ReflectionHistory /></ProtectedRoute>
              </Route>
              <Route path="/wellness">
                <WellnessRoute><Wellness /></WellnessRoute>
              </Route>
              <Route path="/discernment">
                <ProtectedRoute><EducationalAckGate><DiscernmentDashboard /></EducationalAckGate></ProtectedRoute>
              </Route>
              <Route path="/protocols">
                <ProtectedRoute><EducationalAckGate><ProtocolBrowser /></EducationalAckGate></ProtectedRoute>
              </Route>
              <Route path="/protocols/session/:id">
                <ProtectedRoute><EducationalAckGate><ProtocolSession /></EducationalAckGate></ProtectedRoute>
              </Route>
              <Route path="/biometrics">
                <ProtectedRoute><BiometricDashboard /></ProtectedRoute>
              </Route>
              <Route path="/admin/agents">
                <ProtectedRoute><AgentInteraction /></ProtectedRoute>
              </Route>
              <Route path="/presence"><Presence /></Route>
              <Route path="/affirmations">{() => <ConfigRoute route="/affirmations" />}</Route>
              <Route path="/wellness-dashboard">
                <WellnessRoute><WellnessDashboard /></WellnessRoute>
              </Route>
              {/* Public directories must precede the individual-tool wildcard. */}
              <Route path="/wellness-tools-hub"><WellnessToolsHub /></Route>
              <Route path="/tools/all"><ToolsIndex /></Route>
              <Route path="/tools/gad7"><EducationalAckGate><GAD7Assessment /></EducationalAckGate></Route>
              <Route path="/tools/phq9"><EducationalAckGate><PHQ9Assessment /></EducationalAckGate></Route>
              <Route path="/tools/distortion-checker"><EducationalAckGate><CognitiveDistortionChecker /></EducationalAckGate></Route>
              <Route path="/tools/manipulation-detector"><EducationalAckGate><ManipulationDetector /></EducationalAckGate></Route>
              <Route path="/tools/breath-pacer"><EducationalAckGate><BreathPacer /></EducationalAckGate></Route>
              <Route path="/tools/boundary-builder"><EducationalAckGate><BoundaryBuilderTool /></EducationalAckGate></Route>
              <Route path="/tools/sleep-quality-calculator"><EducationalAckGate><SleepQualityCalculator /></EducationalAckGate></Route>
              <Route path="/tools/nervous-system-check"><EducationalAckGate><NervousSystemCheck /></EducationalAckGate></Route>
              <Route path="/tools/breath"><EducationalAckGate><BreathTool /></EducationalAckGate></Route>
              <Route path="/tools/reframe"><EducationalAckGate><ReframePage /></EducationalAckGate></Route>
              <ToolRoutes path="/tools/*" WellnessRoute={WellnessRoute} ConfigRoute={ConfigRoute} />
              <HubRoutes path={/^\/(?:hubs(?:\/.*)?|explore\/(?:topics|pathways|search))\/?$/} WellnessRoute={WellnessRoute} ProtectedRoute={ProtectedRoute} />
              <Route path="/twelve-practices">
                <AgeConsentGate><TwelvePracticesPage /></AgeConsentGate>
              </Route>
              <Route path="/paths/12-practices">
                <AgeConsentGate><TwelvePracticesPage /></AgeConsentGate>
              </Route>
              {/* /premium showed sample (not real) charts and a separate Stripe pricing table.
                  One honest checkout: send it to /pricing. */}
              <Route path="/premium">{() => <Redirect to="/pricing" />}</Route>
              <Route path="/upgrade">{() => <Redirect to="/pricing" />}</Route>
              <Route path="/what-you-get">
                <ProtectedRoute><SubscriberBenefitsPage /></ProtectedRoute>
              </Route>
              <Route path="/onboarding">
                <ProtectedRoute><Onboarding /></ProtectedRoute>
              </Route>
              <Route path="/welcome"><OnboardingFlow /></Route>
              {/* Internal QA labs: only in local development. Public visitors go home. */}
              <Route path="/rig-lab">{import.meta.env.DEV ? <RigLab /> : <Redirect to="/" />}</Route>
              <Route path="/motion-lab">{import.meta.env.DEV ? <MotionLab /> : <Redirect to="/" />}</Route>
              <Route path="/profile">
                <ProtectedRoute><Profile /></ProtectedRoute>
              </Route>

              {/* Wellness Pages - Config Driven */}
              <Route path="/self-care">{() => <ConfigRoute route="/self-care" />}</Route>
              <Route path="/calming-scenes"><AgeConsentGate><Suspense fallback={<LoadingFallback />}><CalmingScenesPage /></Suspense></AgeConsentGate></Route>
              <Route path="/sleep-guide">{() => <ConfigRoute route="/sleep-guide" />}</Route>
              <Route path="/stress-response">{() => <ConfigRoute route="/stress-response" />}</Route>
              <Route path="/emotional-intelligence">{() => <ConfigRoute route="/emotional-intelligence" />}</Route>

              {/* Tools Route Aliases */}

              {/* Daily Practice & Routines Pages */}
              <Route path="/daily"><WellnessRoute><DailyPracticePage /></WellnessRoute></Route>
              <Route path="/practice"><WellnessRoute><DailyPracticePage /></WellnessRoute></Route>
              <Route path="/exercises"><WellnessRoute><DailyPracticePage /></WellnessRoute></Route>
              <Route path="/activities"><WellnessRoute><DailyPracticePage /></WellnessRoute></Route>
              <Route path="/routines"><WellnessRoute><RoutinesPage /></WellnessRoute></Route>
              <Route path="/habits"><WellnessRoute><RoutinesPage /></WellnessRoute></Route>
              <Route path="/growth"><WellnessRoute><GrowthCanonical /></WellnessRoute></Route>
              <Route path="/peacescape"><PublicWellnessRoute><PeacescapePage /></PublicWellnessRoute></Route>
              <Route path="/recovery"><WellnessRoute><RecoveryPage /></WellnessRoute></Route>
              <Route path="/reflection"><WellnessRoute><ReflectionPage /></WellnessRoute></Route>
              <Route path="/prompts"><WellnessRoute><JournalPage /></WellnessRoute></Route>
              <Route path="/anxiety" component={AnxietyCanonical} />
              <Route path="/depression"><WellnessRoute><DepressionCanonical /></WellnessRoute></Route>
              <Route path="/calm">{() => <ConfigRoute route="/meditation" />}</Route>
              <Route path="/stress">{() => <ConfigRoute route="/breathing" />}</Route>
              <Route path="/relax"><AgeConsentGate><Suspense fallback={<LoadingFallback />}><CalmingScenesPage /></Suspense></AgeConsentGate></Route>
              <Route path="/emotions"><WellnessRoute><Suspense fallback={<div>Loading...</div>}><EmotionalIntelligenceHubPage /></Suspense></WellnessRoute></Route>
              <Route path="/feelings"><WellnessRoute><MoodPage /></WellnessRoute></Route>
              <Route path="/trauma"><WellnessRoute><RecoveryPage /></WellnessRoute></Route>
              <Route path="/love"><WellnessRoute><SelfLovePage /></WellnessRoute></Route>
              <Route path="/hope"><WellnessRoute><GrowthPage /></WellnessRoute></Route>
              <Route path="/mindset"><WellnessRoute><GrowthPage /></WellnessRoute></Route>
              <Route path="/sleep"><AgeConsentGate><Suspense fallback={<LoadingFallback />}><CalmingScenesPage /></Suspense></AgeConsentGate></Route>
              <Route path="/rest"><AgeConsentGate><Suspense fallback={<LoadingFallback />}><CalmingScenesPage /></Suspense></AgeConsentGate></Route>
              <Route path="/focus">{() => <ConfigRoute route="/meditation" />}</Route>
              <Route path="/clarity">{() => <ConfigRoute route="/meditation" />}</Route>
              <Route path="/strength"><WellnessRoute><GrowthPage /></WellnessRoute></Route>
              <Route path="/courage"><WellnessRoute><GrowthPage /></WellnessRoute></Route>
              <Route path="/acceptance"><WellnessRoute><RecoveryPage /></WellnessRoute></Route>
              <Route path="/forgiveness"><WellnessRoute><RecoveryPage /></WellnessRoute></Route>
              <Route path="/motivation"><WellnessRoute><GrowthPage /></WellnessRoute></Route>
              <Route path="/purpose"><WellnessRoute><GrowthPage /></WellnessRoute></Route>
              <Route path="/balance">{() => <ConfigRoute route="/self-care" />}</Route>
              <Route path="/energy">{() => <ConfigRoute route="/body-wellness" />}</Route>
              <Route path="/happiness"><WellnessRoute><GrowthPage /></WellnessRoute></Route>
              <Route path="/joy"><WellnessRoute><GrowthPage /></WellnessRoute></Route>
              <Route path="/peace-of-mind">{() => <ConfigRoute route="/meditation" />}</Route>
              <Route path="/inner-peace">{() => <ConfigRoute route="/meditation" />}</Route>
              <Route path="/body">{() => <ConfigRoute route="/body-wellness" />}</Route>
              <Route path="/soul"><WellnessRoute><RecoveryPage /></WellnessRoute></Route>
              <Route path="/mental-health"><WellnessRoute><RecoveryPage /></WellnessRoute></Route>
              <Route path="/self-help">{() => <ConfigRoute route="/self-care" />}</Route>
              <Route path="/self-improvement"><WellnessRoute><GrowthPage /></WellnessRoute></Route>
              <Route path="/personal-growth"><WellnessRoute><GrowthPage /></WellnessRoute></Route>
              <Route path="/emotional"><WellnessRoute><MoodPage /></WellnessRoute></Route>
              <Route path="/coping">{() => <ConfigRoute route="/breathing" />}</Route>
              <Route path="/nervous-system">{() => <ConfigRoute route="/grounding" />}</Route>
              <Route path="/triggers"><WellnessRoute><RecoveryPage /></WellnessRoute></Route>
              <Route path="/worry">{() => <ConfigRoute route="/breathing" />}</Route>
              <Route path="/overthinking">{() => <ConfigRoute route="/meditation" />}</Route>
              <Route path="/relaxation">{() => <ConfigRoute route="/meditation" />}</Route>
              <Route path="/serenity">{() => <ConfigRoute route="/meditation" />}</Route>
              <Route path="/peace">{() => <ConfigRoute route="/meditation" />}</Route>
              <Route path="/tranquility">{() => <ConfigRoute route="/meditation" />}</Route>
              <Route path="/ptsd"><WellnessRoute><RecoveryPage /></WellnessRoute></Route>
              <Route path="/grief"><WellnessRoute><RecoveryPage /></WellnessRoute></Route>
              <Route path="/loss"><WellnessRoute><RecoveryPage /></WellnessRoute></Route>
              <Route path="/sadness"><WellnessRoute><MoodPage /></WellnessRoute></Route>
              <Route path="/anger">{() => <ConfigRoute route="/breathing" />}</Route>
              <Route path="/fear">{() => <ConfigRoute route="/grounding" />}</Route>
              <Route path="/shame"><WellnessRoute><RecoveryPage /></WellnessRoute></Route>
              <Route path="/guilt"><WellnessRoute><RecoveryPage /></WellnessRoute></Route>
              <Route path="/loneliness"><WellnessRoute><SelfLovePage /></WellnessRoute></Route>
              <Route path="/isolation"><WellnessRoute><SelfLovePage /></WellnessRoute></Route>
              <Route path="/self-love"><WellnessRoute><SelfLoveCanonical /></WellnessRoute></Route>
              <Route path="/counseling">{() => <ConfigRoute route="/healing" />}</Route>
              <Route path="/wellbeing" component={WellbeingPage} />
              <Route path="/well-being">{() => <ConfigRoute route="/healing" />}</Route>
              <Route path="/mental-wellness" component={MentalWellnessPage} />
              <Route path="/emotional-health"><WellnessRoute><MoodPage /></WellnessRoute></Route>
              <Route path="/trust" component={TrustCenterPage} />
              <Route path="/ai-transparency" component={AITransparencyPage} />
              <Route path="/compassion"><WellnessRoute><SelfLovePage /></WellnessRoute></Route>
              <Route path="/patience"><WellnessRoute><GrowthPage /></WellnessRoute></Route>
              <Route path="/kindness"><WellnessRoute><SelfLovePage /></WellnessRoute></Route>
              
              <Route path="/awareness"><WellnessRoute><DailyPracticePage /></WellnessRoute></Route>
              <Route path="/connection"><WellnessRoute><SelfLovePage /></WellnessRoute></Route>
              <Route path="/relationships"><WellnessRoute><SelfLovePage /></WellnessRoute></Route>
              <Route path="/intimacy"><WellnessRoute><RecoveryPage /></WellnessRoute></Route>
              <Route path="/attachment"><WellnessRoute><RecoveryPage /></WellnessRoute></Route>
              <Route path="/addiction"><WellnessRoute><RecoveryPage /></WellnessRoute></Route>
              <Route path="/self-esteem"><WellnessRoute><SelfLovePage /></WellnessRoute></Route>
              <Route path="/confidence"><WellnessRoute><GrowthPage /></WellnessRoute></Route>
              <Route path="/boundaries"><WellnessRoute><SelfLovePage /></WellnessRoute></Route>
              <Route path="/empowerment"><WellnessRoute><GrowthPage /></WellnessRoute></Route>
              <Route path="/mental">{() => <ConfigRoute route="/healing" />}</Route>
              <Route path="/spiritual">{() => <ConfigRoute route="/meditation" />}</Route>
              <Route path="/spiritual-wellness">{() => <ConfigRoute route="/meditation" />}</Route>
              <Route path="/mind">{() => <ConfigRoute route="/meditation" />}</Route>
              <Route path="/yoga">{() => <ConfigRoute route="/grounding" />}</Route>
              <Route path="/exercise">{() => <ConfigRoute route="/grounding" />}</Route>
              <Route path="/movement">{() => <ConfigRoute route="/grounding" />}</Route>
              <Route path="/fitness">{() => <ConfigRoute route="/grounding" />}</Route>
              <Route path="/nutrition">{() => <ConfigRoute route="/healing" />}</Route>
              <Route path="/guide">{() => <ConfigRoute route="/healing" />}</Route>
              <Route path="/science">{() => <ConfigRoute route="/research" />}</Route>
              <Route path="/studies">{() => <ConfigRoute route="/research" />}</Route>
              <Route path="/evidence">{() => <ConfigRoute route="/research" />}</Route>
              <Route path="/materials">{() => <ConfigRoute route="/learn" />}</Route>
              <Route path="/videos">{() => <ConfigRoute route="/learn" />}</Route>
              <Route path="/podcasts">{() => <ConfigRoute route="/learn" />}</Route>
              <Route path="/ebooks">{() => <ConfigRoute route="/learn" />}</Route>
              <Route path="/webinars">{() => <ConfigRoute route="/learn" />}</Route>
              <Route path="/events">{() => <ConfigRoute route="/community" />}</Route>
              <Route path="/calendar">{() => <ConfigRoute route="/dashboard" />}</Route>
              <Route path="/feedback">{() => <ConfigRoute route="/contact" />}</Route>
              <Route path="/reviews">{() => <Redirect to="/" />}</Route>
              <Route path="/partners">{() => <ConfigRoute route="/about" />}</Route>
              <Route path="/sponsorship">{() => <ConfigRoute route="/about" />}</Route>
              <Route path="/careers">{() => <ConfigRoute route="/about" />}</Route>
              <Route path="/team">{() => <ConfigRoute route="/about" />}</Route>
              <Route path="/mobile">{() => <ConfigRoute route="/features" />}</Route>
              <Route path="/newsletter" component={lazy(() => import("./pages/Newsletter.jsx"))} />
              <Route path="/app">{() => <ConfigRoute route="/features" />}</Route>
              <Route path="/download">{() => <ConfigRoute route="/features" />}</Route>
              <Route path="/store">{() => <ConfigRoute route="/pricing" />}</Route>
              <Route path="/shop">{() => <ConfigRoute route="/pricing" />}</Route>
              <Route path="/coaching">{() => <ConfigRoute route="/chat" />}</Route>
              <Route path="/mentoring">{() => <ConfigRoute route="/chat" />}</Route>
              <Route path="/retreats">{() => <Redirect to="/courses" />}</Route>
              <Route path="/services">{() => <ConfigRoute route="/features" />}</Route>
              <Route path="/schedule">{() => <ConfigRoute route="/dashboard" />}</Route>
              <Route path="/booking">{() => <ConfigRoute route="/dashboard" />}</Route>
              <Route path="/webinar">{() => <Redirect to="/courses" />}</Route>
              <Route path="/ebook">{() => <ConfigRoute route="/learn" />}</Route>
              <Route path="/podcast">{() => <ConfigRoute route="/learn" />}</Route>
              <Route path="/membership">{() => <ConfigRoute route="/pricing" />}</Route>
              <Route path="/subscription">{() => <ConfigRoute route="/pricing" />}</Route>
              <Route path="/video">{() => <ConfigRoute route="/learn" />}</Route>
              <Route path="/free">{() => <ConfigRoute route="/pricing" />}</Route>
              <Route path="/trial">{() => <ConfigRoute route="/pricing" />}</Route>
              <Route path="/demo">{() => <ConfigRoute route="/features" />}</Route>
              <Route path="/group">{() => <Redirect to="/community" />}</Route>
              <Route path="/groups">{() => <Redirect to="/community" />}</Route>
              <Route path="/event">{() => <Redirect to="/events" />}</Route>
              <Route path="/updates">{() => <Redirect to="/news" />}</Route>
              <Route path="/partner">{() => <Redirect to="/partners" />}</Route>
              <Route path="/affiliate">{() => <Redirect to="/partners" />}</Route>
              <Route path="/affiliates">{() => <Redirect to="/partners" />}</Route>
              <Route path="/career">{() => <Redirect to="/careers" />}</Route>
              <Route path="/job">{() => <Redirect to="/careers" />}</Route>
              <Route path="/jobs">{() => <Redirect to="/careers" />}</Route>
              <Route path="/ios">{() => <ConfigRoute route="/features" />}</Route>
              <Route path="/android">{() => <ConfigRoute route="/features" />}</Route>
              <Route path="/book">{() => <ConfigRoute route="/learn" />}</Route>
              <Route path="/audio">{() => <Redirect to="/meditation" />}</Route>
              <Route path="/music">{() => <Redirect to="/meditation" />}</Route>
              <Route path="/sounds">{() => <Redirect to="/meditation" />}</Route>
              <Route path="/service">{() => <Redirect to="/services" />}</Route>
              <Route path="/retreat">{() => <Redirect to="/retreats" />}</Route>
              <Route path="/plans">{() => <Redirect to="/pricing" />}</Route>
              <Route path="/plan">{() => <Redirect to="/pricing" />}</Route>
              <Route path="/resource">{() => <Redirect to="/resources" />}</Route>
              <Route path="/tool">{() => <Redirect to="/tools" />}</Route>
              <Route path="/course">{() => <Redirect to="/courses" />}</Route>
              <Route path="/account">{() => <Redirect to="/settings" />}</Route>
              <Route path="/lesson">{() => <Redirect to="/learn" />}</Route>
              <Route path="/session">{() => <Redirect to="/meditation" />}</Route>
              <Route path="/program">{() => <Redirect to="/courses" />}</Route>
              <AliasRedirectRoutes path={/^(?:\/subscribe|\/article|\/posts|\/breathwork|\/meditate|\/affirmation|\/timer|\/activity|\/prompt|\/story|\/stories|\/track|\/tracker|\/tracking|\/log|\/challenges|\/therapist|\/donate|\/logs|\/tutorial|\/class|\/classes|\/selfcare|\/selflove|\/innerchild|\/quotes|\/heal|\/mentalhealth|\/ground|\/routine|\/explore|\/discover|\/toolkit|\/breathe|\/technique|\/techniques|\/selfworth|\/emotion|\/topics|\/talk|\/conversations|\/discussion|\/find|\/search|\/guidance|\/healing-tools|\/my-journey|\/media|\/downloads|\/user|\/apps|\/appointment|\/test|\/begin|\/join|\/worksheets|\/meditations|\/appointments|\/members|\/member|\/log-in|\/contact-us|\/about-us|\/faqs|\/getting-started|\/how-it-works|\/sitemap|\/my-profile|\/my-account|\/my-settings|\/preferences|\/logout|\/signout|\/sign-out)\/?$/i} />
              <ConfigUtilityRoutes path={/^(?:\/billing|\/overview|\/breathing|\/grounding|\/meditation|\/mindfulness)\/?$/i} ConfigRoute={ConfigRoute} MindfulnessCanonical={MindfulnessCanonical} />
              <Route path="/log-out">{() => <Redirect to="/login" />}</Route>
              <Route path="/products">{() => <Redirect to="/features" />}</Route>
              <Route path="/index">{() => <Redirect to="/" />}</Route>
              <Route path="/main">{() => <Redirect to="/" />}</Route>
              <Route path="/intro">{() => <Redirect to="/onboarding" />}</Route>
              <Route path="/checkin"><EducationalAckGate><CheckIn /></EducationalAckGate></Route>
              <Route path="/check-in">{() => <Redirect to="/checkin" />}</Route>
              <Route path="/workbooks">{() => <Redirect to="/practices" />}</Route>
              <Route path="/templates">{() => <Redirect to="/practices" />}</Route>
              <Route path="/notifications">{() => <Redirect to="/dashboard" />}</Route>
              <Route path="/inbox">{() => <Redirect to="/dashboard" />}</Route>
              <Route path="/messages">{() => <Redirect to="/chat" />}</Route>
              <Route path="/alerts">{() => <Redirect to="/dashboard" />}</Route>
              <Route path="/cart">{() => <Redirect to="/pricing" />}</Route>
              <Route path="/treatment">{() => <Redirect to="/healing" />}</Route>
              <Route path="/discussions">{() => <Redirect to="/community" />}</Route>
              <Route path="/reports">{() => <Redirect to="/progress" />}</Route>
              <Route path="/history">{() => <Redirect to="/journal" />}</Route>
              <Route path="/favorites">{() => <Redirect to="/dashboard" />}</Route>
              <Route path="/bookmarks">{() => <Redirect to="/dashboard" />}</Route>
              <Route path="/saved">{() => <Redirect to="/dashboard" />}</Route>
              <Route path="/collections">{() => <Redirect to="/learn" />}</Route>
              <Route path="/feed">{() => <Redirect to="/community" />}</Route>
              <Route path="/playlist">{() => <Redirect to="/meditation" />}</Route>
              <Route path="/playlists">{() => <Redirect to="/meditation" />}</Route>
              <Route path="/testimonial">{() => <Redirect to="/reviews" />}</Route>
              <Route path="/review">{() => <Redirect to="/reviews" />}</Route>
              <Route path="/creators">{() => <Redirect to="/about" />}</Route>
              <Route path="/experts">{() => <Redirect to="/about" />}</Route>
              <Route path="/tasks">{() => <Redirect to="/dashboard" />}</Route>
              <Route path="/notes">{() => <Redirect to="/journal" />}</Route>
              <Route path="/sponsor">{() => <Redirect to="/about" />}</Route>
              <Route path="/archive">{() => <Redirect to="/learn" />}</Route>
              <Route path="/episode">{() => <Redirect to="/learn" />}</Route>
              <Route path="/episodes">{() => <Redirect to="/learn" />}</Route>
              <Route path="/series">{() => <Redirect to="/courses" />}</Route>
              <Route path="/programs">{() => <Redirect to="/courses" />}</Route>
              <Route path="/meetups">{() => <Redirect to="/community" />}</Route>
              <Route path="/live">{() => <Redirect to="/community" />}</Route>
              <Route path="/seminar">{() => <Redirect to="/courses" />}</Route>
              <Route path="/seminars">{() => <Redirect to="/courses" />}</Route>
              <Route path="/inspire">{() => <Redirect to="/affirmation" />}</Route>
              <Route path="/inspiration">{() => <Redirect to="/affirmation" />}</Route>
              <Route path="/motivated">{() => <Redirect to="/motivation" />}</Route>
              <Route path="/mantras">{() => <Redirect to="/affirmation" />}</Route>
              <Route path="/mantra">{() => <Redirect to="/affirmation" />}</Route>
              <Route path="/sound">{() => <Redirect to="/meditation" />}</Route>
              <Route path="/transform">{() => <Redirect to="/growth" />}</Route>
              <Route path="/improve">{() => <Redirect to="/growth" />}</Route>
              <Route path="/change">{() => <Redirect to="/growth" />}</Route>
              <Route path="/spirit">{() => <Redirect to="/spiritual" />}</Route>
              <Route path="/sad">{() => <Redirect to="/sadness" />}</Route>
              <Route path="/happy">{() => <Redirect to="/joy" />}</Route>
              <Route path="/lonely">{() => <Redirect to="/loneliness" />}</Route>
              <Route path="/stressed">{() => <Redirect to="/stress" />}</Route>
              <Route path="/tired">{() => <Redirect to="/rest" />}</Route>
              <Route path="/overwhelmed">{() => <Redirect to="/stress" />}</Route>
              <Route path="/anxious">{() => <Redirect to="/anxiety" />}</Route>
              <Route path="/nervous">{() => <Redirect to="/anxiety" />}</Route>
              <Route path="/upset">{() => <Redirect to="/anger" />}</Route>
              <Route path="/hurt">{() => <Redirect to="/healing" />}</Route>
              <Route path="/frustrated">{() => <Redirect to="/anger" />}</Route>
              <Route path="/depressed">{() => <Redirect to="/depression" />}</Route>
              <Route path="/wellness-journey">{() => <Redirect to="/healing-journey" />}</Route>
              <Route path="/my-healing">{() => <Redirect to="/healing-journey" />}</Route>
              <Route path="/assistance">{() => <Redirect to="/support" />}</Route>
              <Route path="/toolbox">{() => <Redirect to="/tools" />}</Route>
              <Route path="/calm-down">{() => <Redirect to="/calm" />}</Route>
              <Route path="/grounded">{() => <Redirect to="/grounding" />}</Route>
              <Route path="/grateful">{() => <Redirect to="/gratitude" />}</Route>
              <Route path="/peaceful">{() => <Redirect to="/peace" />}</Route>
              <Route path="/insomnia">{() => <Redirect to="/sleep" />}</Route>
              <Route path="/safe">{() => <Redirect to="/safety" />}</Route>
              <Route path="/secure">{() => <Redirect to="/safety" />}</Route>
              <Route path="/hopeful">{() => <Redirect to="/hope" />}</Route>
              <Route path="/strong">{() => <Redirect to="/strength" />}</Route>
              <Route path="/present">{() => <Redirect to="/mindfulness" />}</Route>
              <Route path="/moment">{() => <Redirect to="/mindfulness" />}</Route>
              <Route path="/now">{() => <Redirect to="/mindfulness" />}</Route>
              <Route path="/connect">{() => <Redirect to="/connection" />}</Route>
              <Route path="/belong">{() => <Redirect to="/community" />}</Route>
              <Route path="/belonging">{() => <Redirect to="/community" />}</Route>
              <Route path="/forgive">{() => <Redirect to="/forgiveness" />}</Route>
              <Route path="/forgiving">{() => <Redirect to="/forgiveness" />}</Route>
              <Route path="/accept">{() => <Redirect to="/acceptance" />}</Route>
              <Route path="/accepting">{() => <Redirect to="/acceptance" />}</Route>
              <Route path="/loving">{() => <Redirect to="/self-love" />}</Route>
              <Route path="/kind">{() => <Redirect to="/kindness" />}</Route>
              <Route path="/tender">{() => <Redirect to="/compassion" />}</Route>
              <Route path="/gentle">{() => <Redirect to="/self-care" />}</Route>
              <Route path="/soft">{() => <Redirect to="/compassion" />}</Route>
              <Route path="/warm">{() => <Redirect to="/love" />}</Route>
              <Route path="/caring">{() => <Redirect to="/self-care" />}</Route>
              <Route path="/understanding">{() => <Redirect to="/compassion" />}</Route>
              <Route path="/supportive">{() => <Redirect to="/support" />}</Route>
              <Route path="/fulfilled">{() => <Redirect to="/purpose" />}</Route>
              <Route path="/uplifting">{() => <Redirect to="/hope" />}</Route>
              <Route path="/fearless">{() => <Redirect to="/courage" />}</Route>
              <Route path="/still">{() => <Redirect to="/meditation" />}</Route>
              <Route path="/vitality">{() => <Redirect to="/energy" />}</Route>
              <Route path="/blossoming">{() => <Redirect to="/growth" />}</Route>
              <Route path="/integrated">{() => <Redirect to="/balance" />}</Route>
              <Route path="/unified">{() => <Redirect to="/balance" />}</Route>
              <Route path="/harmonize">{() => <Redirect to="/balance" />}</Route>
              <Route path="/essence">{() => <Redirect to="/purpose" />}</Route>
              <Route path="/inner">{() => <Redirect to="/self-worth" />}</Route>
              <Route path="/core">{() => <Redirect to="/self-worth" />}</Route>
              <Route path="/depths">{() => <Redirect to="/reflection" />}</Route>
              <Route path="/within">{() => <Redirect to="/self-worth" />}</Route>
              <Route path="/emerge">{() => <Redirect to="/growth" />}</Route>
              <Route path="/unfold">{() => <Redirect to="/growth" />}</Route>
              <Route path="/rise">{() => <Redirect to="/resilience" />}</Route>
              <Route path="/expand">{() => <Redirect to="/growth" />}</Route>
              <Route path="/deepen">{() => <Redirect to="/reflection" />}</Route>
              <Route path="/strengthen">{() => <Redirect to="/resilience" />}</Route>
              <Route path="/nourish">{() => <Redirect to="/self-care" />}</Route>
              <Route path="/sustain">{() => <Redirect to="/resilience" />}</Route>
              <Route path="/cultivate">{() => <Redirect to="/growth" />}</Route>
              <Route path="/embody">{() => <Redirect to="/presence" />}</Route>
              <Route path="/embrace">{() => <Redirect to="/acceptance" />}</Route>
              <Route path="/embark">{() => <Redirect to="/onboarding" />}</Route>
              <Route path="/honor">{() => <Redirect to="/self-worth" />}</Route>
              <Route path="/cherish">{() => <Redirect to="/self-love" />}</Route>
              <Route path="/treasure">{() => <Redirect to="/gratitude" />}</Route>
              <Route path="/sacred">{() => <Redirect to="/spiritual" />}</Route>
              <Route path="/devotion">{() => <Redirect to="/self-love" />}</Route>
              <Route path="/liberation">{() => <Redirect to="/freedom" />}</Route>
              <Route path="/renewal">{() => <Redirect to="/healing" />}</Route>
              <Route path="/rebirth">{() => <Redirect to="/healing" />}</Route>
              <Route path="/restore">{() => <Redirect to="/healing" />}</Route>
              <Route path="/reclaim">{() => <Redirect to="/self-worth" />}</Route>
              <Route path="/rediscover">{() => <Redirect to="/self-discovery" />}</Route>
              <Route path="/reawaken">{() => <Redirect to="/awareness" />}</Route>
              <Route path="/reconnect">{() => <Redirect to="/connection" />}</Route>
              <Route path="/rebuild">{() => <Redirect to="/resilience" />}</Route>
              <Route path="/revive">{() => <Redirect to="/healing" />}</Route>
              <Route path="/rebalance">{() => <Redirect to="/balance" />}</Route>
              <Route path="/reinvent">{() => <Redirect to="/growth" />}</Route>
              <Route path="/prosper">{() => <Redirect to="/gratitude" />}</Route>
              <Route path="/excel">{() => <Redirect to="/growth" />}</Route>
              <Route path="/blossom">{() => <Redirect to="/growth" />}</Route>
              <Route path="/ascend">{() => <Redirect to="/growth" />}</Route>
              <Route path="/soar">{() => <Redirect to="/growth" />}</Route>
              <Route path="/shine">{() => <Redirect to="/joy" />}</Route>
              <Route path="/glow">{() => <Redirect to="/joy" />}</Route>
              <Route path="/radiate">{() => <Redirect to="/joy" />}</Route>
              <Route path="/illuminate">{() => <Redirect to="/awareness" />}</Route>
              <Route path="/uplift">{() => <Redirect to="/joy" />}</Route>
              <Route path="/encourage">{() => <Redirect to="/support" />}</Route>
              <Route path="/motivate">{() => <Redirect to="/growth" />}</Route>
              <Route path="/appreciate">{() => <Redirect to="/gratitude" />}</Route>
              <Route path="/celebrate">{() => <Redirect to="/joy" />}</Route>
              <Route path="/affirm">{() => <Redirect to="/affirmations" />}</Route>
              <Route path="/validate">{() => <Redirect to="/self-worth" />}</Route>
              <Route path="/renew">{() => <Redirect to="/healing" />}</Route>
              <Route path="/refresh">{() => <Redirect to="/rest" />}</Route>
              <Route path="/recharge">{() => <Redirect to="/rest" />}</Route>
              <Route path="/recover">{() => <Redirect to="/healing" />}</Route>
              <Route path="/center">{() => <Redirect to="/grounding" />}</Route>
              <Route path="/anchor">{() => <Redirect to="/grounding" />}</Route>
              <Route path="/feel">{() => <Redirect to="/emotions" />}</Route>
              <Route path="/listen">{() => <Redirect to="/awareness" />}</Route>
              <Route path="/witness">{() => <Redirect to="/awareness" />}</Route>
              <Route path="/acknowledge">{() => <Redirect to="/acceptance" />}</Route>
              <Route path="/let-go">{() => <Redirect to="/release" />}</Route>
              <Route path="/protect">{() => <Redirect to="/boundaries" />}</Route>
              <Route path="/shield">{() => <Redirect to="/boundaries" />}</Route>
              <Route path="/patient">{() => <Redirect to="/patience" />}</Route>
              <Route path="/thankful">{() => <Redirect to="/gratitude" />}</Route>
              <Route path="/thanks">{() => <Redirect to="/gratitude" />}</Route>
              <Route path="/worth">{() => <Redirect to="/self-worth" />}</Route>
              <Route path="/worthy">{() => <Redirect to="/self-worth" />}</Route>
              <Route path="/valued">{() => <Redirect to="/self-worth" />}</Route>
              <Route path="/brave">{() => <Redirect to="/courage" />}</Route>
              <Route path="/courageous">{() => <Redirect to="/courage" />}</Route>
              <Route path="/empowered">{() => <Redirect to="/empowerment" />}</Route>
              <Route path="/empower">{() => <Redirect to="/empowerment" />}</Route>
              <Route path="/authentic">{() => <Redirect to="/self-love" />}</Route>
              <Route path="/authenticity">{() => <Redirect to="/self-love" />}</Route>
              <Route path="/genuine">{() => <Redirect to="/self-love" />}</Route>
              <Route path="/mindful">{() => <Redirect to="/mindfulness" />}</Route>
              <Route path="/aware">{() => <Redirect to="/awareness" />}</Route>
              <Route path="/centered">{() => <Redirect to="/grounding" />}</Route>
              <Route path="/balanced">{() => <Redirect to="/balance" />}</Route>
              <Route path="/nurture">{() => <Redirect to="/self-care" />}</Route>
              <Route path="/nurtured">{() => <Redirect to="/self-care" />}</Route>
              <Route path="/nurturing">{() => <Redirect to="/self-care" />}</Route>
              <Route path="/relaxed">{() => <Redirect to="/relax" />}</Route>
              <Route path="/calming">{() => <Redirect to="/calm" />}</Route>
              <Route path="/soothing">{() => <Redirect to="/calm" />}</Route>
              <Route path="/soothe">{() => <Redirect to="/calm" />}</Route>
              <Route path="/tranquil">{() => <Redirect to="/peace" />}</Route>
              <Route path="/serene">{() => <Redirect to="/peace" />}</Route>
              <Route path="/inspired">{() => <Redirect to="/inspire" />}</Route>
              <Route path="/inspiring">{() => <Redirect to="/inspire" />}</Route>
              <Route path="/motivating">{() => <Redirect to="/motivation" />}</Route>
              <Route path="/resilient">{() => <Redirect to="/resilience" />}</Route>
              <Route path="/confident">{() => <Redirect to="/confidence" />}</Route>
              <Route path="/supported">{() => <Redirect to="/support" />}</Route>
              <Route path="/cherished">{() => <Redirect to="/self-love" />}</Route>
              <Route path="/treasured">{() => <Redirect to="/self-worth" />}</Route>
              <Route path="/blessed">{() => <Redirect to="/gratitude" />}</Route>
              <Route path="/whole">{() => <Redirect to="/wholeness" />}</Route>
              <Route path="/complete">{() => <Redirect to="/wholeness" />}</Route>
              <Route path="/connected">{() => <Redirect to="/connection" />}</Route>
              <Route path="/restored">{() => <Redirect to="/rest" />}</Route>
              <Route path="/renewed">{() => <Redirect to="/rest" />}</Route>
              <Route path="/refreshed">{() => <Redirect to="/rest" />}</Route>
              <Route path="/liberated">{() => <Redirect to="/empowerment" />}</Route>
              <Route path="/freedom">{() => <Redirect to="/empowerment" />}</Route>
              <Route path="/clear">{() => <Redirect to="/clarity" />}</Route>
              <Route path="/focused">{() => <Redirect to="/focus" />}</Route>
              <Route path="/stable">{() => <Redirect to="/grounding" />}</Route>
              <Route path="/steady">{() => <Redirect to="/grounding" />}</Route>
              <Route path="/protected">{() => <Redirect to="/safety" />}</Route>
              <Route path="/embraced">{() => <Redirect to="/self-love" />}</Route>
              <Route path="/accepted">{() => <Redirect to="/acceptance" />}</Route>
              <Route path="/understood">{() => <Redirect to="/acceptance" />}</Route>
              <Route path="/validated">{() => <Redirect to="/self-worth" />}</Route>
              <Route path="/seen">{() => <Redirect to="/self-worth" />}</Route>
              <Route path="/heard">{() => <Redirect to="/support" />}</Route>
              <Route path="/held">{() => <Redirect to="/self-love" />}</Route>
              <Route path="/uplifted">{() => <Redirect to="/joy" />}</Route>
              <Route path="/lifted">{() => <Redirect to="/joy" />}</Route>
              <Route path="/elevated">{() => <Redirect to="/growth" />}</Route>
              <Route path="/rising">{() => <Redirect to="/growth" />}</Route>
              <Route path="/blooming">{() => <Redirect to="/growth" />}</Route>
              <Route path="/flourishing">{() => <Redirect to="/growth" />}</Route>
              <Route path="/thriving">{() => <Redirect to="/growth" />}</Route>
              <Route path="/growing">{() => <Redirect to="/growth" />}</Route>
              <Route path="/transforming">{() => <Redirect to="/growth" />}</Route>
              <Route path="/awakening">{() => <Redirect to="/spiritual" />}</Route>
              <Route path="/alive">{() => <Redirect to="/joy" />}</Route>
              <Route path="/stillness">{() => <Redirect to="/meditation" />}</Route>
              <Route path="/consciousness">{() => <Redirect to="/mindfulness" />}</Route>
              <Route path="/inner-self">{() => <Redirect to="/self-discovery" />}</Route>
              <Route path="/inner-work">{() => <Redirect to="/growth" />}</Route>
              <Route path="/shadow-work">{() => <Redirect to="/healing" />}</Route>
              <Route path="/higher-self">{() => <Redirect to="/spiritual" />}</Route>
              <Route path="/ego">{() => <Redirect to="/self-discovery" />}</Route>
              <Route path="/subconscious">{() => <Redirect to="/mindfulness" />}</Route>
              <Route path="/unconscious">{() => <Redirect to="/mindfulness" />}</Route>
              <Route path="/psyche">{() => <Redirect to="/self-discovery" />}</Route>
              <Route path="/heart">{() => <Redirect to="/self-love" />}</Route>
              <Route path="/intuition">{() => <Redirect to="/mindfulness" />}</Route>
              <Route path="/instinct">{() => <Redirect to="/mindfulness" />}</Route>
              <Route path="/feeling">{() => <Redirect to="/emotions" />}</Route>
              <Route path="/thoughts">{() => <Redirect to="/mindfulness" />}</Route>
              <Route path="/beliefs">{() => <Redirect to="/self-discovery" />}</Route>
              <Route path="/behavior">{() => <Redirect to="/growth" />}</Route>
              <Route path="/patterns">{() => <Redirect to="/self-discovery" />}</Route>
              <Route path="/chakra">{() => <Redirect to="/energy" />}</Route>
              <Route path="/aura">{() => <Redirect to="/energy" />}</Route>
              <Route path="/vibration">{() => <Redirect to="/spiritual" />}</Route>
              <Route path="/frequency">{() => <Redirect to="/spiritual" />}</Route>
              <Route path="/manifest">{() => <Redirect to="/growth" />}</Route>
              <Route path="/prayer">{() => <Redirect to="/spiritual" />}</Route>
              <Route path="/faith">{() => <Redirect to="/spiritual" />}</Route>
              <Route path="/religion">{() => <Redirect to="/spiritual" />}</Route>
              <Route path="/karma">{() => <Redirect to="/spiritual" />}</Route>
              <Route path="/zen">{() => <Redirect to="/mindfulness" />}</Route>
              <Route path="/buddhism">{() => <Redirect to="/spiritual" />}</Route>
              <Route path="/reiki">{() => <Redirect to="/energy" />}</Route>
              <Route path="/tarot">{() => <Redirect to="/spiritual" />}</Route>
              <Route path="/astrology">{() => <Redirect to="/spiritual" />}</Route>
              <Route path="/numerology">{() => <Redirect to="/spiritual" />}</Route>
              <Route path="/crystals">{() => <Redirect to="/energy" />}</Route>
              <Route path="/taichi">{() => <Redirect to="/grounding" />}</Route>
              <Route path="/qigong">{() => <Redirect to="/energy" />}</Route>
              <Route path="/acupuncture">{() => <Redirect to="/healing" />}</Route>
              <Route path="/massage">{() => <Redirect to="/self-care" />}</Route>
              <Route path="/hypnosis">{() => <Redirect to="/healing" />}</Route>
              <Route path="/eft">{() => <Redirect to="/healing" />}</Route>
              <Route path="/tapping">{() => <Redirect to="/healing" />}</Route>
              <Route path="/emdr">{() => <Redirect to="/trauma" />}</Route>
              <Route path="/cbt">{() => <Redirect to="/healing" />}</Route>
              <Route path="/dbt">{() => <Redirect to="/healing" />}</Route>
              <Route path="/somatic">{() => <Redirect to="/grounding" />}</Route>
              <Route path="/act">{() => <Redirect to="/healing" />}</Route>
              <Route path="/ifs">{() => <Redirect to="/self-discovery" />}</Route>
              <Route path="/parts-work">{() => <Redirect to="/self-discovery" />}</Route>
              <Route path="/reparenting">{() => <Redirect to="/inner-child" />}</Route>
              <Route path="/secure-attachment">{() => <Redirect to="/relationships" />}</Route>
              <Route path="/polyvagal">{() => <Redirect to="/grounding" />}</Route>
              <Route path="/window-of-tolerance">{() => <Redirect to="/grounding" />}</Route>
              <Route path="/regulation">{() => <Redirect to="/grounding" />}</Route>
              <Route path="/dysregulation">{() => <Redirect to="/grounding" />}</Route>
              <Route path="/skills">{() => <Redirect to="/practices" />}</Route>
              <Route path="/shadow">{() => <Redirect to="/healing" />}</Route>
              <Route path="/wholeness">{() => <Redirect to="/healing" />}</Route>
              <Route path="/harmony">{() => <Redirect to="/balance" />}</Route>
              <Route path="/authentic-self">{() => <Redirect to="/authentic" />}</Route>
              <Route path="/true-self">{() => <Redirect to="/authentic" />}</Route>
              <Route path="/enough">{() => <Redirect to="/self-worth" />}</Route>
              <Route path="/i-am-enough">{() => <Redirect to="/self-worth" />}</Route>
              <Route path="/positive-thinking">{() => <Redirect to="/joy" />}</Route>
              <Route path="/positive">{() => <Redirect to="/joy" />}</Route>
              <Route path="/positivity">{() => <Redirect to="/joy" />}</Route>
              <Route path="/optimism">{() => <Redirect to="/hope" />}</Route>
              <Route path="/bravery">{() => <Redirect to="/courage" />}</Route>
              <Route path="/self-acceptance">{() => <Redirect to="/acceptance" />}</Route>
              <Route path="/evolve">{() => <Redirect to="/growth" />}</Route>
              <Route path="/thrive">{() => <Redirect to="/growth" />}</Route>
              <Route path="/flourish">{() => <Redirect to="/growth" />}</Route>
              <Route path="/bloom">{() => <Redirect to="/growth" />}</Route>
              <Route path="/awaken">{() => <Redirect to="/awakening" />}</Route>
              <Route path="/enlighten">{() => <Redirect to="/spiritual" />}</Route>
              <Route path="/enlightenment">{() => <Redirect to="/spiritual" />}</Route>
              <Route path="/transcend">{() => <Redirect to="/spiritual" />}</Route>
              <Route path="/compassionate">{() => <Redirect to="/compassion" />}</Route>
              <Route path="/empathetic">{() => <Redirect to="/empathy" />}</Route>
              <Route path="/calmness">{() => <Redirect to="/calm" />}</Route>
              <Route path="/quietude">{() => <Redirect to="/meditation" />}</Route>
              <Route path="/centeredness">{() => <Redirect to="/grounding" />}</Route>
              <Route path="/completeness">{() => <Redirect to="/wholeness" />}</Route>
              <Route path="/loved">{() => <Redirect to="/love" />}</Route>
              <Route path="/precious">{() => <Redirect to="/self-worth" />}</Route>
              <Route path="/harmonious">{() => <Redirect to="/harmony" />}</Route>
              <Route path="/quiet">{() => <Redirect to="/calm" />}</Route>
              <Route path="/silence">{() => <Redirect to="/stillness" />}</Route>
              <Route path="/solitude">{() => <Redirect to="/stillness" />}</Route>
              <Route path="/healed">{() => <Redirect to="/healing" />}</Route>
              <Route path="/recovered">{() => <Redirect to="/healing-journey" />}</Route>
              <Route path="/stronger">{() => <Redirect to="/resilience" />}</Route>
              <Route path="/content">{() => <Redirect to="/peace" />}</Route>
              <Route path="/fulfillment">{() => <Redirect to="/purpose" />}</Route>
              <Route path="/lightness">{() => <Redirect to="/joy" />}</Route>
              <Route path="/openness">{() => <Redirect to="/acceptance" />}</Route>
              <Route path="/spaciousness">{() => <Redirect to="/calm" />}</Route>
              <Route path="/ease">{() => <Redirect to="/calm" />}</Route>
              <Route path="/relief">{() => <Redirect to="/release" />}</Route>
              <Route path="/comfort">{() => <Redirect to="/self-care" />}</Route>
              <Route path="/valid">{() => <Redirect to="/self-worth" />}</Route>
              <Route path="/lovable">{() => <Redirect to="/self-worth" />}</Route>
              <Route path="/deserving">{() => <Redirect to="/self-worth" />}</Route>
              <Route path="/capable">{() => <Redirect to="/resilience" />}</Route>
              <Route path="/evolving">{() => <Redirect to="/growth" />}</Route>
              <Route path="/becoming">{() => <Redirect to="/growth" />}</Route>
              <Route path="/unfolding">{() => <Redirect to="/growth" />}</Route>
              <Route path="/emerging">{() => <Redirect to="/growth" />}</Route>
              <Route path="/ascending">{() => <Redirect to="/growth" />}</Route>
              <Route path="/expanding">{() => <Redirect to="/growth" />}</Route>
              <Route path="/deepening">{() => <Redirect to="/growth" />}</Route>
              <Route path="/integrating">{() => <Redirect to="/growth" />}</Route>
              <Route path="/releasing">{() => <Redirect to="/release" />}</Route>
              <Route path="/aligned">{() => <Redirect to="/balance" />}</Route>
              <Route path="/revived">{() => <Redirect to="/calm" />}</Route>
              <Route path="/rested">{() => <Redirect to="/rest" />}</Route>
              <Route path="/optimistic">{() => <Redirect to="/hope" />}</Route>
              <Route path="/joyful">{() => <Redirect to="/joy" />}</Route>
              <Route path="/satisfied">{() => <Redirect to="/gratitude" />}</Route>
              <Route path="/nourished">{() => <Redirect to="/self-care" />}</Route>
              <Route path="/worried">{() => <Redirect to="/anxiety" />}</Route>
              <Route path="/fearful">{() => <Redirect to="/fear" />}</Route>
              <Route path="/scared">{() => <Redirect to="/fear" />}</Route>
              <Route path="/afraid">{() => <Redirect to="/fear" />}</Route>
              <Route path="/panicked">{() => <Redirect to="/anxiety" />}</Route>
              <Route path="/hopeless">{() => <Redirect to="/hope" />}</Route>
              <Route path="/empty">{() => <Redirect to="/healing" />}</Route>
              <Route path="/lost">{() => <Redirect to="/healing" />}</Route>
              <Route path="/stuck">{() => <Redirect to="/healing" />}</Route>
              <Route path="/numb">{() => <Redirect to="/healing" />}</Route>
              <Route path="/broken">{() => <Redirect to="/healing" />}</Route>
              <Route path="/damaged">{() => <Redirect to="/healing" />}</Route>
              <Route path="/ashamed">{() => <Redirect to="/shame" />}</Route>
              <Route path="/guilty">{() => <Redirect to="/guilt" />}</Route>
              <Route path="/jealous">{() => <Redirect to="/emotions" />}</Route>
              <Route path="/envious">{() => <Redirect to="/emotions" />}</Route>
              <Route path="/jealousy">{() => <Redirect to="/emotions" />}</Route>
              <Route path="/resentful">{() => <Redirect to="/anger" />}</Route>
              <Route path="/bitter">{() => <Redirect to="/anger" />}</Route>
              <Route path="/exhausted">{() => <Redirect to="/rest" />}</Route>
              <Route path="/drained">{() => <Redirect to="/rest" />}</Route>
              <Route path="/burnout">{() => <Redirect to="/rest" />}</Route>
              <Route path="/burned-out">{() => <Redirect to="/rest" />}</Route>
              <Route path="/weary">{() => <Redirect to="/rest" />}</Route>
              <Route path="/fatigued">{() => <Redirect to="/rest" />}</Route>
              <Route path="/letting-go">{() => <Redirect to="/healing" />}</Route>
              <Route path="/surrender">{() => <Redirect to="/healing" />}</Route>
              <Route path="/release">{() => <Redirect to="/healing" />}</Route>
              <Route path="/moving-on">{() => <Redirect to="/healing" />}</Route>
              <Route path="/closure">{() => <Redirect to="/healing" />}</Route>
              <Route path="/meaning">{() => <Redirect to="/purpose" />}</Route>
              <Route path="/identity">{() => <Redirect to="/self-worth" />}</Route>
              <Route path="/empathy">{() => <Redirect to="/compassion" />}</Route>
              <Route path="/body-image">{() => <Redirect to="/self-worth" />}</Route>
              <Route path="/eating">{() => <Redirect to="/self-care" />}</Route>
              <Route path="/sobriety">{() => <Redirect to="/healing" />}</Route>
              <Route path="/assertiveness">{() => <Redirect to="/boundaries" />}</Route>
              <Route path="/vulnerability">{() => <Redirect to="/authenticity" />}</Route>
              <Route path="/security">{() => <Redirect to="/safety" />}</Route>
              <Route path="/stability">{() => <Redirect to="/safety" />}</Route>
              <Route path="/nightmares">{() => <Redirect to="/sleep" />}</Route>
              <Route path="/trauma-responses">{() => <Redirect to="/trauma" />}</Route>
              <Route path="/flashbacks">{() => <Redirect to="/trauma" />}</Route>
              <Route path="/dissociation">{() => <Redirect to="/trauma" />}</Route>
              <Route path="/relationship">{() => <Redirect to="/relationships" />}</Route>
              <Route path="/communication">{() => <Redirect to="/relationships" />}</Route>
              <Route path="/parenting">{() => <Redirect to="/relationships" />}</Route>
              <Route path="/family">{() => <Redirect to="/relationships" />}</Route>
              <Route path="/divorce">{() => <Redirect to="/relationships" />}</Route>
              <Route path="/breakup">{() => <Redirect to="/healing" />}</Route>
              <Route path="/heartbreak">{() => <Redirect to="/healing" />}</Route>
              <Route path="/rejection">{() => <Redirect to="/healing" />}</Route>
              <Route path="/abandonment">{() => <Redirect to="/healing" />}</Route>
              <Route path="/betrayal">{() => <Redirect to="/trust" />}</Route>
              <Route path="/codependency">{() => <Redirect to="/relationships" />}</Route>
              <Route path="/narcissism">{() => <Redirect to="/healing" />}</Route>
              <Route path="/abuse">{() => <Redirect to="/crisis" />}</Route>
              <Route path="/self-harm">{() => <Redirect to="/crisis" />}</Route>
              <Route path="/suicide">{() => <Redirect to="/crisis" />}</Route>
              <Route path="/self-compassion">{() => <Redirect to="/self-care" />}</Route>

              {/* Talk Topics - Conversation Starters */}
              <Route path="/talk-topics">{() => <TalkTopics />}</Route>

              {/* Healing Pages - Config Driven */}
              <Route path="/inner-child">{() => <ConfigRoute route="/inner-child" />}</Route>
              <Route path="/healing-library">{() => <HealingLibraryPage />}</Route>
              <Route path="/healing-library-starter-guide" component={HealingLibraryStarterGuide} />
              <Route path="/healing-journeys">{() => <ConfigRoute route="/healing-journeys" />}</Route>
              <Route path="/healing-journey">{() => <ConfigRoute route="/healing" />}</Route>
              <Route path="/emotional-wellness"><WellnessRoute><MoodPage /></WellnessRoute></Route>
              <Route path="/mental-health-support">{() => <ConfigRoute route="/healing" />}</Route>
              <Route path="/self-discovery"><WellnessRoute><SelfLovePage /></WellnessRoute></Route>
              <Route path="/transformation"><WellnessRoute><GrowthPage /></WellnessRoute></Route>
              <Route path="/body-wellness">{() => <ConfigRoute route="/body-wellness" />}</Route>
              <Route path="/soul-wellness">{() => <ConfigRoute route="/soul-wellness" />}</Route>

              {/* Wisdom Pages - Wellness Gated */}
              <Route path="/wisdom">
                <WellnessRoute><WisdomToolsPage /></WellnessRoute>
              </Route>
              <Route path="/wisdom-practices">
                <WellnessRoute><WisdomPracticesPage /></WellnessRoute>
              </Route>
              <Route path="/wisdom-synthesis">
                <WellnessRoute><WisdomSynthesisPage /></WellnessRoute>
              </Route>
              <Route path="/daily-wisdom">
                <WellnessRoute><DailyWisdomOraclePage /></WellnessRoute>
              </Route>

                            <AdvancedGrowthRoutes path={/^(?:\/tools|\/alignment-path|\/system-map|\/tools\/breath|\/tools\/reframe|\/advanced|\/mastery|\/ritual|\/atlas|\/strategy-maps|\/meta-learning|\/systems-thinking|\/cognitive-architecture|\/philosophical-inquiry|\/knowledge-synthesis|\/content-studio|\/study-vault|\/elite-tools|\/resilience|\/companion|\/collaborative-lab|\/growth-analytics|\/guided-journaling|\/insight-cards|\/progress|\/mirror)\/?$/i} WellnessRoute={WellnessRoute} ProtectedRoute={ProtectedRoute} />

              {/* Batch 11 - Personalization (P201-P210) */}
              <Route path="/pathways">
                <ProtectedRoute><PathwaysHome /></ProtectedRoute>
              </Route>
              <Route path="/pathways/onboarding">
                <ProtectedRoute><GoalOnboarding /></ProtectedRoute>
              </Route>
              <Route path="/pathways/favorites">
                <ProtectedRoute><Favorites /></ProtectedRoute>
              </Route>
              <Route path="/pathways/streaks">
                <ProtectedRoute><ProgressStreaks /></ProtectedRoute>
              </Route>
              <Route path="/pathways/calm-plan">
                <ProtectedRoute><CalmPlan /></ProtectedRoute>
              </Route>
              <Route path="/pathways/values">
                <ProtectedRoute><ValuesToActions /></ProtectedRoute>
              </Route>
              <Route path="/pathways/reflections">
                <ProtectedRoute><ReflectionHistory /></ProtectedRoute>
              </Route>

              {/* Batch 11 - Public Pages (P241, P248-P249) */}
              <Route path="/pricing-page">{() => <Redirect to="/pricing" />}</Route>
              <Route path="/legal-info" component={LegalPage} />
              <Route path="/help/billing" component={RefundHelp} />
              <Route path="/refund" component={RefundHelp} />
              <Route path="/refund-policy">{() => <Redirect to="/refund" />}</Route>
              <Route path="/privacy-policy">{() => <Redirect to="/privacy" />}</Route>
              <Route path="/legal/terms">{() => <Redirect to="/terms" />}</Route>
              <Route path="/legal/privacy">{() => <Redirect to="/privacy" />}</Route>
              <Route path="/legal/refunds">{() => <Redirect to="/refund" />}</Route>
              <Route path="/legal/refund">{() => <Redirect to="/refund" />}</Route>
              <Route path="/wellness-library">{() => <Redirect to="/wellness-hub" />}</Route>

              {/* Gamification Routes */}
              <Route path="/quests">
                <ProtectedRoute><ProgressDashboardPage /></ProtectedRoute>
              </Route>
              <Route path="/achievements">
                <ProtectedRoute><ProgressDashboardPage /></ProtectedRoute>
              </Route>
              <Route path="/rewards">
                <ProtectedRoute><ProgressDashboardPage /></ProtectedRoute>
              </Route>
              <Route path="/levels">
                <ProtectedRoute><ProgressDashboardPage /></ProtectedRoute>
              </Route>
              <Route path="/badges">
                <ProtectedRoute><ProgressDashboardPage /></ProtectedRoute>
              </Route>
              <Route path="/xp">
                <ProtectedRoute><ProgressDashboardPage /></ProtectedRoute>
              </Route>
              <Route path="/streaks">
                <ProtectedRoute><ProgressDashboardPage /></ProtectedRoute>
              </Route>

              {/* Community Routes */}
              <CommunityRoutes path={/^(?:\/community|\/community\/feed|\/community\/circle|\/community\/discussion\/[^\/]+|\/community\/events|\/community\/stories|\/community\/mentors|\/community\/challenges|\/community-guidelines)\/?$/i}
                CommunityHub={CommunityHub}
                CommunityPage={CommunityPage}
                CommunityCircle={CommunityCircle}
                DiscussionPage={DiscussionPage}
                CommunityCheckin={CommunityCheckin}
                CommunityGuidelines={CommunityGuidelines}
                ProtectedRoute={ProtectedRoute}
                ConfigRoute={ConfigRoute}
              />
              <Route path="/forum">
                <ProtectedRoute><CommunityPage /></ProtectedRoute>
              </Route>
              <Route path="/insights">
                <ProtectedRoute><InsightsDashboard /></ProtectedRoute>
              </Route>
              {/* /celebration: 3-phase "I Did It!" flow per Avatar v4.2 Flow C.
                  Public (no ProtectedRoute) so any tool completion can route
                  here including unauthenticated demo flows. The richer
                  CelebrationRitual lives at /celebration/ritual. */}
              <Route path="/celebration">
                <CelebrationFlow />
              </Route>
              {/* V6 overlay preview — design-iteration sandbox. Public so
                  designers can review without auth. */}
              <Route path="/v6">
                <LumiV6Preview />
              </Route>
              {/* Public so legacy inbound /celebration links (now moved to
                  /celebration/ritual) keep working for unauthenticated demo. */}
              <Route path="/celebration/ritual">
                <CelebrationRitual />
              </Route>
              <Route path="/social">
                <WellnessRoute><SocialHub /></WellnessRoute>
              </Route>

              {/* Blog & Content */}
              <Route path="/blog" component={BlogIndex} />
              <Route path="/blog/:slug" component={BlogPost} />
              <Route path="/write">
                <ProtectedRoute><BlogEditor /></ProtectedRoute>
              </Route>
              <Route path="/news">{() => <ConfigRoute route="/news" />}</Route>
              <Route path="/research">{() => <ConfigRoute route="/research" />}</Route>
              <Route path="/glossary">{() => <ConfigRoute route="/glossary" />}</Route>
              <Route path="/wellness-glossary" component={WellnessGlossaryPage} />
              <Route path="/research-evidence">{() => <ConfigRoute route="/research-evidence" />}</Route>
              <Route path="/glossary-full">{() => <ConfigRoute route="/glossary-full" />}</Route>
              <Route path="/how-to-guides">{() => <ConfigRoute route="/how-to-guides" />}</Route>
              <Route path="/daily-routines">{() => <ConfigRoute route="/daily-routines" />}</Route>
              <Route path="/cognitive-tools">{() => <ConfigRoute route="/cognitive-tools" />}</Route>
              <Route path="/behavior-change">{() => <ConfigRoute route="/behavior-change" />}</Route>
              <Route path="/wellness-hub">{() => <ConfigRoute route="/wellness-hub" />}</Route>
              <Route path="/content-index">{() => <ConfigRoute route="/content-index" />}</Route>
              <Route path="/examples">{() => <ConfigRoute route="/examples" />}</Route>
              <Route path="/professional-resources">{() => <ConfigRoute route="/professional-resources" />}</Route>

              {/* Support Pages - Config Driven */}
              <Route path="/faq">{() => <FAQPage />}</Route>
              <Route path="/support">{() => <ConfigRoute route="/support" />}</Route>
              <Route path="/resources">{() => <ConfigRoute route="/resources" />}</Route>
              <Route path="/contact"><Contact /></Route>
              <Route path="/privacy"><Privacy /></Route>
              <Route path="/email-preferences"><EmailPreferences /></Route>
              <Route path="/email-unsubscribe"><EmailUnsubscribe /></Route>
              <Route path="/washington-health-privacy"><WashingtonHealthPrivacy /></Route>
              <Route path="/invite"><ProtectedRoute><Invite /></ProtectedRoute></Route>
              <Route path="/help">{() => <ConfigRoute route="/help" />}</Route>
              <Route path="/support/guides">{() => <ConfigRoute route="/support/guides" />}</Route>
              <Route path="/support/feedback">{() => <ConfigRoute route="/support/feedback" />}</Route>
              <Route path="/support/accessibility">{() => <ConfigRoute route="/support/accessibility" />}</Route>

              {/* Additional Wellness Routes - Config Driven */}
              <Route path="/wellness/sleep">{() => <ConfigRoute route="/wellness/sleep" />}</Route>
              <Route path="/wellness/nutrition">{() => <ConfigRoute route="/wellness/nutrition" />}</Route>
              <Route path="/wellness/movement">{() => <ConfigRoute route="/wellness/movement" />}</Route>
              <Route path="/wellness/nature">{() => <ConfigRoute route="/wellness/nature" />}</Route>
              <Route path="/wellness/creativity">{() => <ConfigRoute route="/wellness/creativity" />}</Route>

              {/* Wellness Tools - Interactive (Age-Gated) */}
              <Route path="/tools/values">
                <WellnessRoute><EducationalAckGate><ValuesFinderPage /></EducationalAckGate></WellnessRoute>
              </Route>
              <Route path="/tools/boundaries">
                <WellnessRoute><EducationalAckGate><BoundariesPage /></EducationalAckGate></WellnessRoute>
              </Route>
              <Route path="/tools/movement-snacks">
                <WellnessRoute><EducationalAckGate><MovementSnacksPage /></EducationalAckGate></WellnessRoute>
              </Route>
              <Route path="/tools/coherence">
                <WellnessRoute><EducationalAckGate><CoherenceLadderPage /></EducationalAckGate></WellnessRoute>
              </Route>
              <Route path="/tools/perception-refinement">
                <WellnessRoute><EducationalAckGate><PerceptionRefinementPage /></EducationalAckGate></WellnessRoute>
              </Route>
              <Route path="/tools/nervous-system-flooding">
                <WellnessRoute><EducationalAckGate><NervousSystemFloodingPage /></EducationalAckGate></WellnessRoute>
              </Route>
              <Route path="/tools/permaculture">
                <WellnessRoute><EducationalAckGate><PermacultureWellnessPage /></EducationalAckGate></WellnessRoute>
              </Route>
              <Route path="/tools/self-worth">
                <WellnessRoute><EducationalAckGate><SelfWorthReflectionPage /></EducationalAckGate></WellnessRoute>
              </Route>
              <Route path="/self-worth-reflection">
                <WellnessRoute><EducationalAckGate><SelfWorthReflectionPage /></EducationalAckGate></WellnessRoute>
              </Route>
              <Route path="/self-worth">
                <WellnessRoute><SelfWorthHubPage /></WellnessRoute>
              </Route>
              <Route path="/tools/twelve-steps">
                <WellnessRoute><EducationalAckGate><TwelveStepsPage /></EducationalAckGate></WellnessRoute>
              </Route>
              <Route path="/tools/behavior-change">
                <WellnessRoute><EducationalAckGate><BehaviorChangePage /></EducationalAckGate></WellnessRoute>
              </Route>

              {/* Batch 11 - Tool Expansion (P211-P220) */}
              <Route path="/tools/compassion-break">
                <WellnessRoute><EducationalAckGate><CompassionBreak /></EducationalAckGate></WellnessRoute>
              </Route>
              <Route path="/tools/reframe-tool">
                <WellnessRoute><EducationalAckGate><Reframe /></EducationalAckGate></WellnessRoute>
              </Route>
              <Route path="/tools/urge-surf">
                <WellnessRoute><EducationalAckGate><UrgeSurf /></EducationalAckGate></WellnessRoute>
              </Route>
              <Route path="/tools/grief-letter">
                <WellnessRoute><EducationalAckGate><GriefLetter /></EducationalAckGate></WellnessRoute>
              </Route>
              <Route path="/tools/repair-script">
                <WellnessRoute><EducationalAckGate><RepairScript /></EducationalAckGate></WellnessRoute>
              </Route>
              <Route path="/tools/awe-microdose">
                <WellnessRoute><EducationalAckGate><AweMicrodose /></EducationalAckGate></WellnessRoute>
              </Route>
              <Route path="/tools/body-scan">
                <WellnessRoute><EducationalAckGate><BodyScan /></EducationalAckGate></WellnessRoute>
              </Route>
              <Route path="/tools/digital-sunset">
                <WellnessRoute><EducationalAckGate><DigitalSunset /></EducationalAckGate></WellnessRoute>
              </Route>
              <Route path="/tools/meaning-map">
                <WellnessRoute><EducationalAckGate><MeaningMap /></EducationalAckGate></WellnessRoute>
              </Route>
              <Route path="/tools/community-checkin">
                <WellnessRoute><EducationalAckGate><CommunityCheckin /></EducationalAckGate></WellnessRoute>
              </Route>

              {/* Additional AI Routes - Config Driven */}
              <Route path="/ai/insights">
                <ProtectedRoute><ConfigRoute route="/ai/insights" /></ProtectedRoute>
              </Route>
              <Route path="/ai/coach">
                <ProtectedRoute><ConfigRoute route="/ai/coach" /></ProtectedRoute>
              </Route>
              <Route path="/ai/meditation">
                <ProtectedRoute><ConfigRoute route="/ai/meditation" /></ProtectedRoute>
              </Route>



              {/* Admin Routes (require admin role) */}
              <Route path="/admin">
                <AdminGuard><AdminCommandCenter /></AdminGuard>
              </Route>
              <Route path="/owner">
                <AdminGuard allowOwnerEmails><OwnerCommandCenter /></AdminGuard>
              </Route>
              <Route path="/admin/health">
                <AdminGuard><AdminHealthDashboard /></AdminGuard>
              </Route>
              <Route path="/admin/social/ops">
                <AdminGuard><NarrativeOpsConsole /></AdminGuard>
              </Route>
              <Route path="/admin/social">
                <AdminGuard><NarrativeOpsConsole /></AdminGuard>
              </Route>
              <Route path="/admin/social/generate">
                <AdminGuard><SocialGenerator /></AdminGuard>
              </Route>
              <Route path="/admin/social/library">
                <AdminGuard><SocialLibrary /></AdminGuard>
              </Route>
              <Route path="/admin/social/calendar">
                <AdminGuard><SocialCalendar /></AdminGuard>
              </Route>
              <Route path="/admin/social/analytics">
                <AdminGuard><SocialAnalytics /></AdminGuard>
              </Route>
              <Route path="/admin/billing">
                <AdminGuard><BillingViewer /></AdminGuard>
              </Route>

              {/* Batch 11 - Admin Routes (P231-P240, P250) */}
              <Route path="/admin/content-studio">
                <AdminGuard><ContentStudioAdmin /></AdminGuard>
              </Route>
              <Route path="/admin/social-studio">
                <AdminGuard><SocialStudioAdmin /></AdminGuard>
              </Route>
              <Route path="/admin/contact-messages">
                <AdminGuard><ContactMessages /></AdminGuard>
              </Route>
              <Route path="/admin/newsletter">
                <AdminGuard><NewsletterAdmin /></AdminGuard>
              </Route>
              <Route path="/admin/funnel">
                <AdminGuard><FunnelAdmin /></AdminGuard>
              </Route>
              <Route path="/admin/publishing/today">
                <AdminGuard><AdminPublishingToday /></AdminGuard>
              </Route>
              <Route path="/admin/publishing">
                <AdminGuard><AdminPublishing /></AdminGuard>
              </Route>
              <Route path="/blog/draft/:id">
                <AdminGuard><BlogDraftViewer /></AdminGuard>
              </Route>
              <Route path="/admin/revenue">
                <AdminGuard><RevenueAdmin /></AdminGuard>
              </Route>
              <Route path="/admin/security">
                <AdminGuard><SecurityDashboard /></AdminGuard>
              </Route>
              <Route path="/admin/audit-log">
                <AdminGuard><AuditLogExplorer /></AdminGuard>
              </Route>

              <Route path="/account/sessions">
                <ProtectedRoute><Sessions /></ProtectedRoute>
              </Route>
              <Route path="/account/delete">
                <ProtectedRoute><DeleteAccount /></ProtectedRoute>
              </Route>

              {/* Batch 11 - Account Routes (P244-P246) */}
              <Route path="/account/subscription">
                <ProtectedRoute><Subscription /></ProtectedRoute>
              </Route>
              <Route path="/account/orders">
                <ProtectedRoute><OrderHistory /></ProtectedRoute>
              </Route>
              <Route path="/design-system">{() => (import.meta.env.DEV ? <ConfigRoute route="/design-system" /> : <Redirect to="/" />)}</Route>
              <Route path="/wireframes">{() => (import.meta.env.DEV ? <ConfigRoute route="/wireframes" /> : <Redirect to="/" />)}</Route>
              <Route path="/design-dashboard">{() => <ConfigRoute route="/design-dashboard" />}</Route>

              {/* Legal Pages - Config Driven */}
              <Route path="/terms">{() => <MMHBTermsPage />}</Route>
              <Route path="/tos">{() => <MMHBTermsPage />}</Route>
              <Route path="/legal">{() => <ConfigRoute route="/legal" />}</Route>
              <Route path="/ethics">{() => <ConfigRoute route="/ethics" />}</Route>
              <Route path="/disclaimer" component={Disclaimer} />
              <Route path="/safety">{() => <SafetyPage />}</Route>
              <Route path="/accessibility">{() => <ConfigRoute route="/accessibility" />}</Route>
              <Route path="/cookies">{() => <ConfigRoute route="/cookies" />}</Route>

              {/* Batch 14 - Trust, Safety, Community, Learning */}
              <Route path="/safety-center">{() => <SafetyCenter />}</Route>
              <Route path="/data-retention">{() => <DataRetention />}</Route>

              <Route path="/roadmap">{() => <PublicRoadmap />}</Route>
              <Route path="/our-story">{() => <CreatorProfile />}</Route>
              <Route path="/press">{() => <PressKit />}</Route>
              <Route path="/courses">{() => <CourseCatalog />}</Route>
              <Route path="/courses/:id" component={CourseDetail} />
              <Route path="/learn/courses">{() => <CourseCatalog />}</Route>
              <Route path="/practices">{() => <PracticeLibrary />}</Route>
              <AdminRoutes path={/^(?:\/admin\/roles|\/admin\/feature-flags|\/admin\/alerts|\/admin\/feedback|\/admin\/narrative|\/admin\/engagement|\/admin\/analytics|\/admin\/users|\/admin\/tools)\/?$/i} AdminGuard={AdminGuard} RolesPermissions={RolesPermissions} FeatureFlags={FeatureFlags} SystemAlerts={SystemAlerts} FeedbackAggregator={FeedbackAggregator} NarrativeDrafts={NarrativeDrafts} EngagementDashboard={EngagementDashboard} AnalyticsDashboard={AnalyticsDashboard} AdminUsers={AdminUsers} AdminTools={AdminTools} />
              <Route path="/goals">{() => <ProtectedRoute><WellnessGoals /></ProtectedRoute>}</Route>
              
              <Route path="/tools/emotion-wheel">{() => <WellnessRoute><EducationalAckGate><EmotionWheel /></EducationalAckGate></WellnessRoute>}</Route>
              <Route path="/settings/email-digest">{() => <EmailDigest />}</Route>
              <Route path="/settings/ai-personality">{() => <ProtectedRoute><AIPersonality /></ProtectedRoute>}</Route>
              <Route path="/tools/weekly-reflection">{() => <WellnessRoute><EducationalAckGate><WeeklyReflection /></EducationalAckGate></WellnessRoute>}</Route>

              {/* AI Routes */}
              <Route path="/ai/companion">{() => <ConfigRoute route="/ai/companion" />}</Route>
              
              {/* Learning Routes */}
              <Route path="/learn" component={LearnHub} />
              <Route path="/learn/guides" component={LearnGuides} />
              <Route path="/learn/guides/:slug" component={LearnGuideDetail} />
              <Route path="/learn/articles" component={LearnArticles} />
              <Route path="/learn/articles/:slug" component={LearnArticleDetail} />
              <Route path="/learn/library" component={LearnLibraryIndex} />
              <Route path="/learn/library/:topic" component={LearnTopicPage} />
              <Route path="/learn/library/:topic/:concept" component={LearnConceptPage} />
              <Route path="/learn/downloads" component={LearnDownloads} />
              <Route path="/books" component={BooksPage} />
              <Route path="/guides" component={LearnGuides} />
              <Route path="/articles" component={LearnArticles} />
              <Route path="/tutorials" component={LearnGuides} />
              <Route path="/lessons" component={LearnGuides} />
              <Route path="/training">{() => <CourseCatalog />}</Route>
              <Route path="/education" component={LearnHub} />
              <Route path="/workshop">{() => <CourseCatalog />}</Route>
              <Route path="/workshops">{() => <CourseCatalog />}</Route>
              <Route path="/library" component={LearnHub} />

              <AccountAdminRoutes path={/^(?:\/account\/profile|\/account\/security|\/account\/billing|\/preferences\/notifications|\/preferences\/safety|\/content-admin|\/crm|\/control|\/health|\/publishing|\/qa)\/?$/i}
                ProtectedRoute={ProtectedRoute}
                AdminGuard={AdminGuard}
                ConfigRoute={ConfigRoute}
                AccountProfile={AccountProfile}
                AccountSecurity={AccountSecurity}
                AccountBilling={AccountBilling}
                NotificationPreferences={NotificationPreferences}
                SafetyPreferences={SafetyPreferences}
                ContentAdminDashboard={ContentAdminDashboard}
                CRMPage={CRMPage}
              />

              {/* Fallback - friendly "Page not found" (noindex) */}
              <Route>{() => <PageNotFound />}</Route>
            </Switch>
          </Suspense>
          </SafeBoundary>
          </main>
          {/* v5.8.35 perf: lazy global widgets — Suspense fallback is null
              because none are above-the-fold; they hydrate quietly post-LCP. */}
          <SafeBoundary label="ConsentBanner">
            <Suspense fallback={null}>
              <ConsentBanner />
            </Suspense>
          </SafeBoundary>
          <SafeBoundary label="FeedbackWidget">
            <Suspense fallback={null}>
              <FeedbackWidget />
            </Suspense>
          </SafeBoundary>
          <SafeBoundary label="AICompanion">
            <Suspense fallback={null}>
              <AICompanion />
            </Suspense>
          </SafeBoundary>
          <SafeBoundary label="AccessibilityToolbar">
            <Suspense fallback={null}>
              <AccessibilityToolbar />
            </Suspense>
          </SafeBoundary>
          <SafeBoundary label="GratitudePrompt">
            <Suspense fallback={null}>
              <GratitudePrompt frequency="weekly" />
            </Suspense>
          </SafeBoundary>
          <CrisisSaveCard />
          <ToastContainer />
          </ErrorBoundary>
          </MMHBAvatarRuntimeProvider>
        </ReadingLevelProvider>
        </ResponsiveWrapper>
        </EmotionBackgroundProvider>
        </EmotionProvider>
        </GamificationProvider>
        </FeatureFlagProvider>
        </PrivateHistoryProvider>
      </AuthProvider>
      </ReducedMotionProvider>
    </QueryClientProvider>
  );
}
