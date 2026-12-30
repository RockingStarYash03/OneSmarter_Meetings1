import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, Camera, CameraOff, Check, Copy, Maximize2, MessageCircle, Mic, MicOff, Minimize2, MonitorOff, MonitorUp, PhoneOff, UsersRound, Video, Wifi, Volume2 } from "lucide-react";
import { api,errorMessage,nameOf } from "../../api";
import type { Meeting,Principal,Waiting,MeshMedia } from "../../api";
import { Brand,Notice } from "../../components";
import { MeshClient,initialMeshView } from "./mesh-client";
import { useCollaboration } from "../../use-collaboration";
import "../../live-room.css";
import "./mesh-room.css";

function Surface({stream,screen,local}:{stream:MediaStream;screen:boolean;local:boolean}){
  const ref=useRef<HTMLVideoElement>(null);
  useEffect(()=>{const el=ref.current;if(el){el.srcObject=stream;void el.play().catch(()=>{});}return()=>{if(el)el.srcObject=null;};},[stream]);
  return <video ref={ref} muted autoPlay playsInline aria-label={screen?"Shared screen":"Camera video"} className={screen?"presentation-video":local?"local-camera":"remote-camera"}/>;
}
function Audio({stream,onBlocked}:{stream:MediaStream;onBlocked:()=>void}){
  const ref=useRef<HTMLAudioElement>(null);
  useEffect(()=>{const el=ref.current;if(el){el.srcObject=stream;void el.play().catch(onBlocked);}return()=>{if(el)el.srcObject=null;};},[stream,onBlocked]);
  return <audio ref={ref} autoPlay data-mesh-audio/>;
}
type Tile={id:string;employeeId:string;local:boolean;media:MeshMedia;connection:string;video?:MediaStream|null;audio?:MediaStream};
function Person({person}:{person:Tile}){
  const name=nameOf(person.employeeId),track=person.video?.getVideoTracks()[0];
  const video=person.media.video!=="off"&&track&&track.readyState==="live"&&!track.muted&&person.video;
  return <div className="live-tile" data-participant={person.employeeId}>
    {video?<Surface stream={video} screen={person.media.video==="screen"} local={person.local}/>:<div className="live-avatar-stage"><div className="live-avatar">{name.split(" ").slice(0,2).map(x=>x[0]).join("")}</div><strong>{name}</strong><small>{person.media.video==="off"?"Camera off":"Waiting for video"}</small></div>}
    <div className="live-tile-name"><span>{name}{person.local?" (you)":""}</span>{person.media.mic?<Mic size={16}/>:<MicOff size={16}/>}</div>
    <div className="quality-pill"><Wifi size={14}/>{person.local?"You":person.connection}</div>
  </div>;
}
export default function MeshRoom({meeting,principal,onExit,onEnded}:{meeting:Meeting;principal:Principal;onExit:()=>void;onEnded:()=>void}){
  const [directory,setDirectory]=useState<{employeeId:string;role:string}[]>([]),[guest,setGuest]=useState("");
  const [view,setView]=useState(initialMeshView),[attempt,setAttempt]=useState(0),[error,setError]=useState(""),[waiting,setWaiting]=useState<Waiting[]>([]),[panel,setPanel]=useState<"people"|"chat"|null>("people"),[confirm,setConfirm]=useState(false),[copied,setCopied]=useState(false),[text,setText]=useState(""),[full,setFull]=useState(false),[focus,setFocus]=useState(true),[audioBlocked,setAudioBlocked]=useState(false),[busy,setBusy]=useState(false);
  const engine=useRef<MeshClient|null>(null),stage=useRef<HTMLDivElement>(null);
  const host=principal.role==="host"&&principal.employeeId===meeting.hostId;
  const onAudioBlocked=useCallback(()=>setAudioBlocked(true),[]);
  const collab=useCollaboration(meeting.id,view.ready);
  useEffect(()=>{const client=new MeshClient(meeting.id,setView);engine.current=client;client.start();return()=>{client.dispose();engine.current=null;};},[meeting.id,attempt]);
  useEffect(()=>{if(!host||!view.ready)return;const c=new AbortController();const refresh=()=>api.waiting(meeting.id,c.signal).then(setWaiting).catch(()=>{});void refresh();const timer=setInterval(()=>void refresh(),2500);return()=>{c.abort();clearInterval(timer);};},[host,meeting.id,view.ready]);
  useEffect(()=>{if(!host)return;const c=new AbortController();api.directory(c.signal).then(setDirectory).catch(()=>{});return()=>c.abort();},[host]);
  useEffect(()=>{const change=()=>setFull(document.fullscreenElement===stage.current);document.addEventListener("fullscreenchange",change);return()=>document.removeEventListener("fullscreenchange",change);},[]);
  const people:Tile[]=[{id:"local",employeeId:principal.employeeId,local:true,media:view.media,connection:"connected",video:view.localVideo},...view.peers.map(p=>({...p,local:false}))];
  const presentation=people.find(p=>p.media.video==="screen"&&p.video);
  useEffect(()=>{if(presentation)setFocus(true);},[presentation?.id]);
  const showing=focus&&presentation&&presentation.video;
  async function copy(){try{await navigator.clipboard.writeText(location.origin+"/__demo?meeting="+encodeURIComponent(meeting.id));setCopied(true);setTimeout(()=>setCopied(false),2000);}catch(e){setError(errorMessage(e));}}
  async function fullscreen(){try{if(document.fullscreenElement)await document.exitFullscreen();else await stage.current?.requestFullscreen();}catch(e){setError(errorMessage(e));}}
  async function decide(id:string,decision:"admit"|"reject"){if(busy)return;setBusy(true);try{await api.decide(meeting.id,id,decision);setWaiting(await api.waiting(meeting.id));}catch(e){setError(errorMessage(e));}finally{setBusy(false);}}
  async function invite(){if(!guest||busy)return;setBusy(true);try{await api.invite(meeting.id,guest);setGuest("");setError("");}catch(e){setError(errorMessage(e));}finally{setBusy(false);}}
  async function end(){if(busy)return;setBusy(true);try{await api.mediaEnd(meeting.id);engine.current?.dispose();onEnded();}catch(e){setError(errorMessage(e));}finally{setBusy(false);}}
  async function send(){if(!text.trim())return;const ok=await collab.mutate(s=>api.sendChat(meeting.id,text.trim(),s));if(ok)setText("");}
  async function unlock(){const results=await Promise.allSettled([...document.querySelectorAll<HTMLAudioElement>("[data-mesh-audio]")].map(el=>el.play()));setAudioBlocked(results.some(x=>x.status==="rejected"));}
  const connected=view.peers.filter(p=>p.connection==="connected").length;
  return <div className="live-workspace mesh-workspace">
    <header className="live-header"><Brand/><span className="live-header-divider"/><div><h1>{meeting.title}</h1><p>Direct WebRTC · 4-person pilot</p></div><div className="live-head-actions"><span className={"live-connection "+(view.ready?"connected":"")}><Wifi size={15}/>{view.ready?(connected?connected+" direct links":"Waiting for peers"):"Disconnected"}</span><button className="button secondary" onClick={()=>{engine.current?.dispose();onExit();}}><ArrowLeft size={17}/>Workspace</button></div></header>
    <main className="live-main">
      <div className="mesh-banner"><div><strong>Private demo room</strong><span>Share the invitation with an invited demo employee. The host admits each guest.</span></div><button className="button secondary" onClick={()=>void copy()}>{copied?<Check size={17}/>:<Copy size={17}/>} {copied?"Copied":"Copy invitation"}</button></div>
      {(view.error||error)&&<Notice kind="error">{view.error||error}</Notice>}
      {audioBlocked&&<button className="button primary" onClick={()=>void unlock()}><Volume2 size={18}/>Enable incoming audio</button>}
      <div className={"live-content "+(!panel?"no-people":"")}>
        <section className="live-stage-panel">
          <div className="live-stage-top"><div><h2>{showing?"Shared presentation":"Meeting room"}</h2><span>{view.ready?people.length:0} / 4 signaling participants · {connected} connected peers</span></div><div className="row">{presentation&&<button className="button secondary small" onClick={()=>setFocus(x=>!x)}>{focus?"Gallery":"Focus presentation"}</button>}<button className="icon-button" aria-label="Fullscreen" onClick={()=>void fullscreen()}>{full?<Minimize2 size={18}/>:<Maximize2 size={18}/>}</button></div></div>
          <div ref={stage} className={"live-stage "+(showing?"presenting":"")}>
            {full&&<button className="button secondary stage-exit" onClick={()=>void fullscreen()}><Minimize2 size={16}/>Exit fullscreen</button>}
            {!view.ready?<div className="live-empty"><Video size={36}/><h3>{view.error?"Connection unavailable":"Connecting to room…"}</h3>{view.error&&<button className="button primary" onClick={()=>{setView(initialMeshView);setAttempt(a=>a+1);}}>Retry connection</button>}</div>:<>
              {showing&&<div className="presentation-tile"><Surface stream={showing} screen local={presentation.local}/><div className="presentation-name"><MonitorUp size={17}/> {nameOf(presentation.employeeId)} is presenting</div></div>}
              <div className="live-gallery" data-size={people.length}>{people.filter(p=>!showing||p.id!==presentation.id).map(p=><Person key={p.id} person={p}/>)}
                {people.length===1&&<div className="live-tile mesh-wait-tile"><div className="live-avatar-stage"><UsersRound size={38}/><strong>Waiting for guests</strong><small>Invite team members and admit them here.</small></div></div>}
              </div>
            </>}
          </div>
          <div className="live-dock"><div className="live-controls">
            <button className={"live-control "+(!view.media.mic?"off":"")} disabled={!view.ready||view.busy} aria-label={view.media.mic?"Mute":"Unmute"} onClick={()=>void engine.current?.toggleMic()}>{view.media.mic?<Mic/>:<MicOff/>}<span>{view.media.mic?"Mute":"Unmute"}</span></button>
            <button className={"live-control "+(view.media.video!=="camera"?"off":"")} disabled={!view.ready||view.busy} aria-label={view.media.video==="camera"?"Stop camera":"Start camera"} onClick={()=>void engine.current?.toggleCamera()}>{view.media.video==="camera"?<Camera/>:<CameraOff/>}<span>{view.media.video==="camera"?"Stop camera":"Start camera"}</span></button>
            <button className={"live-control "+(view.media.video==="screen"?"selected":"")} disabled={!view.ready||view.busy||!navigator.mediaDevices?.getDisplayMedia} onClick={()=>void engine.current?.toggleScreen()}>{view.media.video==="screen"?<MonitorOff/>:<MonitorUp/>}<span>{view.media.video==="screen"?"Stop sharing":"Share screen"}</span></button>
            <button className={"live-control "+(panel==="people"?"selected":"")} onClick={()=>setPanel(p=>p==="people"?null:"people")}><UsersRound/><span>People</span></button>
            <button className={"live-control "+(panel==="chat"?"selected":"")} onClick={()=>setPanel(p=>p==="chat"?null:"chat")}><MessageCircle/><span>Chat</span></button>
            <button className="live-control leave" onClick={()=>{engine.current?.dispose();onExit();}}><PhoneOff/><span>Leave</span></button>
          </div><div className="live-security">Direct encrypted WebRTC transport · TURN not configured · Recording unavailable in this pilot</div></div>
        </section>
        {panel&&<aside className="mesh-side"><div className="section-title"><h2>{panel==="people"?"People":"Meeting chat"}</h2><button className="link" onClick={()=>setPanel(null)}>Close</button></div>
          {panel==="people"?<><div className="mesh-peer-list">{people.map(p=><div className="live-person" key={p.id}><div className="person-avatar">{nameOf(p.employeeId)[0]}</div><div><strong>{nameOf(p.employeeId)}{p.local?" (you)":""}</strong><small>{p.local?"Local":p.connection}</small></div>{p.media.mic?<Mic size={16}/>:<MicOff size={16}/>}</div>)}</div>
            {host&&<><div className="live-waiting"><h3>Invite a teammate</h3><div className="row wrap"><select aria-label="Select guest" value={guest} onChange={e=>setGuest(e.target.value)}><option value="">Select employee</option>{directory.filter(x=>x.role==="employee").map(x=><option key={x.employeeId} value={x.employeeId}>{nameOf(x.employeeId)}</option>)}</select><button className="button secondary small" disabled={!guest||busy} onClick={()=>void invite()}>Invite</button></div></div><div className="live-waiting"><h3>Waiting room</h3>{waiting.filter(w=>w.status==="pending").length===0?<p className="muted">No pending requests.</p>:waiting.filter(w=>w.status==="pending").map(w=><div className="waiting-person" key={w.employeeId}><strong>{nameOf(w.employeeId)}</strong><div className="row"><button className="button primary small" disabled={busy} onClick={()=>void decide(w.employeeId,"admit")}>Admit</button><button className="button secondary small" disabled={busy} onClick={()=>void decide(w.employeeId,"reject")}>Reject</button></div></div>)}</div>{confirm?<><p>End the room for everyone?</p><button className="button primary wide" disabled={busy} onClick={()=>void end()}>Confirm end for all</button><button className="link" onClick={()=>setConfirm(false)}>Cancel</button></>:<button className="button secondary wide" onClick={()=>setConfirm(true)}>End for all</button>}</>}
          </>:<><p className="muted">Messages are visible to admitted demo participants.</p><div className="mesh-chat">{collab.snapshot?.messages.map(m=><div key={m.id}><strong>{nameOf(m.employeeId)}</strong><p>{m.text}</p></div>)}</div>{collab.error&&<Notice kind="error">{collab.error}</Notice>}<form onSubmit={e=>{e.preventDefault();void send();}}><label>Message<input value={text} maxLength={1000} onChange={e=>setText(e.target.value)}/></label><button className="button primary wide" disabled={!view.ready||collab.busy||!text.trim()}>Send</button></form></>}
        </aside>}
      </div>
      {view.peers.map(p=>p.audio?<Audio key={p.id} stream={p.audio} onBlocked={onAudioBlocked}/>:null)}
    </main>
  </div>;
}
