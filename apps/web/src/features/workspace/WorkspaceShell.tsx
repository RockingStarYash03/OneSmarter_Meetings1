import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { ChevronDown, Globe, LogOut, Menu, RefreshCw, Settings, ShieldCheck, X } from "lucide-react";
import type { Health, Principal } from "../../api";
import { nameOf } from "../../api";
import { Brand } from "../../ui/primitives";
import { allowedPages, navigation } from "./navigation";
import type { Page } from "./navigation";

interface Props {
  principal: Principal;
  page: Page;
  health: Health | null;
  mediaReady: boolean;
  onNavigate: (page: Page) => void;
  onRefresh: () => void;
  onLogout: () => void;
  logoutBusy: boolean;
  children: ReactNode;
}

export function WorkspaceShell({
  principal, page, health, mediaReady, onNavigate, onRefresh, onLogout, logoutBusy, children,
}: Props) {
  const [mobile, setMobile] = useState(false);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const profileRef = useRef<HTMLDetailsElement>(null);
  const sidebarRef = useRef<HTMLElement>(null);
  const restoreFocus = useRef(false);
  const name = nameOf(principal.employeeId);
  const closeNavigation = () => { restoreFocus.current = true; setMobile(false); };
  const navigate = (target: Page) => {
    profileRef.current?.removeAttribute("open");
    if (mobile) closeNavigation();
    onNavigate(target);
  };

  useEffect(() => {
    if (!mobile) {
      if (restoreFocus.current) { restoreFocus.current = false; toggleRef.current?.focus(); }
      return;
    }
    const breakpoint = matchMedia("(max-width: 960px)");
    const onResize = () => { if (!breakpoint.matches) setMobile(false); };
    breakpoint.addEventListener("change", onResize);
    closeRef.current?.focus();
    const keydown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        restoreFocus.current = true;
        setMobile(false);
      }
      if (event.key !== "Tab") return;
      const controls = sidebarRef.current?.querySelectorAll<HTMLButtonElement>("button:not(:disabled)");
      if (!controls?.length) return;
      const first = controls[0];
      const last = controls[controls.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault(); last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault(); first?.focus();
      }
    };
    document.addEventListener("keydown", keydown);
    return () => {
      document.removeEventListener("keydown", keydown);
      breakpoint.removeEventListener("change", onResize);
    };
  }, [mobile]);

  return <div className="workspace">
    <a className="skip-link" href="#workspace-content" onClick={event => {
      event.preventDefault(); document.getElementById("workspace-content")?.focus();
    }}>Skip to content</a>
    <aside ref={sidebarRef} className={`sidebar ${mobile ? "mobile-open" : ""}`}
      aria-label="Workspace navigation" id="workspace-navigation">
      <div className="sidebar-brand">
        <Brand/>
        <button ref={closeRef} className="icon-button mobile-close" aria-label="Close navigation" onClick={closeNavigation}><X/></button>
      </div>
      <div className="organization">
        <div className="org-icon">OS</div>
        <div><strong>{nameOf(principal.organizationId)}</strong><span>{health?.transport === "mesh" ? "Synthetic preview" : "Company workspace"}</span></div>
        <ShieldCheck size={17}/>
      </div>
      <p className="nav-label">WORKSPACE</p>
      <nav aria-label="Workspace">
        {allowedPages(principal.role).map(item => <button key={item.id}
          className={page === item.id ? "nav-item active" : "nav-item"}
          aria-current={page === item.id ? "page" : undefined}
          onClick={() => navigate(item.id)}>
          <item.icon size={20}/><span>{item.label}</span>
          {page === item.id && <i aria-hidden="true"/>}
        </button>)}
      </nav>
      <div className="sidebar-bottom">
        <div className="sidebar-status">
          <div className="row"><span className={`dot ${health?.status === "ok" ? "online" : "offline"}`}/>
            <strong>{health?.status === "ok" ? "Workspace online" : "Status unavailable"}</strong>
          </div>
          <p>Media engine: {mediaReady ? "available" : health?.media === "unavailable" ? "unavailable" : "not configured"}</p>
          <button className="link" onClick={onRefresh}>Refresh status <RefreshCw size={13}/></button>
        </div>
        <div className="side-footer">OneSmarter Connect</div>
      </div>
    </aside>
    {mobile && <button className="overlay" aria-label="Dismiss navigation" tabIndex={-1} onClick={closeNavigation}/>}
    <main className="main" inert={mobile}>
      <header className="topbar">
        <div className="top-left">
          <button ref={toggleRef} className="icon-button mobile-toggle" aria-label="Open navigation"
            aria-expanded={mobile} aria-controls="workspace-navigation" onClick={() => setMobile(true)}><Menu size={24}/></button>
          <span className="breadcrumb">Workspace <span>/</span> <b>{navigation.find(item => item.id === page)?.label}</b></span>
        </div>
        <div className="header-actions">
          <div className="time-zone"><Globe size={16}/> IST · UTC+5:30</div>
          {health?.transport === "mesh" && <span className="preview-indicator">Preview</span>}
          <button className="icon-button refresh" aria-label="Refresh workspace" title="Refresh workspace" onClick={onRefresh}><RefreshCw size={19}/></button>
          <details ref={profileRef} className="account">
            <summary><div className="avatar">{name.slice(0, 1)}</div>
              <div className="account-name"><strong>{name}</strong><span>{principal.role === "host" ? "Meeting host" : nameOf(principal.role)}</span></div>
              <ChevronDown size={15}/>
            </summary>
            <div className="account-menu">
              <button onClick={() => navigate("settings")}><Settings size={16}/>Account & security</button>
              <button onClick={onLogout} disabled={logoutBusy}><LogOut size={16}/>Sign out</button>
            </div>
          </details>
        </div>
      </header>
      <div id="workspace-content" className="content" tabIndex={-1}>
        {children}
        <footer className="workspace-footer">
          <span>© {new Date().getFullYear()} OneSmarter Connect</span>
          <span><ShieldCheck size={15}/> {health?.transport === "mesh" ? "Synthetic preview · Not for confidential meetings" : "Private company workspace"}</span>
        </footer>
      </div>
    </main>
  </div>;
}
