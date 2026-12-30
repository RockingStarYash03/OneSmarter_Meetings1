# SILVERLINE experience

The responsive workspace keeps OneSmarter's existing red, silver and deep ink brand. It is a distinct enterprise UI, not a copy of a conferencing provider.

## Responsibilities

- `main.tsx` initializes the session and mounts the authenticated workspace.
- `features/auth` owns the identity form; the existing server authentication and assurance policy remains authoritative.
- `features/workspace` separates navigation, data loading, page headings, overview and feature routing. The overview derives its next-meeting card and counts from authorized occurrence responses. A failed fetch is not shown as zero confirmed meetings.
- `features/meetings` separates calendar rendering, searchable meeting lists, scheduling and invitation details.
- `ui/primitives.tsx` centralizes feedback, branding and labeled native dialogs.
- `features/live/MediaSurfaces.tsx` handles publication rendering, media attachment and cleanup independently of room orchestration. Muted/unpublished cameras show initials rather than retaining a stale video frame.
- `styles/tokens.css` expresses the public SILVERLINE roles; the regression suite checks parity against the contrast-tested TypeScript palette. Feature styles are split by responsibility.

## Accessibility and interaction

- Native keyboard-operable buttons and dialogs, visible focus, labeled actions.
- A skip link and mobile drawer keyboard containment, Escape and focus restoration.
- Loading, no meetings and request failures are distinct states.
- A high-contrast video stage separates meeting media from the light workspace chrome.
- Grid and presentation layouts retain the existing participant count, focus controls and media lifecycle.
- Reduced-motion rules and responsive layouts are retained.

## Security and capacity

This is a UI and maintainability upgrade. It does not change room authorization, cookie/session policy, CSRF protection, database schema, invitation scope, media grants, recording consent, or the concurrency limit (two rooms, thirteen seats each). The backend remains authoritative for all permissions. The local demo remains synthetic and uses no real employee records.

Browser tests with fake devices and simulated provider failure verify interaction, not media-plane throughput. Real SFU capacity, network reliability, corporate MFA/SSO and production hosting are separate release gates.

## Verification

Run `npm run check`, `npm run test:browser` `npm run test:browser:collaboration` and `npm run test:browser:layout` on a supported development host. The browser suite requires Chromium. For real media testing follow the documented local LiveKit setup and then run `npm run test:browser:media`; a successful browser fixture is not a substitute.
