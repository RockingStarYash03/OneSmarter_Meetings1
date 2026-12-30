import {useEffect,useRef,useState} from "react";
import {Activity,Clock3,Mic,MicOff,Volume2,Wifi} from "lucide-react";
import type {MeshClient} from "./mesh-client";
import {nameOf} from "../../api";

/** Local input metering only; the microphone is never played through speakers. */
export function MicLevel({stream}:{stream:MediaStream|null}){
 const [level,setLevel]=useState(0);
 useEffect(()=>{
  setLevel(0);if(!stream||!stream.getAudioTracks().length)return;
  let alive=true,context:AudioContext|undefined,timer:ReturnType<typeof setInterval>|undefined;
  try{
   context=new AudioContext();const analyser=context.createAnalyser();analyser.fftSize=512;
   context.createMediaStreamSource(stream).connect(analyser);
   const samples=new Uint8Array(analyser.fftSize);void context.resume().catch(()=>{});
   timer=setInterval(()=>{if(!alive)return;analyser.getByteTimeDomainData(samples);const rms=Math.sqrt(samples.reduce((sum,v)=>sum+((v-128)/128)**2,0)/samples.length);setLevel(Math.round(Math.min(100,rms*300)));},150);
  }catch{/* Meter support is optional. */}
  return()=>{alive=false;if(timer)clearInterval(timer);void context?.close().catch(()=>{});};
 },[stream]);
 return <div className="mesh-meter">{stream?<Mic size={15}/>:<MicOff size={15}/>}<span>Mic level</span><progress aria-label="Microphone input level" value={level} max={100}/></div>;
}
export function SpeakerVolume({value,onChange}:{value:number;onChange:(v:number)=>void}){
 return <label className="mesh-volume"><Volume2 size={16}/><span>Speaker</span><input type="range" aria-label="Speaker volume" min={0} max={100} value={value} onChange={e=>onChange(+e.target.value)}/><strong>{value}%</strong></label>;
}
export function MeetingTimer({ready}:{ready:boolean}){
 const [elapsed,setElapsed]=useState(0);const start=useRef(0);
 useEffect(()=>{if(!ready){start.current=0;setElapsed(0);return;}start.current=Date.now();const timer=setInterval(()=>setElapsed(Math.floor((Date.now()-start.current)/1000)),1000);return()=>clearInterval(timer);},[ready]);
 return <span className="mesh-stat"><Clock3 size={15}/><time aria-label="Time connected">{Math.floor(elapsed/3600)>0?Math.floor(elapsed/3600)+":":""}{String(Math.floor(elapsed/60)%60).padStart(2,"0")}:{String(elapsed%60).padStart(2,"0")}</time></span>;
}
export function ConnectionDetails({engine,ready}:{engine:MeshClient|null;ready:boolean}){
 const [rows,setRows]=useState<Awaited<ReturnType<MeshClient["diagnostics"]>>>([]);
 useEffect(()=>{if(!engine||!ready)return;let active=true,timer:ReturnType<typeof setTimeout>;const tick=async()=>{try{const next=await engine.diagnostics();if(active)setRows(next);}catch{/* stats can disappear when a peer leaves */}finally{if(active)timer=setTimeout(tick,3000);}};void tick();return()=>{active=false;clearTimeout(timer);};},[engine,ready]);
 return <section className="mesh-diagnostics"><h3><Activity size={17}/> Connection details</h3><p className="muted">Measured locally. RTT and packet loss appear when the browser exposes them.</p>{rows.length===0?<p className="muted">No remote connection samples yet.</p>:rows.map(row=><div className="mesh-diagnostic-row" key={row.id}><strong><Wifi size={14}/> {nameOf(row.employeeId)}</strong><small>{row.state}</small><dl><div><dt>RTT</dt><dd>{row.rtt===null?"—":row.rtt+" ms"}</dd></div><div><dt>Packet loss</dt><dd>{row.loss===null?"—":row.loss+"%"}</dd></div></dl></div>)}</section>;
}
