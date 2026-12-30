import { useState } from "react";
import type { FormEvent } from "react";
import { ArrowRight, CalendarDays, Headphones, LockKeyhole, ShieldCheck } from "lucide-react";
import { api, errorMessage } from "../../api";
import { Brand, Notice } from "../../ui/primitives";

export function Login({ onLogin }: { onLogin: () => void }) {
  const [organization, setOrg] = useState("onesmarter");
  const [email, setEmail] = useState("");
  const [token, setToken] = useState("");
  const [stage, setStage] = useState<"email" | "code">("email");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      if (stage === "email") {
        await api.requestLogin(organization.trim(), email);
        setStage("code");
      } else {
        await api.redeem(token.trim());
        onLogin();
      }
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return <main className="login-shell">
    <section className="login-story">
      <Brand/>
      <div>
        <p className="eyebrow">YOUR COMPANY WORKSPACE</p>
        <h1>Great work<br/>starts with a<br/><em>conversation.</em></h1>
        <p>One private place to plan meetings, connect your team and get work moving.</p>
        <div className="login-highlights">
          <span><CalendarDays size={20}/>Organized schedules</span>
          <span><ShieldCheck size={20}/>Employee-only access</span>
          <span><Headphones size={20}/>Device readiness</span>
        </div>
      </div>
      <small>OneSmarter Connect · Internal workspace</small>
    </section>
    <section className="login-main">
      <div className="login-card">
        <div className="login-emblem"><LockKeyhole size={27}/></div>
        <h2>{stage === "email" ? "Welcome to Connect" : "Check your email"}</h2>
        <p>{stage === "email" ? "Sign in using your approved company account." : "Enter the one-time token if your account is eligible and a message was delivered."}</p>
        <form className="form-stack" onSubmit={submit}>
          {stage === "email" ? <>
            <label>Organization<input required maxLength={128} value={organization} onChange={e => setOrg(e.target.value)} autoComplete="organization"/></label>
            <label>Company email<input type="email" required maxLength={254} placeholder="you@company.com" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)}/></label>
          </> : <label>One-time token<input required type="password" autoComplete="one-time-code" minLength={64} maxLength={64} value={token} onChange={e => setToken(e.target.value)}/></label>}
          {error && <Notice kind="error">{error}</Notice>}
          <button className="button primary wide" disabled={busy}>{busy ? "Please wait…" : stage === "email" ? "Send sign-in token" : "Sign in"}<ArrowRight size={17}/></button>
          {stage === "code" && <button type="button" className="link" onClick={() => { setStage("email"); setToken(""); setError(""); }}>Use a different email</button>}
        </form>
        <div className="login-note"><ShieldCheck size={19}/><p>Access is managed by your organization. Host and administrator sign-in require the company's MFA provider, which is not connected yet.</p></div>
      </div>
    </section>
  </main>;
}
