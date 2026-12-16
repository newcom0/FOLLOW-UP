# The phone app (Android and iPhone)

The company platform on phones, built with **Expo** (React Native) and TypeScript. It talks to the same Go server as
the website, Arabic first (right to left) with English, day and night, in the website's own colours and font.

This first version has **sign-in** and the **projects list** (with a project's details). The board, tasks, chat and
notifications come next, one pull request at a time.

## Run it on your computer

1. `cd mobile`, then `npm install` (about 440 MB in `node_modules`, only once).
2. Copy `.env.example` to `.env.local`. `EXPO_PUBLIC_USE_MOCK=true` runs the demo (the same demo people as the website,
   password `123456`, or one tap on a demo account). For a real server, set `EXPO_PUBLIC_USE_MOCK=false` and
   `EXPO_PUBLIC_API_URL` to a test server, never production with real accounts.
3. Start an Android emulator (Android Studio → Device Manager), then `npx expo start --android`. It installs **Expo Go**
   on the emulator the first time and opens the app. On a real phone: install Expo Go from the store and scan the QR
   code (the phone and the laptop on the same Wi-Fi).
4. Checks before a pull request: `npx tsc --noEmit` (types) and `npx expo-doctor` (versions and settings).

## How the code is laid out

The same idea as the website (feature folders):

```text
mobile/src/
  app/          the screens' addresses only (Expo Router). Each file is one line that shows a feature's screen.
  features/     one folder per part of the product (auth, projects…): the phone's screens for it
  shared/       no business words: colours (theme), text, buttons, the top bar, and web-bridge/ (below)
```

## Sharing code with the website

The app has **no data code of its own**. It uses the website's: every API call (`src/features/*/api.ts`), the rules of
who may do what, the data shapes, the session, the language and formats, and the whole demo backend
(`src/mock`, `src/features/*/mock.ts`). So the app and the website can never disagree, and a fix in one is a fix in
both. Only the screens are the phone's own.

- `~/x` is this app's `src/x`; `@/x` is the **website's** `src/x`.
- A few website files only work in a browser. `shared/web-bridge/` has the phone's version of each, and
  `metro.config.js` gives it to the website's files in their place:
  - `browser.ts`: storage (kept in the phone's encrypted store), and the few browser names the website's code touches.
    It runs first of all (`src/app/_layout.tsx`).
  - `http.ts`: the website's HTTP client (axios) written with the phone's fetch, same rules.
  - `pwa.ts`: web push and sounds, which the phone does not use.
  - `features/<name>.ts`: a website feature's front door without its web screens. Made by `npm run bridge`; run it
    after the website changes a feature's `index.ts` (`npm run bridge:check` says if one is out of date).
- `babel.config.js` renames the website's `NEXT_PUBLIC_*` settings to the app's `EXPO_PUBLIC_*`, and loads the
  website's demo backend in the one bundle.
- A real build (`EXPO_PUBLIC_USE_MOCK=false`) has no demo code at all: `metro.config.js` leaves it out.
- The demo data lives in memory: it starts fresh each time the app opens (the sign-in, language and theme are kept).
- The type check (`npx tsc --noEmit`) also checks the website files the app uses. It needs the website's packages
  installed once (`npm ci` in the repo's root folder).

## Why it stays fast

- **FlashList** for every long list: it draws only the rows on screen and reuses them while you scroll.
- Cards are **memoized** and get the same functions each time, so one change redraws one card, not the whole list.
- One font (Readex Pro, three weights) loaded before the splash screen goes away, so nothing jumps.
- **Hermes** (the JavaScript engine) and the New Architecture are on by default in Expo.
- The demo code is left out of a real build (see above).
- The sign-in token is kept in the phone's **encrypted store** (Android Keystore / iPhone Keychain), not plain storage.

## Putting it on phones without the stores

- **Android:** build a signed APK with EAS (`npx eas-cli build -p android --profile preview`) and share the link (or use
  Firebase App Distribution, free, with e-mail invites). People allow "install unknown apps" once, then tap to install.
  Small fixes can then reach installed phones over the air (`expo-updates`), with no new install.
- **iPhone:** Apple allows no free way around it. The practical one is **TestFlight**: an Apple Developer account
  ($99 a year), and people are invited by e-mail. It is private, not in the App Store. Builds are made in Expo's cloud
  (EAS), so no Mac is needed. Until then, iPhone users can add the website to the home screen from Safari.
