/**
 * StudentOS site actions for the Cognizant Agentic Web browser runtime.
 * The runtime calls registerActions() after loading the public manifest.
 *
 * User-specific data stays behind the existing authenticated Axios client in React.
 * No token, credential or private database record is stored in this public module.
 */
function getHost() {
  const host = globalThis.__STUDENTOS_AGENTIC_ACTIONS__;
  if (!host) {
    throw new Error("StudentOS academic actions are unavailable. Sign in again and reload the Agentic Campus page.");
  }
  return host;
}

export function registerActions(actions) {
  actions.register({
    name: "get_academic_snapshot",
    description: "Read the signed-in student's latest StudentOS subjects and attendance percentages, timetable, assignments, upcoming exams and attendance streak. Call this before answering questions about the student's academic status. Returns only the current account's data. Read-only; changes nothing.",
    effect: "read",
    inputSchema: {
      type: "object",
      properties: {},
      additionalProperties: false,
    },
    execute: async () => getHost().getAcademicSnapshot(),
  });

  actions.register({
    name: "search_study_documents",
    description: "Search text excerpts from the signed-in student's own uploaded StudentOS study documents. Use this when the student asks about their uploaded notes or PDFs. Returns filenames and short matching excerpts, not original files. Read-only.",
    effect: "read",
    inputSchema: {
      type: "object",
      properties: {
        query: {
          type: "string",
          minLength: 2,
          maxLength: 120,
          description: "A short phrase to find inside the student's uploaded study documents.",
        },
      },
      required: ["query"],
      additionalProperties: false,
    },
    execute: async (args) => getHost().searchStudyDocuments(args),
  });

  actions.register({
    name: "build_study_plan",
    description: "Generate a deterministic, non-persistent study plan from the signed-in student's current assignments, exams, attendance and timetable. It respects saved class times and the supplied daily availability window. This action does not save the plan, create reminders or modify academic records.",
    effect: "read",
    inputSchema: {
      type: "object",
      properties: {
        days_ahead: {
          type: "integer",
          minimum: 1,
          maximum: 14,
          description: "Number of calendar days to plan, from 1 through 14.",
        },
        daily_study_minutes: {
          type: "integer",
          minimum: 30,
          maximum: 360,
          description: "Maximum focus-study minutes to schedule per day, from 30 through 360.",
        },
        available_from: {
          type: "string",
          minLength: 5,
          maxLength: 5,
          description: "The student's daily available start time in 24-hour HH:MM format, for example 18:00.",
        },
        available_until: {
          type: "string",
          minLength: 5,
          maxLength: 5,
          description: "The student's daily available end time in 24-hour HH:MM format, later than available_from.",
        },
      },
      required: ["days_ahead", "daily_study_minutes", "available_from", "available_until"],
      additionalProperties: false,
    },
    execute: async (args) => getHost().buildStudyPlan(args),
  });
}
