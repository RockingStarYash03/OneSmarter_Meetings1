import { StrictMode, useCallback, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { api, ApiError, errorMessage } from "./api";
import type { Principal } from "./api";
import { Brand, Loading, Notice } from "./ui/primitives";
import { Login } from "./features/auth/Login";
import { Workspace } from "./features/workspace/Workspace";
import "./styles.css";

function App() {
  const [principal, setPrincipal] = useState<Principal | null>(null);
  const [checking, setChecking] = useState(true);
  const [error, setError] = useState("");
  const load = useCallback(() => {
    setChecking(true);
    setError("");
    api.me().then(setPrincipal).catch(e => {
      setPrincipal(null);
      if (!(e instanceof ApiError && e.status === 401)) setError(errorMessage(e));
    }).finally(() => setChecking(false));
  }, []);
  const signedOut = useCallback(() => {
    // Reload through the server entry gate, so the preview returns to its code
    // form rather than showing the unrelated company-email login.
    window.location.replace("/");
  }, []);
  useEffect(load, [load]);

  if (checking) return <div className="boot"><Brand/><Loading/></div>;
  if (principal) return <Workspace principal={principal} onLogout={signedOut}/>;
  return <>
    {error && <div className="login-error">
      <Notice kind="error">{error} <button className="link" onClick={load}>Retry</button></Notice>
    </div>}
    <Login onLogin={load}/>
  </>;
}

const root = document.getElementById("root");
if (!root) throw Error("Missing workspace root");
createRoot(root).render(<StrictMode><App/></StrictMode>);
