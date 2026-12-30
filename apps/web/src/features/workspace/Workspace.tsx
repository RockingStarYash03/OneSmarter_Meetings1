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
const MeshRoom = lazy(() => import("../live/MeshRoom"));

export function Workspace({ principal, onLogout }: { principal: Principal; onLogout: () => void }) {
  const [page, setPage] = useState<Page>(() => pageFromHash(principal.role));
  const [month, setMonth] = useState(() => dayKey(new Date()).slice(0, 7));
  const [selected, setSelected] = useState(() => dayKey(new Date()));
  const [filter, setFilter] = useState<MeetingFilter>("upcoming");
  const [schedule, setSchedule] = useState(false);
  const [detail, setDetail] = useState<Meeting | null>(null);
  const [live, setLive] = useState<{meeting:Meeting;mesh:boolean} | null>(null);
  const [toast, setToast] = useState("");
  const [logoutBusy, setLogoutBusy] = useState(false);
  const [instantBusy,setInstantBusy]=useState(false);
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

  useEffect(()=>{
    const id=location.hash.match(/^#meeting=([a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})$/)?.[1];
    if(!id)return;
    const c=new AbortController();
    api.get(id,c.signal).then(m=>{if(!c.signal.aborted){setPage("meetings");setDetail(m);history.replaceState(null,"","#meetings");}}).catch(e=>{if(!c.signal.aborted)setToast(errorMessage(e));});
    return ()=>c.abort();
  },[]);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(""), 4500);
    return () => clearTimeout(timer);
  }, [toast]);

  function chooseDay(key: string) { setSelected(key); setMonth(key.slice(0, 7)); }
  function updateMonth(key: string) { setMonth(key); setSelected(key + "-01"); }

  async function instant(){
    if(instantBusy||principal.role!=="host"||data.health?.transport!=="mesh")return;
    setInstantBusy(true);
    try{
      let m:Meeting|undefined;
      const candidates=data.upcoming.filter(x=>x.hostId===principal.employeeId&&+new Date(x.startsAt)-15*60000<=Date.now());
      for(const candidate of candidates){const s=await api.mediaStatus(candidate.id);if(s.state!=="ended"&&s.state!=="ending"){m=candidate;break;}}
      if(!m){
        const result=await api.create({title:"Instant meeting",localStart:new Date(Date.now()+120000).toISOString().slice(0,16),timezone:"UTC",durationMinutes:60,recurrence:{frequency:"once",interval:1,count:1}});
        m=result.occurrences[0];if(!m)throw Error("Meeting was not created.");
      }
      await api.mediaStart(m.id);setLive({meeting:await api.get(m.id),mesh:true});data.refresh();
    }catch(e){setToast(errorMessage(e));}finally{setInstantBusy(false);}
  }
  async function logout() {
    setLogoutBusy(true);
    try { await api.logout(); onLogout(); }
    catch (e) {
      if (e instanceof ApiError && e.status === 401) onLogout();
      else setToast(errorMessage(e));
    } finally { setLogoutBusy(false); }
  }

  const CallRoom=live?.mesh?MeshRoom:LiveRoom;
  if (live) return <Suspense fallback={<div className="boot"><Brand/><Loading/></div>}>
    <CallRoom meeting={live.meeting} principal={principal} onExit={() => { setLive(null); data.refresh(); }}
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
      {page === "overview" && <Overview {...pageProps} selected={selected} upcoming={data.upcoming} onDay={chooseDay} onNavigate={navigate} onInstant={data.health?.transport==="mesh"&&principal.role==="host"?()=>void instant():undefined} instantBusy={instantBusy} meshPreview={data.health?.transport==="mesh"} mediaReady={data.mediaReady}/>}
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
      onUpdate={data.refresh} onDevice={() => navigate("devices")} onEnter={meeting => { setDetail(null); setLive({meeting,mesh:data.health?.transport==="mesh"}); }} mediaReady={data.mediaReady} meshPreview={data.health?.transport==="mesh"}/>}
  </>;
}
