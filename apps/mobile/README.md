# PlasmoLens mobile (Expo SDK 58)

iPhone-first app for the same pipeline as the website. It **never processes images and never runs a
model**: it uploads the picked file unchanged to the PlasmoLens API (RULES §3, §8), and shows the
result, the 8 intermediate images, the evidence and the most similar training cells.

## Run (iOS Simulator)

```bash
uv run uvicorn plasmolens_api.main:app --port 8000     # the API (repo root)
pnpm --filter @plasmolens/web exec vite --host 127.0.0.1                       # the site: proxies /api and serves /demo
cd apps/mobile && pnpm exec expo run:ios                # dev build (native modules), opens the Simulator
```

`EXPO_PUBLIC_SITE_URL` (default `http://127.0.0.1:5173`) is the one origin the app talks to:
`/api/v1/...` for the API and `/demo/...` for the 20 training-split demo cells — the same layout as
the deployed site (DECISIONS 2026-12-11, gateway). Demo cells are never bundled into the app
(RULES §4) and never come from the test set.

Checks: `pnpm typecheck`, `pnpm lint`, `pnpm test` (Jest + Testing Library).

## Screens

| Tab | What it does |
|---|---|
| Analyse | Pick one image from Photos (PHPicker; HEIC is exported as JPEG by iOS), upload, open the result. Settings (language and appearance) in the header. |
| Batch | Pick up to 100 images or use the 20 demo cells; parasitemia with Wilson + corrected intervals; CSV / JSON / PDF exports via the share sheet. |
| Demo | The 20 training cells with their dataset labels. |
| History | Last 25 results, stored only on the phone (document folder). Long-press or VoiceOver action to remove; Clear with confirmation. |
| Studio | Explore, Lab, Review and Learn group the tools by task. Copilot opens features from English and Arabic searches. Model and methods opens a separate reference with six short sections and a paginated feature catalogue. |
| Result | Verdict plate (borderline = amber + dashed + words), quality warnings, 8 steps (native page sheet), evidence, similar cells, PDF / share card / JSON. |

## Studio

The tools use the existing frozen classifier. Follow the [API setup](../../services/api/README.md) to build the training-only teaching assets. Restart the service after building them.

| List | Tools |
| --- | --- |
| Explore | Adjust microscope layers, inspect an occlusion map, explore evidence or trace one tree. |
| Lab | Play a timed analysis, test image quality changes, compare a training example or explore saved analyses. |
| Review | Compare the forest and SVM, check reliability signals, review the latest batch, or verify a recorded analysis and export its measurements. |
| Learn | Practise, take lessons, host live games, present offline recordings or generate booth QR codes. |

A cell tool accepts a saved result or a training example. Opening an inspection or comparison sends the original image back to the configured API. Verification runs a fresh analysis. A passport excludes image data. Batch notes stay in memory until a new batch or app restart. Export them before starting another batch.

Open Learn → Live competition → Host a game. The app requests a QR code for the room. Guests scan it in a browser or enter the six digits and nickname in the app. The server keeps temporary names, votes and scores. The host reveals each answer. Manual rounds still keep individual scores locally.

Learn → Booth QR codes generates a code for the selected card. The poster links to the first specimen. Both print actions open the web page. Set EXPO_PUBLIC_SITE_URL at build time to the same HTTPS origin as PUBLIC_SITE_URL on the API. Loopback addresses work only on the same device.

To present without a connection, prepare both cases in Competition mode while online. Replay animates the recorded steps and does not export a movie file.

On an Android emulator, run `adb reverse tcp:5173 tcp:5173` for the local site and `adb reverse tcp:8081 tcp:8081` for Metro. Use `pnpm exec expo run:android` in this folder. For a localhost-only build, set the React Native developer menu’s debug server host to `127.0.0.1:8081` and reload. A physical device needs a reachable service URL.

## Appearance

In Settings, switch dark mode on or off. Use device appearance removes the override. The switch starts an expanding reveal from its measured position. Reduce Motion skips the animation. The iOS navigation bar uses native scroll-edge effects on iOS 26 and newer, and system material on older versions. Android uses the same palette with native controls and decorative blur on Android 12 and newer.

## Platform rules (DECISIONS 2026-12-12)

- **iOS = Apple HIG.** Native tab bar (`expo-router/native-tabs`) is drawn by iOS 26 as Liquid Glass;
  large-title native headers; page sheets; SF Symbols; HIG text styles; 44 pt targets; haptics only
  for a result, a warning or an error; device appearance by default with saved light and dark overrides.
- **Android = Material Design 3.** Same native tabs render the Material bottom navigation bar;
  shared Studio surface and accent colours, M3 status colours and type scale, 48 dp targets,
  ripples, system/predictive Back (`predictiveBackGestureEnabled`).
- **Glass only on chrome** (tab bar, headers). Cards are opaque; cell images sit in black wells and
  are never blurred, tinted or put under glass.
