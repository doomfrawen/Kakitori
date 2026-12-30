# Kakitori

Learn Japanese through reading, listening and handwriting practice on your phone or in a browser. Kakitori (書き取り) means writing from memory.

## Start a Journey

Kakitori 2.0.5 opens on **Journey**. Tap **Start lesson** to learn your first five hiragana in Hokkaido, or choose a starting point on the **Journey map**. The eight regions cover hiragana, katakana, essential words, sentence building, verb forms, kanji in context, conversations and everyday reading.

- Hear a character, type its reading, write it and find it in a word. The course includes 372 words, phrases and sentences with synthesized Japanese audio. Use **Slow** to replay a difficult phrase. For a single kana, **Slow ×2** plays the sound twice with a pause.
- The first lesson ends with a listening question about a word you just practiced, such as いえ (house). Hiragana and katakana lessons keep automatic reviews within the current script. **Due reviews** still offers everything you have studied. A paused kana lesson from a previous version keeps your completed work and skips the old bonus sentence.
- Pause a lesson with **×** and resume it on the same device. At the end, retry missed questions or take a **Boss battle**. Answer at least 80% correctly without hints to earn a passport stamp.
- Choose **Endless practice** for a continuous session. It brings back misses and mixes in due reviews. **Tricky pairs** lets you work on specific kana you confuse.
- Pick a personal goal under **My goal**. You can track 30 words, 20 sentences or 10 conversations. The weekly mission counts days you studied.

## Other ways to practice

- **Kana** has flashcards, quizzes and handwriting with stroke-order feedback. By default, Write opens for a character once its reading is familiar.
- **Chart** is a timed challenge in Kana. Type the romaji or fill blank boxes with kana. Set the timer for 1, 2, 3 or 5 minutes and try to beat your best score. Shuffled order hides the row and column labels.
- **Verbs** introduces five verbs at a time. Practice polite and plain forms, present and past, negatives, te-form, “let’s” and “want to”.
- **Basics** offers short rounds of kana pairs and everyday words. Retry missed cards or continue directly into a new round. Personal decks and their ratings stay on the device.
- **Progress** shows your daily goal, activity this week and kana mastery. The 7-day recall score measures first attempts after a break of at least seven days. It appears once you have qualifying reviews.

The interface and kana memory hints support English, Español, Français, Deutsch, हिन्दी, 简体中文 and 繁體中文. Kakitori follows your device’s language, or you can choose one in Settings. Journey uses English for translations, conversation prompts and learning tips.

## Use it

