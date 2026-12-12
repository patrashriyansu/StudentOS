/**
 * Public, non-personal capability information that may be read by other Agentic Web sites.
 * Keep this module free of user records, authentication tokens and private configuration.
 */
export function getPublicCapabilities() {
  return {
    name: "StudentOS Open Agentic Campus",
    protocol: "nsdeploy-link/v1",
    network: "studentos_campus",
    description: "A student workspace with academic tracking, document search and deterministic study planning.",
    publicCapabilities: [
      {
        name: "academic_snapshot",
        availability: "signed-in-user-only",
        description: "The local assistant can retrieve the signed-in student's own attendance, timetable, assignments and upcoming exams.",
      },
      {
        name: "study_document_search",
        availability: "signed-in-user-only",
        description: "The local assistant can search the signed-in student's own uploaded study-document excerpts.",
      },
      {
        name: "constraint_checked_study_plan",
        availability: "signed-in-user-only",
        description: "The local assistant can generate a non-persistent study plan that respects the student's saved timetable.",
      },
    ],
    privacy: {
      publicEndpointContainsPersonalData: false,
      sharesStudentRecordsWithPeers: false,
      peerAccessToPrivateActions: false,
      note: "This public capability directory describes functionality only. Student records are never exposed through the peer bridge.",
    },
    links: {
      website: "https://studentos-shriyansu.vercel.app/",
      repository: "https://github.com/patrashriyansu/StudentOS",
    },
  };
}
