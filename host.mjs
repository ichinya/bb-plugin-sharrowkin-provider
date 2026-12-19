// The plugin's bb.host entry: re-export the published ACP bridge kit so BB
// knows how to launch and drive our adapter on host machines.
export { experimental_acpProviderBridge as experimental_providerBridge } from "@get-bb/plugin-sdk/provider-bridge/acp";
