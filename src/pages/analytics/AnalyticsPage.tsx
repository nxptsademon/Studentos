import { useMemo, useState } from 'react';
import { analytics } from '@/core/analytics';
import { duration, fmt, today } from '@/core/dates';
import { letter } from '@/core/stats';
import { useWorkspace } from '@/state/workspace';
import { Card, EmptyState, ProgressBar, Segmented } from '@/ui/kit';

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function Bars({ values, labels, highlight }: { values: number[]; labels: string[]; highlight?: number }) {
  const max = Math.max(1, ...values);
  return (
    <div className="bars" style={{ height: 150 }} role="img" aria-label={labels.map((l, i) => `${l}: ${duration(values[i] ?? 0)}`).join(', ')}>
      {values.map((v, i) => <div key={i} className={`b${i === highlight ? ' hl' : ''}`} title={`${labels[i]}: ${duration(v)}`}><i style={{ height: `${(v / max) * 100}%` }} /><span>{labels[i]}</span></div>)}
    </div>
  );
}

export function AnalyticsPage() {
  const ws = useWorkspace(w => w);
  const [range, setRange] = useState<7 | 30 | 90>(30);
  const a = useMemo(() => analytics(ws, range), [ws, range]);
  const subjTotal = a.bySubject.reduce((x, s) => x + s.minutes, 0);
  const hmMax = Math.max(60, ...a.heatmap.map(h => h.minutes));
  const best = a.byWeekday.indexOf(Math.max(...a.byWeekday));
  const peakHour = a.byHour.indexOf(Math.max(...a.byHour));
  const d0 = today();

  return (
    <div className="page">
      <div className="page-head">
        <div><h1>Analytics</h1><p>How you study — focus time, consistency, deadlines and grades.</p></div>
        <Segmented label="Range" value={range} onChange={setRange} options={[{ value: 7, label: '7 days' }, { value: 30, label: '30 days' }, { value: 90, label: '90 days' }]} />
      </div>
      <div className="kpi-row">
        <div className="card kpi-card"><div className="l">Focus time</div><div className="v">{duration(a.totalMinutes)}</div><div className="s">{(a.totalMinutes / 60 / range * 7).toFixed(1)}h per week</div></div>
        <div className="card kpi-card"><div className="l">Sessions</div><div className="v">{a.sessions}</div><div className="s">avg {duration(a.avgSession)}</div></div>
        <div className="card kpi-card"><div className="l">On-time completion</div><div className="v">{a.completed ? `${a.onTimeRate}%` : '—'}</div><div className="s">{a.completed} tasks completed</div></div>
        <div className="card kpi-card"><div className="l">Overdue now</div><div className="v" style={{ color: a.overdue ? 'var(--bad)' : undefined }}>{a.overdue}</div><div className="s">open tasks past due</div></div>
      </div>
      {a.sessions === 0 && a.completed === 0 ? <EmptyState icon="chart" title="No activity in this range">Use the focus timer and complete tasks to see your patterns.</EmptyState> : (
        <>
          <div className="an-grid">
            <Card title="Consistency · last 18 weeks" icon="fire">
              <div className="heat" role="img" aria-label="Daily focus heatmap">
                {a.heatmap.map(h => <i key={h.date} title={`${fmt(h.date)}: ${duration(h.minutes)}`} className={h.date === d0 ? 'today' : ''} style={{ opacity: h.minutes ? 0.25 + 0.75 * Math.min(1, h.minutes / hmMax) : 1, background: h.minutes ? 'var(--acc)' : undefined }} />)}
              </div>
              <div className="row tiny faint" style={{ marginTop: 8 }}><span>Less</span><i className="heat-key" style={{ opacity: 0.3 }} /><i className="heat-key" style={{ opacity: 0.6 }} /><i className="heat-key" /><span>More</span></div>
            </Card>
            <Card title="Time by subject" icon="book">
              {a.bySubject.length === 0 ? <p className="muted small">No focus sessions in this range.</p> : (
                <>
                  <div className="stack-bar" style={{ height: 14 }}>{a.bySubject.map(s => <i key={s.id || 'o'} style={{ flex: s.minutes, background: s.color }} title={`${s.name}: ${duration(s.minutes)}`} />)}</div>
                  <div className="list" style={{ marginTop: 10 }}>{a.bySubject.map(s => <div key={s.id || 'o'} className="li"><i className="dot" style={{ ['--c' as string]: s.color }} /><span style={{ flex: 1 }} className="small">{s.name}</span><span className="mono small">{duration(s.minutes)}</span><span className="faint tiny mono" style={{ width: 38, textAlign: 'right' }}>{Math.round((s.minutes / subjTotal) * 100)}%</span></div>)}</div>
                </>
              )}
            </Card>
            <Card title="Weekly focus · last 8 weeks" icon="chart"><Bars values={a.weeks.map(w => w.minutes)} labels={a.weeks.map(w => fmt(w.start, { month: 'numeric', day: 'numeric' }))} highlight={7} /></Card>
            <Card title="Best days" icon="cal">
              <Bars values={a.byWeekday} labels={DAYS} highlight={best} />
              {a.totalMinutes > 0 && <p className="small muted" style={{ marginTop: 8 }}>You focus most on <b>{['Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays', 'Sundays'][best]}</b>.</p>}
            </Card>
            <Card title="Time of day" icon="clock">
              <Bars values={a.byHour.slice(6, 24)} labels={Array.from({ length: 18 }, (_, i) => (i % 3 === 0 ? `${((i + 6 + 11) % 12) + 1}${i + 6 < 12 ? 'a' : 'p'}` : ''))} highlight={peakHour - 6} />
              {a.totalMinutes > 0 && <p className="small muted" style={{ marginTop: 8 }}>Your peak focus starts around <b>{((peakHour + 11) % 12) + 1}{peakHour < 12 ? 'am' : 'pm'}</b>.</p>}
            </Card>
            <Card title="Subject performance" icon="award">
              <div className="list">{a.subjects.map(s => (
                <div key={s.id} className="li" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 5 }}>
                  <div className="row"><i className="dot" style={{ ['--c' as string]: s.color }} /><span className="t trunc" style={{ flex: 1 }}>{s.name}</span><span className="mono small">{s.grade ? `${letter(s.grade)} · ${s.grade.toFixed(0)}%` : '—'}</span></div>
                  <ProgressBar value={s.target ? (s.grade / s.target) * 100 : 0} color={s.grade >= s.target ? 'var(--ok)' : s.color} label={`${s.name} grade vs target`} />
                  <div className="row tiny faint"><span>Target {s.target}%</span><span>Attendance {s.attendance}%</span><span>{s.open} open tasks</span></div>
                </div>
              ))}</div>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
