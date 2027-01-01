import {
  AI_RATE_LIMIT_CRISIS_LINE,
  AI_RATE_LIMIT_MESSAGE,
  AI_RATE_LIMIT_RESOURCES_URL,
} from "@/lib/aiRateLimit";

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
      <p className="mt-2 mb-0" style={{ whiteSpace: "pre-line" }}>{crisisLine || AI_RATE_LIMIT_CRISIS_LINE}</p>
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
