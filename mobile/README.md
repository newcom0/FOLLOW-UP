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
  features/     one folder per part of the product: auth (sign-in), projects… each with api.ts, mock.ts, screens/
  shared/       no business words: the http client, the session, language, colours (theme), buttons and text
  mock/         the demo data (demo builds only)
```

- `~/x` means this app's `src/x`.
- `@/x` means the **website's** `src/x`. The app uses the website's own files for the data shapes (`types.ts`), the
  error type, and the rules of who may see what (`shared/lib/access.ts`), so the two never disagree. Only plain
  TypeScript files can be shared this way (no pages, no browser code). `metro.config.js` and `tsconfig.json` set this up.
  If a shared website file is renamed, run `npx tsc --noEmit` here too.

## Why it stays fast

- **FlashList** for every long list: it draws only the rows on screen and reuses them while you scroll.
- Cards are **memoized** and get the same functions each time, so one change redraws one card, not the whole list.
- One font (Readex Pro, three weights) loaded before the splash screen goes away, so nothing jumps.
- **Hermes** (the JavaScript engine) and the New Architecture are on by default in Expo.
- The demo code is left out of a real build: `process.env.EXPO_PUBLIC_USE_MOCK === "true" ? require("./mock") : …`
  becomes `"false" === "true"` when the app is built, and the bundler drops it.
- The sign-in token is kept in the phone's **encrypted store** (Android Keystore / iPhone Keychain), not plain storage.

## Putting it on phones without the stores

- **Android:** build a signed APK with EAS (`npx eas-cli build -p android --profile preview`) and share the link (or use
  Firebase App Distribution, free, with e-mail invites). People allow "install unknown apps" once, then tap to install.
  Small fixes can then reach installed phones over the air (`expo-updates`), with no new install.
- **iPhone:** Apple allows no free way around it. The practical one is **TestFlight**: an Apple Developer account
  ($99 a year), and people are invited by e-mail. It is private, not in the App Store. Builds are made in Expo's cloud
  (EAS), so no Mac is needed. Until then, iPhone users can add the website to the home screen from Safari.
