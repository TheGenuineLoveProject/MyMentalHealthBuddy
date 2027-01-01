import {
  AI_RATE_LIMIT_CRISIS_LINE,
  AI_RATE_LIMIT_MESSAGE,
  AI_RATE_LIMIT_RESOURCES_URL,
} from "@/lib/aiRateLimit";
import CrisisReplyText from "@/components/CrisisReplyText.jsx";

export default function AiRateLimitNotice({
  message = AI_RATE_LIMIT_MESSAGE,
  crisisLine = AI_RATE_LIMIT_CRISIS_LINE,
  resourcesUrl = AI_RATE_LIMIT_RESOURCES_URL,
  className = "",
}) {
  return (
    <div
      role="alert"
      className={`mb-3 max-w-full text-sm leading-relaxed break-words ${className}`.trim()}
      style={{ color: "var(--glp-ink, inherit)", overflowWrap: "anywhere" }}
      data-testid="ai-rate-limit-notice"
    >
      <p className="m-0">{message || AI_RATE_LIMIT_MESSAGE}</p>
      <div className="mt-2">
        <CrisisReplyText text={crisisLine || AI_RATE_LIMIT_CRISIS_LINE} />
      </div>
      <a
        href={resourcesUrl || AI_RATE_LIMIT_RESOURCES_URL}
        className="mt-2 inline-block font-semibold underline"
        data-testid="link-ai-rate-limit-crisis"
      >
        Open crisis resources
      </a>
    </div>
  );
}
