export function onEducationalAckConfirmed(listener: (() => void) | null): void;
export function markEducationalAck(acknowledged: boolean): void;
export function resetEducationalAckCache(): void;
export function hasEducationalAck(options?: { fetcher?: typeof fetch }): Promise<boolean>;
