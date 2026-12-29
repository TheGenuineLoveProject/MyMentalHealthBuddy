import { useLayoutEffect } from "react";
import { bindMemoryAccount } from "../lumi-memory/state/memoryStore";

export default function AccountMemoryBridge({ client }) {
  useLayoutEffect(() => {
    bindMemoryAccount(client?.ready ? client : null);
    return () => bindMemoryAccount(null);
  }, [client, client?.ready]);
  return null;
}
