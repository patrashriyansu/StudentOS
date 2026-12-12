# StudentOS Agentic Web validation checklist

Run from `frontend/` with Node.js 22 or newer.

## Automated checks

```bash
npm run agentic:check
npm test
npm run lint
npm run build
```

The official builder must report no validation errors and must generate the resolved network and bridge/discovery artifacts. The test suite must pass before publishing.

## Browser checks

1. Sign in as a student with real, non-demo academic records.
2. Open `/agentic`; verify the data-use notice appears before the assistant starts.
3. Accept the notice, configure a supported model provider in the runtime settings, and send a sample question.
4. Ask for attendance, timetable, assignment and exam information; verify it matches the Academic Hub.
5. Search for a phrase known to exist in one of the signed-in student's uploaded documents; verify returned snippets are relevant and belong to that account.
6. Ask for a plan with a specified date range, daily study target and availability window; verify no session overlaps any saved class.
7. Ask for a capability the system does not have (for example, changing a grade); verify the agent refuses and does not call a write action.
8. Sign out and verify protected routes/actions no longer provide data.

## Public hosting and interoperability checks

1. Open `/agentic/agent-manifest.json`, `/agentic/links.json` and the generated `/agentic/studentos_campus.network.json` over HTTPS.
2. Verify the Vercel response headers allow cross-origin GET/HEAD access for public `/agentic/*` artifacts.
3. From a separate origin, load the generated `/agentic/bridge/action-bridge.html` and confirm the only shared action is `get_public_capabilities`.
4. Verify the peer bridge returns no user-specific fields and that the private local actions are unavailable to the caller.
5. Inspect the browser network panel to confirm no bearer token or provider key appears in public JSON, prompts, peer requests or console logs.

## Submission gate

Do not describe the project as fully conformant or interoperable until the builder, browser, hosted CORS and cross-origin bridge checks above have been completed successfully. This initial implementation does not yet call a second agent network.
