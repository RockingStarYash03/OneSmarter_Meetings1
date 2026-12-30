// Public, access-controlled SYNTHETIC preview. Never use this runner for production.
import http from "node:http";
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { fileURLToPath } from "node:url";
import { trackedPool, closeTrackedPool } from "../tests/helpers/tracked-pool.mjs";
import { temporaryPostgres } from "../tests/helpers/temporary-postgres.mjs";
import { migrate } from "../dist/packages/persistence/src/database.js";
import { tokenDigest } from "../dist/packages/auth/src/identity.js";
import { Scheduler } from "../dist/packages/scheduling/src/scheduler.js";
import { MeshProvider } from "../dist/packages/media/src/mesh.js";
import { createApi } from "../dist/apps/api/src/app.js";

const origin = process.env.RENDER_EXTERNAL_URL;
const digest = process.env.PREVIEW_ACCESS_SHA256;
const port = Number(process.env.PORT ?? 10000);
if (process.env.DATABASE_URL || !origin || new URL(origin).origin !== origin ||
    new URL(origin).protocol !== "https:" || !/^[a-f0-9]{64}$/.test(digest ?? "") ||
    !Number.isInteger(port) || port < 1024 || port > 65535) {
  throw new Error("Synthetic preview requires exact HTTPS origin, access digest, no external DB, and valid PORT");
}
const org = "onesmarter_demo";
const roles = { host: "demo_host", host2: "demo_host_2", employee: "demo_employee", guest2: "demo_guest_2", guest3: "demo_guest_3", guest4: "demo_guest_4", guest5: "demo_guest_5", guest6: "demo_guest_6" };
const validMeeting = value => typeof value === "string" && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(value);
const sessionAgeSeconds = 7200;
const entry = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>OneSmarter Connect | Preview</title><style>
*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;background:#edf2f7;color:#112540;font:16px system-ui,sans-serif;padding:24px}
main{width:min(100%,500px);background:white;border:1px solid #dbe3ed;border-radius:24px;padding:36px;box-shadow:0 20px 70px #183c641a}
.brand{font-size:18px;font-weight:750;color:#20609c}h1{font-size:30px;margin:24px 0 12px;letter-spacing:-1px}p{line-height:1.6;color:#52647a}
label{display:block;font-size:14px;font-weight:650;margin-top:20px}select,input,button{width:100%;border:1px solid #ccd7e5;border-radius:10px;padding:13px;font:inherit;margin-top:8px;background:#fff;color:#112540}
button{margin-top:24px;background:#145b9a;color:white;font-weight:700;cursor:pointer}.notice{margin-top:20px;background:#f0f4f8;border-radius:10px;padding:12px;font-size:14px}
</style></head><body><main><div class="brand">OneSmarter Connect</div><h1>Welcome to the workspace</h1><p>Try direct video calls, screen sharing, consent-based local recording, scheduling and invitations with synthetic demo identities.</p>
<form method="post" action="/__demo"><label for="role">Demo role</label><select id="role" name="role"><option value="host">Host 1</option><option value="employee">Employee 1</option><option value="guest2">Employee 2</option><option value="guest3">Employee 3</option><option value="host2">Host 2</option><option value="guest4">Employee 4</option><option value="guest5">Employee 5</option><option value="guest6">Employee 6</option></select>
<label for="code">Preview access code</label><input id="code" name="code" type="password" required minlength="32" maxlength="64" autocomplete="off"><!--MEETING--><button>Open workspace</button></form>
<p class="notice">Demo only. Direct WebRTC: 2 rooms, 4 people per room. Some networks may need a TURN relay; no relay is configured. Never enter real credentials or confidential information. Data resets on restart.</p></main></body></html>`;
let db, pool, app, server, stopping = false, attemptCount = 0, attemptWindow = 0;
async function stop() {
  if (stopping) return;
  stopping = true;
  try {
    if (server) { server.closeAllConnections(); await new Promise(r => server.close(r)); }
    if (app) await app.close();
  } finally {
    try { if (pool) await closeTrackedPool(pool); }
    finally { if (db) await db.stop(); }
  }
}
async function issueSession(id) {
  const token = randomBytes(32).toString("hex");
  await pool.query("DELETE FROM sessions WHERE expires_at <= clock_timestamp()");
  await pool.query("INSERT INTO sessions(token_digest,organization_id,employee_id,assurance,expires_at) VALUES($1,$2,$3,'mfa',clock_timestamp()+interval '2 hours')", [tokenDigest(token), org, id]);
  return token;
}
function secured(res) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "same-origin");
  res.setHeader("X-Robots-Tag", "noindex, nofollow");
  res.setHeader("Content-Security-Policy", "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'");
}
try {
  db = await temporaryPostgres();
  pool = trackedPool({ ...db.options, max: 6 });
  await migrate(pool);
  await pool.query("INSERT INTO organizations(id,email_login_enabled) VALUES($1,false)", [org]);
  for (const [key,id] of Object.entries(roles)) {
    const role=key.startsWith("host")?"host":"employee";
    await pool.query("INSERT INTO employees(organization_id,employee_id,email,role) VALUES($1,$2,$3,$4)", [org,id,id+"@example.test",role]);
  }
  const scheduler = new Scheduler(pool,4);
  for (const [host,guests,title] of [[roles.host,[roles.employee,roles.guest2,roles.guest3],"Demo room 1"],[roles.host2,[roles.guest4,roles.guest5,roles.guest6],"Demo room 2"]]) {
    const seedToken = await issueSession(host);
    const d = new Date(Date.now()+120000);
    const result = await scheduler.create(seedToken,{title,localStart:d.toISOString().slice(0,16),timezone:"UTC",durationMinutes:60,recurrence:{frequency:"once",interval:1,count:1}});
    for(const employee of guests)await scheduler.invite(seedToken,result.occurrences[0].id,employee);
    await pool.query("DELETE FROM sessions WHERE token_digest=$1",[tokenDigest(seedToken)]);
  }
  app = await createApi({ pool, origin, webRoot: fileURLToPath(new URL("../dist/web",import.meta.url)), mediaProvider:new MeshProvider(origin.replace(/^https:/,"wss:")) });
  await app.listen(0,"127.0.0.1");
  const upstream = new URL(await app.getUrl());
  server = http.createServer(async (req,res) => {
    try {
      res.setHeader("X-Robots-Tag","noindex, nofollow");
      if (req.url === "/__health" && req.method === "GET") {
        await pool.query("SELECT 1"); res.writeHead(200,{"Cache-Control":"no-store"}).end("ok"); return;
      }
      if (req.headers.host !== new URL(origin).host) { res.writeHead(400).end("Invalid host"); return; }
      const path = req.url?.split("?")[0];
      if (path === "/__demo") {
        secured(res);
        if (req.method === "GET") { res.setHeader("Content-Type","text/html; charset=utf-8"); const meeting=new URL(req.url,origin).searchParams.get("meeting"); res.end(entry.replace("<!--MEETING-->",validMeeting(meeting)?'<input type="hidden" name="meeting" value="'+meeting+'">':"")); return; }
        if (req.method !== "POST" || req.headers.origin !== origin ||
            req.headers["content-type"]?.split(";")[0] !== "application/x-www-form-urlencoded") {
          res.writeHead(403).end("Forbidden"); return;
        }
        const now = Date.now();
        if (now >= attemptWindow) { attemptWindow = now + 60000; attemptCount=0; }
        if (++attemptCount > 30) { res.writeHead(429,{"Retry-After":"60"}).end("Please retry in one minute"); return; }
        let body = "";
        for await (const chunk of req) {
          body += chunk;
          if (Buffer.byteLength(body)>1024) { res.writeHead(413).end(); return; }
        }
        const fields = new URLSearchParams(body), code = fields.get("code") ?? "", role = fields.get("role");
        if (!Object.hasOwn(roles,role) || !/^[a-f0-9]{32,64}$/.test(code) ||
            !timingSafeEqual(createHash("sha256").update(code).digest(),Buffer.from(digest,"hex"))) {
          res.writeHead(403).end("Invalid preview code or role. Return to /__demo."); return;
        }
        const token = await issueSession(roles[role]);
        res.setHeader("Set-Cookie", "__Host-onesmarter_session="+token+"; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age="+sessionAgeSeconds);
        const meeting=fields.get("meeting");res.writeHead(303,{Location:validMeeting(meeting)?"/#meeting="+meeting:"/"}).end();
        return;
      }
      if (path === "/" && req.method === "GET" && !/(?:^|;\s*)__Host-onesmarter_session=[a-f0-9]{64}(?:;|$)/.test(req.headers.cookie??"")) {
        res.writeHead(302,{Location:"/__demo","Cache-Control":"no-store"}).end(); return;
      }
      const proxy = http.request({hostname:"127.0.0.1",port:upstream.port,path:req.url,method:req.method,headers:req.headers}, r => {
        res.writeHead(r.statusCode??502,r.headers); r.pipe(res);
      });
      proxy.on("error",()=>{if(!res.headersSent)res.writeHead(502);res.end("Preview service unavailable");});
      req.on("aborted",()=>proxy.destroy());
      req.pipe(proxy);
    } catch {
      if (!res.headersSent) res.writeHead(503);
      res.end("Preview service unavailable");
    }
  });
  server.requestTimeout=15000;
  server.headersTimeout=10000;
  await new Promise((resolve,reject)=>{server.once("error",reject);server.listen(port,"0.0.0.0",resolve);});
  console.log("Synthetic meeting preview ready. Direct WebRTC, two 4-person rooms.");
  process.once("SIGTERM",()=>void stop());
  process.once("SIGINT",()=>void stop());
} catch (error) {
  console.error("Synthetic preview startup failed:",error instanceof Error?error.message:"unknown error");
  await stop();
  process.exitCode=1;
}
