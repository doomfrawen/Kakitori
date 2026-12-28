# Kakitori

Practice hiragana, katakana and Japanese verbs on your phone.

Kakitori (書き取り) means writing from memory: the classic drill where you hear a sound and write the character. That's what the app's Write mode does.

- **Kana:** write each character with your finger and get stroke-order feedback, or review with flashcards and quizzes. Reading comes first: writing practice for each kana opens once you can read it.
- **Chart:** race the clock through the whole kana chart. Read it by typing the romaji, or fill in a blank chart, in 1, 2, 3 or 5 minutes, and beat your best score. Shuffled order hides the rows and columns, so you can't guess from position.
- **Verbs:** learn common verbs five at a time, then drill their forms one at a time: polite and plain, present and past, negative, te-form, "let's" and "want to".
- **Basics** offers short rounds of kana pairs and everyday words. Retry missed cards or continue directly into a new round. Personal decks and their ratings stay on the device.
- **Progress** shows your daily goal, activity this week and kana mastery. A single goal counts practice across modes. Extra practice on a familiar card preserves its scheduled review unless you miss it.
- **Languages:** English, Español, Français, Deutsch, हिन्दी, 简体中文 and 繁體中文, each with its own memory hints. Kakitori follows your phone's language, or you can pick one in Settings.

## Use it

**iPhone:** open `https://doomfrawen.github.io/Kakitori/` in Safari, tap Share, then Add to Home Screen. It opens full screen and works offline.

**Android:** coming to Google Play. Until then, install `Kakitori.apk`.

## Practice tips

- Tap the pencil by **Daily goal** or the review count on your phone to choose a target. The default is 20 reviews per day. You can keep practicing after reaching it.
- Tap a card or press **Space** to reveal the answer. Use **1**, **2** and **3** for Again, Good and Easy. Number keys also select quiz choices.
- In Cards, the expand icon hides navigation for a focused session. Tap it again or press **Escape** to return. A speaker appears when your browser has a local Japanese voice.
- Use **Edit** or the sliders on your phone to change kana rows. When all selected kana are familiar, you can add the next row in one tap.
- The quick tour is available under **Settings → Help**.

## Sync between phones

In the app, open Settings (the gear), then Sync, then Use GitHub. Your progress is saved to a separate **private** repository, `kakitori-progress`, using a token that can only reach that repository. This repository holds only the app and never any progress.

Google sync (through a small Apps Script) and backup codes are also available in Settings.

## What's in this repository

| Path | What it is |
| --- | --- |
| `docs/` | The iPhone web app, served by GitHub Pages |
| `src/app.html` | The built app: one HTML file with every language inside |
| `src/app.template.html` | The app template and core study logic |
| `src/practice.js`, `src/practice.css`, `src/art.svg` | Practice controls, layout and original illustrations embedded by the build |
| `src/fonts/` | The Nunito Latin variable font for offline use |
| `src/i18n/` | One catalog per language: interface text, kana memory hints and verb meanings |
| `src/build_app.py` | Checks every catalog and merges them into `src/app.html` |
| `android/` | The Android wrapper: a WebView that loads the app offline |
| `docs/privacy.html` | The privacy policy |
| `store/` | The Google Play listing in every language, screenshots, and a publishing checklist |
| `sync/KakitoriSync.gs` | The optional Google Apps Script for Google sync |
| `tools/make_offline.py` | Builds `docs/` and the Android page from `src/app.html`, embedding the font |

## Translations

Each language lives in `src/i18n/<code>.py` with three parts: `UI` (interface text, keyed like `en.py`), `HINTS` (a memory hint for each kana) and `VERBS` (the 85 verb meanings, in the same order as English). Placeholders such as `{n}` must stay as they are.

```sh
python3 src/build_app.py
```

This writes `src/app.html` and stops with a list if a catalog is missing keys, hints, verbs or placeholders. Text missing from a language falls back to English in the app.

The non-English translations and hints were written with AI help. Corrections from native speakers are welcome.

## Building

Needs Python 3 with `fonttools`, `brotli` and `Pillow`, plus the Klee One `.ttf` files.

```sh
python3 src/build_app.py
python3 tools/make_offline.py <font-dir> src/app.html iphone docs
python3 tools/make_offline.py <font-dir> src/app.html android android/assets/index.html
```

The iPhone build doesn't include the privacy policy, so keep `docs/privacy.html` when you rebuild `docs/`.

`android/build.sh` builds the Android app without Gradle: a signed app bundle (`Kakitori.aab`) for Google Play and a signed `Kakitori.apk` for testing. It needs the official Android build-tools 36.1, the Android 16 (API 36) platform and bundletool; the comment at the top of the script lists them. The signing key is not in this repository.

## Browser tests

After rebuilding `docs/`, run `node --test tests/practice.test.cjs` with Node.js and the Playwright package available. The tests use Playwright's Chromium by default. Set `CHROMIUM_PATH` to use a system Chromium. The test server uses a temporary loopback port and isolated browser storage.

## Credits

- Stroke order data from [KanjiVG](https://kanjivg.tagaini.net) by Ulrich Apel, licensed [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/). The stroke data included in this app is shared under the same license.
- [Klee One](https://github.com/fontworks-fonts/Klee) by Fontworks, licensed under the SIL Open Font License 1.1. See `LICENSES/OFL-KleeOne.txt`.
- [Nunito](https://github.com/googlefonts/nunito) by the Nunito Project Authors, licensed under the SIL Open Font License 1.1. The Latin variable font is from Fontsource. See `LICENSES/OFL-Nunito.txt`.