- **Arabic** is a full RTL layout via `I18nManager` (switching language restarts the app, as the
  Expo localization guide requires). English feature names and server text stay left-to-right.
- Strings come from `@plasmolens/i18n` and helpers from `@plasmolens/domain`, shared with the web.

## Sources

| Source | What it confirmed |
|---|---|
| https://docs.expo.dev/versions/v58.0.0/sdk/router/native-tabs/ and https://expo.dev/blog/expo-router-sdk-58-even-more-native | Native tabs are stable in SDK 58 (`expo-router/native-tabs`), SF + Material icons, Liquid Glass on iOS 26, Android Material bottom navigation. |
| https://docs.expo.dev/guides/localization/ and https://docs.expo.dev/versions/v58.0.0/sdk/localization/ | RTL follows `I18nManager`; runtime switch = `allowRTL` + `forceRTL` + reload. |
| https://docs.expo.dev/versions/v58.0.0/sdk/imagepicker/ and https://developer.apple.com/documentation/photosui/phpickerviewcontroller (Android: https://developer.android.com/training/data-storage/shared/photopicker) | `launchImageLibraryAsync`, multiple selection, `preferredAssetRepresentationMode: Compatible` (HEIC → JPEG by iOS). |
| https://docs.expo.dev/versions/v58.0.0/sdk/filesystem/ and https://developer.apple.com/library/archive/documentation/FileManagement/Conceptual/FileSystemProgrammingGuide/FileSystemOverview/FileSystemOverview.html | `File` / `Directory` / `Paths` API for on-device history and exports; the app container path can change, so history stores file names and resolves them at read time. |
| https://docs.expo.dev/versions/v58.0.0/sdk/updates/ and https://docs.expo.dev/develop/development-builds/introduction/ | `reloadAsync` is unavailable in development builds (dev uses `DevSettings.reload`); when it fails the app switches text now and asks to reopen. |
| https://docs.expo.dev/versions/v58.0.0/sdk/symbols/ and https://developer.apple.com/sf-symbols/ and https://fonts.google.com/icons | `SymbolView` with `{ ios, android }` names (SF Symbols / Material Symbols). |
| https://developer.apple.com/design/human-interface-guidelines/tab-bars and https://m3.material.io/components/navigation-bar | Tab bar / navigation bar: few top-level destinations, one-word labels, navigation not actions. |
| https://docs.expo.dev/versions/v58.0.0/sdk/expo/ and https://developer.mozilla.org/en-US/docs/Web/API/FormData/append | SDK 58's global `fetch` is Expo's WinterCG fetch: multipart parts must be Blob-like (`bytes()`), not RN's legacy `{ uri, name, type }`; `filePart()` sends the file's bytes unchanged with its name and type. |
| https://github.com/facebook/hermes/blob/main/doc/IntlAPIs.md and https://www.unicode.org/cldr/charts/latest/supplemental/language_plural_rules.html and https://www.i18next.com/translation-function/plurals | Hermes ships no `Intl.PluralRules`; i18next needs it for plural keys, so `lib/plural-rules.ts` installs the CLDR rules for English and Arabic when it is missing. |
| https://www.unicode.org/reports/tr9/ and https://www.w3.org/International/articles/inline-bidi-markup/ | Latin runs (hashes, pipeline names) inside Arabic text are wrapped in U+2066…U+2069 isolates (`isolateLtr`). |
| https://developer.apple.com/design/human-interface-guidelines/typography and https://developer.apple.com/documentation/uikit/scaling-fonts-automatically | Dynamic Type: layouts reflow at accessibility sizes (the verdict plate stacks) instead of breaking words. |
| https://docs.expo.dev/versions/v58.0.0/sdk/sharing/ and https://reactnative.dev/docs/share (source: https://github.com/facebook/react-native-website/blob/main/docs/share.md) | RN `Share` takes `url` on iOS only; `expo-sharing` `shareAsync(fileUri, { mimeType, UTI })` shares local files on Android and iOS. |
| https://developer.apple.com/design/human-interface-guidelines/onboarding and https://www.nngroup.com/articles/mobile-instructional-overlay/ | Guided tips: context-specific tips placed near the area they explain, few and short (no long chains), optional, not shown again once skipped, easy to find again (Settings / footer “Show tips again”). |
| https://reactnative.dev/docs/modal (source: https://github.com/facebook/react-native-website/blob/main/docs/modal.md) and https://developer.apple.com/documentation/objectivec/nsobject-swift.class/accessibilityviewismodal | Tips are a transparent `Modal` (`accessibilityViewIsModal`; Android Back = `onRequestClose`), targets measured with `measureInWindow`; `animationType="none"` under Reduce Motion. |
| https://developer.android.com/identity/data/autobackup and https://docs.expo.dev/versions/latest/config/app/ | `android.allowBackup: false` so on-device history is not copied into cloud backups. |
