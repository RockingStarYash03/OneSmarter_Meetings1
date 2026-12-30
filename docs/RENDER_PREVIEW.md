# Synthetic Render meeting pilot

This runner is a free, single-instance demonstration, not a production deployment.
It uses the compiled workspace and API on the same HTTPS origin, with an isolated
temporary PostgreSQL database. No external database, real employee accounts,
email delivery, recording, or SFU is configured.

## Media architecture

- Two active rooms, one host plus up to three guests per room.
- Existing 13-participant SFU provider remains the production-oriented path.
- Mesh signaling carries bounded SDP/ICE messages over authenticated HTTPS.
  Each exchange validates the employee session, admitted seat, meeting window
  and room scope. Short-lived presence leases release disconnected peers.
- Browser-to-browser encrypted WebRTC carries mic, camera and screen video.
  Google's public STUN service is used for discovery. No TURN relay or
  guaranteed connectivity on restrictive/corporate networks.
- No recording, server-side attendance certification, or forced remote mute
  in direct mode. A peer-to-peer client can be modified by its operator.
- All demo identities and data are synthetic, shared and reset on instance
  restart. Do not use it for confidential company meetings.

## Render configuration

- Build: `npm ci --include=dev --ignore-scripts && npm run build`
- Start: `node scripts/demo-render.mjs`
- Runtime: Node 24, non-root Linux process for PostgreSQL.
- Health check: `/__health`.
- Set `PREVIEW_ACCESS_SHA256` to the SHA-256 digest of a privately generated
  32–64 character lowercase hexadecimal secret. Never commit the plaintext.
  Render provides `RENDER_EXTERNAL_URL` and `PORT`.

## Testing

Open `/__demo`, choose Host 1 and enter the private preview code. Use Start
instant meeting, then choose Employee 1 in a separate browser profile or on a
separate device. Open the invited demo room and request admission. The host
can admit the employee from People. Invite further synthetic employees via
the room panel. Share the invitation link privately along with the preview code.

Host 2 and Employees 4–6 can test the second room concurrently. Both server
capacity and signaling isolation are tested locally. Real-world network
performance still needs on-device cross-network verification.

`npm run check` exercises the control plane and provider integration.
`node tests/browser.mesh.e2e.mjs` exercises browser-to-browser WebRTC with
synthetic camera, microphone and screen data using a locally installed
Playwright Chromium browser (or `CHROMIUM_PATH`). No real private media is used.