Open [Kakitori on GitHub Pages](https://doomfrawen.github.io/Kakitori/). On iPhone, open the page in Safari and tap **Share → Add to Home Screen**. The web app can work offline after the first successful load and cache installation.

On Android 8.0 or later, install a signed `Kakitori.apk` from a trusted build. The app includes its lessons, fonts and Japanese audio. Listening works without a microphone, a separate voice download or a Kakitori account.

On Android, if music is playing when you open Kakitori or start practice, a brief message lets you know the lesson may be harder to hear. It appears at most once per visit, requires no action and leaves your playback controls alone. Some apps don't label their audio, so other media can also trigger this message.

## Handwriting

- In a kana lesson, **Learn the strokes** shows the stroke order and a numbered guide after you recognize a new character. Trace it and tap **Check**. Retry as often as you like, or choose **Practice later**. These attempts never change your score, combo or daily review count.
- Once you have traced the character successfully, the lesson asks you to write it on a blank pad after other questions. Recognizing a kana alone does not skip tracing. A successful trace or a previously successful writing review does.
- Under **Settings → Writing → Stroke strictness**, choose **Gentle** for extra room with proportions and uneven lines, **Standard** for the original distance tolerance or **Strict** for closer matching. Gentle is the default. All three check count, order and direction.
- During a memory test, tap **Trace** before checking to show the numbered guide under your pen. Tap **Hide trace** to continue on your own. In Journey, using Trace or Stroke order during a test counts as a hint.
- After checking, compare your writing with the model. A checkmark indicates a matched stroke and a cross identifies one to review. Tap a stroke number to isolate it in both grids. If the counts differ, compare the two drawings and the total number of strokes.
- If you miss a stroke, tap **Try Again** and trace the same character in numbered order. Tap **Check**, then **Try from memory** to clear the guide and write on a blank pad. Repeat as often as you like, or tap **Skip tracing** to go straight to the blank pad. Only the first attempt counts toward your Journey score.
- The stroke checker compares paths to a reference character. It can still misjudge similar shapes or individual writing styles.

## Japanese voice

Under **Settings → Japanese voice → Speech pace**, choose **Learning pace** (default), **Extra slow** or **Original speed**. You can hear a sample at each pace, from か (ka) to だれのさいふですか。 (Whose wallet is it?). **Slow** replays the current prompt more slowly without changing your preference.

**Built-in audio** uses human recordings by Fukujinzuke for all 71 basic kana sounds and 171 beginner vocabulary prompts. Hiragana and katakana share pronunciations. The remaining 201 prompts use **VOICEVOX Nemo** at two separately synthesized speeds. In **Build sentences**, the written phrases are spaced to match the pauses in the teaching audio.

**Device voice** uses an installed offline Japanese text-to-speech voice. Sound quality, speed and pronunciation depend on your speech engine. On Android, tap **Voice settings** to look for Japanese voice data. Kakitori falls back to built-in audio if the device voice is missing or fails.

## Practice tips

- Tap the pencil by **Daily goal** or the review count on your phone to choose a target. The default is 20 reviews per day. You can keep practicing after reaching it.
- Tap a card or press **Space** to reveal the answer. Use **1**, **2** and **3** for Again, Good and Easy. Number keys also select quiz choices.
- In Cards, tap the speaker to hear the kana. The expand icon hides navigation for a focused session. Tap it again or press **Escape** to return.
- Use **Edit** or the sliders on your phone to change kana rows. When all selected kana are familiar, you can add the next row in one tap.
- The quick tour is available under **Settings → Help**.

## How reviews work

Journey, Kana and Verbs use FSRS-7 to schedule reviews on your device. It uses past answers to estimate when to practice each item again. The scheduler aims for 95% recall. **Settings → Review schedule** lets you limit the longest gap. Correct answers during extra practice keep the scheduled review in place. A miss can bring it forward.

When you upgrade from 1.x, your existing due dates carry over. On the next review of each item, Kakitori estimates its starting memory state from your old progress. Basics keeps its own review schedule.

## Sync between phones

Open **Settings → Sync → Use GitHub**. Create a separate **private** repository called `kakitori-progress` and use a token restricted to it. Google sync through Apps Script and manual backup codes are also available in Settings.

Update all devices to 2.0 before syncing. Older versions can overwrite the stamp history in a synced backup. Journey stamps, review progress and daily counts can sync. When both devices have activity for a day, Kakitori keeps the larger count. Sync and backup codes exclude unfinished lessons, imported study packs and individual Basics ratings. See the [privacy policy](docs/privacy.html).

## What's in this repository

| Path | What it is |
| --- | --- |
| `docs/` | The offline web app, served by GitHub Pages |
| `src/app.html` | The generated HTML with languages, course data and audio |
| `src/app.template.html` | The app template and core study logic |
| `src/journey.js`, `src/lesson.js`, `src/journey.css`, `src/travel.svg` | Journey map, lessons, exercises and illustrations |
| `src/curriculum.js`, `src/chunks.js`, `src/journey.*.json` | Japanese course content, sentence tiles and localized Journey controls |
| `src/ink.js`, `src/ink.css`, `src/handwriting.js` | Writing pad, stroke feedback and scoring |
| `src/scheduler.js`, `src/vendor/ts-fsrs.min.js` | Review scheduling and the bundled FSRS-7 implementation |
| `src/speech.js` | Voice selection, playback, slow repeats and offline fallback |
| `src/voices.zip`, `src/learning.zip`, `tools/build_voices.py` | Human recordings, neural speech and their offline packaging script |
| `src/pronunciations.json`, `tools/build_nemo.py` | Japanese reading overrides and the local neural speech generator |
| `src/phrasing.json` | Spaces for reading and corresponding spoken pauses in the sentence unit |
| `src/practice.js`, `src/practice.css`, `src/art.svg` | Practice controls, layout and original illustrations embedded by the build |
| `src/fonts/` | The Nunito Latin variable font for offline use |
| `src/i18n/` | Language catalogs for interface text, kana memory hints and verb meanings |
| `src/build_app.py` | Checks every catalog and merges them into `src/app.html` |
| `android/` | The Android WebView wrapper with offline playback and reminders |
| `docs/privacy.html` | The privacy policy |
| `store/` | The Google Play listing in every language, screenshots, and a publishing checklist |
| `sync/KakitoriSync.gs` | The optional Google Apps Script for Google sync |
| `tools/make_offline.py` | Builds `docs/` and the Android page from `src/app.html`, embedding the font |

## Translations

Each language lives in `src/i18n/<code>.py`. The catalogs contain `UI` (interface text, keyed like `en.py`), `HINTS` (a memory hint for each kana) and `VERBS` (the 85 verb meanings, in the same order as English). Journey controls live in `src/journey.<code>.json`. Keep placeholders such as `{n}` intact.

```sh
python3 src/build_app.py
```

This writes `src/app.html` and stops with a list if a catalog is missing keys, hints, verbs or placeholders. Text missing from a language falls back to English in the app.

The non-English translations and hints were written with AI help. Corrections from native speakers are welcome.

## Building

Use Python 3 with `fonttools`, `brotli` and `Pillow`. Set `FONT_DIR` to the folder containing `KleeOne-Regular.ttf` and `KleeOne-SemiBold.ttf`.

```sh
FONT_DIR=/path/to/klee-one
python3 src/build_app.py
python3 tools/make_offline.py "$FONT_DIR" src/app.html iphone docs
mkdir -p android/assets
python3 tools/make_offline.py "$FONT_DIR" src/app.html android android/assets/index.html
```

The offline web build leaves the existing `docs/privacy.html` in place. Keep that file when replacing the generated web app.

Regular builds use the checked-in audio. Run `python3 tools/build_voices.py --check` to verify coverage. The Android builder extracts numbered MP3 files into `android/assets/speech/` for on-demand playback. The web app embeds its audio for offline use.

To recreate the speech library, put the WAV files listed in [the recording manifest](LICENSES/recordings.json) in a working directory using the listed filenames or the original Japanese title without the Lingua Libre prefix. Follow the [VOICEVOX Nemo instructions and license](LICENSES/VOICEVOX-Nemo.md) to render the remaining prompts. Run `python3 tools/build_voices.py --recordings /path/to/recordings --nemo /path/to/wav` before rebuilding the HTML.

From `android/`, run `./build.sh` with the arguments listed at the top of the script to create a signed app bundle (`Kakitori.aab`) and APK (`Kakitori.apk`). It uses the JDK, official Android build-tools 36.1, Android 16 (API 36) platform and bundletool. Keep your signing key outside this repository.

## Tests

Run `node --test tests/scheduler.test.cjs` with Node.js to check the offline scheduler. For the full suite, rebuild `docs/`, install Playwright and its Chromium browser, then run `node --test tests/*.test.cjs`. Set `CHROMIUM_PATH` to use a system Chromium. The browser tests use temporary loopback ports and isolated browser storage.

## Credits

- The offline scheduler uses [ts-fsrs](https://github.com/open-spaced-repetition/ts-fsrs) (MIT) and `@open-spaced-repetition/srs-kit` (BSD 3-Clause) from Open Spaced Repetition. The [bundle](src/vendor/ts-fsrs.min.js) includes both licenses and rebuild instructions.
- [Fukujinzuke’s Japanese speech recordings](LICENSES/recordings.json) from Lingua Libre via Wikimedia Commons are licensed [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Clips were trimmed, level-matched and encoded as MP3. Two single-kana words share their recordings with the kana chart.
- Synthesized Japanese speech by [VOICEVOX Nemo](https://voicevox.hiroshiba.jp/nemo/). If you reuse the generated speech, credit VOICEVOX Nemo, follow the [applicable terms](LICENSES/VOICEVOX-Nemo.md) and require recipients to do the same. The speech may not be used for machine learning.
- Stroke order data from [KanjiVG](https://kanjivg.tagaini.net) by Ulrich Apel, licensed [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/). The stroke data included in this app is shared under the same license.
- [Klee One](https://github.com/fontworks-fonts/Klee) by Fontworks, licensed under the SIL Open Font License 1.1. See `LICENSES/OFL-KleeOne.txt`.
- [Nunito](https://github.com/googlefonts/nunito) by the Nunito Project Authors, licensed under the SIL Open Font License 1.1. The Latin variable font is from Fontsource. See `LICENSES/OFL-Nunito.txt`.
