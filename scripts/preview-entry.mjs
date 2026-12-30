// Standalone, server-rendered preview entry. No remote assets or scripts.
const roles = [
  ["host","Host 1"],["employee","Employee 1"],["guest2","Employee 2"],["guest3","Employee 3"],
  ["host2","Host 2"],["guest4","Employee 4"],["guest5","Employee 5"],["guest6","Employee 6"],
];
const validMeeting = value => typeof value === "string" && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(value);
const errors = {
  invalid: "That access code or demo role was not accepted. Check your preview code and try again.",
  rate: "Too many attempts. Wait one minute before trying again.",
  expired: "Your previous preview session has expired. Enter the preview code to continue.",
};
export function renderPreviewEntry({ meeting, role, error } = {}) {
  const invitation = validMeeting(meeting);
  const message = Object.hasOwn(errors,error) ? errors[error] : "";
  const options = roles.map(([value,label]) => `<option value="${value}"${role===value?" selected":""}>${label}</option>`).join("");
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><title>OneSmarter Connect | Workspace access</title>
<style>
*{box-sizing:border-box} :root{color-scheme:light;font-family:Inter,ui-sans-serif,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;color:#202c3b;background:#edf0f5}
body{margin:0;min-height:100vh;padding:24px;display:grid;place-items:center;font-size:15px;line-height:1.5}
.layout{width:min(1210px,100%);min-height:680px;display:grid;grid-template-columns:1.14fr 1fr;background:#fff;border:1px solid #dfe5ec;border-radius:24px;overflow:hidden;box-shadow:0 32px 90px #1b2a4320}
.story{position:relative;isolation:isolate;overflow:hidden;display:flex;flex-direction:column;justify-content:space-between;padding:46px;gap:40px;background:radial-gradient(ellipse at 85% 94%,#54283a 0%,transparent 54%),linear-gradient(140deg,#172537,#23334a 62%,#33283b);color:#fff}
.story:before{content:"";position:absolute;inset:0;z-index:-1;background:repeating-linear-gradient(120deg,transparent,transparent 39px,#ffffff06 40px,#ffffff06 41px);mask-image:linear-gradient(120deg,transparent 8%,black)}
.brand{display:flex;align-items:center;gap:12px;font-size:23px;font-weight:800;letter-spacing:-.9px;line-height:1.12}.brand small{font-size:10px;letter-spacing:3.5px;color:#c0cadd;display:block;margin-top:4px}.brand em{font-style:normal;color:#f07b88}
.mark{width:43px;height:43px;background:linear-gradient(150deg,#d02c42,#9e1628);border-radius:12px;display:flex;gap:4px;align-items:center;justify-content:center;box-shadow:0 5px 18px #0e172b55}.mark i{background:#fff;display:block;width:5px;border-radius:2px;transform:skewY(-24deg)}.mark i:nth-child(1){height:15px}.mark i:nth-child(2){height:23px}.mark i:nth-child(3){height:29px}
.story h1{font-size:clamp(38px,4vw,62px);line-height:1.04;letter-spacing:-2px;margin:0 0 20px;max-width:520px}.story h1 span{color:#f7b3bc}.story p{color:#ccd6e6;max-width:440px;margin:0;line-height:1.65}
.features{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-top:32px}.feature{min-width:0;border:1px solid #ffffff22;border-radius:13px;padding:16px;background:#ffffff0a}.feature b{display:block;font-size:14px;margin-bottom:4px;color:#fff}.feature small{color:#c8d3e3;font-size:12px}
.capacity{display:flex;gap:30px;border-top:1px solid #ffffff26;padding-top:23px;flex-wrap:wrap}.capacity strong{display:block;font-size:29px;letter-spacing:-1px;line-height:1.05}.capacity span{color:#c6d2e3;font-size:12px}
.access{padding:46px clamp(28px,4vw,58px);display:flex;flex-direction:column;justify-content:center;min-width:0}.access-label{color:#891b2b;font-size:12px;font-weight:750;display:flex;align-items:center;gap:8px;margin-bottom:16px}.access-label i{width:8px;height:8px;background:#b91c2c;border-radius:50%}
h2{font-size:34px;letter-spacing:-1.2px;line-height:1.15;margin:0 0 10px}.intro{color:#52647a;margin:0 0 27px;max-width:400px}.field{display:grid;gap:7px;margin:0 0 19px}label{font-size:13px;font-weight:700;color:#34445a}
select,input,button{width:100%;border:1px solid #ccd5e1;border-radius:10px;padding:13px 14px;font:inherit;min-height:51px;color:#202c3b;background:#fff}select{appearance:auto}input::placeholder{color:#6b7b90}input:focus-visible,select:focus-visible,button:focus-visible{outline:3px solid #b91c2c;outline-offset:3px}
button{border:0;background:linear-gradient(115deg,#bd2033,#981726);color:white;font-weight:750;cursor:pointer;box-shadow:0 7px 17px #b91c2c29;display:flex;align-items:center;justify-content:space-between;margin:7px 0 0}button:hover{background:#981726}.helper{font-size:12px;color:#586a81;margin:9px 0 0}
.notice{margin:24px 0 0;padding:15px;background:#f3f5f8;border:1px solid #e1e5ec;border-radius:12px;color:#52647a;font-size:12px;line-height:1.6}.notice strong{font-size:13px;display:block;color:#24364e;margin:0 0 5px}.alert{background:#fce8ea;color:#8c1828;border:1px solid #efc4ca;border-radius:10px;padding:12px;font-size:13px;margin:0 0 19px}.invite{border-left:3px solid #b91c2c;padding-left:12px;margin:0 0 22px;color:#34445a;font-size:13px}
@media(max-width:850px){body{padding:16px}.layout{grid-template-columns:1fr;min-height:auto;max-width:680px}.story{padding:28px;gap:24px}.story h1{font-size:39px}.features{margin-top:23px}.capacity{padding-top:16px}.access{padding:30px 28px 36px}.access h2{font-size:28px}}
@media(max-width:720px){.story{gap:20px}.story h1{font-size:34px;margin-bottom:8px}.story h1 br{display:none}.story p{font-size:13px}.story .features,.story .capacity{display:none}}
@media(max-width:420px){body{padding:0}.layout{border:0;border-radius:0}.story,.access{padding:24px 20px}.story h1{font-size:35px}.features{grid-template-columns:1fr 1fr;gap:8px;margin-top:20px}.feature{padding:10px}.capacity{gap:22px}.capacity strong{font-size:24px}.brand{font-size:21px}}
@media(prefers-reduced-motion:reduce){*{scroll-behavior:auto}}
</style></head><body><main class="layout">
<section class="story" aria-label="OneSmarter Connect capabilities">
<div class="brand"><span class="mark" aria-hidden="true"><i></i><i></i><i></i></span><div>OneSmarter<em>.</em><small>CONNECT</small></div></div>
<div><h1>Better work.<br> <span>Together.</span></h1><p>One meeting workspace to plan your day, connect with your team and share ideas in real time.</p>
<div class="features"><div class="feature"><b>Video meetings</b><small>Camera, mic and direct WebRTC</small></div><div class="feature"><b>Meeting calendar</b><small>Schedule and invite your team</small></div><div class="feature"><b>Screen sharing</b><small>Present with fullscreen focus</small></div><div class="feature"><b>Local recording</b><small>Capture with participant consent</small></div></div></div>
<div class="capacity"><div><strong>2</strong><span>Concurrent rooms</span></div><div><strong>4</strong><span>People per room</span></div><div><strong>8</strong><span>Total pilot seats</span></div></div>
</section>
<section class="access"><div class="access-label"><i aria-hidden="true"></i> ENGINEERING PREVIEW</div><h2>Welcome to Connect</h2><p class="intro">Choose a synthetic demo identity and enter your private preview access code.</p>
${invitation?'<p class="invite"><strong>Meeting invitation received.</strong> Sign in as an invited demo employee to open the meeting.</p>':""}
${message?`<p class="alert" role="alert">${message}</p>`:""}
<form method="post" action="/__demo"><div class="field"><label for="role">Demo role</label><select id="role" name="role">${options}</select></div>
<div class="field"><label for="code">Preview access code</label><input id="code" name="code" type="password" required minlength="32" maxlength="64" pattern="[a-f0-9]{32,64}" autocomplete="off" placeholder="Enter your private access code" aria-describedby="code-help"><small id="code-help" class="helper">Use the code provided by the preview administrator, not your company password.</small></div>
${invitation?`<input type="hidden" name="meeting" value="${meeting}">`:""}<button type="submit">Open workspace <span aria-hidden="true">→</span></button></form>
<div class="notice"><strong>Demo only — not company sign-in</strong>Free pilot: 2 rooms, 4 people each. Use synthetic identities only. Do not enter real credentials or confidential information. No TURN relay is configured; some networks may not connect. Demo data resets on restart.</div>
</section></main></body></html>`;
}
