export const AI_RATE_LIMIT_MESSAGE: string;
export const AI_RATE_LIMIT_CRISIS_LINE: string;
export const AI_RATE_LIMIT_RESOURCES_URL: "/crisis";

export type AiRateLimitNoticeData = {
  message: string;
  crisisLine: string;
  resourcesUrl: "/crisis";
};

export function readAiRateLimit(input: unknown): AiRateLimitNoticeData | null;
export function aiRateLimitFromStatus(status: number, body: unknown): AiRateLimitNoticeData | null;
export function readAiChatLimit(status: number, body: unknown): AiRateLimitNoticeData | null;
export function readAiChatQuotaReply(body: unknown): string | null;
export function readAiChatQuotaMessage(body: unknown): string | null;
export function readAiChatQuotaNotice(body: unknown): AiRateLimitNoticeData | null;
