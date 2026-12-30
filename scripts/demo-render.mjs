// Public, access-controlled SYNTHETIC preview. Never use this runner for production.
import http from "node:http";
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { fileURLToPath } from "node:url";
import { trackedPool, closeTrackedPool } from "../tests/helpers/tracked-pool.mjs";
import { temporaryPostgres } from "../tests/helpers/temporary-postgres.mjs";
import { migrate, ServiceError } from "../dist/packages/persistence/src/database.js";
import { tokenDigest, IdentityService } from "../dist/packages/auth/src/identity.js";
import { Scheduler } from "../dist/packages/scheduling/src/scheduler.js";
import { MeshProvider } from "../dist/packages/media/src/mesh.js";
import { createApi } from "../dist/apps/api/src/app.js";
import { renderPreviewEntry } from "./preview-entry.mjs";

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
  const identity = new IdentityService(pool);
  const sendEntry = (res,status,options) => {
    secured(res); res.writeHead(status,{"Content-Type":"text/html; charset=utf-8"}).end(renderPreviewEntry(options));
  };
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
        if (req.method === "GET") { const query=new URL(req.url,origin).searchParams; sendEntry(res,200,{meeting:query.get("meeting"),error:query.get("session")==="expired"?"expired":undefined}); return; }
        if (req.method !== "POST" || req.headers.origin !== origin ||
            req.headers["content-type"]?.split(";")[0] !== "application/x-www-form-urlencoded") {
          res.writeHead(403).end("Forbidden"); return;
        }
        const now = Date.now();
        if (now >= attemptWindow) { attemptWindow = now + 60000; attemptCount=0; }
        if (++attemptCount > 30) { res.setHeader("Retry-After","60"); sendEntry(res,429,{error:"rate"}); return; }
        let body = "";
        for await (const chunk of req) {
          body += chunk;
          if (Buffer.byteLength(body)>1024) { res.writeHead(413).end(); return; }
        }
        const fields = new URLSearchParams(body), code = fields.get("code") ?? "", role = fields.get("role");
        if (!Object.hasOwn(roles,role) || !/^[a-f0-9]{32,64}$/.test(code) ||
            !timingSafeEqual(createHash("sha256").update(code).digest(),Buffer.from(digest,"hex"))) {
          sendEntry(res,403,{role,meeting:fields.get("meeting"),error:"invalid"}); return;
        }
        const token = await issueSession(roles[role]);
        res.setHeader("Set-Cookie", "__Host-onesmarter_session="+token+"; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age="+sessionAgeSeconds);
        const meeting=fields.get("meeting");res.writeHead(303,{Location:validMeeting(meeting)?"/#meeting="+meeting:"/"}).end();
        return;
      }
      if (path === "/" && req.method === "GET") {
        const session = /(?:^|;\s*)__Host-onesmarter_session=([a-f0-9]{64})(?:;|$)/.exec(req.headers.cookie??"")?.[1];
        if (!session) { res.writeHead(302,{Location:"/__demo","Cache-Control":"no-store"}).end(); return; }
        try { await identity.authenticate(session); }
        catch (e) {
          if (!(e instanceof ServiceError) || e.code !== "UNAUTHORIZED") throw e;
          res.setHeader("Set-Cookie","__Host-onesmarter_session=; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=0");
          res.writeHead(302,{Location:"/__demo?session=expired","Cache-Control":"no-store"}).end(); return;
        }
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
