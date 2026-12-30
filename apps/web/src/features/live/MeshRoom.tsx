import {useCallback,useEffect,useRef,useState} from "react";
import type {ReactNode} from "react";
import {ArrowLeft,Camera,CameraOff,Check,Copy,Hand,Info,LayoutGrid,Maximize2,MessageCircle,Mic,MicOff,Minimize2,MonitorOff,MonitorUp,PanelTop,PhoneOff,Pin,PinOff,Radio,Share2,ShieldCheck,UsersRound,Video,Wifi,Volume2} from "lucide-react";
import {api,errorMessage,nameOf} from "../../api";
import type {Meeting,Principal,Waiting,MeshMedia} from "../../api";
import {Brand,Modal,Notice} from "../../ui/primitives";
import {MeshClient,initialMeshView} from "./mesh-client";
import {useCollaboration} from "../../use-collaboration";
import {useMeetingRecording} from "../../use-meeting-recording";
import {CollaborationPanel,ReactionPicker,ReactionStrip,RecordingDownload,RecordingStatusBanner} from "../../collaboration-panel";
import type {SidePanel} from "../../collaboration-panel";
import {ConnectionDetails,MeetingTimer,MicLevel,SpeakerVolume} from "./MeshMediaControls";
import {invitationUrl,shareInvitation} from "../meetings/invitation";
import "../../live-room.css";
import "./mesh-room.css";

