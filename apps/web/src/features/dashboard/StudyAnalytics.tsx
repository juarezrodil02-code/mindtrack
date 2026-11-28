import { useState, useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { BarChart3, Clock, CheckCircle2, GraduationCap } from 'lucide-react'
import { fetchFocusSessions, type Task } from '@/lib/api'

interface Props {
  tasks: Task[]
  timezone: string
}

interface DayBucket {
  key: string
  label: string
  minutes: number
  sessions: number
}

function toDayKey(date: Date, timezone: string): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: timezone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(date)
  } catch {
    return date.toISOString().slice(0, 10)
  }
}

function toDayLabel(date: Date, timezone: string, compact: boolean): string {
  try {
    return new Intl.DateTimeFormat('en-US', {
      timeZone: timezone,
      ...(compact ? { weekday: 'short' } : { month: 'numeric', day: 'numeric' }),
    }).format(date)
  } catch {
    return date.toISOString().slice(5, 10)
  }
}

export function StudyAnalytics({ tasks, timezone }: Props) {
  const [range, setRange] = useState<7 | 14>(7)

  const { data: sessions = [], isLoading } = useQuery({
    queryKey: ['focus-sessions', 14],
    queryFn: () => fetchFocusSessions(14),
    staleTime: 60_000,
  })

  const focusData = useMemo(() => {
    const now = new Date()
    const buckets: DayBucket[] = []
    const map = new Map<string, DayBucket>()

    for (let i = range - 1; i >= 0; i--) {
      const d = new Date(now.getTime() - i * 24 * 60 * 60 * 1000)
      const key = toDayKey(d, timezone)
      const bucket: DayBucket = {
        key,
        label: toDayLabel(d, timezone, range === 7),
        minutes: 0,
        sessions: 0,
      }
      buckets.push(bucket)
      map.set(key, bucket)
    }

    let completedCount = 0
    let totalRangeCount = 0
    let totalMinutes = 0

    for (const s of sessions) {
      const key = toDayKey(new Date(s.started_at), timezone)
      const bucket = map.get(key)
      if (!bucket) continue

      if (s.status === 'completed' || s.status === 'abandoned') {
        totalRangeCount++
      }
      if (s.status === 'completed') {
        const mins = s.actual_minutes ?? s.planned_minutes ?? 0
        bucket.minutes += mins
        bucket.sessions += 1
        completedCount++
        totalMinutes += mins
      }
    }

    const maxMinutes = Math.max(30, ...buckets.map((b) => b.minutes))
    const completionRate = totalRangeCount > 0 ? Math.round((completedCount / totalRangeCount) * 100) : 0

    return { buckets, maxMinutes, totalMinutes, completedCount, completionRate }
  }, [sessions, range, timezone])

  const taskStats = useMemo(() => {
    const nowMs = Date.now()
    let done = 0
    let inProgress = 0
    let todo = 0
    let overdue = 0

    for (const t of tasks) {
      if (t.status === 'done') {
        done++
      } else {
        if (t.due_at && new Date(t.due_at).getTime() < nowMs) {
          overdue++
        }
        if (t.status === 'in_progress') {
          inProgress++
        } else {
          todo++
        }
      }
    }

    const total = tasks.length
    const pct = total > 0 ? Math.round((done / total) * 100) : 0
    return { total, done, inProgress, todo, overdue, pct }
  }, [tasks])

  const courseBreakdown = useMemo(() => {
    const map = new Map<string, { id: string; name: string; color: string; total: number; done: number }>()

    for (const t of tasks) {
      const course = (t as any).course as { id: string; name: string; color: string; code?: string | null } | null
      const id = course?.id ?? 'unassigned'
      const name = course ? (course.code || course.name) : 'General'
      const color = course?.color || '#6366f1'

      const existing = map.get(id) ?? { id, name, color, total: 0, done: 0 }
      existing.total += 1
      if (t.status === 'done') existing.done += 1
      map.set(id, existing)
    }

    return Array.from(map.values())
      .sort((a, b) => b.total - a.total)
      .slice(0, 5)
  }, [tasks])

  const ringRadius = 34
  const ringCircumference = 2 * Math.PI * ringRadius
  const ringOffset = ringCircumference * (1 - taskStats.pct / 100)

  return (
    <section className="dashboard-section analytics-section" aria-label="Study Analytics">
      <div className="analytics-header">
        <div className="analytics-title-wrap">
          <h2 className="section-title" style={{ margin: 0 }}>
            <BarChart3 size={16} /> Study Analytics
          </h2>
          <span className="analytics-subtitle">Focus trends, task progress &amp; course workload</span>
        </div>

        <div className="filter-pill-group" role="group" aria-label="Analytics time range">
          <button
            type="button"
            className={`filter-pill ${range === 7 ? 'filter-pill--active' : ''}`}
            onClick={() => setRange(7)}
          >
            7 Days
          </button>
          <button
            type="button"
            className={`filter-pill ${range === 14 ? 'filter-pill--active' : ''}`}
            onClick={() => setRange(14)}
          >
            14 Days
          </button>
        </div>
      </div>

      <div className="analytics-grid">
        {/* Card 1: Daily Focus Activity */}
        <div className="analytics-card">
          <div className="analytics-card-header">
            <span className="analytics-card-title">
              <Clock size={14} style={{ color: 'var(--indigo-light)' }} />
              Focus Activity
            </span>
            <span className="analytics-metric-pill">
              {Math.round((focusData.totalMinutes / 60) * 10) / 10}h total
            </span>
          </div>

          {isLoading ? (
            <div className="analytics-loading"><div className="spinner" /></div>
          ) : (
            <>
              <div className="analytics-bars" role="img" aria-label={`Focus minutes over the last ${range} days`}>
                {focusData.buckets.map((b) => {
                  const heightPct = b.minutes > 0 ? Math.max(8, Math.round((b.minutes / focusData.maxMinutes) * 100)) : 4
                  return (
                    <div
                      key={b.key}
                      className="analytics-bar-col"
                      title={`${b.label}: ${b.minutes} min (${b.sessions} session${b.sessions === 1 ? '' : 's'})`}
                    >
                      <span className="analytics-bar-val">{b.minutes > 0 ? `${b.minutes}m` : ''}</span>
                      <div className="analytics-bar-track">
                        <div
                          className={`analytics-bar-fill ${b.minutes === 0 ? 'analytics-bar-fill--empty' : ''}`}
                          style={{ height: `${heightPct}%` }}
                        />
                      </div>
                      <span className="analytics-bar-label">{b.label}</span>
                    </div>
                  )
                })}
              </div>

              <div className="analytics-card-footer">
                <span>{focusData.completedCount} completed session{focusData.completedCount === 1 ? '' : 's'}</span>
                {focusData.totalMinutes === 0 ? (
                  <Link to="/focus" className="quote-shuffle-link">Start focus →</Link>
                ) : (
                  <span>{focusData.completionRate}% finish rate</span>
                )}
              </div>
            </>
          )}
        </div>

        {/* Card 2: Task Completion */}
        <div className="analytics-card">
          <div className="analytics-card-header">
            <span className="analytics-card-title">
              <CheckCircle2 size={14} style={{ color: 'var(--emerald)' }} />
              Task Completion
            </span>
            <span className="analytics-metric-pill">
              {taskStats.done}/{taskStats.total} done
            </span>
          </div>

          <div className="analytics-completion-body">
            <div className="analytics-ring-wrap">
              <svg className="analytics-ring" viewBox="0 0 84 84" aria-hidden="true">
                <circle className="analytics-ring-bg" cx="42" cy="42" r={ringRadius} />
                <circle
                  className="analytics-ring-fg"
                  cx="42"
                  cy="42"
                  r={ringRadius}
                  strokeDasharray={ringCircumference}
                  strokeDashoffset={ringOffset}
                />
              </svg>
              <div className="analytics-ring-center">
                <span className="analytics-ring-pct">{taskStats.pct}%</span>
              </div>
            </div>

            <div className="analytics-legend">
              <div className="analytics-legend-row">
                <span className="analytics-dot" style={{ background: 'var(--emerald)' }} />
                <span className="analytics-legend-label">Completed</span>
                <span className="analytics-legend-val">{taskStats.done}</span>
              </div>
              <div className="analytics-legend-row">
                <span className="analytics-dot" style={{ background: 'var(--indigo)' }} />
                <span className="analytics-legend-label">In Progress</span>
                <span className="analytics-legend-val">{taskStats.inProgress}</span>
              </div>
              <div className="analytics-legend-row">
                <span className="analytics-dot" style={{ background: 'var(--text-3)' }} />
                <span className="analytics-legend-label">To Do</span>
                <span className="analytics-legend-val">{taskStats.todo}</span>
              </div>
              <div className="analytics-legend-row">
                <span className="analytics-dot" style={{ background: 'var(--red)' }} />
                <span className="analytics-legend-label">Overdue</span>
                <span className="analytics-legend-val" style={{ color: taskStats.overdue > 0 ? 'var(--red)' : undefined }}>
                  {taskStats.overdue}
                </span>
              </div>
            </div>
          </div>

          <div className="analytics-card-footer">
            <span>{taskStats.total} total tasks</span>
            <Link to="/tasks" className="quote-shuffle-link">Manage tasks →</Link>
          </div>
        </div>

        {/* Card 3: Course Workload */}
        <div className="analytics-card">
          <div className="analytics-card-header">
            <span className="analytics-card-title">
              <GraduationCap size={14} style={{ color: 'var(--cyan)' }} />
              By Course
            </span>
            <span className="analytics-metric-pill">
              {courseBreakdown.length} active
            </span>
          </div>

          {courseBreakdown.length === 0 ? (
            <div className="analytics-empty">
              <p>No course tasks yet.</p>
              <Link to="/courses" className="quote-shuffle-link">Add a course →</Link>
            </div>
          ) : (
            <div className="analytics-courses">
              {courseBreakdown.map((c) => {
                const pct = c.total > 0 ? Math.round((c.done / c.total) * 100) : 0
                return (
                  <div key={c.id} className="analytics-course-row">
                    <div className="analytics-course-meta">
                      <span className="analytics-course-name">
                        <span className="analytics-dot" style={{ background: c.color }} />
                        {c.name}
                      </span>
                      <span className="analytics-course-count">{c.done}/{c.total}</span>
                    </div>
                    <div className="analytics-progress-track">
                      <div
                        className="analytics-progress-fill"
                        style={{ width: `${pct}%`, background: c.color }}
                      />
                    </div>
                  </div>
                )
              })}
            </div>
          )}

          <div className="analytics-card-footer">
            <span>Task completion per subject</span>
            <Link to="/courses" className="quote-shuffle-link">Courses →</Link>
          </div>
        </div>
      </div>
    </section>
  )
}
