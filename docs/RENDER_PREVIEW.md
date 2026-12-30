# Synthetic Render meeting pilot

This runner is a free, single-instance demonstration, not a production deployment.
It uses the compiled workspace and API on the same HTTPS origin, with an isolated
temporary PostgreSQL database. No external database, real employee accounts,
email delivery, server-side recording, or SFU is configured.

## Media architecture

- Two active rooms, one host plus up to three guests per room.
- Existing 13-participant SFU provider remains the production-oriented path.
- Mesh signaling carries bounded SDP/ICE messages over authenticated HTTPS.
  Each exchange validates the employee session, admitted seat, meeting window
  and room scope. Short-lived presence leases release disconnected peers.
- Browser-to-browser encrypted WebRTC carries mic, camera and screen video.
  Google's public STUN service is used for discovery. No TURN relay or
  guaranteed connectivity on restrictive/corporate networks.
- Host-only local display recording is available after every admitted employee explicitly consents. Its browser memory limit is 15 minutes or 128 MiB; download within an hour and before closing the room. Browser-selected audio may be incomplete; no recording bytes leave the browser. No server-side attendance certification or forced remote mute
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

## Room features
The direct-call room shares the existing consent policy, chat, reactions and raised-hand
implementation. The host cannot admit additional participants while consent or recording is
active. The local capture is stopped on disconnect, stale consent, membership changes, and
leave. Participants can decline or withdraw consent. Local screen/tab capture uses the browser
chooser; an audio track is optional and may omit microphones. It is not server recording.
Pin a participant, focus a presentation, expand fullscreen, adjust local speaker volume,
see a microphone level and inspect measured connection RTT and incoming packet loss.
Guest links and manually entered codes are restricted to this workspace; invited membership
and host admission are still verified by the API. Production Google OAuth/SSO requires
separate company-approved configuration; the preview code is not company authentication.

## Access and session recovery

Use the [hosted preview](https://onesmarter-connect-demo.onrender.com/__demo)
rather than the GitHub branch URL. An invalid preview code displays a retry
form; an expired or revoked session redirects back to the access-code form.
Sign-out returns through the entry gate. Access remains restricted by the
same digest, role allowlist, origin checks, and attempt limit. An invited
meeting code is retained on a rejected submission. No real company login
credentials should be entered in the demo.
