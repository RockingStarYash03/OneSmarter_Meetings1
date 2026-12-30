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
  const host=await login("host"),guest=await login("employee");
  await guest.getByRole("button",{name:/Demo room 1/}).click();
  await guest.getByRole("button",{name:"Request to join waiting room"}).click();
  await host.getByRole("button",{name:"Start instant meeting"}).click();
  await host.getByRole("button",{name:"Admit",exact:true}).click();
  await guest.getByRole("button",{name:"Refresh waiting status"}).click();
  await guest.getByRole("button",{name:"Enter meeting"}).click();
  for(const p of [host,guest])await p.getByText("1 direct links",{exact:true}).waitFor({timeout:45000});
  console.log("PASS: real browser peer connections established");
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
  await host.getByRole("button",{name:"End for all",exact:true}).click();
  await host.getByRole("button",{name:"Confirm end for all",exact:true}).click();
  await guest.getByRole("heading",{name:"Connection unavailable"}).waitFor({timeout:20000});
  await host2.getByText("1 direct links",{exact:true}).waitFor({timeout:10000});
  console.log("PASS: end for all closes peer connection without stopping other room");
}finally{
  await browser?.close();demo.kill("SIGTERM");await stopped;tls.closeAllConnections();await new Promise(r=>tls.close(r));await rm(dir,{recursive:true,force:true});
}
