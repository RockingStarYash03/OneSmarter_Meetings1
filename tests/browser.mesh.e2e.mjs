import {chromium} from "playwright";
import {spawn,execFileSync} from "node:child_process";
import {once} from "node:events";
import {createHash} from "node:crypto";
import {mkdtemp,readFile,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import http from "node:http";
import https from "node:https";
import net from "node:net";
import assert from "node:assert/strict";
const code="1234567890abcdef1234567890abcdef12345678";
async function freePort(){const s=net.createServer();s.listen(0,"127.0.0.1");await once(s,"listening");const p=s.address().port;await new Promise(r=>s.close(r));return p;}
const port=await freePort(),inner=await freePort(),origin="https://127.0.0.1:"+port;
const dir=await mkdtemp(join(tmpdir(),"mesh-browser-tls-"));
execFileSync("openssl",["req","-x509","-newkey","rsa:2048","-nodes","-keyout",join(dir,"key.pem"),"-out",join(dir,"cert.pem"),"-days","1","-subj","/CN=127.0.0.1","-addext","subjectAltName=IP:127.0.0.1"],{stdio:"ignore"});
const tls=https.createServer({key:await readFile(join(dir,"key.pem")),cert:await readFile(join(dir,"cert.pem"))},(req,res)=>{
  const p=http.request({hostname:"127.0.0.1",port:inner,path:req.url,method:req.method,headers:req.headers},r=>{res.writeHead(r.statusCode,r.headers);r.pipe(res);});
  p.on("error",()=>{if(!res.headersSent)res.writeHead(503);res.end();});req.pipe(p);
});
tls.listen(port,"127.0.0.1");await once(tls,"listening");
const env={...process.env,RENDER_EXTERNAL_URL:origin,PORT:String(inner),PREVIEW_ACCESS_SHA256:createHash("sha256").update(code).digest("hex")};delete env.DATABASE_URL;
const demo=spawn(process.execPath,["scripts/demo-render.mjs"],{env,stdio:["ignore","pipe","pipe"]});
const stopped=once(demo,"close");let logs="",browser;
demo.stdout.on("data",b=>logs+=b);demo.stderr.on("data",b=>logs+=b);
try{
  for(let i=0;i<150&&!logs.includes("Direct WebRTC, two 4-person rooms");i++){if(demo.exitCode!==null)throw Error(logs);await new Promise(r=>setTimeout(r,200));}
  assert.ok(logs.includes("Direct WebRTC, two 4-person rooms"),logs);
  const args=["--use-fake-device-for-media-stream","--use-fake-ui-for-media-stream","--allow-loopback-in-peer-connection","--autoplay-policy=no-user-gesture-required","--no-sandbox","--disable-dev-shm-usage"];
  browser=await chromium.launch({headless:true,args,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{})});
  async function login(role,path="/__demo"){
    const ctx=await browser.newContext({ignoreHTTPSErrors:true,viewport:{width:1440,height:900},permissions:["camera","microphone"]});
    const page=await ctx.newPage();page.on("pageerror",e=>console.error("Browser error",e.message));await page.goto(origin+path);
    await page.getByLabel("Demo role").selectOption(role);await page.getByLabel("Preview access code").fill(code);await page.getByRole("button",{name:"Open workspace"}).click();
    try{await page.getByRole("heading",{name:/Hello,/}).waitFor({timeout:10000});}catch(e){console.error("Login failed",role,page.url(),(await page.locator("body").innerText()).slice(0,1200));throw e;}return page;
  }
  // Public entry errors should be recoverable and never fall through to real-email login.
  const entryContext=await browser.newContext({ignoreHTTPSErrors:true});
  const entryPage=await entryContext.newPage();
  await entryPage.goto(origin+"/");
  await entryPage.getByRole("heading",{name:"Welcome to Connect"}).waitFor();
  assert.ok(entryPage.url().endsWith("/__demo"));
  for(const width of [320,390,768,1440]){
    await entryPage.setViewportSize({width,height:900});
    assert.ok(await entryPage.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),"Preview entry overflow at "+width);
    if(process.env.OS_CAPTURE_DIR&&[390,1440].includes(width))await entryPage.screenshot({path:join(process.env.OS_CAPTURE_DIR,"os-entry-"+width+".png"),fullPage:true});
  }
  await entryPage.getByLabel("Demo role").selectOption("guest2");
  await entryPage.getByLabel("Preview access code").fill("f".repeat(40));
  const rejected=entryPage.waitForResponse(r=>r.url().endsWith("/__demo")&&r.request().method()==="POST");
  await entryPage.getByRole("button",{name:"Open workspace"}).click();
  assert.equal((await rejected).status(),403);
  await entryPage.getByRole("alert").waitFor();
  assert.equal(await entryPage.getByLabel("Demo role").inputValue(),"guest2");
  assert.equal(await entryPage.getByLabel("Preview access code").inputValue(),"");
  await entryContext.addCookies([{name:"__Host-onesmarter_session",value:"f".repeat(64),url:origin,secure:true,httpOnly:true,sameSite:"Strict"}]);
  await entryPage.goto(origin+"/");
  await entryPage.getByText("Your previous preview session has expired.",{exact:false}).waitFor();
  assert.ok(!(await entryContext.cookies()).some(c=>c.name==="__Host-onesmarter_session"));
  await entryContext.close();
  console.log("PASS: responsive preview entry, styled invalid-code recovery and stale-session redirect");
  const host=await login("host"),guest=await login("employee");
  if(process.env.OS_CAPTURE_DIR){
    for(const width of [390,1440]){
      await host.setViewportSize({width,height:900});
      await host.getByRole("heading",{name:/Upcoming meetings/}).waitFor();
      assert.ok(await host.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),"Dashboard overflow at "+width);
      await host.screenshot({path:join(process.env.OS_CAPTURE_DIR,"os-dashboard-"+width+".png"),fullPage:true});
    }
  }
  await host.getByLabel("Meeting invitation",{exact:true}).fill("https://example.test/__demo?meeting=wrong");
  await host.getByRole("button",{name:"Open meeting",exact:true}).click();
  await host.getByText("Use an invitation from this OneSmarter workspace.",{exact:true}).waitFor();
  await host.getByLabel("Meeting invitation",{exact:true}).fill("");
  assert.ok(await host.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));

  await guest.getByRole("button",{name:/Demo room 1/}).click();
  await guest.getByRole("button",{name:"Request to join waiting room"}).click();
  await host.getByRole("button",{name:"Start instant meeting"}).click();
  await host.getByRole("button",{name:"Admit",exact:true}).click();
  await guest.getByRole("button",{name:"Refresh waiting status"}).click();
  await guest.getByRole("button",{name:"Enter meeting"}).click();
  for(const p of [host,guest])await p.getByText("1 direct links",{exact:true}).waitFor({timeout:45000});
  console.log("PASS: real browser peer connections established");
  if(process.env.OS_CAPTURE_DIR){
    for(const width of [390,1440]){
      await host.setViewportSize({width,height:900});
      assert.ok(await host.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),"Room overflow at "+width);
      await host.screenshot({path:join(process.env.OS_CAPTURE_DIR,"os-room-"+width+".png"),fullPage:true});
    }
  }
  const extra=[];
  for(const role of ["guest2","guest3"]){
    const p=await login(role);await p.getByRole("button",{name:/Demo room 1/}).click();
    await p.getByRole("button",{name:"Request to join waiting room"}).click();
    await host.getByRole("button",{name:"Admit",exact:true}).click();
    await p.getByRole("button",{name:"Refresh waiting status"}).click();
    await p.getByRole("button",{name:"Enter meeting"}).click();extra.push(p);
  }
  for(const p of [host,guest,...extra])await p.getByText("3 direct links",{exact:true}).waitFor({timeout:60000});
  console.log("PASS: four independent browsers form all six direct links");
  const host2=await login("host2"),guest4=await login("guest4");
  await guest4.getByRole("button",{name:/Demo room 2/}).click();await guest4.getByRole("button",{name:"Request to join waiting room"}).click();
  await host2.getByRole("button",{name:"Start instant meeting"}).click();
  await host2.getByRole("button",{name:"Admit",exact:true}).click();
  await guest4.getByRole("button",{name:"Refresh waiting status"}).click();await guest4.getByRole("button",{name:"Enter meeting"}).click();
  for(const p of [host2,guest4])await p.getByText("1 direct links",{exact:true}).waitFor({timeout:45000});
  assert.equal(await host2.locator('[data-participant="demo_host"]').count(),0);
  assert.equal(await host.locator('[data-participant="demo_host_2"]').count(),0);
  console.log("PASS: second room connected simultaneously, media identities isolated");
  for(const p of [host,guest]){
    await p.getByRole("button",{name:"Start camera",exact:true}).click();await p.getByRole("button",{name:"Stop camera",exact:true}).waitFor();
    await p.getByRole("button",{name:"Unmute",exact:true}).click();await p.getByRole("button",{name:"Mute",exact:true}).waitFor();
  }
  for(const p of [host,guest]){
    await p.waitForFunction(()=>[...document.querySelectorAll(".remote-camera")].some(v=>v.videoWidth>0&&v.readyState>=2),{}, {timeout:30000});
    await p.waitForFunction(()=>[...document.querySelectorAll("[data-mesh-audio]")].some(v=>v.srcObject?.getAudioTracks().some(t=>t.readyState==="live"&&!t.muted)),{}, {timeout:20000});
  }
  for(const p of extra)await p.waitForFunction(()=>[...document.querySelectorAll(".remote-camera")].some(v=>v.videoWidth>0&&v.readyState>=2),{}, {timeout:30000});
  console.log("PASS: bidirectional real WebRTC camera and microphone tracks; additional guests receive camera");
  await host.getByRole("button",{name:"Stop camera",exact:true}).click();
  await guest.waitForFunction(()=>!document.querySelector('[data-participant="demo_host"] .remote-camera'),{}, {timeout:10000});
  console.log("PASS: camera-off clears remote frame");
  await host.evaluate(()=>{navigator.mediaDevices.getDisplayMedia=async()=>{const c=document.createElement("canvas");c.width=640;c.height=360;const x=c.getContext("2d");x.fillStyle="#123456";x.fillRect(0,0,640,360);const s=c.captureStream(12);const t=s.getVideoTracks()[0];const timer=setInterval(()=>{if(t.readyState!=="live")clearInterval(timer);else x.fillRect(0,0,640,360);},100);return s;};});
  await host.getByRole("button",{name:"Share screen",exact:true}).click();
  await guest.waitForFunction(()=>document.querySelector(".presentation-video")?.videoWidth>0,{}, {timeout:20000});
  await guest.getByRole("button",{name:"Fullscreen",exact:true}).click();
  await guest.waitForFunction(()=>!!document.fullscreenElement);
  await guest.getByRole("button",{name:"Exit fullscreen",exact:true}).click();
  await host.getByRole("button",{name:"Stop sharing",exact:true}).click();
  await guest.waitForFunction(()=>!document.querySelector(".presentation-video"),{}, {timeout:10000});
  console.log("PASS: shared synthetic screen transmitted, focused, fullscreen, removed");
  // New collaboration and device controls. Preserve the six-link topology.
  await guest.getByRole("button",{name:"Raise hand",exact:true}).click();
  await host.getByRole("heading",{name:/Raised hands/}).waitFor({timeout:10000});
  await guest.getByRole("button",{name:"Lower hand",exact:true}).click();
  await guest.getByRole("button",{name:"Chat",exact:true}).click();
  await guest.getByLabel("Message",{exact:true}).fill("Synthetic meeting collaboration test");
  await guest.getByRole("button",{name:"Send",exact:true}).click();
  await host.getByRole("button",{name:"Chat",exact:true}).click();
  await host.getByText("Synthetic meeting collaboration test",{exact:true}).waitFor({timeout:12000});
  await guest.getByRole("button",{name:"React",exact:true}).click();
  await guest.getByRole("button",{name:"Applause",exact:true}).click();
  await host.getByLabel("Recent reactions").waitFor({timeout:12000});
  await guest.getByRole("button",{name:"Pin Demo Host",exact:true}).click();
  await guest.getByRole("heading",{name:"Focused participant"}).waitFor();
  await guest.getByRole("button",{name:"Gallery view"}).click();
  await guest.locator('input[aria-label="Speaker volume"]').fill("35");
  assert.ok(await guest.evaluate(()=>[...document.querySelectorAll("[data-mesh-audio]")].every(a=>a.volume===0.35)));
  await guest.getByRole("button",{name:"Details",exact:true}).click();
  await guest.getByRole("heading",{name:"Connection details"}).waitFor();
  console.log("PASS: chat, hand raise, reaction, participant pin, local volume, connection details");
  // Existing consent protocol is now available to the direct-call room.
  await host.getByRole("button",{name:"Recording",exact:true}).click();
  await host.getByRole("button",{name:"Request recording consent"}).click();
  for(const p of [guest,...extra]){await p.getByRole("button",{name:"Review consent",exact:true}).click();}
  const begin=host.getByRole("button",{name:"Choose source & start recording",exact:true});
  await begin.waitFor({timeout:12000});assert.equal(await begin.isEnabled(),false);
  for(const p of [host,guest,...extra])await p.getByRole("button",{name:"I agree to this recording",exact:true}).click();
  await host.waitForFunction(()=>Array.from(document.querySelectorAll("button")).some(b=>b.textContent.includes("Choose source & start recording")&&!b.disabled),{}, {timeout:15000});
  await begin.click();
  await host.getByText("Recording locally",{exact:true}).waitFor({timeout:20000});
  await guest.getByText("Host recording reported",{exact:true}).waitFor({timeout:15000});
  await new Promise(r=>setTimeout(r,1500));
  await guest.getByRole("button",{name:"Withdraw consent",exact:true}).click();
  await host.getByRole("link",{name:"Download recording",exact:true}).waitFor({timeout:25000});
  const download=await host.getByRole("link",{name:"Download recording",exact:true}).getAttribute("href");
  assert.ok(download.startsWith("blob:"));
  await host.getByRole("button",{name:"Discard local recording",exact:true}).click();
  console.log("PASS: all four seats consent; local browser recording starts, withdrawal stops capture, downloadable memory Blob produced");
  await host.getByRole("button",{name:"People",exact:true}).click();
  await host.getByRole("button",{name:"End for all",exact:true}).click();
  await host.getByRole("button",{name:"Confirm end for all",exact:true}).click();
  await guest.getByRole("heading",{name:"Connection unavailable"}).waitFor({timeout:20000});
  await host2.getByText("1 direct links",{exact:true}).waitFor({timeout:10000});
  console.log("PASS: end for all closes peer connection without stopping other room");
  await host.getByRole("heading",{name:/Hello,/}).waitFor({timeout:12000});
  await host.locator(".account summary").click();
  await host.getByRole("button",{name:"Sign out",exact:true}).click();
  await host.getByRole("heading",{name:"Welcome to Connect"}).waitFor({timeout:12000});
  assert.ok(host.url().endsWith("/__demo"));
  console.log("PASS: signing out returns to preview access, not company email login");
}finally{
  await browser?.close();demo.kill("SIGTERM");await stopped;tls.closeAllConnections();await new Promise(r=>tls.close(r));await rm(dir,{recursive:true,force:true});
}
