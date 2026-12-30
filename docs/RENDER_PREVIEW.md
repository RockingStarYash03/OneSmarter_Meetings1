# Synthetic Render preview

This runner is for demonstration, never production. It uses the compiled
first-party web workspace and API on the same HTTPS origin, with an isolated
temporary PostgreSQL database. No external database, actual employee identities,
email delivery, or media provider is configured.

- Build: `npm ci --include=dev --ignore-scripts && npm run build`
- Start: `node scripts/demo-render.mjs`
- Runtime: Node 24; a non-root Linux process is required by PostgreSQL.
- Health check: `/__health`.
- Set `PREVIEW_ACCESS_SHA256` to the SHA-256 digest of a privately generated
  32–64 character lowercase hexadecimal secret. Do not commit the secret.
  Render provides `RENDER_EXTERNAL_URL` and `PORT`.
- Open `/__demo`, choose Host or Employee, and enter the private preview code.
  A separate browser profile can be used for each role. Sessions expire after
  two hours. Roles are synthetic and shared, so do not enter real employee or
  confidential information.
- The process intentionally loses all demo data on restart or free-tier sleep.
  Actual audio/video requires separately provisioned public media infrastructure.
  Recording and real-room media are not configured in this preview.
