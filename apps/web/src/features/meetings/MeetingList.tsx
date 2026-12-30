import { useState } from "react";
import { ChevronRight, Search, Video } from "lucide-react";
import type { Meeting, Principal } from "../../api";
import { nameOf } from "../../api";
import { dayLabel, timeLabel } from "../../dates";
import { Empty, Status } from "../../ui/primitives";

export function MeetingList({meetings,principal,onOpen,searchable=false}:{meetings:Meeting[];principal:Principal;onOpen:(x:Meeting)=>void;searchable?:boolean}){
 const [query,setQuery]=useState("");const visible=meetings.filter(m=>(m.title+" "+nameOf(m.hostId)).toLowerCase().includes(query.toLowerCase()));
 return <div>{searchable&&<label className="search"><Search size={18}/><input aria-label="Search meetings" placeholder="Search meetings…" value={query} onChange={e=>setQuery(e.target.value)}/></label>}{visible.length===0?<Empty title="No meetings to show" description={query?"Try a different search.":"Meetings you host or are invited to will appear here."}/>:<div className="meeting-list">{visible.map(m=><button key={m.id} className="meeting-row" onClick={()=>onOpen(m)}><div className="meeting-icon"><Video size={21}/></div><div className="meeting-main"><strong>{m.title}</strong><span>{m.status==="cancelled"?"Cancelled · ":""}{m.hostId===principal.employeeId?"You are the host":"Hosted by "+nameOf(m.hostId)}</span></div><div className="meeting-time"><strong>{timeLabel(new Date(m.startsAt))}</strong><span>{dayLabel(new Date(m.startsAt))} · {Math.round((+new Date(m.endsAt)-+new Date(m.startsAt))/60000)}m</span></div><Status meeting={m}/><ChevronRight size={18} className="row-arrow"/></button>)}</div>}</div>
}
