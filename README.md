<div align="center">

# WE Usage Meter: check your WE internet quota from the Chrome toolbar

**See how many GB are left in your WE (Telecom Egypt) home internet package without opening my.te.eg.**
A free, open-source Chrome extension that shows your remaining quota on the toolbar badge, keeps it up to date in the background, and warns you before you run out.

[![Latest release](https://img.shields.io/github/v/release/ehabmansour1/WEUsageMeter?label=download&color=6d28d9)](https://github.com/ehabmansour1/WEUsageMeter/releases/latest)
[![Tests](https://img.shields.io/github/actions/workflow/status/ehabmansour1/WEUsageMeter/ci.yml?label=tests)](https://github.com/ehabmansour1/WEUsageMeter/actions)
[![License: MIT](https://img.shields.io/github/license/ehabmansour1/WEUsageMeter)](LICENSE)
[![Manifest V3](https://img.shields.io/badge/Chrome-Manifest%20V3-db2777)](extension/manifest.json)

![WE Usage Meter: remaining WE home internet quota in a Chrome extension popup](docs/images/social-preview.png)

**[⬇ Download the extension](https://github.com/ehabmansour1/WEUsageMeter/releases/latest)** · **[Install in 1 minute](#install)** · **[بالعربي](#بالعربي)**

</div>

> **Unofficial.** This is a personal, open-source helper. It is not made, endorsed or supported by Telecom Egypt / WE. It only reads what your own account page on my.te.eg already shows you.

## Why

Checking your WE ADSL / VDSL / fiber quota means opening my.te.eg, typing your service number and password, waiting for the Account Overview page, and doing it again tomorrow because the session expired. WE Usage Meter does that for you:

- **Remaining GB on the badge.** The toolbar icon shows how much of your WE home internet package is left, green, then orange, then red as it runs down.
- **Everything in one click.** Remaining, used, total, percentage left, renewal date and your WE points.
- **Refreshes itself, invisibly.** Every 30 minutes to 12 hours (you choose), or when you press refresh. It runs in a hidden background page, so no tab opens (if your browser blocks that, it falls back to a minimized window for a few seconds).
- **Low-quota alert.** A desktop notification when you drop below the number of GB you set.
- **Background login.** Save your login once and the extension signs back in to my.te.eg in the background when the session expires.
- **Light and dark mode.** Follows your system theme.
- **Private.** No servers, no analytics, no tracking. It talks only to `my.te.eg`. The code is small enough to read in ten minutes.

<p align="center">
  <img src="docs/images/popup.png" alt="WE Usage Meter popup: 58 GB left of 249 GB on WE Home Internet, renews in 12 days" width="300">
  &nbsp;&nbsp;
  <img src="docs/images/popup-dark.png" alt="WE Usage Meter popup in dark mode showing remaining WE quota and points" width="300">
</p>

## Install

The extension is not on the Chrome Web Store yet, so you load it yourself (once):

1. Download **`we-usage-meter-<version>.zip`** from the [latest release](https://github.com/ehabmansour1/WEUsageMeter/releases/latest) and unzip it to a folder you will keep.
2. Open `chrome://extensions` and turn on **Developer mode** (top right).
3. Click **Load unpacked** and pick the unzipped folder.
4. Pin **WE Usage Meter** from the puzzle-piece menu so the badge is always visible.

It also works in Microsoft Edge, Brave, Opera and other Chromium browsers (`edge://extensions`, `brave://extensions`, …).

From source: clone this repo and load the `extension/` folder the same way.

## First run

1. Open [my.te.eg](https://my.te.eg/echannel/#/login) and log in as usual (service type **Internet**). The extension reads your quota from the Account Overview page as soon as it loads, and the badge appears.
2. Optional: open the extension **Settings** and save your service number and password. Background refreshes can then log in again by themselves when the WE session expires.
3. Choose how often to refresh and when to warn you.

<p align="center">
  <img src="docs/images/options.png" alt="WE Usage Meter settings: WE login, refresh interval, low quota notification" width="520">
</p>

## How it works

There is no public WE API, and the my.te.eg portal signs its requests, so the extension does not call the API itself. It lets the real website do the work:

1. On `my.te.eg`, a content script reads the usage gauges ("58 Remaining · 191 Used") from the **Account Overview** page, and copies the JSON answers of the portal's own usage calls (for the unit and renewal date).
2. **Refresh** loads `my.te.eg/echannel/#/accountoverview` in a hidden frame inside an [offscreen document](https://developer.chrome.com/docs/extensions/reference/api/offscreen), so nothing appears on screen. If the session expired and you saved a login, it fills in the login form and presses **Login**, exactly as you would. Then it reads the numbers and closes the hidden page.
3. The result is stored in `chrome.storage.local` and drawn on the badge.

| File | Job |
|---|---|
| `extension/hook.js` | Runs in the page. Copies the portal's API responses (never the login calls) to the content script. |
| `extension/content.js` | Reads the gauges, and logs in only inside the hidden frame the extension opened. |
| `extension/offscreen.html` | The hidden page that holds my.te.eg during a background refresh. |
| `extension/background.js` | Refresh schedule, badge, notifications, storage. |
| `extension/parse.js` | Finds quotas in any JSON and merges them with the gauges. Unit-tested. |

### Privacy and security

- Your service number and password are saved only if you save them, in this browser's extension storage (`chrome.storage.local`, not synced). They are typed only into the login form on `my.te.eg`. They are never sent anywhere else. Click **Forget login** to remove them.
- Permissions: `my.te.eg` (to read your usage), `storage`, `alarms` (scheduled refresh), `offscreen` (hidden background refresh), `notifications` (low-quota alert). Nothing else.
- No analytics, no remote code, no third-party requests. See [PRIVACY.md](PRIVACY.md).

## Troubleshooting

| Problem | Fix |
|---|---|
| "Your WE session has ended" | Save your login in Settings, or just log in on my.te.eg once. |
| "Login failed" | Check the service number (with the area code, e.g. `02…`, `03…`, `086…`) and password in Settings. The extension stops after two tries so your account is not locked. |
| The numbers are wrong or missing | Open Settings → **Diagnostics**. It lists the portal calls it saw. Open an [issue](https://github.com/ehabmansour1/WEUsageMeter/issues) with the call names (remove personal details from any raw response first). |
| my.te.eg changed its design | The page reader looks for "Remaining" / "Used" (and the Arabic words) on Account Overview. Open an issue with a screenshot. |

## Development

```bash
npm test            # unit tests for the quota parser (Node 20+)
npm run shots       # re-render docs/images from demo data with your local Chrome
```

`popup.html?demo` and `options.html?demo` show sample data, so you can work on the UI without a WE account. Icons come from `scripts/make-icons.ps1`.

Releases: bump the version in `extension/manifest.json` and `package.json`, add a CHANGELOG entry, then push an annotated tag `vX.Y.Z`. GitHub Actions builds the zip and publishes the release.

## بالعربي

**WE Usage Meter** إضافة مجانية ومفتوحة المصدر لمتصفح كروم بتوريك **الباقي من باقة الإنترنت الأرضي WE** على أيقونة الإضافة، من غير ما تفتح موقع my.te.eg كل مرة.

- **الجيجات المتبقية على الأيقونة** بلون أخضر، ثم برتقالي، ثم أحمر لما الباقة تقرب تخلص.
- **بضغطة واحدة:** المتبقي، المستخدم، إجمالي الباقة، النسبة، ميعاد التجديد، ونقاط WE.
- **بتحدّث نفسها في الخلفية** كل فترة بتختارها، من غير ما يفتح أي تاب أو نافذة.
- **تنبيه** لما الباقي يقل عن عدد الجيجات اللي تحدده.
- **بتسجّل دخول لوحدها في الخلفية** لو حفظت رقم الخدمة وكلمة السر (اختياري)، والبيانات بتفضل على جهازك بس.

**التثبيت:** نزّل ملف الـ zip من [آخر إصدار](https://github.com/ehabmansour1/WEUsageMeter/releases/latest) وفكّه، افتح `chrome://extensions`، فعّل **Developer mode**، واضغط **Load unpacked** واختار الفولدر. بعد كده سجّل دخول على my.te.eg مرة واحدة (نوع الخدمة: Internet) والرقم هيظهر على الأيقونة.

> الإضافة غير رسمية وليست تابعة للشركة المصرية للاتصالات (WE). هي بتقرأ بس نفس الأرقام اللي بتظهرلك في صفحة حسابك.

## Keywords

WE internet quota checker · WE usage Chrome extension · my.te.eg remaining GB · Telecom Egypt home internet usage · WE ADSL / VDSL quota · check WE balance · الباقي من باقة WE · استهلاك باقة الإنترنت الأرضي · رصيد باقة وي · المصرية للاتصالات

## License

[MIT](LICENSE) © Ehab Mansour. "WE" and "Telecom Egypt" are trademarks of their owner, used here only to say which service this works with.
