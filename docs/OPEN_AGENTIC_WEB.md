# StudentOS — Open Agentic Web

## Purpose

StudentOS adds a browser-executed, standards-oriented agent network to its existing student workspace. The initial network has one front agent and two specialists:

- `campus_coordinator`: speaks with the student and delegates requests.
- `academic_advisor`: reads the current student's academic snapshot and searches that student's study-document excerpts.
- `study_planner`: creates a deterministic timetable-aware study plan.

## Architecture

```text
Student (authenticated StudentOS session)
        |
        v
Cognizant Agentic Web browser runtime
        |
        v
campus_coordinator
   |                  |
   v                  v
academic_advisor   study_planner
   |                  |
   +---- website_* actions ----+
                 |
                 v
       React host action bridge
                 |
                 v
    Existing authenticated Axios API
                 |
                 v
     FastAPI / PostgreSQL user-scoped APIs
```

The public network configuration never contains access tokens, user identifiers, student records or API keys. Existing FastAPI dependencies continue to scope academic and document lookups to the authenticated user. The LLM provider receives the chat and the tool results requested for the current task; the Agentic Campus screen discloses this and requires an affirmative user choice before starting the runtime.

## Published artifacts

The public files are served below `/agentic/`:

- `agent-manifest.json`: network discovery, model-router and policy metadata.
- `studentos_campus.hocon`: source-of-truth network definition.
- `studentos_campus.network.json`: generated and validated browser network.
- `links.json`: published network-link registry.
- `site-actions.js`: local actions available to the browser runtime.
- `bridge/bridge-actions.js`: inbound bridge that exposes only public capability information.
- `runtime/`: pinned Cognizant Agentic Web browser runtime and its Apache-2.0 license.

The official build also generates discovery metadata and `bridge/action-bridge.html` / `bridge/agent-manifest.json`.

## Local development

Requirements: Node.js 22+, npm, and the normal StudentOS backend configuration.

```bash
cd frontend
npm install
npm run agentic:build
npm run dev
```

The normal frontend build runs the network builder before TypeScript compilation:

```bash
npm run agentic:check
npm test
npm run lint
npm run build
```

Use the Vite frontend with a working StudentOS backend and a signed-in student account. In Agentic Campus, accept the model-data notice, open AI model settings and configure a supported provider/model key.

## Initial security boundary

The first release is intentionally read-only:

- `get_academic_snapshot`: own subjects/attendance, timetable, assignments, exams and attendance streak.
- `search_study_documents`: up to five short excerpts from the signed-in user's uploaded documents.
- `build_study_plan`: a deterministic, non-persistent schedule that respects stored class times.

The agent cannot mark attendance, alter grades, edit assignments, change the timetable, send notifications or save a plan.

The inbound peer bridge shares only `get_public_capabilities`, a static, non-personal capability directory. Outbound peer imports are currently disabled (`allowed_peers: []`, closed peer policy). A public MCP server is not implemented and is explicitly declared unavailable.

## Before a competition submission

A successful local TypeScript build is not the same as protocol conformance. Run the official network builder, inspect its generated discovery/bridge files, test the hosted endpoints and CORS headers, test the browser runtime with a real model provider, and test the public inbound bridge from a second origin. Outbound peer interoperability and a second independently hosted partner network remain future work.
