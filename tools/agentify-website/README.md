# Cognizant Agentic Web implementation resources

This directory vendors the official Cognizant AI Labs `agentify-website` skill and its network builder/templates for this StudentOS integration.

- Upstream repository: https://github.com/cognizant-ai-labs/agentic-web
- Pinned upstream commit: `0fcb1164e6bc8e0e24378d93226002e929231d9a`
- Official skill: [UPSTREAM_SKILL.md](./UPSTREAM_SKILL.md)
- Network builder: [scripts/build_network.mjs](./scripts/build_network.mjs)
- Runtime source and Apache-2.0 notice: [frontend/public/agentic/runtime/README.md](../../frontend/public/agentic/runtime/README.md)

The upstream browser runtime is copied unchanged to `frontend/public/agentic/runtime/`. The license is copied beside it. StudentOS-specific action modules, manifest and network configuration live under `frontend/public/agentic/`.

Build the resolved network from the frontend directory:

```bash
npm run agentic:build
npm run agentic:check
```

The build script generates `studentos_campus.network.json`, discovery metadata and the inbound action bridge from the checked-in source HOCON and manifest. Do not hand-edit generated files. Node.js 22 or newer is required by the upstream skill.

StudentOS's current peer policy is deny-by-default for outbound peer calls. The inbound bridge exposes only a public capability directory. It does not share signed-in student data or private academic actions.
