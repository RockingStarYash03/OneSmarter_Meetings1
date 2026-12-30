import { LogOut } from "lucide-react";
import type { Health, Meeting, Principal } from "../../api";
import { nameOf } from "../../api";
import { Calendar, Loading, MeetingList, Notice } from "../../components";
import { dayKey, fullDate, startOf, zone } from "../../dates";
import { PageHeading } from "./PageHeading";

interface MeetingProps {
  principal: Principal;
  meetings: Meeting[];
  loading: boolean;
  error: string;
  month: string;
  onMonth: (month: string) => void;
  onMeeting: (meeting: Meeting) => void;
  onSchedule: (() => void) | undefined;
}

export type MeetingFilter = "upcoming" | "all" | "cancelled";

export function MeetingsPage(p: MeetingProps & { upcoming: Meeting[]; filter: MeetingFilter; onFilter: (value: MeetingFilter) => void }) {
  const { filter, onFilter: setFilter } = p;
  return <>
    <PageHeading eyebrow="MEETINGS" title="My meetings" description="Manage your reservations and invitations." onSchedule={p.onSchedule}/>
    <section className="panel">
      <div className="section-title">
        <h2>Your meetings</h2>
        {filter !== "upcoming" && <label className="month-input">Month <input aria-label="Meeting month" type="month" value={p.month}
          onChange={e => { if (/^\d{4}-\d{2}$/.test(e.target.value)) p.onMonth(e.target.value); }}/></label>}
      </div>
      <div className="tabs">{(["upcoming", "all", "cancelled"] as const).map(item => <button key={item}
        className={filter === item ? "selected" : ""} aria-pressed={filter === item} onClick={() => setFilter(item)}>{nameOf(item)}</button>)}</div>
      {p.loading ? <Loading/> : p.error ? <p className="muted">Unable to load meetings.</p> :
        <MeetingList searchable meetings={filter === "upcoming" ? p.upcoming : p.meetings.filter(m => filter === "all" || m.status === "cancelled")}
          principal={p.principal} onOpen={p.onMeeting}/>}
    </section>
  </>;
}

export function CalendarPage(p: MeetingProps & { selected: string; onDay: (date: string) => void }) {
  const daily = p.meetings.filter(m => dayKey(new Date(m.startsAt)) === p.selected);
  return <>
    <PageHeading eyebrow="YOUR SCHEDULE" title="Meeting calendar" description="Plan your month. All calendar times are in India Standard Time." onSchedule={p.onSchedule}/>
    <div className="calendar-page">
      <section className="panel"><Calendar month={p.month} setMonth={p.onMonth} selected={p.selected} onSelect={p.onDay} meetings={p.meetings}/></section>
      <section className="panel">
        <div className="section-title"><div><h2>{fullDate(startOf(p.selected))}</h2><p>{p.loading || p.error ? "—" : daily.length} meeting(s)</p></div></div>
        {p.loading ? <Loading/> : p.error ? <p className="muted">Unable to load meetings.</p> : <MeetingList meetings={daily} principal={p.principal} onOpen={p.onMeeting}/>}
      </section>
    </div>
  </>;
}

export function SettingsPage({ principal, health, mediaReady, logoutBusy, onLogout }: {
  principal: Principal; health: Health | null; mediaReady: boolean; logoutBusy: boolean; onLogout: () => void;
}) {
  return <>
    <PageHeading eyebrow="WORKSPACE SETTINGS" title="Account & security" description="Review your identity, permissions and workspace configuration."/>
    <div className="settings-grid">
      <section className="panel"><h2>Your account</h2>
        <dl><dt>Employee</dt><dd>{nameOf(principal.employeeId)}</dd>
          <dt>Organization</dt><dd>{nameOf(principal.organizationId)}</dd>
          <dt>Role</dt><dd>{nameOf(principal.role)}</dd>
          <dt>Calendar timezone</dt><dd>{zone}</dd></dl>
        <button className="button secondary" disabled={logoutBusy} onClick={onLogout}><LogOut size={17}/>Sign out</button>
      </section>
      <section className="panel"><h2>Workspace readiness</h2>
        <dl><dt>Control plane</dt><dd>{health?.status === "ok" ? "Available" : "Unavailable"}</dd>
          <dt>Media engine</dt><dd>{mediaReady ? "Configured" : "Not configured"}</dd>
          <dt>Room capacity target</dt><dd>{health?.transport==="mesh"?"2 concurrent rooms · 4 per room (direct pilot)":"2 concurrent rooms · 13 per room"}</dd>
          <dt>Company sign-in</dt><dd>Identity provider configuration pending</dd></dl>
        <Notice>Capacity is a target enforced at the control plane, not a certified media performance result.</Notice>
      </section>
    </div>
  </>;
}
