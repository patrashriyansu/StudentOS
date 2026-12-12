import { useEffect, useRef, useState } from 'react'
import { AlertCircle, ArrowRight, Bot, BookOpen, CalendarDays, CheckCircle2, ExternalLink, ShieldCheck, Sparkles } from 'lucide-react'
import { api } from '../services/api'
import { buildStudyPlan } from '../agentic/studyPlanner.mjs'

type AcademicSnapshot = {
  fetched_at: string
  subjects: Array<{ id?: number; name?: string; attendance?: number; code?: string | null; semester?: number | null; total_classes?: number; attended_classes?: number }>
  timetable: Array<{ day_of_week: number; subject_name?: string; start_time: string; end_time: string; room?: string | null }>
  assignments: Array<{ id?: number; title?: string; subject?: string; due_date?: string; status?: string; grade?: string | null }>
  exams: Array<{ id?: number; subject?: string; exam_type?: string; date?: string; syllabus?: string | null }>
  attendance_streak: number
}

type PlannerArgs = {
  days_ahead: number
  daily_study_minutes: number
  available_from: string
  available_until: string
}

type AgentHost = {
  getAcademicSnapshot: () => Promise<AcademicSnapshot>
  searchStudyDocuments: (args: { query: string }) => Promise<Record<string, unknown>>
  buildStudyPlan: (args: PlannerArgs) => Promise<Record<string, unknown>>
}

declare global {
  // The official browser runtime loads site-actions.js as an ES module. That module
  // calls these narrow host functions; it never receives or stores the access token.
  var __STUDENTOS_AGENTIC_ACTIONS__: AgentHost | undefined
}

