import type { ReactElement, ReactNode } from "react";
import type { PrivateHistoryClient } from "../lib/privateHistoryClient";
export function PrivateHistoryProvider(props: {children: ReactNode}): ReactElement;
export function usePrivateHistoryClient(): PrivateHistoryClient;
export function useOptionalPrivateHistoryClient(): PrivateHistoryClient | null;
