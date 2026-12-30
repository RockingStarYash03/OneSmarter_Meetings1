import { lazy, Suspense, useEffect, useState } from "react";
import { api, ApiError, errorMessage } from "../../api";
import type { Meeting, Principal } from "../../api";
import { Brand, InviteDetail, Loading, Notice, ScheduleModal } from "../../components";
import { dayKey } from "../../dates";
import { DeviceCheck } from "../../devices";
import { AdminAnalytics } from "../../reports";
import { allowedPages, pageFromHash } from "./navigation";
import type { Page } from "./navigation";
import { Overview } from "./Overview";
import { CalendarPage, MeetingsPage, SettingsPage } from "./MeetingPages";
import type { MeetingFilter } from "./MeetingPages";
import { useWorkspaceData } from "./useWorkspaceData";
import { WorkspaceShell } from "./WorkspaceShell";

const LiveRoom = lazy(() => import("../../live-room"));

export function Workspace({ principal, onLogout }: { principal: Principal; onLogout: () => void }) {
  const [page, setPage] = useState<Page>(() => pageFromHash(principal.role));
  const [month, setMonth] = useState(() => dayKey(new Date()).slice(0, 7));
  const [selected, setSelected] = useState(() => dayKey(new Date()));
  const [filter, setFilter] = useState<MeetingFilter>("upcoming");
  const [schedule, setSchedule] = useState(false);
  const [detail, setDetail] = useState<Meeting | null>(null);
  const [live, setLive] = useState<Meeting | null>(null);
  const [toast, setToast] = useState("");
  const [logoutBusy, setLogoutBusy] = useState(false);
  const data = useWorkspaceData(month, onLogout);

  function resetPage(target: Page) {
    setPage(target);
    setDetail(null);
    setToast("");
    window.scrollTo(0, 0);
  }

  function navigate(target: Page) {
    if (!allowedPages(principal.role).some(item => item.id === target)) return;
    location.hash = target;
    resetPage(target);
  }

  useEffect(() => {
    const handleHash = () => resetPage(pageFromHash(principal.role));
    window.addEventListener("hashchange", handleHash);
    return () => window.removeEventListener("hashchange", handleHash);
  }, [principal.role]);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(""), 4500);
    return () => clearTimeout(timer);
  }, [toast]);

  function chooseDay(key: string) { setSelected(key); setMonth(key.slice(0, 7)); }
  function updateMonth(key: string) { setMonth(key); setSelected(key + "-01"); }

  async function logout() {
    setLogoutBusy(true);
    try { await api.logout(); onLogout(); }
    catch (e) {
      if (e instanceof ApiError && e.status === 401) onLogout();
      else setToast(errorMessage(e));
    } finally { setLogoutBusy(false); }
  }

  if (live) return <Suspense fallback={<div className="boot"><Brand/><Loading/></div>}>
    <LiveRoom meeting={live} principal={principal} onExit={() => { setLive(null); data.refresh(); }}
      onEnded={() => { setLive(null); data.refresh(); setToast("Meeting ended for everyone."); }}/>
  </Suspense>;

  const pageProps = {
    principal, month, meetings: data.meetings, loading: data.loading, error: data.error,
    onMonth: updateMonth, onMeeting: setDetail,
    onSchedule: principal.role === "host" ? () => setSchedule(true) : undefined,
  };

  return <>
    <WorkspaceShell principal={principal} page={page} health={data.health} mediaReady={data.mediaReady}
      onNavigate={navigate} onRefresh={data.refresh} onLogout={() => void logout()} logoutBusy={logoutBusy}>
      {data.error && <Notice kind="error">{data.error} <button className="link" onClick={data.refresh}>Retry</button></Notice>}
      {toast && <Notice>{toast}</Notice>}
      {page === "overview" && <Overview {...pageProps} selected={selected} upcoming={data.upcoming} onDay={chooseDay} onNavigate={navigate}/>}
      {page === "meetings" && <MeetingsPage {...pageProps} upcoming={data.upcoming} filter={filter} onFilter={setFilter}/>}
      {page === "calendar" && <CalendarPage {...pageProps} selected={selected} onDay={chooseDay}/>}
      {page === "analytics" && (principal.role === "admin" ? <AdminAnalytics/> : <Notice kind="error">Administrator access is required.</Notice>)}
      {page === "devices" && <DeviceCheck/>}
      {page === "settings" && <SettingsPage principal={principal} health={data.health} mediaReady={data.mediaReady} logoutBusy={logoutBusy} onLogout={() => void logout()}/>}
    </WorkspaceShell>
    {schedule && <ScheduleModal onClose={() => setSchedule(false)} onCreated={meeting => {
      setSchedule(false); setToast("Meeting scheduled successfully.");
      chooseDay(dayKey(new Date(meeting.startsAt))); data.refresh(); setDetail(meeting);
    }}/>}
    {detail && <InviteDetail key={detail.id} meeting={detail} principal={principal} onClose={() => setDetail(null)}
      onUpdate={data.refresh} onDevice={() => navigate("devices")} onEnter={meeting => { setDetail(null); setLive(meeting); }} mediaReady={data.mediaReady}/>}
  </>;
}
