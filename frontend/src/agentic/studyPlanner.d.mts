export interface StudyPlannerInput {
  days_ahead: number;
  daily_study_minutes: number;
  available_from: string;
  available_until: string;
}
export interface StudyPlannerSnapshot {
  subjects?: Array<{ id?: number; name?: string; attendance?: number }>;
  timetable?: Array<{ day_of_week: number; start_time: string; end_time: string; subject_name?: string }>;
  assignments?: Array<{ id?: number; title?: string; subject?: string; due_date?: string; status?: string }>;
  exams?: Array<{ id?: number; subject?: string; exam_type?: string; date?: string }>;
}
export interface StudyPlanSession {
  date: string;
  start_time: string;
  end_time: string;
  duration_minutes: number;
  title: string;
  subject: string;
  due_date: string | null;
  reason: string;
}
export function buildStudyPlan(
  input: StudyPlannerInput,
  snapshot: StudyPlannerSnapshot,
  now?: Date,
): {
  generated_at: string;
  planning_window_days: number;
  daily_target_minutes: number;
  availability: { from: string; until: string };
  total_planned_minutes: number;
  session_count: number;
  days: Array<{ date: string; day: string; planned_minutes: number; sessions: StudyPlanSession[] }>;
  unplanned_tasks: Array<{ title: string; subject: string; remaining_minutes: number; due_date: string | null; reason: string }>;
  notes: string[];
};
