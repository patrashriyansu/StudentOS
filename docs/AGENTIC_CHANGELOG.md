# Agentic Web competition-period changes

## 12 December 2026 — initial StudentOS Agentic Campus implementation

This is a substantial extension of the pre-existing StudentOS project for the Cognizant Open Agentic Web challenge.

### Added

- Vendored the Cognizant AI Labs `agentify-website` skill resources and browser runtime at upstream commit `0fcb1164e6bc8e0e24378d93226002e929231d9a`, retaining the upstream Apache-2.0 runtime license.
- Added a public `agent-manifest.json`, source network HOCON and `links.json`.
- Added a three-agent network: Campus Coordinator, Academic Advisor and Study Planner.
- Connected read-only browser actions to StudentOS's existing user-authenticated academic and study-document APIs.
- Added deterministic study-plan generation with assignment/exam priority, low-attendance revision tasks, saved timetable conflict avoidance, bounded daily study windows and unplanned-work reporting.
- Added an inbound bridge action that exposes only a public capability directory, not student records.
- Added an Agentic Campus page, model/data-use notice and navigation entry.
- Added Vercel CORS headers for the public `/agentic/*` artifacts.
- Added planner unit tests and documentation for architecture, privacy boundaries and validation.

### Explicitly not implemented yet

- No outbound peer-network import or second independently hosted partner network.
- No public MCP server; the manifest declares it unavailable.
- No write actions; the agent cannot change academic records or persist a study plan.
- Hosted deployment, cross-origin bridge tests and live model-provider validation must still be completed before claiming protocol conformance.
