// Registers the Sharrowkin provider for BB with the S logo mark.
// The agent itself is the UI-driven ACP adapter in ../sharrowkin-acp.
import { defineRpcContract } from "@get-bb/plugin-sdk";
import { z } from "zod";
import { LIST, GET, rpcContract, hostContract } from "./usage-contract.mjs";

const ADAPTER = "D:/Projects/bb-plugin-zcode/sharrowkin-acp/bin/sharrowkin-acp.mjs";

// Cold-cache fallback: the live model/list probe (UIA into the app) is
// precise, but machines without the Sharrowkin app would leave the picker
// empty. The app's own menu remains the source of truth at session time.
const EFFORTS = [
  { reasoningEffort: "low", label: "Низкий", description: "Быстро: мелкие правки и вопросы" },
  { reasoningEffort: "medium", label: "Средний", description: "Обычные задачи и новые функции" },
  { reasoningEffort: "high", label: "Высокий", description: "Сложные задачи и большие правки" },
  { reasoningEffort: "max", label: "Максимум", description: "Самое сложное: дольше всего" },
];
const FALLBACK_MODELS = ["GLM 5.3 Flash", "GPT 6.1 Sol", "GPT 6 Astra", "GPT 6 Sol", "GPT 6 Luna", "Hunyuan 4 Preview"]
  .map((name, index) => ({
    id: name,
    displayName: name,
    description: "Модель агента Sharrowkin",
    defaultReasoningEffort: "high",
    isDefault: index === 0,
    supportedReasoningEfforts: EFFORTS,
  }));

export default async function plugin(bb) {
  let registered;
  const register = () => {
    registered?.dispose();
    registered = bb.providers.register({
      id: "acp-sharrowkin",
      displayName: "Sharrowkin",
      icon: "./icons/sharrowkin.svg",
      family: "acp",
      strings: {
        signInHint: "Open the Sharrowkin desktop app and sign in, then retry.",
        expiredHint: "Sign in again in the Sharrowkin desktop app, then retry.",
        installUrl: "https://sharrowkin.dev",
      },
      experimental_visibility: "always",
      experimental_bridgeOptions: {
        acpLaunchSpec: { displayName: "Sharrowkin", command: "node", args: [ADAPTER], env: {} },
        acpDialect: "acp",
      },
      models: { fallback: FALLBACK_MODELS, scope: "host" },
      maintenance: { health: false, usage: true, installation: false },
      capabilities: {
        supportsServiceTier: false,
        supportsNativeUserQuestion: false,
        fork: "none",
        permissionModes: ["full"],
        reasoningLevels: ["low", "medium", "high", "max"],
        supportsManualCompaction: false,
        supportsThreadArchive: false,
        supportsThreadRename: false,
      },
      reasoningLevels: [
        { id: "low", label: "Низкий" },
        { id: "medium", label: "Средний" },
        { id: "high", label: "Высокий" },
        { id: "max", label: "Максимум" },
      ],
      composerActions: [],
    });
  };
  register();
  bb.onDispose(() => registered?.dispose());

  const host = bb.hosts.experimental_client({ contract: hostContract });
  const known = new Set();
  bb.rpc.register(rpcContract, {
    [LIST]: async () => {
      const machines = (await bb.sdk.hosts.list()).filter((m) => m.type !== "ephemeral");
      const resources = [];
      for (const machine of machines) {
        if (machine.status !== "connected") continue;
        try {
          const result = await host.call("inventory", {}, { hostId: machine.id, signal: AbortSignal.timeout(15_000) });
          if (result.installed) known.add(machine.id); else known.delete(machine.id);
        } catch { /* Keep the last known inventory for a temporarily busy host. */ }
        if (!known.has(machine.id)) continue;
        resources.push({
          id: JSON.stringify([machine.id]),
          providerId: "Sharrowkin",
          label: "Sharrowkin Free",
          accountKey: null,
          scope: { kind: "host", hostId: machine.id, hostName: machine.name },
        });
      }
      return { resources };
    },
    [GET]: async ({ resourceId }) => {
      let identity;
      try { identity = JSON.parse(resourceId); } catch { throw new Error("Unknown Sharrowkin usage resource"); }
      const [hostId] = Array.isArray(identity) ? identity : [];
      if (!hostId) throw new Error("Unknown Sharrowkin usage resource");
      const result = await host.call("collect", { refresh: true }, { hostId, signal: AbortSignal.timeout(90_000) });
      return result;
    },
  }, { experimental_discoverable: true, experimental_description: "Per-model remaining limits read from the Sharrowkin desktop app." });
  bb.onDispose(() => known.clear());
}
