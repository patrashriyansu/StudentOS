import test from "node:test";
import assert from "node:assert/strict";
import { buildStudyPlan } from "../src/agentic/studyPlanner.mjs";

const now = new Date(2026, 11, 14, 10, 0, 0); // Monday, 14 December 2026
const input = {
  days_ahead: 1,
  daily_study_minutes: 100,
  available_from: "17:00",
  available_until: "21:00",
};

test("creates sessions around saved timetable classes", () => {
  const snapshot = {
    subjects: [{ id: 1, name: "Operating Systems", attendance: 82 }],
    timetable: [{ day_of_week: 0, subject_name: "Computer Networks", start_time: "18:00", end_time: "19:00" }],
    assignments: [{ id: 4, title: "IPC assignment", subject: "OS", due_date: "2026-12-15T18:00:00+05:30", status: "pending" }],
    exams: [{ id: 3, subject: "DBMS", exam_type: "End-semester", date: "2026-12-16T09:00:00+05:30" }],
  };

  const plan = buildStudyPlan(input, snapshot, now);
  assert.equal(plan.session_count, 2);
  assert.equal(plan.days[0].sessions[0].title, "Complete: IPC assignment");
  assert.equal(plan.days[0].sessions[0].start_time, "17:00");
  assert.equal(plan.days[0].sessions[1].start_time, "19:00");

  for (const session of plan.days[0].sessions) {
    const start = Number(session.start_time.slice(0, 2)) * 60 + Number(session.start_time.slice(3));
    const end = Number(session.end_time.slice(0, 2)) * 60 + Number(session.end_time.slice(3));
    assert.ok(end <= 18 * 60 || start >= 19 * 60, "session must not overlap the 18:00–19:00 class");
  }
});

test("still schedules overdue assignments and reports remaining work", () => {
  const snapshot = {
    timetable: [],
    assignments: [{ id: 7, title: "Overdue lab report", subject: "CN", due_date: "2026-12-10T23:59:00+05:30", status: "pending" }],
    exams: [],
    subjects: [],
  };
  const plan = buildStudyPlan(input, snapshot, now);
  assert.equal(plan.days[0].sessions[0].title, "Complete: Overdue lab report");
  assert.equal(plan.unplanned_tasks.length, 0);
});

test("reports tasks that cannot fit inside the requested time budget", () => {
  const snapshot = {
    timetable: [],
    assignments: [{ id: 1, title: "Large assignment", subject: "OS", due_date: "2026-12-20", status: "pending" }],
    exams: [{ id: 2, subject: "DBMS", exam_type: "Exam", date: "2026-12-22" }],
    subjects: [],
  };
  const plan = buildStudyPlan({ ...input, daily_study_minutes: 30 }, snapshot, now);
  assert.equal(plan.total_planned_minutes, 30);
  assert.ok(plan.unplanned_tasks.length > 0);
});

test("does not let a nearly-finished task block other work in later free intervals", () => {
  const snapshot = {
    timetable: [{ day_of_week: 0, subject_name: "Class", start_time: "17:40", end_time: "18:00" }],
    assignments: [{ id: 1, title: "Short-window assignment", subject: "OS", due_date: "2026-12-15", status: "pending" }],
    exams: [{ id: 2, subject: "DBMS", exam_type: "Exam", date: "2026-12-18" }],
    subjects: [],
  };
  const plan = buildStudyPlan({
    ...input,
    available_from: "17:00",
    available_until: "20:00",
    daily_study_minutes: 100,
  }, snapshot, now);
  assert.equal(plan.days[0].sessions.length, 2);
  assert.equal(plan.days[0].sessions[0].duration_minutes, 40);
  assert.equal(plan.days[0].sessions[1].title, "Prepare for Exam: DBMS");
  assert.equal(plan.unplanned_tasks[0].remaining_minutes, 10);
});

test("rejects invalid planning windows and unsafe ranges", () => {
  assert.throws(() => buildStudyPlan({ ...input, available_from: "21:00", available_until: "18:00" }, {}, now), /later than/);
  assert.throws(() => buildStudyPlan({ ...input, days_ahead: 30 }, {}, now), /between 1 and 14/);
  assert.throws(() => buildStudyPlan({ ...input, daily_study_minutes: 10 }, {}, now), /between 30 and 360/);
});
