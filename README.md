# Little Light

Little Light is a local-first toddler sleep clock for web (installable PWA), Android, and iOS that uses color to teach when to stay in bed and when it’s okay to get up, and works offline once installed or visited.

> **Try it / Download**
>
> [**Web App (Live)**](https://light.maybalco.com) · [**GitHub Pages mirror**](https://rogersau.github.io/littlelight/) · [**Android APK (v1.0)**](https://github.com/rogersau/littlelight/releases/tag/v1.0)

## How it works — The 3 Colors

Set bedtime and wake-up, then tap **Start night light** and leave it visible. Your toddler can follow the sky without knowing how to read a clock.

| Sky | What it means | What to tell your toddler |
| --- | --- | --- |
| 🔴 Red moon in a night sky | **Time to sleep** | Stay in bed and rest. |
| 🟡 Yellow sun peeking over the hill | **Quiet time** *(optional)* | Almost morning! You can play quietly in your room. |
| 🟢 Green sun up over the hills | **Time to get up** | Good morning! It’s okay to get out of bed. |

## What’s inside

- **A bedside screen made for toddlers.** One big, simple shape in one colour on a mostly black screen, so it’s easy to read from bed and keeps the room dark. There are no words for the child, and the time and status are small and faint for parents. Stages fade over slowly instead of snapping.
- **A calm parent screen.** A live preview, a timeline of the night, and the moon, sunrise and sun times at a glance, plus **Gentle to Vivid** color intensity and an app-only dimmer.
- **Your family’s routine.** Everyday times, a separate Friday and Saturday night schedule, and optional quiet time, digital clock, and countdown.
- **Parent settings.** Hold for **1.5 seconds** in bedside mode to deter accidental toddler taps.
- **Quick naps and temporary colors.** Start a `30m`, `60m`, or `90m` nap in one tap, choose another duration in settings, or override the color until the next scheduled change.
- **Sleep sounds.** Built-in **white, pink, and brown noise** loops with volume control and an auto-stop timer.
- **Local-first and private.** No accounts or tracking. Settings stay on your device, and both the installed web app (PWA) and native Android/iOS builds work offline — including sleep sounds.

## Bedside & Device Notes

- Little Light is a **visual aid, not an alarm**. Keep the clock visible in the foreground and try **Keep screen awake** on your device before bedtime. Sleep sounds are configured to keep playing seamlessly in the background or with the screen locked where the device allows.
- Hardware brightness and speaker volume are separate from the app’s dimmer and sound volume.
- The hold gesture deters casual taps. It isn’t a security lock.

## Run locally

Use a supported Node.js release (22.18+, 24.3+, or 26+). Little Light uses Expo SDK 58.

```sh
npm ci
npm start
```

Open the dev server with a matching version of Expo Go, or run `npm run web` to develop in a browser. The Expo Go preview needs the dev server. Standalone native builds do not.

## Verify

```sh
npm test
npm run typecheck
npx expo install --check
npm run export:native
```

The native export verifies the iOS and Android bundles and assets. It doesn’t install the app. GitHub Actions builds the Android APK and an unsigned iOS Simulator app, and deploys successful `main` web builds to GitHub Pages.

[light.maybalco.com](https://light.maybalco.com) is served separately by a Cloudflare Worker. After `npm run build:web`, deploy the root-path web export with `npx wrangler deploy` from the repo root; the Worker and custom domain are declared in `wrangler.jsonc`.