export default function AgenticCampus() {
  const mountRef = useRef<HTMLDivElement | null>(null)
  const bootPromiseRef = useRef<Promise<void> | null>(null)
  const [acceptedDataUse, setAcceptedDataUse] = useState(false)
  const [startRequested, setStartRequested] = useState(false)
  const [starting, setStarting] = useState(false)
  const [ready, setReady] = useState(false)
  const [status, setStatus] = useState('The Agentic Campus assistant is not running yet.')
  const [error, setError] = useState('')

  const getAcademicSnapshot = async (): Promise<AcademicSnapshot> => {
    const [subjects, timetable, assignments, exams, streak] = await Promise.all([
      api.get('/academics/subjects'),
      api.get('/academics/timetable'),
      api.get('/academics/assignments'),
      api.get('/academics/exams'),
      api.get('/academics/attendance/streak'),
    ])

    return {
      fetched_at: new Date().toISOString(),
      // Keep responses focused: no name, email, registration number, grades or other
      // students' records are sent to the model.
      subjects: (Array.isArray(subjects.data) ? subjects.data : []).slice(0, 40).map((item: any) => ({
        id: item.id,
        name: item.name,
        code: item.code,
        semester: item.semester,
        total_classes: item.total_classes,
        attended_classes: item.attended_classes,
        attendance: item.attendance,
      })),
      timetable: (Array.isArray(timetable.data) ? timetable.data : []).slice(0, 80).map((item: any) => ({
        day_of_week: item.day_of_week,
        subject_name: item.subject_name,
        start_time: item.start_time,
        end_time: item.end_time,
        room: item.room,
      })),
      assignments: (Array.isArray(assignments.data) ? assignments.data : []).slice(0, 40).map((item: any) => ({
        id: item.id,
        title: item.title,
        subject: item.subject,
        due_date: item.due_date,
        status: item.status,
      })),
      exams: (Array.isArray(exams.data) ? exams.data : []).slice(0, 30).map((item: any) => ({
        id: item.id,
        subject: item.subject,
        exam_type: item.exam_type,
        date: item.date,
        syllabus: item.syllabus,
      })),
      attendance_streak: Number(streak.data?.current_streak) || 0,
    }
  }

  const hostActions: AgentHost = {
    getAcademicSnapshot,
    searchStudyDocuments: async ({ query }) => {
      const cleanQuery = String(query || '').trim()
      if (cleanQuery.length < 2 || cleanQuery.length > 120) {
        throw new Error('Enter a study-document search phrase between 2 and 120 characters.')
      }
      const { data } = await api.get('/study/documents/search', { params: { q: cleanQuery } })
      const results = Array.isArray(data) ? data.slice(0, 5) : []
      return {
        query: cleanQuery,
        result_count: results.length,
        results: results.map((item: any) => ({
          filename: item.filename,
          snippet: String(item.snippet || '').slice(0, 320),
          created_at: item.created_at,
        })),
        privacy_note: 'Search was limited to documents owned by the signed-in student. Original files were not returned.',
      }
    },
    buildStudyPlan: async (args) => {
      const snapshot = await getAcademicSnapshot()
      return buildStudyPlan(args, snapshot) as unknown as Record<string, unknown>
    },
  }

  useEffect(() => {
    let active = true
    globalThis.__STUDENTOS_AGENTIC_ACTIONS__ = hostActions

    if (acceptedDataUse && startRequested && !bootPromiseRef.current) {
      setStarting(true)
      setError('')
      setStatus('Loading the published StudentOS agent network and browser runtime…')
      bootPromiseRef.current = (async () => {
        const base = new URL('/agentic/', window.location.origin)
        const moduleUrl = new URL('runtime/index.js', base).href
        const sandboxWorkerUrl = new URL('runtime/sandbox-worker.js', base).href
        const runtime = await import(/* @vite-ignore */ moduleUrl)
        if (typeof runtime.boot !== 'function') {
          throw new Error('The Agentic Web browser runtime did not export boot().')
        }
        await runtime.boot(mountRef.current, {
          originUrl: base.href,
          sandboxWorkerUrl,
        })
      })()
    }

    if (acceptedDataUse && startRequested && bootPromiseRef.current) {
      bootPromiseRef.current.then(() => {
        if (!active) return
        setReady(true)
        setStarting(false)
        setStatus('Agent network loaded. Add your model key in AI model settings to start a conversation.')
      }).catch((cause: unknown) => {
        if (!active) return
        const message = cause instanceof Error ? cause.message : 'The agent runtime could not start.'
        setError(message)
        setStarting(false)
        setStatus('The assistant could not load. Your regular StudentOS modules remain available.')
      })
    }

    return () => {
      active = false
      if (globalThis.__STUDENTOS_AGENTIC_ACTIONS__ === hostActions) {
        delete globalThis.__STUDENTOS_AGENTIC_ACTIONS__
      }
    }
  }, [acceptedDataUse, startRequested])

  return (
    <main className="mx-auto w-full max-w-6xl space-y-6 p-4 sm:p-6 lg:p-8">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-primary">
            <Sparkles size={14} /> Open Agentic Web
          </p>
          <h1 className="text-2xl font-bold sm:text-3xl">Agentic Campus</h1>
          <p className="mt-2 max-w-2xl text-sm text-dark-muted">
            A browser-based campus assistant that uses your real StudentOS academic records, searches your study notes and builds a timetable-aware study plan.
          </p>
        </div>
        <a href="/agentic/agent-manifest.json" target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 self-start rounded-xl border border-dark-border px-3 py-2 text-xs text-dark-muted hover:text-primary">
          Published agent manifest <ExternalLink size={13} />
        </a>
      </header>

      <section className="grid gap-3 md:grid-cols-3">
        <div className="glass rounded-2xl border border-dark-border p-4">
          <Bot className="mb-3 text-primary" size={22} />
          <h2 className="font-semibold">Campus Coordinator</h2>
          <p className="mt-1 text-xs text-dark-muted">Routes your request to the academic and study-planning specialists.</p>
        </div>
        <div className="glass rounded-2xl border border-dark-border p-4">
          <BookOpen className="mb-3 text-primary" size={22} />
          <h2 className="font-semibold">Academic Advisor</h2>
          <p className="mt-1 text-xs text-dark-muted">Reads your own attendance, timetable, assignments and exam information.</p>
        </div>
        <div className="glass rounded-2xl border border-dark-border p-4">
          <CalendarDays className="mb-3 text-primary" size={22} />
          <h2 className="font-semibold">Study Planner</h2>
          <p className="mt-1 text-xs text-dark-muted">Creates a non-persistent plan that avoids your saved class times.</p>
        </div>
      </section>

      {!acceptedDataUse && (
        <section className="glass space-y-4 rounded-2xl border border-dark-border p-5">
          <div className="flex items-start gap-3">
            <ShieldCheck className="mt-0.5 shrink-0 text-emerald-500" size={22} />
            <div>
              <h2 className="font-semibold">Review data and model privacy before starting</h2>
              <p className="mt-1 text-sm text-dark-muted">
                When you ask a question, the selected AI model provider may receive your chat message and the StudentOS records or short document excerpts needed to answer it. The browser runtime lets you configure a provider and API key in AI model settings.
              </p>
            </div>
          </div>
          <ul className="list-disc space-y-1 pl-5 text-xs text-dark-muted">
            <li>Only the signed-in student's own records are retrieved through the existing authenticated API.</li>
            <li>Access tokens are used by StudentOS in the browser and are not included in agent prompts or public JSON.</li>
            <li>Uploaded documents are searched for short excerpts; original files are not sent by these actions.</li>
            <li>The public peer bridge exposes capability information only, not personal student data.</li>
            <li>The study planner does not save a plan, change academic records or create reminders.</li>
          </ul>
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" checked={acceptedDataUse} onChange={(event) => setAcceptedDataUse(event.target.checked)} disabled={startRequested} className="mt-1 h-4 w-4 accent-primary" />
            <span>I understand that my chat and any StudentOS data requested by the assistant may be sent to the AI provider I configure.</span>
          </label>
          <button
            type="button"
            disabled={!acceptedDataUse || starting}
            onClick={() => setStartRequested(true)}
            className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
          >
            Start Agentic Campus <ArrowRight size={15} />
          </button>
          <p className="text-xs text-dark-muted">You can continue using all other StudentOS modules without enabling this assistant.</p>
        </section>
      )}

      <section className="glass rounded-2xl border border-dark-border p-4 sm:p-5">
        <div className="mb-4 flex items-center gap-2">
          {ready ? <CheckCircle2 className="text-emerald-500" size={18} /> : <AlertCircle className="text-amber-500" size={18} />}
          <h2 className="font-semibold">Assistant status</h2>
          <span className="ml-auto text-xs text-dark-muted">{starting ? 'Starting…' : ready ? 'Runtime loaded' : 'Not connected'}</span>
        </div>
        <p role="status" className="text-sm text-dark-muted">{status}</p>
        {error && <p role="alert" className="mt-2 rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-300">{error}</p>}
        {startRequested && (
          <div className="mt-4">
            <p className="mb-3 text-xs text-dark-muted">Use the AI model settings panel to connect a provider and choose a model. The assistant works only after the network and a real model are available.</p>
            <div ref={mountRef} id="agent-app" className="min-h-32 space-y-3">
              <div data-ns-slot="header" />
              <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_240px]">
                <div data-ns-slot="chat" />
                <div data-ns-slot="agents" />
              </div>
              <div data-ns-slot="settings" />
            </div>
          </div>
        )}
      </section>

      <p className="text-xs text-dark-muted">
        StudentOS remains usable if the agent runtime or model provider is unavailable. For academic records, you can also use the <a className="text-primary underline" href="/academics">Academic Hub</a> and <a className="text-primary underline" href="/study">Study Hub</a> directly.
      </p>
    </main>
  )
}
