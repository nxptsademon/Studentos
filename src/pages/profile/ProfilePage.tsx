import { useState, type FormEvent } from 'react';
import { fmt, today } from '@/core/dates';
import { BADGES } from '@/core/badges';
import { uid } from '@/core/ids';
import { SUBJECT_COLORS } from '@/core/prefs';
import { level, streak, termGpa, xp } from '@/core/stats';
import type { Activity, Profile } from '@/core/types';
import { update, useWorkspace } from '@/state/workspace';
import { Icon } from '@/ui/Icon';
import { Button, Card, EmptyState, ProgressBar } from '@/ui/kit';
import { Field, Modal } from '@/ui/Modal';
import { toast } from '@/ui/toast';

const TYPES = ['Club', 'Sport', 'Volunteering', 'Competition', 'Job', 'Project', 'Leadership', 'Arts', 'Course', 'Other'];
const list = (s: string) => s.split(',').map(x => x.trim()).filter(Boolean);

function ProfileEditor({ p, onClose }: { p: Profile; onClose: () => void }) {
  const [d, setD] = useState({ ...p, skillsText: p.skills.join(', '), langText: p.languages.join(', ') });
  const save = (e: FormEvent) => {
    e.preventDefault();
    const { skillsText, langText, ...rest } = d;
    update('Edit profile', w => { w.profile = { ...w.profile, ...rest, name: d.name.trim(), skills: list(skillsText), languages: list(langText), portfolio: /^https:\/\//.test(d.portfolio) ? d.portfolio : '' }; });
    toast('Profile saved', { icon: 'user' });
    onClose();
  };
  const f = (k: 'name' | 'school' | 'major' | 'minor' | 'year' | 'email' | 'phone' | 'portfolio', label: string, type = 'text') =>
    <Field label={label}><input className="input" type={type} value={d[k]} onChange={e => setD({ ...d, [k]: e.target.value })} /></Field>;
  return (
    <Modal title="Edit profile" onClose={onClose} wide footer={<><span className="spacer" /><Button onClick={onClose}>Cancel</Button><Button variant="primary" type="submit" form="profile-form" disabled={!d.name.trim()}>Save</Button></>}>
      <form id="profile-form" className="fgrid" onSubmit={save}>
        {f('name', 'Name')}{f('school', 'School / university')}{f('major', 'Major / programme')}{f('minor', 'Minor')}{f('year', 'Year')}{f('email', 'Email', 'email')}{f('phone', 'Phone', 'tel')}{f('portfolio', 'Portfolio link (https://)', 'url')}
        <Field label="Skills" hint="Comma separated"><input className="input" value={d.skillsText} onChange={e => setD({ ...d, skillsText: e.target.value })} /></Field>
        <Field label="Languages" hint="Comma separated"><input className="input" value={d.langText} onChange={e => setD({ ...d, langText: e.target.value })} /></Field>
        <Field label="About me" full><textarea className="input" value={d.bio} onChange={e => setD({ ...d, bio: e.target.value })} /></Field>
        <Field label="Semester name"><input className="input" value={d.semester.name} onChange={e => setD({ ...d, semester: { ...d.semester, name: e.target.value } })} /></Field>
        <div className="fgrid" style={{ gap: 8 }}>
          <Field label="Starts"><input className="input" type="date" value={d.semester.start} onChange={e => setD({ ...d, semester: { ...d.semester, start: e.target.value } })} /></Field>
          <Field label="Ends"><input className="input" type="date" value={d.semester.end} onChange={e => setD({ ...d, semester: { ...d.semester, end: e.target.value } })} /></Field>
        </div>
      </form>
    </Modal>
  );
}

function ActivityEditor({ a, onClose }: { a: Activity | null; onClose: () => void }) {
  const [d, setD] = useState<Activity>(() => a ? { ...a } : { id: uid(), name: '', type: 'Club', description: '', start: today(), end: '', skills: [], achievements: [], photos: [], documents: [], certificates: [], color: SUBJECT_COLORS[1]! });
  const [skills, setSkills] = useState(d.skills.join(', ')), [ach, setAch] = useState(d.achievements.join('\n'));
  const save = (e: FormEvent) => {
    e.preventDefault();
    if (!d.name.trim()) return;
    update(a ? 'Edit activity' : 'Add activity', w => {
      const clean = { ...d, name: d.name.trim(), skills: list(skills), achievements: ach.split('\n').map(x => x.trim()).filter(Boolean) };
      const i = w.activities.findIndex(x => x.id === d.id);
      if (i >= 0) w.activities[i] = clean; else w.activities.push(clean);
    });
    onClose();
  };
  return (
    <Modal title={a ? 'Edit activity' : 'Add activity'} onClose={onClose} wide
      footer={<>{a && <Button variant="danger" icon="trash" onClick={() => { update('Delete activity', w => { w.activities = w.activities.filter(x => x.id !== a.id); }); onClose(); }}>Delete</Button>}<span className="spacer" /><Button onClick={onClose}>Cancel</Button><Button variant="primary" type="submit" form="act-form" disabled={!d.name.trim()}>{a ? 'Save' : 'Add'}</Button></>}>
      <form id="act-form" className="fgrid" onSubmit={save}>
        <Field label="Name"><input className="input" autoFocus value={d.name} placeholder="e.g. Robotics club" onChange={e => setD({ ...d, name: e.target.value })} /></Field>
        <Field label="Type"><select className="input" value={d.type} onChange={e => setD({ ...d, type: e.target.value })}>{[...new Set([...TYPES, d.type])].map(t => <option key={t}>{t}</option>)}</select></Field>
        <Field label="Started"><input className="input" type="date" value={d.start} onChange={e => setD({ ...d, start: e.target.value })} /></Field>
        <Field label="Ended" hint="Leave empty if ongoing"><input className="input" type="date" value={d.end} onChange={e => setD({ ...d, end: e.target.value })} /></Field>
        <Field label="Description" full><textarea className="input" value={d.description} onChange={e => setD({ ...d, description: e.target.value })} /></Field>
        <Field label="Skills" hint="Comma separated"><input className="input" value={skills} onChange={e => setSkills(e.target.value)} /></Field>
        <Field label="Colour"><div className="colors">{SUBJECT_COLORS.map(c => <button key={c} type="button" style={{ ['--c' as string]: c }} aria-pressed={d.color === c} aria-label={c} onClick={() => setD({ ...d, color: c })} />)}</div></Field>
        <Field label="Achievements" hint="One per line" full><textarea className="input" value={ach} onChange={e => setAch(e.target.value)} /></Field>
      </form>
    </Modal>
  );
}

export function ProfilePage() {
  const ws = useWorkspace(w => w);
  const [editProfile, setEditProfile] = useState(false);
  const [act, setAct] = useState<Activity | null | 'new'>(null);
  const p = ws.profile, points = xp(ws), lv = level(points);
  const earned = BADGES.filter(b => b.earned(ws));
  const hours = Math.round(ws.sessions.reduce((a, s) => a + s.minutes, 0) / 60);
  const timeline = [...ws.activities].sort((a, b) => b.start.localeCompare(a.start));
  const initials = p.name.split(/\s+/).map(w => w[0]).join('').slice(0, 2).toUpperCase() || 'ME';

  return (
    <div className="page">
      <div className="profile-head card">
        <span className="avatar">{initials}</span>
        <div style={{ flex: 1, minWidth: 0 }}>
          <h1>{p.name || 'Your name'}</h1>
          <p className="muted">{[p.major, p.year, p.school].filter(Boolean).join(' · ') || 'Add your school and programme'}</p>
          {p.bio && <p className="small" style={{ marginTop: 6, maxWidth: '70ch' }}>{p.bio}</p>}
          <div className="chips" style={{ marginTop: 8 }}>{p.skills.map(s => <span key={s} className="tag">{s}</span>)}{p.languages.map(l => <span key={l} className="tag">{l}</span>)}</div>
        </div>
        <div className="lv">
          <div className="row"><b>Level {lv.level}</b><span className="spacer" /><span className="mono small faint">{lv.into}/{lv.need} XP</span></div>
          <ProgressBar value={lv.pct} label="Level progress" />
          <span className="tiny faint">{points.toLocaleString()} XP total — earned by focusing, finishing tasks, reviewing cards and logging activities.</span>
        </div>
        <Button icon="edit" onClick={() => setEditProfile(true)}>Edit</Button>
      </div>
      <div className="kpi-row">
        <div className="card kpi-card"><div className="l">Term GPA</div><div className="v">{termGpa(ws).toFixed(2)}</div><div className="s">{ws.subjects.length} subjects</div></div>
        <div className="card kpi-card"><div className="l">Study hours</div><div className="v">{hours}h</div><div className="s">all time</div></div>
        <div className="card kpi-card"><div className="l">Current streak</div><div className="v">{streak(ws)} days</div><div className="s">keep it going</div></div>
        <div className="card kpi-card"><div className="l">Badges</div><div className="v">{earned.length}/{BADGES.length}</div><div className="s">unlocked</div></div>
      </div>
      <div className="subj-grid-detail">
        <Card title="Activities & achievements" icon="trophy" action={<Button size="sm" icon="plus" onClick={() => setAct('new')}>Add</Button>}>
          {timeline.length === 0 ? <EmptyState icon="trophy" title="No activities yet">Clubs, sports, volunteering, competitions and jobs — build your timeline for applications.</EmptyState> : (
            <div className="timeline">
              {timeline.map(a => (
                <button key={a.id} type="button" className="tl-entry" style={{ ['--c' as string]: a.color }} onClick={() => setAct(a)}>
                  <span className="faint tiny mono">{fmt(a.start, { month: 'short', year: 'numeric' })} – {a.end ? fmt(a.end, { month: 'short', year: 'numeric' }) : 'now'}</span>
                  <b>{a.name}</b><span className="tag">{a.type}</span>
                  {a.description && <span className="small muted">{a.description}</span>}
                  {a.achievements.length > 0 && <ul className="small">{a.achievements.map(x => <li key={x}>{x}</li>)}</ul>}
                  {a.skills.length > 0 && <span className="chips">{a.skills.map(s => <span key={s} className="tag">{s}</span>)}</span>}
                </button>
              ))}
            </div>
          )}
        </Card>
        <Card title="Badges" icon="award">
          <div className="badges">
            {BADGES.map(b => { const on = earned.includes(b); return (
              <div key={b.id} className={`bdg${on ? ' on' : ''}`} title={b.desc}><span><Icon name={b.icon} /></span><b>{b.name}</b><small>{b.desc}</small></div>
            ); })}
          </div>
        </Card>
      </div>
      {editProfile && <ProfileEditor p={p} onClose={() => setEditProfile(false)} />}
      {act && <ActivityEditor a={act === 'new' ? null : act} onClose={() => setAct(null)} />}
    </div>
  );
}
