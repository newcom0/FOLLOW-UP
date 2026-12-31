# The phone app

The whole platform as an app: the website's pages, both designs (the map of circles and the dashboard), its themes, and
Arabic (right to left) and English. It is made with **React Native** (Expo) and TypeScript.

It is not a second site to keep up. The app runs the **website's own screens**: the same files, words, rules and demo
data. A change on the website reaches the installed apps by itself (below: *How the app renews itself*). Only what must be
different on a phone is written here.

It has been tried on an Android test phone, page by page beside the website: both designs, every theme, Arabic and English.
Notifications while the app is closed need a part of the backend that is not there yet, and an iPhone has not been tried.

## Run it on your computer

You need Node and Android Studio (its SDK, one test phone in its Device Manager, and the Java that comes with it).

1. In the repository's folder: `npm ci` (the app reads the website's files). Then `cd mobile` and `npm install`.
2. Copy `.env.example` to `.env.local`. `EXPO_PUBLIC_USE_MOCK=true` runs the demo, with its people on the sign-in page.
   For a real server set it to `false` and give `EXPO_PUBLIC_API_URL`: a test server, never the real one.
3. `npm run android` builds the app for the test phone and says where the file is; put it on the phone once (drag it onto
   the test phone's window). Expo Go is not enough: the app has parts of its own. After that `npm start` is all it takes,
   until a package or something in `modules/` changes.

| Command | What it does |
| --- | --- |
| `npm run typecheck` | checks the types. Plain `tsc` does not know which file an import means (below) and is wrong here |
| `npm run styles` | reads the website's styles again; needed after a change in them. The Android build does it by itself |
| `npm run missing` | lists website files that the app uses and that still ask for something only a browser has |
| `npm test` | checks the map's sums and that nothing kept is lost when the app is stopped, without a phone |
| `npm run apk` | makes the file to send (below) |
| `npm run icons`, `looks`, `sounds`, `letters` | make the icon, the themes' colours, the small sounds and the widths of the font's letters again. `looks` reads a built website (`npm run build` in the repository's folder first) |

## How it works

**1. Two folders read as one.** The website's `../src` and the app's `src` are laid over each other, the app's on top
(`scripts/overlay.js`). `import { Dialog } from "@/shared/ui/dialog"` takes the app's file when there is one with that
name, else the website's. So the app replaces a part by having a file **in the same place with the same props**: a window
is a sheet that is pulled down, a file is chosen with the phone's own chooser. We call such a file a *twin*. `@web/…` is
always the website's file.

**2. HTML without a browser** (`src/html`). The website's screens are written as `<div className="…">`. A phone has no
`<div>`, so the app has a small layer that draws each of them with the phone's own parts:

- `scripts/make-styles.mjs` turns the website's style files into one table, `sheet.json`, before the app is built.
- `css/select.ts` finds the lines of that table that fit an element, `css/compute.ts` works out its look **once** and
  keeps it, `css/skin.ts` prepares the frames, cut shapes and stripes that a phone's own box cannot have.
- `element.tsx` draws the element: a box, a text, a button, a list that scrolls. `controls.tsx` has the fields.
- `phone.css` holds the few lines that are different on a phone. A look is changed there, or on the website; never both.

**3. What a browser would do** (`src/shared/phone`): the address and the way back (`address.ts`, `back.ts`), what is kept
between two visits (`storage.ts`; the session is in the phone's encrypted store), files, sound, the camera, vibration.

```text
mobile/
  index.ts       the first file
  src/
    app/         the start, and which address shows which page
    html/        the layer that draws HTML with the phone's parts
    features/    twins of the website's features, only where a phone needs its own
    shared/      twins of the shared parts (windows, the map, the scenes, music) and phone/ (what a browser would do)
    stand-ins/   small copies of web packages that have no phone version
    lab/         test pages for the test phone (not in Git)
  modules/       small Android parts of our own (the short press sounds; a swipe that starts on a text field)
  scripts/       see the table above
```

The rules are the website's: a feature is used only through its `index.ts`, and `shared/` never takes from a feature.

## Phones and tablets

A phone stays upright. On a tablet the person sizes the app: it turns, stands beside another app, and floats as a small
window. Nothing asks "is this a tablet?" to draw a page: each page measures its own window (`src/shared/ui/nodes/phone/size.ts`,
and the website's own widths), so a narrow window on a tablet looks like a phone and a wide one has more circles in a row
and two or three columns. `scripts/any-size.js` puts the Android part of it in the project.

## What makes it fast

- A look is worked out once for each kind of element and then kept, not again for each one or while scrolling.
- The map and the windows follow the finger on the phone's own drawing thread, so they move while the app is thinking.
- A page stays ready behind the one that is opened from it, so going back shows it at once.
- A page's code runs only when it is opened for the first time, so the app starts without the others.
- The demo's code is left out of a build for a real server.

Measure in the finished app's mode: while developing, everything is several times slower.

## How the app renews itself

One push to `main` renews the website **and** the installed apps. Nobody has to send a file again, except after a change in
the app's Android parts.

```text
push to main → Cloudflare builds the website → scripts/publish-update.mjs packs the app's code beside it
            → https://follow.newcom0.dev/app-update/android/<native name>/manifest.json
            → each app asks there, downloads what is new, and shows «نسخة جديدة من التطبيق جاهزة»
```

- **The library** is `expo-updates`. The website's own hosting holds the files: no Expo account and no other service.
- **When the app asks:** 5 seconds after its start and when somebody comes back to it, at most once in 10 minutes
  (`src/shared/pwa/new-version.tsx`). It downloads unseen. "Restart" puts the new version on at once and opens the same page
  again; whoever does not press has it at the next start.
- **Only what fits:** an update brings JavaScript, pictures and sounds. React Native, a package with Android code,
  `modules/` and `app.json` are inside the APK. `scripts/native.js` makes one short name of all of those, and an app asks only
  for the updates of its own name. So new code never reaches an app that lacks a part it needs.
- **After a change in the Android parts** count `versionCode` in `app.json` up by one and send a new APK. Older apps then say
  that there is a newer install file.
- **When packing fails**, the website is still built, and the apps keep the version they have. Cloudflare's build log has a
  line that begins with `app update:`.
- **An update that can't start** is given up by the phone itself: it goes back to the version before.

To try it here: build the website, then `node scripts/publish-update.mjs --here`. `APP_UPDATES_FROM` is another address to
take updates from, for a test APK.

## The file to send

`npm run apk` makes the APK for real phones (64-bit, Android 7 and later) and says where it is. It builds in a short
folder (`C:/p3m`), because Windows does not allow the long file names of the C++ parts. It is signed with the test key:
good for trying it, but a store, or updates that people install over it, need a key of the company. It talks to
the live server, as the website does; `npm run apk -- --demo` has the demo people and their data instead. For another
server set `EXPO_PUBLIC_API_URL` (https) and `EXPO_PUBLIC_WS_URL` (wss) before the command.

**Look at the release APK itself before sending it**: a living theme (Christmas, the galaxy), a voice message, a file. Android
makes the release smaller by throwing away what nobody seems to use, and a debug build shows nothing of what that breaks.
`scripts/keeps.js` says what has to stay.

An iPhone needs a Mac or Expo's cloud build, and a paid Apple account. It has not been built or tried yet.
