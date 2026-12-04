# Changelog

## 1.3.0 (2026-12-05)

- Background refresh opens my.te.eg in a new background tab again (not selected, closed when done) instead of a minimized window.

## 1.2.0 (2026-12-05)

- Fixed: since 1.1.0 every message from the my.te.eg page was dropped by a broken check, so refresh, background login and reading the page all stopped working.
- Background refresh now uses a minimized window that never takes focus and closes itself. The hidden offscreen frame from 1.1.x is gone: Chrome blocks the portal's login cookie inside a frame.
- When the gauges do not draw in the minimized window, the API numbers are used after 6 s instead of waiting for the timeout.
- Closing the refresh window cancels the refresh quietly.
- New `npm run e2e`: loads the real extension in headless Chrome against a local mock of my.te.eg (login, no login, wrong password).

## 1.1.1 (2026-12-04)

- If the hidden background page cannot read the usage, the refresh falls back to a minimized, unfocused window (and keeps using it for a day) instead of failing.
- Settings → Diagnostics shows a step-by-step log of the last background refresh, including page errors.
- Background events are handled one at a time, so quick bursts of messages no longer overwrite each other.

## 1.1.0 (2026-12-04)

- Refresh and login now run fully in the background: my.te.eg loads in a hidden offscreen page instead of a tab, so nothing opens on screen.
- If the hidden page lands on an empty overview (session expired), it goes to the login form itself and signs in with the saved login.
- Ignores all-zero gauge readings (count-up animation not yet run).

## 1.0.0 (2026-12-04)

First release.

- Remaining WE home internet quota on the toolbar badge, colored by how much is left.
- Popup with remaining, used, total, percent left, renewal date and WE points; light and dark mode.
- Reads the Account Overview gauges on my.te.eg and the portal's own usage responses.
- Background refresh (30 min to 12 h) in a tab that closes itself, with optional automatic login.
- Low-quota desktop notification.
- Diagnostics view in Settings.
