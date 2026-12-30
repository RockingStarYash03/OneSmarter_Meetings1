import { ArrowRight, ArrowUpRight, CalendarDays, CalendarPlus, Clock3, Headphones, MonitorUp, UsersRound, Video } from "lucide-react";
import type { Meeting, Principal } from "../../api";
import { nameOf } from "../../api";
import { Calendar, Loading, MeetingList } from "../../components";
import { dayKey, dayLabel, fullDate, timeLabel } from "../../dates";
import type { Page } from "./navigation";
import { JoinMeetingCard } from "../meetings/JoinMeetingCard";
import { PageHeading } from "./PageHeading";

interface Props {
  principal: Principal; month: string; selected: string; meetings: Meeting[];
  upcoming: Meeting[]; loading: boolean; error: string;
  onMonth: (month: string) => void; onDay: (key: string) => void;
  onNavigate: (page: Page) => void; onMeeting: (meeting: Meeting) => void;
  onSchedule: (() => void) | undefined;
  onInstant?: (()=>void) | undefined;
  instantBusy?: boolean;
  meshPreview?:boolean; mediaReady?:boolean;
}

const deviceTools = [
  { icon: Video, title: "Camera & microphone", description: "Check your framing and audio" },
  { icon: MonitorUp, title: "Screen sharing", description: "Preview your selected window" },
  { icon: Headphones, title: "Speaker playback", description: "Test your audio output" },
];

export function Overview(p: Props) {
  const today = dayKey(new Date());
  const todayMeetings = p.upcoming.filter(m => dayKey(new Date(m.startsAt)) === today);
  const next = p.upcoming[0];
  const displayName = nameOf(p.principal.employeeId);
  const metrics = [
    { icon: CalendarDays, label: "Today’s meetings", value: todayMeetings.length, description: "Scheduled for today", color: "red" },
    { icon: Clock3, label: "Upcoming", value: p.upcoming.length, description: "Over the next 60 days", color: "blue" },
    { icon: UsersRound, label: "Hosted by you", value: p.upcoming.filter(m => m.hostId === p.principal.employeeId).length, description: "Upcoming reservations", color: "green" },
  ];
  return <>
    <PageHeading eyebrow={fullDate(new Date())} title={`Hello, ${displayName}.`}
      description="Your meetings, invitations and team conversations in one place."/>
    <section className="hero" aria-labelledby="overview-hero">
      <div className="hero-copy">
        <div className="hero-tag"><Video size={15}/> {p.mediaReady ? "MEETINGS READY" : "MEETING WORKSPACE"}</div>
        <h2 id="overview-hero">Connect with<br/> your team.</h2>
        <p>Start a conversation now, or schedule time for your team.</p>
        <div className="row wrap">
          {p.onInstant && <button className="button hero-button" disabled={p.instantBusy} onClick={p.onInstant}><Video size={18}/>{p.instantBusy?"Starting…":"Start instant meeting"}</button>}
          {p.onSchedule && <button className={"button "+(p.onInstant?"hero-secondary":"hero-button")} onClick={p.onSchedule}><CalendarPlus size={18}/>Schedule meeting <ArrowRight size={17}/></button>}
          <button className="button hero-secondary" onClick={() => p.onNavigate("devices")}><Headphones size={18}/>Check devices</button>
        </div>
      </div>
      <div className="hero-next">
        <div className="hero-next-top"><span className="hero-next-icon"><CalendarDays size={23}/></span><span className="hero-next-label">Next on your calendar</span></div>
        {p.loading ? <p className="hero-next-empty">Loading your schedule…</p> : p.error ? <p className="hero-next-empty">Schedule unavailable. Refresh the workspace to retry.</p> : next ? <>
          <h3>{next.title}</h3>
          <div className="hero-next-date"><CalendarDays size={16}/>{dayLabel(new Date(next.startsAt))}</div>
          <div className="hero-next-date"><Clock3 size={16}/>{timeLabel(new Date(next.startsAt))} — {timeLabel(new Date(next.endsAt))} IST</div>
          <button className="button hero-detail" onClick={() => p.onMeeting(next)}>View meeting details <ArrowUpRight size={16}/></button>
        </> : <>
          <h3>You're all caught up.</h3><p>No upcoming meetings in your calendar.</p>
          <button className="button hero-detail" onClick={() => p.onNavigate("calendar")}>Open calendar <ArrowUpRight size={16}/></button>
        </>}
      </div>
    </section>
    <div className="metrics">
      {metrics.map(metric => <section className="metric panel" key={metric.label}>
        <div className={"metric-icon " + metric.color}><metric.icon size={22}/></div>
        <div><p>{metric.label}</p><strong>{p.loading || p.error ? "—" : metric.value}</strong><small>{metric.description}</small></div>
      </section>)}
    </div>
    <div className="dashboard-grid overview-grid">
      <div className="overview-agenda-stack">
      {p.meshPreview&&<JoinMeetingCard onMeeting={p.onMeeting} ready={!!p.mediaReady}/>}
      <section className="panel agenda">
        <div className="section-title"><div><h2>Upcoming meetings</h2><p>Stay ahead of your schedule.</p></div>
          <button className="link" onClick={() => p.onNavigate("meetings")}>View all <ArrowUpRight size={15}/></button>
        </div>
        {p.loading ? <Loading/> : p.error ? <p className="muted">Unable to load meetings.</p> :
          <MeetingList meetings={p.upcoming.slice(0, 5)} principal={p.principal} onOpen={p.onMeeting}/>}
      </section>
      </div>
      <section className="panel calendar-panel">
        <div className="section-title"><h2>Calendar</h2>
          <button className="link" onClick={() => p.onNavigate("calendar")}>Open <ArrowUpRight size={15}/></button>
        </div>
        <Calendar compact month={p.month} setMonth={p.onMonth} selected={p.selected}
          onSelect={key => { p.onDay(key); p.onNavigate("calendar"); }} meetings={p.meetings}/>
      </section>
      <section className="panel tools-panel">
        <div className="section-title"><div><h2>Ready for your next call?</h2><p>Private local tests, without joining a meeting.</p></div></div>
        <div className="quick-tools">{deviceTools.map(tool => <button key={tool.title} onClick={() => p.onNavigate("devices")}>
          <span className="quick-icon"><tool.icon size={21}/></span><span><strong>{tool.title}</strong><small>{tool.description}</small></span><ArrowRight size={16}/>
        </button>)}</div>
      </section>
    </div>
  </>;
}
