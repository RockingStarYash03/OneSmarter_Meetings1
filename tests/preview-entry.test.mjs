import test from "node:test";
import assert from "node:assert/strict";
import { renderPreviewEntry } from "../scripts/preview-entry.mjs";

test("preview entry contains all eight synthetic roles and no remote asset", () => {
  const html=renderPreviewEntry();
  assert.equal((html.match(/<option value=/g)??[]).length,8);
  assert.match(html,/method="post" action="\/__demo"/);
  assert.match(html,/type="password"/);
  assert.doesNotMatch(html,/<script|https:\/\//);
  assert.match(html,/Do not enter real credentials/);
});
test("valid invitation and role persist on rejection; code never echoed", () => {
  const meeting="aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee";
  const html=renderPreviewEntry({meeting,role:"guest2",error:"invalid",code:"sensitive"});
  assert.match(html,/<option value="guest2" selected>/);
  assert.ok(html.includes('name="meeting" value="'+meeting+'"'));
  assert.match(html,/role="alert"/);
  assert.doesNotMatch(html,/sensitive/);
});
test("untrusted entry parameters never become markup", () => {
  const payload='"><img src=x onerror=alert(1)>';
  const html=renderPreviewEntry({meeting:payload,role:payload,error:payload});
  assert.ok(!html.includes(payload));
  assert.doesNotMatch(html,/name="meeting"/);
  assert.doesNotMatch(html,/role="alert"/);
});
test("session expiry and throttling give actionable feedback", () => {
  assert.match(renderPreviewEntry({error:"expired"}),/session has expired/);
  assert.match(renderPreviewEntry({error:"rate"}),/Wait one minute/);
});
