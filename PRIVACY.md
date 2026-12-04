# Privacy policy: WE Usage Meter

_Last updated: 2026-12-04_

WE Usage Meter is an unofficial browser extension that shows the internet quota of your own WE (Telecom Egypt) account.

## What it reads

- On `https://my.te.eg` only: the usage numbers shown on your Account Overview page, and the responses of the portal's usage requests made by the page itself. Login requests are skipped.

## What it stores

All of it is kept in your browser's extension storage (`chrome.storage.local`) on your computer:

- your latest usage numbers and when they were read;
- your service number and password, **only if you save them** in Settings (used to fill the my.te.eg login form during background refreshes);
- your settings (refresh interval, notification threshold);
- a short diagnostics list of recent portal requests and their responses, so you can check what was read. Clear it in Settings.

## What it sends

Nothing. The extension has no server, no analytics and no third-party requests. Your login is typed only into the login form on `my.te.eg`, the same as when you type it yourself.

## Removing your data

Settings → **Forget login** and **Clear usage and diagnostics**, or uninstall the extension, which deletes all of its storage.

## Contact

Open an issue at https://github.com/ehabmansour1/WEUsageMeter/issues.