function Surface({stream,screen,local}:{stream:MediaStream;screen:boolean;local:boolean}){
 const ref=useRef<HTMLVideoElement>(null);
 useEffect(()=>{const el=ref.current;if(el){el.srcObject=stream;void el.play().catch(()=>{});}return()=>{if(el)el.srcObject=null;};},[stream]);
 return <video ref={ref} muted autoPlay playsInline aria-label={screen?"Shared screen":"Camera video"} className={screen?"presentation-video":local?"local-camera":"remote-camera"}/>;
}
function Audio({stream,volume,onBlocked}:{stream:MediaStream;volume:number;onBlocked:()=>void}){
 const ref=useRef<HTMLAudioElement>(null);
 useEffect(()=>{const el=ref.current;if(el){el.srcObject=stream;void el.play().catch(onBlocked);}return()=>{if(el)el.srcObject=null;};},[stream,onBlocked]);
 useEffect(()=>{if(ref.current)ref.current.volume=volume/100;},[volume]);
 return <audio ref={ref} autoPlay data-mesh-audio/>;
}
type Tile={id:string;employeeId:string;local:boolean;media:MeshMedia;connection:string;video?:MediaStream|null;audio?:MediaStream};
function Person({person,hostId,pinned,raised,onPin,onExpand}:{person:Tile;hostId:string;pinned:boolean;raised:boolean;onPin:()=>void;onExpand:()=>void}){
 const name=nameOf(person.employeeId),track=person.video?.getVideoTracks()[0];
 const video=person.media.video!=="off"&&track&&track.readyState==="live"&&!track.muted&&person.video;
 return <div className={"live-tile "+(pinned?"mesh-pinned":"")} data-participant={person.employeeId}>
  {video?<Surface stream={video} screen={person.media.video==="screen"} local={person.local}/>:<div className="live-avatar-stage"><div className="live-avatar">{name.split(" ").slice(0,2).map(x=>x[0]).join("")}</div><strong>{name}</strong><small>{person.media.video==="off"?"Camera off":"Waiting for video"}</small></div>}
  <div className="mesh-role">{person.employeeId===hostId?"Host":"Participant"}{person.local?" · You":""}</div>
  <div className="live-tile-name"><span>{name}{person.local?" (you)":""}</span>{raised&&<Hand size={15} aria-label="Hand raised"/>}{person.media.mic?<Mic size={16}/>:<MicOff size={16}/>}</div>
  <div className="quality-pill"><Wifi size={14}/>{person.local?"Local":person.connection}</div>
  <div className="mesh-tile-tools"><button aria-label={(pinned?"Unpin ":"Pin ")+name} title={pinned?"Unpin participant":"Pin participant"} onClick={onPin}>{pinned?<PinOff size={16}/>:<Pin size={16}/>}</button><button aria-label={"Expand "+name} title="Expand participant" onClick={onExpand}><Maximize2 size={16}/></button></div>
 </div>;
}
function Control({label,icon,selected,off,disabled,onClick,extra=""}:{label:string;icon:ReactNode;selected?:boolean;off?:boolean;disabled?:boolean;onClick:()=>void;extra?:string}){
 return <button className={"live-control "+(selected?"selected ":"")+(off?"off ":"")+extra} aria-label={label} aria-pressed={selected} disabled={disabled} onClick={onClick}>{icon}<span>{label}</span></button>;
}
export default function MeshRoom({meeting,principal,onExit,onEnded}:{meeting:Meeting;principal:Principal;onExit:()=>void;onEnded:()=>void}){
 const [directory,setDirectory]=useState<{employeeId:string;role:string}[]>([]),[guest,setGuest]=useState("");
 const [view,setView]=useState(initialMeshView),[attempt,setAttempt]=useState(0),[error,setError]=useState(""),[waiting,setWaiting]=useState<Waiting[]>([]);
 const [panel,setPanel]=useState<SidePanel|"details"|null>("people"),[confirm,setConfirm]=useState(false),[copied,setCopied]=useState(false),[full,setFull]=useState(false),[focus,setFocus]=useState(true),[pinned,setPinned]=useState<string|null>(null),[audioBlocked,setAudioBlocked]=useState(false),[busy,setBusy]=useState(false),[volume,setVolume]=useState(100),[exitTarget,setExitTarget]=useState<"leave"|"end"|null>(null);
 const engine=useRef<MeshClient|null>(null),stage=useRef<HTMLDivElement>(null);
 const host=principal.role==="host"&&principal.employeeId===meeting.hostId;
 const onAudioBlocked=useCallback(()=>setAudioBlocked(true),[]);
 const collab=useCollaboration(meeting.id,view.ready);
 const recording=useMeetingRecording(meeting.id,host,view.ready,collab),recordingRef=useRef(recording);recordingRef.current=recording;
 useEffect(()=>{const client=new MeshClient(meeting.id,setView,()=>recordingRef.current.membershipChanged());engine.current=client;client.start();return()=>{client.dispose();engine.current=null;};},[meeting.id,attempt]);
 useEffect(()=>{if(!host||!view.ready)return;const c=new AbortController();let loading=false;const refresh=async()=>{if(loading||c.signal.aborted)return;loading=true;try{const list=await api.waiting(meeting.id,c.signal);if(!c.signal.aborted)setWaiting(list);}catch{/* retry */}finally{loading=false;}};void refresh();const timer=setInterval(()=>void refresh(),2500);return()=>{c.abort();clearInterval(timer);};},[host,meeting.id,view.ready]);
 useEffect(()=>{if(!host)return;const c=new AbortController();api.directory(c.signal).then(x=>{if(!c.signal.aborted)setDirectory(x);}).catch(()=>{});return()=>c.abort();},[host]);
 useEffect(()=>{const target=stage.current;const change=()=>setFull(document.fullscreenElement===target);document.addEventListener("fullscreenchange",change);return()=>{document.removeEventListener("fullscreenchange",change);if(document.fullscreenElement===target)void document.exitFullscreen().catch(()=>{});};},[]);
 const people:Tile[]=[{id:"local",employeeId:principal.employeeId,local:true,media:view.media,connection:"connected",video:view.localVideo},...view.peers.map(p=>({...p,local:false}))];
 const presentation=people.find(p=>p.media.video==="screen"&&p.video&&p.video.getVideoTracks().some(t=>t.readyState==="live"&&!t.muted));
 useEffect(()=>{if(presentation){setFocus(true);setPinned(null);}},[presentation?.id]);
 useEffect(()=>{if(pinned&&!people.some(p=>p.id===pinned))setPinned(null);},[pinned,view.peers]);
 const showing=focus&&presentation?.video;
 const featured=!showing&&pinned?people.find(p=>p.id===pinned):undefined;
 const connected=view.peers.filter(p=>p.connection==="connected").length;
 const recordingState=collab.fresh?collab.snapshot?.recording.state:undefined;
 const capturing=recording.local.state==="recording"||recordingState==="recording";
 const raised=collab.fresh?collab.snapshot?.hands??[]:[];
 const handRaised=raised.includes(principal.employeeId);
 const togglePanel=(next:SidePanel|"details")=>setPanel(p=>p===next?null:next);
 async function copy(){try{await navigator.clipboard.writeText(invitationUrl(meeting.id));setCopied(true);setTimeout(()=>setCopied(false),2000);}catch(e){setError(errorMessage(e));}}
 async function share(){try{const result=await shareInvitation(meeting.id,meeting.title);if(result){setCopied(true);setTimeout(()=>setCopied(false),2000);}}catch(e){setError(errorMessage(e));}}
 async function fullscreen(){try{if(document.fullscreenElement)await document.exitFullscreen();else await stage.current?.requestFullscreen();}catch(e){setError(errorMessage(e));}}
 async function decide(id:string,decision:"admit"|"reject"){if(busy)return;setBusy(true);setError("");try{await api.decide(meeting.id,id,decision);setWaiting(await api.waiting(meeting.id));}catch(e){setError(errorMessage(e));}finally{setBusy(false);}}
 async function invite(){if(!guest||busy)return;setBusy(true);try{await api.invite(meeting.id,guest);setGuest("");setError("");}catch(e){setError(errorMessage(e));}finally{setBusy(false);}}
 async function end(){if(busy)return;setBusy(true);try{await api.mediaEnd(meeting.id);engine.current?.dispose();onEnded();}catch(e){setError(errorMessage(e));}finally{setBusy(false);}}
 function leave(){engine.current?.dispose();onExit();}
 function requestExit(target:"leave"|"end"){const local=recordingRef.current.local;recordingRef.current.invalidate("exit");if(local.url||["recording","stopping"].includes(local.state)){setExitTarget(target);return;}if(target==="end")void end();else leave();}
 async function unlock(){const results=await Promise.allSettled([...document.querySelectorAll<HTMLAudioElement>("[data-mesh-audio]")].map(el=>el.play()));setAudioBlocked(results.some(x=>x.status==="rejected"));}
 function tile(p:Tile){return <Person key={p.id} person={p} hostId={meeting.hostId} pinned={pinned===p.id} raised={raised.includes(p.employeeId)} onPin={()=>{setFocus(false);setPinned(v=>v===p.id?null:p.id);}} onExpand={()=>{setFocus(p.media.video==="screen");setPinned(p.id);void fullscreen();}}/>;}
 const roomPeople=<><div className="section-title"><h2>Connected people</h2><span className="status neutral">{view.ready?people.length:0} / 4</span></div>{view.ready&&people.map(p=><div className="live-person" key={p.id}><div className="person-avatar">{nameOf(p.employeeId)[0]}</div><div><strong>{nameOf(p.employeeId)}{p.local?" (you)":""}</strong><small>{p.employeeId===meeting.hostId?"Host · ":""}{p.local?"Local":p.connection}</small></div>{p.media.mic?<Mic size={16}/>:<MicOff size={16}/>}</div>)}
  {host&&<><div className="live-waiting"><h3>Invite a teammate</h3><div className="row wrap"><select aria-label="Select guest" value={guest} onChange={e=>setGuest(e.target.value)}><option value="">Select employee</option>{directory.filter(x=>x.role==="employee").map(x=><option key={x.employeeId} value={x.employeeId}>{nameOf(x.employeeId)}</option>)}</select><button className="button secondary small" disabled={!guest||busy} onClick={()=>void invite()}>Invite</button></div></div><div className="live-waiting"><h3>Waiting room</h3>{recordingState&&recordingState!=="idle"&&<Notice>Cancel or stop recording before admitting anyone new.</Notice>}{waiting.filter(w=>w.status==="pending").length===0?<p className="muted">No pending requests.</p>:waiting.filter(w=>w.status==="pending").map(w=><div className="waiting-person" key={w.employeeId}><strong>{nameOf(w.employeeId)}</strong><div className="row"><button className="button primary small" disabled={busy||!!recordingState&&recordingState!=="idle"} onClick={()=>void decide(w.employeeId,"admit")}>Admit</button><button className="button secondary small" disabled={busy} onClick={()=>void decide(w.employeeId,"reject")}>Reject</button></div></div>)}</div>{confirm?<div className="confirm-end"><p>End the room for everyone?</p><button className="button primary wide" disabled={busy} onClick={()=>requestExit("end")}>Confirm end for all</button><button className="link" onClick={()=>setConfirm(false)}>Cancel</button></div>:<button className="button secondary wide end-for-all" onClick={()=>setConfirm(true)}>End for all</button>}</>}
 </>;
 return <div className="live-workspace mesh-workspace">
  <header className="live-header"><Brand/><span className="live-header-divider"/><div className="mesh-title"><h1>{meeting.title}</h1><p><ShieldCheck size={13}/> Private workspace · Direct WebRTC</p></div><div className="live-head-actions"><MeetingTimer ready={view.ready}/><span className="mesh-stat"><UsersRound size={15}/>{view.ready?people.length:0}/4</span><span className={"live-connection "+(view.ready?"connected":"")}><Wifi size={15}/>{view.ready?(connected?connected+" direct links":"Waiting for peers"):"Disconnected"}</span><button className="button secondary" onClick={()=>requestExit("leave")}><ArrowLeft size={17}/>Workspace</button></div></header>
  <main className="live-main">
   <div className="mesh-banner"><div className="mesh-banner-icon"><Share2 size={22}/></div><div className="mesh-banner-copy"><strong>{people.length===1?"Your meeting is ready":"Meeting invitation"}</strong><span>Share with an invited employee. Guests request admission from the host.</span></div><div className="row wrap"><button className="button secondary" onClick={()=>void copy()}>{copied?<Check size={17}/>:<Copy size={17}/>} {copied?"Copied":"Copy invitation"}</button><button className="button primary" onClick={()=>void share()}><Share2 size={16}/>Share</button></div></div>
   {(view.error||error)&&<Notice kind="error">{view.error||error}</Notice>}
   {audioBlocked&&<button className="button primary audio-unlock" onClick={()=>void unlock()}><Volume2 size={18}/>Enable incoming audio</button>}
   <RecordingStatusBanner collaboration={collab} recording={recording} onOpen={()=>setPanel("recording")}/>
   <div className={"live-content "+(!panel?"no-people":"")}>
    <section className="live-stage-panel">
     <div className="live-stage-top"><div><h2>{showing?"Shared presentation":featured?"Focused participant":"Meeting room"}</h2><span>{view.ready?people.length:0} / 4 participants · {connected} connected peers</span></div><div className="row stage-tools"><div className="layout-toggle"><button className={!showing&&!featured?"selected":""} aria-label="Gallery view" onClick={()=>{setFocus(false);setPinned(null);}}><LayoutGrid size={17}/><span>Gallery</span></button><button className={featured?"selected":""} disabled={!view.ready} aria-label="Focus view" onClick={()=>{setFocus(false);setPinned(people[1]?.id??"local");}}><PanelTop size={17}/><span>Focus</span></button></div>{presentation&&<button className="button secondary small" onClick={()=>{setPinned(null);setFocus(v=>!v);}}>{focus?"Gallery":"Focus presentation"}</button>}<button className="icon-button" aria-label="Fullscreen" onClick={()=>void fullscreen()}>{full?<Minimize2 size={18}/>:<Maximize2 size={18}/>}</button></div></div>
     <div ref={stage} className={"live-stage "+(showing||featured?"presenting":"")+(featured?" speaker-layout":"")}>
      {full&&<><button className="button secondary stage-exit" onClick={()=>void fullscreen()}><Minimize2 size={16}/>Exit fullscreen</button>{(capturing||recordingState==="requested")&&<div className="fullscreen-recording-status"><Radio size={17}/><span>{capturing?"Recording reported":"Recording consent requested"}</span><button className="button secondary small" onClick={()=>{setPanel("recording");void fullscreen();}}>Review recording</button></div>}</>}
      {!view.ready?<div className="live-empty"><Video size={36}/><h3>{view.error?"Connection unavailable":"Connecting to room…"}</h3>{view.error&&<button className="button primary" onClick={()=>{setView(initialMeshView);setAttempt(a=>a+1);}}>Retry connection</button>}</div>:<>
       {showing&&presentation&&<div className="presentation-tile"><Surface stream={showing} screen local={presentation.local}/><div className="presentation-name"><MonitorUp size={17}/> {nameOf(presentation.employeeId)} is presenting</div><button className="presentation-full icon-button" aria-label="Expand presentation" onClick={()=>void fullscreen()}><Maximize2 size={17}/></button></div>}
       {featured&&<div className="speaker-stage">{tile(featured)}</div>}
       <div className="live-gallery" data-size={people.length}>{people.filter(p=>(!showing||p.id!==presentation?.id)&&(!featured||p.id!==featured.id)).map(tile)}
        {people.length===1&&!featured&&<div className="live-tile mesh-wait-tile"><div className="live-avatar-stage"><UsersRound size={34}/><strong>3 seats available</strong><small>Invite your teammates to join.</small><button className="button secondary small" onClick={()=>void copy()}><Copy size={15}/>Copy invite</button></div></div>}
       </div><ReactionStrip collaboration={collab}/>
      </>}
     </div>
     <div className="live-dock"><div className="mesh-audio-bar"><MicLevel stream={view.localAudio}/><SpeakerVolume value={volume} onChange={setVolume}/><span className="mesh-security-inline"><ShieldCheck size={15}/> {capturing?"Recording reported":recordingState==="requested"?"Consent requested":recordingState==="idle"?"No recording reported":"Recording status unavailable"}</span></div>
      <div className="live-controls">
       <Control label={view.media.mic?"Mute":"Unmute"} icon={view.media.mic?<Mic/>:<MicOff/>} off={!view.media.mic} disabled={!view.ready||view.busy} onClick={()=>void engine.current?.toggleMic()}/>
       <Control label={view.media.video==="camera"?"Stop camera":"Start camera"} icon={view.media.video==="camera"?<Camera/>:<CameraOff/>} off={view.media.video!=="camera"} disabled={!view.ready||view.busy} onClick={()=>void engine.current?.toggleCamera()}/>
       <Control label={view.media.video==="screen"?"Stop sharing":"Share screen"} icon={view.media.video==="screen"?<MonitorOff/>:<MonitorUp/>} selected={view.media.video==="screen"} disabled={!view.ready||view.busy||!navigator.mediaDevices?.getDisplayMedia} onClick={()=>void engine.current?.toggleScreen()}/>
       <Control label="People" icon={<UsersRound/>} selected={panel==="people"} onClick={()=>togglePanel("people")}/>
       <Control label="Chat" icon={<MessageCircle/>} selected={panel==="chat"} onClick={()=>togglePanel("chat")}/>
       <Control label={handRaised?"Lower hand":"Raise hand"} icon={<Hand/>} selected={handRaised} disabled={!view.ready||!collab.fresh||collab.busy} onClick={()=>void collab.mutate(s=>api.raiseHand(meeting.id,!handRaised,s))}/>
       <ReactionPicker id={meeting.id} collaboration={collab}/>
       <Control label="Recording" icon={<Radio/>} selected={panel==="recording"} extra={capturing?"recording-live":""} onClick={()=>togglePanel("recording")}/>
       <Control label="Details" icon={<Info/>} selected={panel==="details"} onClick={()=>togglePanel("details")}/>
       <Control label="Leave" icon={<PhoneOff/>} extra="leave" onClick={()=>requestExit("leave")}/>
      </div>
     </div>
    </section>
    {panel&&panel!=="details"&&<CollaborationPanel panel={panel} onSelect={setPanel} onClose={()=>setPanel(null)} id={meeting.id} employeeId={principal.employeeId} host={host} collaboration={collab} recording={recording} people={roomPeople}/>}
    {panel==="details"&&<aside className="mesh-side"><div className="section-title"><h2>Meeting details</h2><button className="link" onClick={()=>setPanel(null)}>Close</button></div><dl className="mesh-details"><dt>Meeting</dt><dd>{meeting.title}</dd><dt>Host</dt><dd>{nameOf(meeting.hostId)}</dd><dt>Room code</dt><dd className="mesh-code">{meeting.id}</dd><dt>Scheduled end</dt><dd>{new Date(meeting.endsAt).toLocaleString()}</dd></dl><button className="button secondary" onClick={()=>void copy()}><Copy size={16}/>Copy invitation</button><ConnectionDetails engine={engine.current} ready={view.ready}/><Notice>Free direct-call pilot. No TURN relay, automatic server recording or certified attendance. Company confidential meetings require production authentication and infrastructure.</Notice></aside>}
   </div>
   {view.peers.map(p=>p.audio?<Audio key={p.id} stream={p.audio} volume={volume} onBlocked={onAudioBlocked}/>:null)}
  </main>
  {exitTarget&&<Modal title={exitTarget==="end"?"End meeting and leave?":"Leave meeting?"} onClose={()=>setExitTarget(null)}><div className="detail-body"><p>Local recording is stopping or ready. Download the file before leaving this room; closing this page discards it.</p>{recording.local.state==="stopping"&&<p role="status">Finishing the local recording…</p>}<RecordingDownload recording={recording}/><div className="row wrap"><button className="button secondary" onClick={()=>setExitTarget(null)}>Stay in room</button><button className="button primary" onClick={()=>{const target=exitTarget;setExitTarget(null);if(target==="end")void end();else leave();}}>{exitTarget==="end"?"End for all and leave":"Leave and discard"}</button></div></div></Modal>}
 </div>;
}
