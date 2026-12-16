# @plasmolens/tokens

The one source of PlasmoLens colours, type, shape and motion for the website, the Expo app and
the Matplotlib PDF report / server exports.

- **Source:** `tokens.json` in the Design Tokens Community Group format 2025.10 (W3C Community
  Group final report, 2025-10-28: <https://www.w3.org/community/reports/design-tokens/CG-FINAL-format-20251028/>,
  colour module <https://www.w3.org/community/reports/design-tokens/CG-FINAL-color-20251028/>).
- **Build:** `python packages/tokens/build.py` (standard library only) writes
  `dist/tokens.css`, `dist/tokens.ts` and `ml/src/plasmolens/theme_tokens.py`.
  `--check` fails when a generated file is stale (also run by `ml/tests/test_theme.py`).
- **Contrast gate:** the build stops if any listed text/background pair is below WCAG 2.2
  SC 1.4.3 (4.5:1) or a non-text pair below SC 1.4.11 (3:1). 90 pairs are checked.

**Units:** DTCG 2025.10 allows only `px`/`rem` for dimensions. Inside `ios`, 1 px = 1 iOS
point; inside `android`, 1 px = 1 dp (and 1 sp for type). Each section declares this in its
`$extensions` (`dev.plasmolens.platformUnit`).

## Sections

| Section | Used by | Rules |
|---|---|---|
| `brand` | everything | logo colours (slide-P mark, `docs/design/logo/r3-winner.svg`) |
| `color.light` / `color.dark` | web, iOS, report | "Glass slide and frosted label" roles; verdicts always paired with an icon; `specimen` (black) is the only ground for cell images |
| `ios` | **iPhone only** | Apple HIG type ladder ([Typography](https://developer.apple.com/design/human-interface-guidelines/typography)), springs (damping ratio + response, [WWDC 2018 *Designing Fluid Interfaces*](https://developer.apple.com/videos/play/wwdc2018/803/)), 44 pt targets ([Accessibility](https://developer.apple.com/design/human-interface-guidelines/accessibility)); on device use the system Liquid Glass material (`expo-glass-effect`), never a fake |
| `android` | **Android only** | Material Design 3: full colour-role scheme + extended verdict colours, M3 type scale (Roboto, sp), shape scale (dp), easing and duration tokens, 48 dp targets — no iOS-shaped controls |
| `web` | website | glass tint/rim/solid fallback for chrome only, Motion springs (`bounce`, `duration`), fonts |
| `report` | PDF + exports | Inter + IBM Plex Mono (OFL, embedded) |

Material 3 values were read from Google's own code: type scale from Flutter `TextTheme`
(<https://api.flutter.dev/flutter/material/TextTheme-class.html>), easing from Flutter
`material/motion.dart`, durations from Flutter `Durations`
(<https://api.flutter.dev/flutter/material/Durations-class.html>), shape from Compose
`ShapeTokens.kt` (androidx), colour-role names from
<https://developer.android.com/develop/ui/compose/designsystems/material3>.
