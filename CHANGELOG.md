# Changelog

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
