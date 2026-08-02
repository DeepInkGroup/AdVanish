# Ad Vanish

![License](https://img.shields.io/badge/license-MIT-10b981)
![Manifest](https://img.shields.io/badge/manifest-V3-10b981)
![Platform](https://img.shields.io/badge/platform-Chrome-10b981)

A Chrome extension that blocks ads on YouTube, Twitch, other video/stream sites, and the general web — with a clean stats dashboard and a per-site pause switch.

## Features

- **Network-level blocking** — a `declarativeNetRequest` ruleset blocks requests to major ad and tracking networks (Doubleclick, Google Ads, Taboola, Outbrain, Criteo, PubMatic, VAST/VMAP video-ad endpoints, and more) before they ever load.
- **Ad images** — hides standalone image ads and cleans up the broken-image icon left behind when an ad image request is blocked.
- **YouTube** — hides feed/display ads, auto-clicks "Skip Ad", and fast-forwards + mutes unskippable video ads.
- **Twitch** — hides banner ads and mutes the stream during ad breaks.
- **Dailymotion** — hides display ads and mutes video ad breaks.
- **YouTube Music** — same skip/hide/mute treatment as YouTube, tuned for the music player.
- **SoundCloud** — hides banner/companion ads and mutes + skips past audio ad breaks.
- **Spotify Web Player, Deezer, Pandora** — hides banner ads and mutes audio ad breaks.
- **Facebook, Instagram, Twitter/X, Reddit** — hides feed posts labeled "Sponsored"/"Promoted" (best-effort, English UI).
- **VK, OK.ru, Yandex Zen** — hides posts labeled "Реклама", mutes video pre-roll ads on VK/OK, and blocks common Russian ad networks (Yandex AN, AdFox, AdRiver, SMI2, Mail.ru Ads).
- **Rutube** — hides display ads and mutes video ad breaks.
- **Telegram Web** — hides sponsored messages in channels.
- **General web** — cosmetic hiding of common ad containers plus best-effort "Skip Ad" auto-clicking on any site.
- **Cookie banners** *(experimental, off by default)* — optionally hides common cookie-consent popups.
- **Auto-updating filter list** *(optional)* — point it at a plain domain-block list URL and it refreshes automatically once a day, on top of the built-in ruleset.
- **Stats dashboard** — live badge counter, ads blocked per page / today / total, right from the popup.
- **Per-site whitelist** — pause blocking on specific sites with one click.
- **Blacklist** — fully block access to specific sites, independent of ad blocking.
- **Custom filters** — add your own block patterns from the settings page.
- **Search** — quickly find entries in a long whitelist or blacklist.
- **Dark mode** — manual light/dark theme switch for the popup and settings page.
- **Keyboard shortcut** — toggle blocking on/off from anywhere (configurable in settings).
- **Import/export** — back up or restore your settings as JSON.

## Installation

This extension isn't published on the Chrome Web Store — install it as an unpacked extension:

1. Clone or download this repository.
2. Open `chrome://extensions` in Chrome.
3. Enable **Developer mode** (top right).
4. Click **Load unpacked** and select the project folder.
5. Pin the Ad Vanish icon to your toolbar for quick access.

## Usage

- Click the toolbar icon to see ads blocked on the current page, today, and in total.
- Use the switch in the popup header to turn Ad Vanish on/off globally.
- Use the per-site switch to pause blocking on the current site (the page reloads automatically).
- Open **Settings & whitelist** from the popup for the whitelist/blacklist managers, custom filter lists, dark mode, stats overview, and import/export.

## Project structure

```
manifest.json           Manifest V3 configuration
background.js           Service worker: stats, badge, dynamic rules
rules/ads.json           Static declarativeNetRequest block rules
content/                 Per-site content scripts (youtube.js, youtube-music.js, twitch.js,
                         dailymotion.js, rutube.js, soundcloud.js, spotify.js, deezer.js,
                         pandora.js, social.js, vk.js, telegram.js, common.js)
docs/                    GitHub Pages site (landing page + privacy policy)
lib/storage.js           Shared settings/stats helpers
popup/                   Extension popup UI
options/                 Settings page UI
icons/                   Extension icons
```

## About DeepInk Group

[![GitHub](https://img.shields.io/badge/GitHub-DeepInkGroup-181717?logo=github&logoColor=white)](https://github.com/DeepInkGroup)
[![Telegram](https://img.shields.io/badge/Telegram-DeepInkGroup-26A5E4?logo=telegram&logoColor=white)](https://t.me/DeepInkGroup)

**DeepInk Group** is an independent group building small, focused open-source tools — Ad Vanish is one of them. We build in the open, so bug reports, feature ideas, and pull requests are always welcome.

- GitHub: [github.com/DeepInkGroup](https://github.com/DeepInkGroup)
- Telegram: [t.me/DeepInkGroup](https://t.me/DeepInkGroup)

## Privacy

Ad Vanish collects no personal data and has no servers of its own — everything runs locally in your browser. The one exception is opt-in: if you configure the auto-updating filter list, the extension fetches only the URL you provide, on your device. Full details: **[Privacy Policy](https://deepinkgroup.github.io/AdVanish/privacy.html)**.

## License

MIT — see [LICENSE](LICENSE).
