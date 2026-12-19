// Registers the Sharrowkin provider for BB with the S logo mark.
// The agent itself is the UI-driven ACP adapter in ../sharrowkin-acp.

const ADAPTER = "D:/Projects/bb-plugin-zcode/sharrowkin-acp/bin/sharrowkin-acp.mjs";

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
      models: { scope: "host" },
      maintenance: { health: false, usage: false, installation: false },
      capabilities: {
        supportsServiceTier: false,
        supportsNativeUserQuestion: false,
        fork: "none",
        permissionModes: ["full"],
        reasoningLevels: ["medium"],
        supportsManualCompaction: false,
        supportsThreadArchive: false,
        supportsThreadRename: false,
      },
      reasoningLevels: [{ id: "medium", label: "Medium" }],
      composerActions: [],
    });
  };
  register();
  bb.onDispose(() => registered?.dispose());
}
