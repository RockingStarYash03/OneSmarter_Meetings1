import {useState} from "react";
import {ArrowRight,Clipboard,Link2,ShieldCheck} from "lucide-react";
import {api,errorMessage} from "../../api";
import type {Meeting} from "../../api";
import {parseInvitation} from "./invitation";
export function JoinMeetingCard({onMeeting,ready}:{onMeeting:(m:Meeting)=>void;ready:boolean}){
 const [value,setValue]=useState(""),[busy,setBusy]=useState(false),[error,setError]=useState("");
 async function open(){if(busy)return;setBusy(true);setError("");try{const id=parseInvitation(value);const meeting=await api.get(id);onMeeting(meeting);}catch(e){setError(errorMessage(e));}finally{setBusy(false);}}
 async function paste(){try{setValue(await navigator.clipboard.readText());setError("");}catch{setError("Clipboard access is unavailable. Paste your invitation into the field manually.");}}
 return <section className="panel join-meeting-card"><div className="join-card-icon"><Link2 size={25}/></div><div className="join-card-content"><h2>Join a meeting</h2><p>Enter a OneSmarter invitation link or room code.</p><form onSubmit={e=>{e.preventDefault();void open();}}><label htmlFor="meeting-link">Meeting invitation</label><div className="join-input-row"><input id="meeting-link" type="text" maxLength={260} placeholder="Paste meeting link or code" value={value} onChange={e=>{setValue(e.target.value);setError("");}}/><button type="button" className="button secondary" aria-label="Paste meeting invitation" onClick={()=>void paste()}><Clipboard size={18}/></button><button className="button primary" disabled={!value.trim()||busy}>{busy?"Opening…":"Open meeting"}<ArrowRight size={16}/></button></div></form>{error&&<p role="alert" className="join-error">{error}</p>}<small><ShieldCheck size={14}/>{ready?"Invited employees only · Host admission required":"Media service unavailable. Meeting details may still be opened."}</small></div></section>;
}
