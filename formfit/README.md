# FormFit

Fit any image to any requirement — offline, on Android. Compress to an exact file size, resize to exact dimensions or presets, convert between JPEG/PNG/WebP, and turn images into a single PDF. Built with Expo (SDK 58), React Native 0.88, TypeScript strict mode and Expo Router.

## Features

- **Size-targeted compression** — pick a max file size (50 KB – 1 MB chips or any value from 1 KB to 50 MB). The engine walks a quality ladder, then a downscale ladder, and stops as soon as the output fits, so it never degrades the image more than needed.
- **Resize** — presets set both dimensions and target size (ID photo 600×600, avatar 256, HD 1080 long edge); the engine also supports exact width/height and percentage scaling.
- **Format conversion** — JPEG, PNG, WebP output.
- **Before/after** — every result shows the original and fitted image side by side, with the real before/after byte counts and saving percentage.
- **Images → PDF** — pick up to 20 images, reorder or remove pages, each becomes one A4 page; the PDF's real size is shown before sharing.
- **History** — last 100 results with before/after sizes and savings, stored locally via AsyncStorage; each entry can be re-saved, re-shared or deleted.
- **Presets** — six built-in; custom presets (name, max size, long edge, format) are created in the app and persist locally.
- **Guard rails** — unsupported formats are rejected up front; impossible size targets raise a clear, typed error (`IMPOSSIBLE_TARGET`) instead of spinning; unreachable targets raise `OUTPUT_TOO_LARGE`; denied permissions explain how to fix it.
- Fully offline; no analytics, no network calls at runtime.

## Project layout

```
src/lib/imageEngine.ts     compression engine (processImage, unit-tested)
src/lib/imageUtils.ts      presets, formatting, resize math (unit-tested)
src/lib/media.ts           picker/camera/gallery/share wrappers with permissions
src/lib/storage.ts         AsyncStorage-backed history + custom presets
src/lib/monetisation.tsx   Pro flag + AdMob unit placeholders (see below)
src/store/appStore.tsx     app-wide state (history, presets)
src/app/                   Expo Router screens: index, history, presets, pdf
__tests__/                 23 unit tests (jest-expo)
```

## Run

```bash
npm install
npx expo start          # dev server, Expo Go or emulator
npm test                # 23 tests
npm run typecheck       # tsc --noEmit, strict
npm run lint            # expo lint
```

## Android build

```bash
npm install -g eas-cli
eas login
eas build --platform android --profile preview   # APK for sideloading
eas build --platform android --profile production # AAB for Play Store
```

`app.json` sets the package id `com.formfit.app`, adaptive-icon set and `READ_MEDIA_IMAGES` permission. Set `ios`/`web` details before shipping to those stores.

## Monetisation (scaffolded, not active)

`src/lib/monetisation.tsx` holds a persisted `isPro` flag and Google test ad-unit placeholders. To go live:

1. `npm install react-native-google-mobile-ads` and add your real AdMob App ID in `app.json` per that library's config plugin docs.
2. Replace the test banner/interstitial IDs in `AD_UNITS` with real unit IDs.
3. Gate the interstitial after every Nth successful fit using `useMonetisation()`.
4. For Play Billing, add `react-native-iap` and call `setPro(true)` after a verified purchase to unlock the ad-free experience.

## Privacy

No data leaves the device. Images are processed in memory, outputs are written to the app's documents folder (so history survives cache eviction), and files reach the gallery only when the user taps **Save**, or the system share sheet when they tap **Share**.
