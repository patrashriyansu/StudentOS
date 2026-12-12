const MIN_SESSION = 25;
const MAX_SESSION = 50;
const BREAK_MINUTES = 10;

function parseClock(value, fieldName) {
  if (typeof value !== "string" || !/^([01]\d|2[0-3]):[0-5]\d$/.test(value)) {
    throw new Error(`${fieldName} must use HH:MM (24-hour time).`);
  }
  const [hours, minutes] = value.split(":").map(Number);
  return hours * 60 + minutes;
}

function clockLabel(minutes) {
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  return `${String(hours).padStart(2, "0")}:${String(mins).padStart(2, "0")}`;
}

function dateKey(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function parseDate(value) {
  if (!value) return null;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function getWeekday(date) {
  return (date.getDay() + 6) % 7;
}

function makeTasks(snapshot, today) {
  const tasks = [];
  const todayKey = dateKey(today);
  const assignments = Array.isArray(snapshot.assignments) ? snapshot.assignments : [];
  for (const assignment of assignments) {
    const status = String(assignment.status || "").toLowerCase();
    if (["submitted", "completed", "done", "graded"].includes(status)) continue;
    const due = parseDate(assignment.due_date);
    tasks.push({
      id: `assignment-${assignment.id ?? tasks.length}`,
      title: `Complete: ${assignment.title || "Pending assignment"}`,
      subject: assignment.subject || "General",
      dueDate: due ? dateKey(due) : null,
      dueTimestamp: due ? due.getTime() : Number.MAX_SAFE_INTEGER,
      overdue: due ? dateKey(due) < todayKey : false,
      minutesRemaining: 50,
      reason: due ? `Assignment deadline: ${dateKey(due)}` : "Pending assignment with no recorded deadline",
      priority: 0,
    });
  }

  const exams = Array.isArray(snapshot.exams) ? snapshot.exams : [];
  for (const exam of exams) {
    const examDate = parseDate(exam.date);
    if (examDate && dateKey(examDate) < todayKey) continue;
    tasks.push({
      id: `exam-${exam.id ?? tasks.length}`,
      title: `Prepare for ${exam.exam_type || "exam"}: ${exam.subject || "Subject"}`,
      subject: exam.subject || "General",
      dueDate: examDate ? dateKey(examDate) : null,
      dueTimestamp: examDate ? examDate.getTime() : Number.MAX_SAFE_INTEGER,
      overdue: false,
      minutesRemaining: 100,
      reason: examDate ? `Upcoming exam on ${dateKey(examDate)}` : "Upcoming exam listed in StudentOS",
      priority: 1,
    });
  }

  const subjects = Array.isArray(snapshot.subjects) ? snapshot.subjects : [];
  for (const subject of subjects) {
    const attendance = Number(subject.attendance);
    if (Number.isFinite(attendance) && attendance < 75) {
      tasks.push({
        id: `attendance-${subject.id ?? subject.name}`,
        title: `Revise and catch up: ${subject.name || "Subject"}`,
        subject: subject.name || "General",
        dueDate: null,
        dueTimestamp: Number.MAX_SAFE_INTEGER,
        overdue: false,
        minutesRemaining: 50,
        reason: `Attendance is ${attendance}% — prioritize revision and attend upcoming classes`,
        priority: 2,
      });
    }
  }

  tasks.sort((a, b) => a.dueTimestamp - b.dueTimestamp || a.priority - b.priority || a.title.localeCompare(b.title));
  if (tasks.length === 0) {
    tasks.push({
      id: "general-review",
      title: "Review notes and practise questions",
      subject: "General",
      dueDate: null,
      dueTimestamp: Number.MAX_SAFE_INTEGER,
      overdue: false,
      minutesRemaining: 50,
      reason: "No pending assignments or upcoming exams were found in your StudentOS records",
      priority: 3,
    });
  }
  return tasks;
}

function freeIntervals(day, start, end, timetable) {
  const weekday = getWeekday(day);
  const busy = timetable
    .filter((entry) => Number(entry.day_of_week) === weekday)
    .map((entry) => ({
      start: parseClock(entry.start_time, "Timetable start time"),
      end: parseClock(entry.end_time, "Timetable end time"),
    }))
    .filter((entry) => entry.end > start && entry.start < end)
    .map((entry) => ({ start: Math.max(start, entry.start), end: Math.min(end, entry.end) }))
    .sort((a, b) => a.start - b.start);

  const intervals = [];
  let cursor = start;
  for (const block of busy) {
    if (block.start > cursor) intervals.push({ start: cursor, end: block.start });
    cursor = Math.max(cursor, block.end);
  }
  if (cursor < end) intervals.push({ start: cursor, end });
  return intervals;
}

/**
 * Create a deterministic study plan from the student's own StudentOS records.
 * This function never writes to the database and never changes timetable records.
 */
export function buildStudyPlan(input, snapshot, now = new Date()) {
  const daysAhead = Number(input.days_ahead);
  const dailyMinutes = Number(input.daily_study_minutes);
  if (!Number.isInteger(daysAhead) || daysAhead < 1 || daysAhead > 14) {
    throw new Error("days_ahead must be an integer between 1 and 14.");
  }
  if (!Number.isInteger(dailyMinutes) || dailyMinutes < 30 || dailyMinutes > 360) {
    throw new Error("daily_study_minutes must be an integer between 30 and 360.");
  }

  const availableStart = parseClock(input.available_from, "available_from");
  const availableEnd = parseClock(input.available_until, "available_until");
  if (availableEnd <= availableStart) {
    throw new Error("available_until must be later than available_from on the same day.");
  }

  const timetable = Array.isArray(snapshot.timetable) ? snapshot.timetable : [];
  const tasks = makeTasks(snapshot, now);
  const sessions = [];
  const remaining = new Map(tasks.map((task) => [task.id, task.minutesRemaining]));
  const days = [];

  for (let offset = 0; offset < daysAhead; offset += 1) {
    const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset);
    const date = dateKey(day);
    const intervals = freeIntervals(day, availableStart, availableEnd, timetable);
    let budget = dailyMinutes;
    const dailySessions = [];

    for (const interval of intervals) {
      let cursor = interval.start;
      while (cursor + MIN_SESSION <= interval.end && budget >= MIN_SESSION) {
        const task = tasks.find((item) => remaining.get(item.id) >= MIN_SESSION && (!item.dueDate || item.dueDate >= date || item.overdue));
        if (!task) break;
        const available = interval.end - cursor;
        const duration = Math.min(MAX_SESSION, budget, remaining.get(task.id), available);
        if (duration < MIN_SESSION) break;

        const session = {
          date,
          start_time: clockLabel(cursor),
          end_time: clockLabel(cursor + duration),
          duration_minutes: duration,
          title: task.title,
          subject: task.subject,
          due_date: task.dueDate,
          reason: task.reason,
        };
        dailySessions.push(session);
        sessions.push(session);
        remaining.set(task.id, remaining.get(task.id) - duration);
        budget -= duration;
        cursor += duration + BREAK_MINUTES;
      }
    }

    days.push({
      date,
      day: day.toLocaleDateString("en-IN", { weekday: "long" }),
      planned_minutes: dailySessions.reduce((sum, session) => sum + session.duration_minutes, 0),
      sessions: dailySessions,
    });
  }

  const unplanned = tasks
    .filter((task) => remaining.get(task.id) > 0)
    .map((task) => ({
      title: task.title,
      subject: task.subject,
      remaining_minutes: remaining.get(task.id),
      due_date: task.dueDate,
      reason: task.reason,
    }));

  return {
    generated_at: now.toISOString(),
    planning_window_days: daysAhead,
    daily_target_minutes: dailyMinutes,
    availability: { from: input.available_from, until: input.available_until },
    total_planned_minutes: sessions.reduce((sum, session) => sum + session.duration_minutes, 0),
    session_count: sessions.length,
    days,
    unplanned_tasks: unplanned,
    notes: [
      "This is a suggested plan generated from your current StudentOS records.",
      "Existing timetable classes are treated as unavailable time.",
      "No attendance, grades, assignments, reminders or timetable records were changed.",
      "Review the plan and adjust it to your actual commitments before following it.",
    ],
  };
}
