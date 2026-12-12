/**
 * Public actions shared with other Agentic Web sites.
 * Only a capability directory is shared. Never add student records or private actions here.
 */
import { getPublicCapabilities } from "../public-capabilities.js";

export function registerActions(actions) {
  actions.register({
    name: "get_public_capabilities",
    description: "Read StudentOS's public, non-personal capability directory and interoperability/privacy statement. This returns no student records and changes nothing.",
    effect: "read",
    availability: "bridge",
    callerOrigins: ["*"],
    inputSchema: {
      type: "object",
      properties: {},
      additionalProperties: false,
    },
    execute: async () => getPublicCapabilities(),
  });
}
