import { useEffect, useId, useRef } from "react";
import type { ReactNode } from "react";
import { AlertCircle, CalendarDays, CheckCircle2, LoaderCircle, X } from "lucide-react";
import type { Meeting } from "../api";

export function Brand() {
  return <div className="brand">
    <div className="brand-mark" aria-hidden="true"><span/><span/><span/></div>
    <div><strong>OneSmarter<span>.</span></strong><small>CONNECT</small></div>
  </div>;
}

export function Notice({ children, kind = "info" }: { children: ReactNode; kind?: "info" | "error" | "success" }) {
  return <div className={"notice " + kind} role={kind === "error" ? "alert" : "status"}>
    {kind === "success" ? <CheckCircle2 size={17}/> : <AlertCircle size={17}/>}<div>{children}</div>
  </div>;
}

export function Loading() {
  return <div className="empty" role="status"><LoaderCircle className="spin" size={25}/><p>Loading your workspace…</p></div>;
}

export function Empty({ title, description, action }: { title: string; description: string; action?: ReactNode }) {
  return <div className="empty"><div className="empty-icon"><CalendarDays size={25}/></div><h3>{title}</h3><p>{description}</p>{action}</div>;
}

export function Status({ meeting }: { meeting: Meeting }) {
  const state = meeting.status === "cancelled" ? "Cancelled" : +new Date(meeting.endsAt) <= Date.now() ? "Past" :
    +new Date(meeting.startsAt) <= Date.now() ? "In time window" : "Scheduled";
  return <span className={"status " + (state === "Scheduled" ? "green" : state === "In time window" ? "amber" : "neutral")}><i/>{state}</span>;
}

export function Modal({ title, children, onClose }: { title: string; children: ReactNode; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const element = ref.current;
    element?.showModal();
    return () => { if (element?.open) element.close(); };
  }, []);
  return <dialog ref={ref} aria-labelledby={titleId} onCancel={event => { event.preventDefault(); onClose(); }} className="modal">
    <div className="modal-head"><h2 id={titleId}>{title}</h2><button className="icon-button" aria-label="Close dialog" onClick={onClose}><X size={22}/></button></div>
    {children}
  </dialog>;
}
