# WordNerd – DEVLOG

## F0 – Repo (2026-11-21)

**Decisions (András, 2026-11-21)**
- Name stays WordNerd. Address `wordnerd.mrandrewshub.com`; entitlement key and price-key prefix `wordnerd`;
  Firestore prefix `wn`.
- First-version games: Memory, Matching, Word search, Crossword, Hangman, Gapfill, Drowning. Teacher difficulty
  settings as in SPEC 6.
- Brand: the old logo as it is, the old colours as they were, dashboard modelled on the old one; the character is
  optional.
- No Netlify: test locally and on the live (unlisted, noindex) address.
- Docs and code in English; tests with `node:test`, no dependencies.
- GitHub: private repo `mistagee83/wordnerd`, branch `dev`.

**Built**
- Repo skeleton: `package.json` (no dependencies), `firebase.json` (codebase `wordnerd`, emulators, deny-deploy
  hooks for Firestore/Storage rules), `.firebaserc` (`mrashub`), `.gitignore`.
- Scripts: `serve.mjs` (dependency-free dev server), `build-web.mjs` (`public/` + `engines/` → `dist/`),
  `sync-hub.mjs` (Hub `entitlements.js`, `credits.js`, `sso.js` copied in), `sync-engines.mjs`, `deny-deploy.mjs`.
- `engines/prng.js`: seeded PRNG (FNV-1a hash + mulberry32) with `int`, `pick`, `shuffle`; tests in
  `tests/prng.test.mjs`.
- Brand: logo PNGs in `public/img/brand/`, vector sources (`.ai`, `.eps`) in `design/brand-source/`, old screens in
  `reference/screens/`; colour tokens from the old CSS in `public/css/tokens.css`, roles in `base.css`.
- Placeholder page `public/index.html` (logo, one line, noindex), `public/js/config.js` (Firebase web config from
  the Hub, `PUBLIC_BASE_URL`), `public/_headers` (Cloudflare Pages).
- `functions/` stub without dependencies (added in F2).
- Emulator copies of the Hub's `firestore.rules` and `storage.rules` (no WordNerd block yet).

**Not done / next**
- Hosting not set up (Cloudflare Pages or Firebase Hosting: SPEC 13). The Hub's `APP_ORIGINS` and Auth authorized
  domains do not include WordNerd yet (F3).
- Logo SVG export from the `.ai`/`.eps` sources.
- F1 (game engines) waits for approval.

## F1 – Game engines (2026-11-21)

**Built**
- `engines/lang.js`: per-language letter helper (graphemes via `Intl.Segmenter`, locale upper case, grid letters,
  hangman slots and keyboards, filler alphabets for en/hu/de/es/fr/it, answer normalising).
- `engines/games/`: Memory, Matching, Word search, Crossword (hidden word, the 2012 design), Hangman, Gapfill,
  Drowning, plus `common.js` and the registry `index.js` (`GAMES`, `generateGame`, `gameSeed`). Teacher settings
  per game as in SPEC 6, clamped to limits. Pure helpers for checking answers (`isPair`, `findWord`, `rowCorrect`,
  hangman `guess`/`status`, `isCorrect`, `waterLevel`) so the F4 student UI and the tests share the rules.
- `engines/fixtures/sample-family-b1.js`: 20 hand-written items in the analysis shape (phrasal verbs, a hyphenated
  and a two-word term).
- Schema detail fixed: `example` is `{ text, answer }` with exactly one `___`; distractors in the answer's form.
- `public/dev/preview.html`: developer preview, every game playable with editable settings and seed, puzzle JSON.

**Verified**
- `npm test`: 30 tests pass (PRNG, language helper incl. Hungarian, German ß, Turkish i, combining accents; every
  game with 300 seeds × default/min/max settings never fails or throws; word search reads every placed word back
  along its direction; crossword rows cross the hidden column at the right letter with no word used twice;
  hangman win/lose; gapfill options; drowning water rule; a Hungarian target-language list in the letter games).
- Browser (local server, built-in browser): all seven games played through by script (memory 8 pairs, matching with
  a deliberate mistake, word search all words, crossword solved and hidden word shown, a hangman round, gapfill
  9/10, three drowning answers); no console errors; at 375 px wide no game overflows (word search cells now scale
  with the grid size; a 16×16 grid overflowed before the fix).

**Deviations / notes**
- Word search with a fixed grid size leaves out words longer than the grid (found by the extreme-settings test).
- The preview is a developer tool, not the student UI; it ships under `/dev/` (noindex) and can be removed at launch.

**Next**
- F2 (analysis: schema, prompt, `analyzeText`, credits) waits for approval.

## F1 revision – game design after András's review (2026-11-21)

**Feedback (András) and decisions**
- Memory: more striking cards, always a square board, cards that really flip → square boards 3×3–6×6 (odd boards
  have a logo tile in the centre), 3D flip, wooden backs with the logo.
- Matching: too weak → definitions by default; drag the word onto its definition card (chosen from three concepts).
- Word search: drag instead of first/last click → pointer drag (mouse and touch), tap-tap still works.
- Crossword: jump to the next cell after a letter → auto-advance, Backspace back, arrows, paste fills on.
- Hangman: needs a picture that shows trouble → balloons (chosen from balloons / chalk gallows / melting snowman).
- Gapfill: should be a connected text with a drag-and-drop word bank and a check at the end, as in the old plan
  → new list field `cloze` (text with `{{n}}` gaps + gap list); the sentence version is parked for later.
- Drowning: needs a picture → red British telephone box filling with water (chosen from three concepts).
- Graphics now, as SVG/CSS, not in F4 (András).

**Built**
- Engines: `memory.js` (board setting, logo tile), `matching.js` (`targets` + `bank`), `gapfill.js` (cloze parser,
  word bank with extra words, `checkAll`), `wordsearch.js` (`lineCells` for drag highlighting).
- Game UIs as reusable modules in `public/js/games/` (one per game, plus `ui.js` helpers and `dnd.js` drag and drop
  with tap fallback), styles in `public/css/games.css`. Each calls `onFinish({ score, max, misses })`.
- Preview rewritten to mount those modules; `?game=<id>` opens a game directly; Restart button; result line.
- Sample list: a `cloze` text with 11 gaps.

**Verified**
- `npm test`: 33 pass (new: square boards and logo tile, short-list fallback, matching shape, cloze order/bank/extra
  words, check at the end, broken cloze texts, `lineCells`).
- Built-in browser, real pointer input: memory full game by script (result with misses), matching drag (correct
  snaps in, wrong flies back and counts), word search drag forwards, backwards and a rejected crooked drag,
  crossword typing with auto-advance and Backspace, hangman won and lost rounds (balloons pop, basket falls),
  gapfill drag + tap placement and check, drowning rising water and a correct answer. No console errors. At 375 px
  no game overflows (memory 3–6, word search 16×16).
- Bugs found and fixed on the way: CSS custom properties were dropped by `Object.assign(el.style)` (grids collapsed
  to one column); `.btn` overrode the `hidden` attribute (Next word showed too early); multi-letter input in the
  crossword (paste/autocomplete) now flows into the next cells; the logo tile looked like a card.

**Not verified**
- Real phone touch (only the emulated 375 px viewport with mouse-driven pointer events).

## F1 revision 2 – word search directions, crossword goal, hangman lives (2026-11-21)

**Feedback (András)**: word search showed mostly one direction – are diagonals used? Crossword: knowing the secret
word early does nothing – what is the goal? Hangman: 8 words is too many and 12 lives per word too many; the lives
should cover several words (e.g. 4 words with 12 lives). A goal for the whole set: later.

**Changed**
- Word search: directions balanced (least used direction first) and up to 12 seeded layout attempts. Over 300
  "medium" puzzles each of the four directions gets 24–26 % of the words (before: long words mostly across).
- Crossword: the goal is the secret word. New setting `guesses` (default 3), engine helper `secretCorrect`; the UI
  has a secret-word bar whose tiles fill from solved rows and a guess field; a right guess or all rows solved ends
  the game and shows the unsolved answers greyed. Result includes `secretFound`, `guessedEarly`, guesses and
  reveals used.
- Hangman: setting `parts` → `lives`, shared by all the words; defaults 4 words / 12 lives (limits 1–8 / 4–12).
  `newRound(missesSoFar)` carries the misses on. One balloon scene for the whole game, progress dots per word.
- SPEC 13: a proposal for a goal for the whole set (stars per game, path view), to decide in F4.

**Verified**
- `npm test`: 37 pass (new: shared lives carry over, default 4/12, secret-word guess, direction balance).
- Browser: crossword with 3 rows solved (tiles S I B), a wrong guess (2 left), then the right guess ends the game
  and greys the 4 unsolved rows; hangman two words won with 2 misses each (8 balloons left), third word lost the
  rest and the game ended (dots: won, won, lost). Word search layout shows across, down and diagonal words.

## F2 – Analysis (2026-11-21)

**Built**
- `engines/analysis/` (pure, tested, copied into functions by sync-engines): `languages.js` (target English,
  30 support languages, levels), `input.js` (request checks and limits), `schema.js` (the model's JSON schema),
  `prompt.js` (versioned prompt `analyze-v1`, prompt-injection guard), `normalize.js` (model answer → list
  document: ids, caps, dropped/cleared fields, gap repair and renumbering), `run.js` (the whole flow with injected
  credits/model/storage: spend → model → checks → save; one retry; refund on every failure).
- `engines/fixtures/sample-answer.js`: the sample list in the model's output shape.
- `functions/`: `index.js` (`wnAnalyze`, secret `WN_GEMINI_API_KEY`, 300 s, 512 MiB), `analyze.js` (teacher
  check, errors mapped to reasons), `credits.js` (the Hub's spend/refund pattern, app `wordnerd`), `common.js`,
  `config.js` (model `gemini-3.8-flash`, mock switch), `llm/gemini.js` (generateContent with inline file and JSON
  schema; unavailable model detected), `llm/mock.js`. Dependencies: firebase-admin, firebase-functions.
- `scripts/emulator-smoke.mjs` + `npm run test:emulator`: dependency-free end-to-end check over the emulators' REST
  APIs. WordNerd emulators moved to their own ports (the default ones were in use by another app's emulators).

**Verified**
- `npm test`: 56 pass (19 new: input limits incl. base64 size, prompt contents, schema, normalising the sample
  answer into a list all seven games accept, caps, dropped/cleared fields, gap repair, failure reasons; run:
  success, retry, double failure refund, unsuitable without retry, unavailable model, failed save refunded, no
  model call without credits, file sent as a file part).
- `npm run test:emulator`: 9 checks pass against real Auth/Firestore/Functions emulators with the mock model:
  success (3 credits spent, list with 20 items and 11 gaps stored), broken answer refunded, unsuitable refunded,
  unavailable model refunded, ledger 4 spends / 3 refunds with app `wordnerd`, bad input refused before spending,
  insufficient credits, anonymous and signed-out callers refused, missing price refused.

**Not verified / open**
- No real Gemini call yet: the `generateContent` request shape (inline file, `responseJsonSchema`,
  `thinkingLevel`) and the quality of the answers need one live run with a real key (costs a few cents).
- Secret `WN_GEMINI_API_KEY` does not exist yet in Secret Manager; no price `wordnerd/analyze` yet in the Hub's
  `settings/credits`; nothing deployed.
- Hub rules: no WordNerd block needed yet (only functions touch `wnLists`); the read rule for teachers comes in F3.

## F2 – first live runs with gemini-3.8-flash (2026-11-21)

Key: András put it in `functions/.secret.local` (gitignored; named `HB_GEMINI_API_KEY`, the live script accepts
both names). New `scripts/live-analyze.mjs`: the real model through the same `runAnalysis`, without Firebase or
credits; prints the list and token use, writes the JSON to `tmp-live/`.

1. **Schema refused** – HTTP 400 "The specified schema produces a constraint that has too many states for serving".
   Fix: removed `maxItems` and the level `enum` from the schema (code checks them anyway).
2. **Run 1 (analyze-v1, B1, hu, 20 words, text)**: ok in 28 s, 1004 in / 4161 out tokens, 20 items, 12 gaps,
   0 warnings, all seven games build. Weak spots: several distractors were fragments or other forms ("look forward",
   "get used" for "get around"), one distractor could fit ("nervous" for "furious"), an old-fashioned phrase in the
   gapfill text ("many an advantage"), a space before punctuation after the gap.
3. **Prompt analyze-v2**: distractors must be complete expressions of the same kind and form and must not fit;
   modern everyday English in the gapfill text; punctuation right after the gap. Code now also removes a space
   between the gap and punctuation.
4. **Run 2 (v2, same text)**: ok in 28 s, 1102 / 4106 tokens, 20 items, 10 gaps, 0 warnings; distractors complete
   and wrong (e.g. "get used to" → look out for / give up on / put away), text natural.
5. **Run 3 (v2, PDF made from the sample, A2, de, 12 words)**: ok in 18 s, 1282 / 2605 tokens, 12 items, 11 gaps,
   German translations; the file path (inline PDF part) works. At A2 some noun/adjective distractors are other list
   words; acceptable, worth watching.
- Cost (Hubbaloo price table, introductory price): ≈ $0.016 per 20-word analysis, ≈ $0.011 for 12 words; double
  from 2027. Suggested price: 2 credits (SPEC 13).
- `npm run test:emulator` now goes through `scripts/test-emulator.mjs`, which stops this repo's leftover Firestore
  emulator after the run (it blocked the next run twice). 9/9 checks pass; `npm test` 57/57.

**Still open before production**: secret `WN_GEMINI_API_KEY` in Secret Manager, the `wordnerd/analyze` price in the
Hub's `settings/credits`, the first deploy (all with András's approval).

## F3 – Teacher app (2026-11-21)

**Decisions (András)**: hosting on Cloudflare Pages from `main` (he creates the project and DNS). Correction of the
spec: the teacher's word lists (the library) are always visible; only the History of played sessions needs the
Hub pass (SPEC 7 and the Hub concept fixed). András renamed the local key to `WN_GEMINI_API_KEY` and set the price
of `wordnerd/analyze` in the Hub admin. Secret Manager still has no `WN_GEMINI_API_KEY` (checked: 404).

**Built**
- Server: `engines/lists/edit.js` (checked edits, gap repair after deleting a word, summaries) and
  `functions/lists.js`: `wnListLists`, `wnGetList`, `wnSaveList` (transaction), `wnDeleteList`; emulator-only
  `wnDevSeed`. No Hub rules change: only functions touch `wnLists`; the page reads the Hub's `users/{uid}` and
  `settings/credits`, which the Hub rules already allow.
- Front end: `teacher.html`, `js/teacher.js`, `js/firebase.js` (emulators with WordNerd's ports, `?live`),
  `css/app.css` (the old dashboard: wooden tabs, central panel, logo plank, name bar; bottom tab bar on phones),
  `js/games/settings.js` (settings form shared with the dev preview). Landing page links to the teacher page.
- Hub: `shared/sso.js` lists the WordNerd origin (Hub commit `de98f10` on `dev`, not pushed, not deployed);
  the copy in `public/js/hub/sso.js` is synced.

**Verified**
- `npm test` 63 pass (6 new for list edits); `npm run test:emulator` 11 checks (2 new: library list/open/edit/
  refusals, delete; another teacher and a student see nothing).
- Browser against the emulators (mock model): test-teacher sign-in with 50 credits; New list with a pasted text →
  waiting screen → editor (credits 50 → 48); edit a translation, delete a word, add a word, save, reload: all kept;
  Hangman preview from the edited list; My lists card; "unsuitable" material shows the model's reason and keeps the
  credits; a too-short text is refused before calling; delete list → empty library. Desktop 1280 px shows the old
  layout; at 375 px no view overflows (definition field and name bar fixed on the way). The success note was lost
  on navigation – fixed. Console: only the expected 400 of the test teacher's first sign-in attempt.

**Not verified / open**
- Nothing is live: Cloudflare Pages project, DNS, Auth authorized domain (András); Secret Manager secret, functions
  deploy, Hub functions deploy for one-click sign-in (with approval).
- Google sign-in and the Hub's one-click link were not tried (they need the real project and domain).
- A real phone.

## Backend live (2026-11-21, approved by András)

- Secret Manager: `WN_GEMINI_API_KEY` version 1, uploaded from `functions/.secret.local` through a temporary file
  that was deleted right after (the key was never printed). The deploy granted the compute service account
  `secretAccessor` on it.
- `firebase deploy --only functions:wordnerd`: `wnAnalyze`, `wnListLists`, `wnGetList`, `wnSaveList`,
  `wnDeleteList` created (Node 22, 2nd gen, europe-west1). `wnDevSeed` is not deployed (emulator only; 404 live).
- Check: each live function refuses an unauthenticated call with `sign-in`.
- Not done: a signed-in live analysis (needs a real teacher account: `http://localhost:5174/teacher.html?live`
  works before the domain exists, localhost is an authorized domain by default); Hub push + Hub functions deploy
  for one-click sign-in; Cloudflare Pages, DNS, authorized domain; `dev` → `main`.

## Hub one-click sign-in (2026-11-21, approved by András)

- Hub `dev` pushed (`de98f10`: `shared/sso.js` lists `https://wordnerd.mrandrewshub.com`), `functions:hub` deployed:
  `createSsoCode` / `redeemSsoCode` now accept the WordNerd origin (the deployed copy `functions/shared/sso.js`
  contains it).
- Not yet: the Hub site's `main` (its "Open app" button checks the same list in the browser). The push to the Hub's
  `main` was stopped by the permission check and waits for András's explicit go-ahead. `origin/main..dev` holds only
  docs, the already deployed `functions/.env.mrashub` and this `shared/sso.js` change.

## Type change (2026-11-21)

András did not like the old Tenor Sans + Source Sans; from four pairings shown side by side he chose Luckiest Guy
(headings) + Lexend (text). Luckiest Guy is used only for fixed English headings and the tab labels (capitals only,
no ő/ű); list titles, words, the drowning prompt and other teacher/AI text use Lexend. The telephone-box sign uses
Luckiest Guy. Checked in the browser: both fonts load, the computed families are right, no overflow.

## Hub main (2026-11-21, approved by András)

Hub `main` fast-forwarded to `dev` (`de98f10`) and pushed; Cloudflare Pages built it in about 20 s. Checked: the live
`https://mrandrewshub.com/shared/sso.js` lists the WordNerd origin, the Hub home answers 200. One-click sign-in from
the Hub is ready on the Hub side; it needs the WordNerd site at `wordnerd.mrandrewshub.com` (Pages, DNS, authorized
domain – András) and a Hub product with `appUrl` (F6).

## Site live (2026-11-21, done by Claude at András's request)

- Firebase Auth authorized domains: `wordnerd.mrandrewshub.com` appended through the Identity Toolkit admin API
  (gcloud token; read the list first, 14 → 15 domains, the others unchanged).
- WordNerd `main` created from `dev` (`b77c7a4`).
- Cloudflare Pages (in András's Chrome): project `wordnerd` from `mistagee83/wordnerd`, production branch `main`,
  build `node scripts/build-web.mjs`, output `dist`, no framework. First build: Node 22.23, 48 files uploaded; the
  repo's `functions/` folder was taken for Pages Functions, no routes found, skipped. Pages URL
  `wordnerd-ecl.pages.dev` (the name `wordnerd` was taken). Custom domain `wordnerd.mrandrewshub.com` activated
  (Cloudflare added the CNAME); the dashboard briefly showed "disconnected from your Git account", but the build
  settings show the repo connected and automatic deployments enabled.
- Checks: pages.dev 200; the custom domain answered 200 after about a minute, with `x-robots-tag: noindex`;
  `/teacher`, `/engines/games/index.js`, `/js/teacher.js`, `/js/hub/sso.js` 200 (`/teacher.html` → 308 `/teacher`);
  the live teacher page shows the sign-in panel without console errors and without the emulator button.
- Not tried: a real sign-in and analysis on the live site (needs András's account); the Hub's "Open app" (needs a
  Hub product with `appUrl`, F6).

## Naming: Rooms (2026-11-21)

András: "Sessions" is called **Rooms** – the tab, the button ("Open a room"), the placeholder texts, SPEC terms and
the planned collection `wnRooms` (was `wnSessions`); `gameSeed(roomSeed, gameIndex)`. Not live yet (dev only).

## Auto word count (2026-11-21)

András asked what happens without a number and when a text has 50 good words: the form always sent 10–30 (default
20) and the model took that many "most useful" ones. Now `count: "auto"` is the default: the prompt (`analyze-v3`)
lets the model choose every genuinely useful item between 10 and 40, fewer for short texts, no padding; the
normalizer caps at 40 (the editor's limit). The form offers "Auto (all useful words, up to 40)" first, then 10–30;
the waiting screen says up to a minute.

- Live run (sample text, 330 words, B1, hu, auto): 14 items, 12 gaps, 0 warnings, 22 s, 1149 in / 3162 out tokens
  (≈ $0.013); all seven games build.
- `npm test` 64 pass (auto input, prompt, cap at 40, no padding); `npm run test:emulator` 11/11 (its cleanup also
  stopped the background emulators started for manual testing – restart them when needed).
- Not live yet: needs `functions:wordnerd` deploy (prompt v3, input) and `main` push (the form).

## Pages auto-deploy fixed (2026-11-21)

The first `main` push after the Pages project was created did not deploy: the Cloudflare Workers and Pages GitHub
app had no access to `mistagee83/wordnerd` (GitHub asks for an e-mailed code before changing it, so András did that
step). Functions with Auto were deployed before; this commit on `main` checks that pushes now deploy by themselves.

## F4 – Rooms (2026-11-21)

**Decisions (András)**: stars 1–3 per game with a path; a room lives until closed, at most 7 days; replays allowed,
the best try counts.

**Built**: rooms engine and tests (`engines/rooms/rooms.js`, `tests/rooms.test.mjs`); seven room callables
(`functions/rooms.js`); teacher: room set-up dialog, room view with code, QR and students table, Rooms tab with
the Hub-pass History; student page `/play` with join, path, games, stars; home page join box; shared `js/stars.js`;
the local server serves extension-less pages like Pages.

**Verified**
- `npm test` 71 pass (7 new for rooms); `npm run test:emulator` 15 checks (4 new: open/join incl. rejoin, taken
  nickname, wrong code; play with checked results, stars, best try and first-try misses; teacher view and refusals;
  closing, and the History behind the Hub pass).
- Browser against the emulators: teacher opens a room with all seven games (code, QR shown); a student at 375 px joins
  with code + nickname, sees the path, plays Matching (3 stars, "Perfect!"), reloads and is back in with 3/21; a lost
  Hangman sends 0 stars; the teacher's table shows the student with 3 stars; closing the room disables play on the
  student's path; a room with only two games works. No overflow at 375 px.
- Fixed on the way: "null" printed under the stars (replaceChildren with a null, also in Hangman without a clue);
  after closing, the teacher's room view stayed "open" without a Hub pass – now it returns to Rooms with a note.

**Not verified**: a real phone; a whole class at once; the QR scanned by a phone camera.

## F4 live (2026-11-21, approved by András)

- `functions:wordnerd` deployed: the seven room callables created, the others updated.
- `main` pushed (`c0811c9`); Cloudflare Pages built it by itself in about 30 s. Note: Pages answers 200 for an
  unknown path (it serves the home page), so a live check must look for new content, not only the status.
- Checks: home page has the join box; `/play` is the student page and loads without console errors with
  `?code=` prefilled; `/js/play.js`, `/js/stars.js`, `/css/play.css`, `/engines/rooms/rooms.js` served; the teacher
  page has the room set-up; the room callables refuse unauthenticated calls with `sign-in`.
- Not tried live: opening a room and joining (needs András's teacher account; a test join would create an anonymous
  account in the production project).

## Fix: a closed room kept playing on the phone (2026-11-21)

András closed a live room and could still play on his phone. The live logs show no result submitted after the
close (the server refused nothing because nothing arrived; it would have refused with `room-closed`), but the
student page never asked the server again after loading the path. Now `js/play.js` checks the room before starting a
game, every 15 s on the path and during a game, and when the page comes back to the front; a closed room stops the
game and says "Your teacher closed the room…"; a result refused with `room-closed` says it could not be saved.
Checked against the emulators: closing while a student plays Drowning stopped the game after about 7 s with the
message, and the path's buttons were disabled.

## Rooms are started from the Rooms tab; the word list folds away (2026-11-22)

András's feedback before F5: on a phone the list page needed a lot of scrolling to reach "Open a room", and starting
a room belongs on the Rooms tab.
- List editor: the words are a folded section ("Words (n) · check and edit"), closed whenever a list is opened;
  it stays open while editing (deleting, adding, saving re-render the panel) and opens by itself on a row error.
  The "Open a room" button under the games stays.
- Rooms tab: a "Start a room" button in the header opens a list picker (always a fresh list of the teacher's
  lists; "New list" when there are none); choosing a list opens the same room set-up as from the list editor.
- Fixed on the way: a folded/unfolded `<details>` fires its `toggle` event late, also after the panel was
  replaced, which turned the stored state back; only a connected element updates it now.

**Verified** (emulators, built-in browser, 375 px and desktop): picker lists both test lists; choosing one opens
the set-up, "Open the room" opens the room with code and QR; the list opens folded, stays open through a delete
and a save, opens folded again from My lists and from another list; no horizontal overflow at 375 px; `npm test`
71 pass. **Not verified**: a real phone.

Live on 2026-11-22 (approved by András): `main` fast-forwarded to `a9a39ee`; Pages served the new `teacher.js`
(list picker, folded words) and `app.css` within a minute. Front end only, no functions deploy needed.

## F5 – Monitor and History (2026-11-22)

Decisions (András): hardest words as a list under the students table; Results tab = History; without a Hub pass a
closed room is deleted 30 days after closing; the monitor refreshes every 5 s through the callable (no rules change).

**Built**
- `engines/rooms/rooms.js`: `wordStats` (hardest words from first-try misses, once per student, hardest first),
  `cleanupAction` and `RETENTION_DAYS` (30); 2 new unit tests.
- Teacher room view: "Live" badge, 5 s refresh, **Hardest words** (word, translation, "n / m students", top 10 and
  "Show all", "Nobody missed the other … words"). The Refresh button is gone (it refreshes by itself).
- Rooms tab: open rooms only (+ "n closed rooms: see Results"). Results tab: the History of closed rooms (Hub pass;
  without it the count, the 30-day note and a link to the Hub pass). A closed room's view is under Results
  (tab and back link); closing a room goes to Results.
- `wnCleanup` (scheduled daily 03:30 Europe/Budapest): closes expired rooms (code freed), deletes closed rooms
  after 30 days with players, nickname locks and code, unless the owner has a Hub pass. `wnDevCleanup` (emulator
  only) runs it at a chosen time.
- Fixed on the way: on a phone the dashboard's single grid column was `1fr`, so a wide students table (7 games)
  stretched the whole page beyond 375 px; now `minmax(0, 1fr)` and the table scrolls inside its frame.

**Verified**
- `npm test` 73 pass; `npm run test:emulator` 16 checks (new: expiry closes the room and frees the code; with the
  Hub pass nothing is deleted at +100 days; without it the room closed at t0 is deleted at +36 days with players,
  names and code, the one closed at +7 days stays).
- Browser against the emulators (375 px and desktop): a room with 6 students (5 played): table with stars, hardest
  words correct ("get on with 3 / 4"); a new student's result showed up by itself within 5 s, scroll position kept;
  closing went to Results (no Hub pass: count and note); with a Hub pass Results lists the room, it opens under the
  Results tab, no Live badge, hardest words shown; Rooms shows "1 closed room: see Results"; no overflow at 375 px.

**Not verified**: "Show all" with more than 10 missed words (logic only); the scheduled trigger itself (only the
same code through `wnDevCleanup`); a real class.

**Deploy needs**: `functions:wordnerd` (new `wnCleanup`, a Cloud Scheduler job in mrashub; Hubbaloo already has
one) and `main`.

## F5 live (2026-11-22, approved by András)

- `functions:wordnerd` deployed: `wnCleanup` created (Cloud Scheduler job `firebase-schedule-wnCleanup-europe-west1`,
  every day 03:30 Europe/Budapest, enabled), the other callables updated; `wnDevCleanup` is emulator-only and was
  not deployed.
- `main` fast-forwarded to `95aaddc`; Pages served the new `teacher.js`, `app.css` and `engines/rooms/rooms.js`
  within a minute. The live teacher page loads without console errors; `wnListRooms` refuses an unsigned call with
  `sign-in`.
- Not tried live: the monitor with real students (needs András's account) and the first scheduled run (tonight; check
  its `wnCleanup {"expired":…,"deleted":…}` log line). The job was not run by hand, so no live room was touched.

## Landing page (2026-11-22, before F6)

András asked for a real landing page before F6 (the home page was a placeholder: logo, one line, join box).
- `public/index.html` + `css/landing.css`, in the dashboard's look: the students' code box first (students who
  type the address are on phones), hero (headline, "Try it free", phones with two games), how it works (4 steps),
  the seven games with screenshots, "See what was hard" (the teacher's view drawn in HTML), features, what it costs
  (free / credits: 2 per list, 20 on sign-up / Hub pass: History), questions, closing call. Still `noindex`.
  Facts checked against the code and the live `settings/credits` (analyze = 2, signupBonus = 20).
- Screenshots: `scripts/shots.mjs` (needs `npm run serve`) takes them with the local Chrome in headless mode from
  `public/dev/shot.html` (one game with the sample list, a few moves played), in a 390 px iframe because headless
  Chrome on Windows will not make a window narrower than ~500 px; converted to WebP in the same Chrome
  (`dev/webp.html`). 7 images, 356 KB. `dev/phone.html` frames any page at 390 px for full-page phone shots.
- **Fixed on the way (student games on phones)**: Hangman's column grew to ~510 px on a phone (the keyboard's
  `auto-fill` grid counts its max-width as its minimum), so letters were cut off; Drowning's answer field stuck out
  by ~12 px. Both columns are `minmax(0, 1fr)` now, the field may shrink; the Hangman word stays on one line (slots
  shrink) and the balloon scene is centred. All seven games checked at 390 and 360 px without overflow.

**Verified**: browser at 375 px and 1280 px, no horizontal overflow; full-page headless shots of both;
`npm test` 73 pass; `build:web` copies the images. **Not verified**: a real phone; the join box submits to
`/play?code=` as before (same form, not re-tested).

Live on 2026-11-22 (approved by András): `main` fast-forwarded to `b5b001a`. Checked live: the home page is the
landing page (still `X-Robots-Tag: noindex`), `landing.css` and the new `games.css` served, all seven WebP images
200 `image/webp`; at 375 px no horizontal overflow; the code box sends "abc 234" to `/play`, which shows ABC234 in
its code field. Not tried: a real phone.

## F6 – Hub product and launch, part 1 (2026-11-22)

Decisions (András): the Hub's "Open app" goes to the root (signed in on the Hub: one click into /teacher, signed
out: the landing page); Claude fills the Hub product as a draft and András publishes it; at launch only the landing
page is indexed; the end-to-end test is run with a new teacher account that András creates (Claude guides).

**Built**
- `public/index.html`: a head script forwards `#sso=<code>` to `/teacher` (where `takeSsoCode` redeems it), as
  Hubbaloo's landing page does. Signed-out visitors stay on the landing page.
- Indexing: the landing page has no `noindex` any more; `_headers` sends `X-Robots-Tag: noindex` only for
  `/teacher*`, `/play*` and `/dev/*` (those pages keep their `noindex` meta too); `robots.txt` (disallows the same,
  points to the sitemap), `sitemap.xml` (the landing page).
- Cover 1200x630 (`public/og-image.png`, from `public/dev/cover.html` with headless Chrome): the landing page's
  `og:image` and `twitter:card`, and the Hub product cover.
- Landing screenshots with English definitions as clues (Memory, Hangman, Drowning showed Hungarian translations;
  András: not good on an international page); the teacher's view sample shows English definitions too.
- Hub admin (Claude in Chrome, András's admin session): product **WordNerd** saved as **draft**: slug `wordnerd`,
  type App, billing Subscription, price 0 (as Hubbaloo), `appUrl https://wordnerd.mrandrewshub.com`, tagline,
  markdown description, cover uploaded (Storage, WebP), tags `vocabulary, games, English, A1–C1`, audience teachers.

**Verified**: locally `/#sso=…` lands on `/teacher` with the code taken off the address (a made-up code fails to
redeem, the sign-in screen shows); `npm test` 73 pass; the build contains `robots.txt`, `sitemap.xml`,
`og-image.png`; the draft's saved fields read back from the admin form.

**Order for going live**: push `main` first (the SSO forwarding must be on the site before the card links to it),
then András publishes the product, then the end-to-end test.

F6 part 1 live on 2026-11-22 (approved by András): `main` fast-forwarded to `7e60adc`. Checked live: the landing page
has the `#sso` forwarding and no `noindex` (meta or header); `/teacher`, `/play` and `/dev/*` send
`X-Robots-Tag: noindex`; `robots.txt` and `sitemap.xml` served; `og-image.png` 200 `image/png`; the four re-taken
screenshots are the new (English) files. Next: András publishes the Hub product, then the end-to-end test.

F6 done on 2026-11-22: András published the Hub product (`mrandrewshub.com/p/wordnerd`; checked: cover, text,
tags, Open app) and had already run the end-to-end test himself with a new teacher account: everything worked
(sign-up credits, list, room, phones, monitor, closing, Results, one-click Open app from the Hub). WordNerd is
launched. Still to check: the first `wnCleanup` log line (daily 03:30 Europe/Budapest).

## Paste a screenshot on New list (2026-11-25)

Asked by András: create a list by pasting an image with Ctrl+V (not a ready-made word list).
- `public/js/teacher.js`: a `paste` listener on the New list page. A file on the clipboard (a screenshot, a copied
  image or PDF) switches to "Upload a file" and becomes the upload, named "Pasted image.png" instead of the
  browser's "image.png". Plain text pastes are untouched. The chosen, dropped and pasted files share one path
  (`takeFile`), so the same type and size checks apply.
- A pasted image over 4 MB is re-encoded as JPEG in the browser (stepped down to at most 1600 px on the long side
  if needed) so it still fits. Chosen or dropped files are not shrunk (unchanged behaviour).
- An image upload shows a thumbnail in the drop zone; the drop zone and the text box mention pasting.

**Verified** (emulators + mock model, synthetic paste events in the browser): a small PNG becomes "Pasted
image.png" with a thumbnail; a 9.65 MB PNG became a 1.84 MB JPEG; a text paste still goes into the text box;
a pasted screenshot was analysed into a list (50 → 48 credits). `npm test` 73 pass. **Not verified**: a real
Ctrl+V from the Windows clipboard (synthetic events only), Safari/iOS, the real model reading a screenshot.

Live on 2026-11-25 (approved by András): `main` fast-forwarded to `39dc779`. Checked live: `teacher.js` has the
paste handler, `app.css` the thumbnail style. Not tried live: a real paste (András tries it).

## Up to four files per list (2026-11-25)

András tried the screenshot paste live and asked for more than one image, at most four.
- `engines/analysis/input.js`: `kind: 'file'` takes `files` (1–4, reading order; each ≤ 4 MB, together ≤ 6 MB so the
  callable request stays under ~10 MB after base64). The old single `file` is still accepted (`scripts/live-analyze.mjs`
  uses it). New reasons `too-many-files`, `files-too-large`. `source` gets `files: n` when there is more than one;
  `source.kind` is `pdf` if any file is a PDF, else `image`.
- Prompt **analyze-v4**: with more than one file it says the files are consecutive parts of one material, in reading
  order, to be read as one text. The single-file wording is unchanged.
- `run.js` / `functions/llm/gemini.js`: `complete({ files })`, one inline part per file, before the prompt text.
- New list: a numbered list of the files (thumbnail, name, size, remove ×), "Add another page" (choose with multiple
  selection, drop several, or paste) until four; "The pages are read as one text, in this order." Pasted
  screenshots are named "Pasted image 1.png", "…2.png"; a pasted image is shrunk to fit what is left of the 6 MB.
- Price unchanged (2 credits per list, whatever the number of files).

**Verified**: `npm test` 74 pass (new test for several files); `npm run test:emulator` 16 checks pass; in the
browser with the emulators (synthetic pastes): four files fill the list and the drop zone goes away, a fifth paste
says "At most 4 files", removing one renumbers the rest, a 9.65 MB pasted PNG became 1.84 MB; three pasted images
were analysed into a list (50 → 48 credits), saved with `source.files: 3` and `promptVersion: analyze-v4`.
**Not verified**: the real model with several images (mock only); a real Ctrl+V; Safari/iOS.
**Going live needs both**: `firebase deploy --only functions:wordnerd` first (the old function refuses `files`), then
`main`.

Live on 2026-11-25 (approved by András): `firebase deploy --only functions:wordnerd` (all 15 functions updated),
then `main` fast-forwarded to `a247e95`. Checked live: `teacher.js` (file list), `engines/analysis/input.js`
(`maxFiles: 4`) and `app.css` served. Not tried live: an analysis with several files (needs a signed-in teacher
and spends credits; András tries it).

## Auto word count follows the text length (2026-11-25)

András: lists always came out with about 15 words. Cause: with `count: "auto"` the prompt only said "you decide,
10–40, do not pad"; the model settled at 14–15 whatever the length (the v3 live run gave 14 from 311 words).
No code capped at 15.
- Prompt **analyze-v5**: `autoTarget(wordCount)` = round(words / 15), 10–40. For pasted text the prompt gives the
  word count and the target ("aim for about N items … go below only if the material really does not have that
  many"); for files the model estimates the length with the same rule (a 300-word text ≈ 20, 600 words = 40).
  "Do not fill the list with words far below the level" stays.
- Fixed counts go up to 40 (input check and the form: 10, 12, 15, 20, 25, 30, 35, 40); the form says
  "Auto (by the length of the text, up to 40)".

**Verified**: `npm test` 74 pass (target values, prompt wording, the word count reaches the input);
`npm run test:emulator` 16 checks pass. Live model (`scripts/live-analyze.mjs`, B1, hu, auto, ≈ $0.05 together):
311-word sample text → 22 items (was 14), 37 s; a 716-word text → 40 items, 57 s, all reasonable B1 items
(phrasal verbs, collocations, few A2); the same 716-word text as a screenshot → 32 items, 51 s (the model
underestimates the length a little). 0 warnings in all three.
**Note**: longer lists take longer (about a minute for 40; the waiting screen already says up to a minute).
**Going live needs both**: `firebase deploy --only functions:wordnerd` (prompt, input check 10–40) first, then `main`.

## Memory: 3 stars reachable (2026-11-25)

András: three stars in Memory were almost impossible. 3 stars needed at most 1.5 moves per pair, but even perfect
recall needs about 1.6 per pair on average (every card is unknown at first). A simulation (3000 games per case)
with perfect recall reached 1.5 in 32 % of 12-pair games and 12 % of 18-pair games; with a little forgetting, 0–5 %.
Now 3 stars ≤ 2.2 moves per pair (the old 2-star limit), 2 stars ≤ 3.2, else 1 (`engines/rooms/rooms.js`,
computed on the server). Results already saved keep their stars. `npm test` 74 pass.

## Bridge, a new game (2026-11-25)

András chose Bridge from three new-game ideas (it practises using the word in a new sentence, which no game did
alone). No new analysis: it uses each item's `example` (sentence with one gap + answer) and `distractors`.
- `engines/games/bridge.js`: `words` 5–20 (default 10); an item is usable with a one-gap example and at least two
  distractors that differ from the answer and each other (case-insensitive); options shuffled with the game rng.
- `public/js/games/bridge.js` (inline SVG): gorge, river, rope bridge with one plank slot per sentence. Right word:
  a plank drops in and the walker steps onto it. Wrong word: a cracked plank falls into the river, the right word
  is shown in green, the sentence comes back at the end. Result: score = right the first time, misses per item.
- The walker is the WordNerd figure from the old game, as András asked (`mentés/images/hangman/nerd-1.png`, cropped
  to the figure, 96×260 WebP, 8.8 KB, `public/img/games/nerd.webp`).
- Stars (server): no cracked plank 3, at most 2 → 2, more → 1. Rooms take up to eight games; the teacher page says
  "eight games". Not changed: the landing page still says seven games (marketing text; ask András).

## Class goal (2026-11-25)

András: an optional class goal when opening a room, a number of stars that is a percentage of the stars the class
can get.
- Rules (`engines/rooms/rooms.js`): `classGoal` { percent } (10–100 in tens; the form offers 50–100, default 70)
  or null. Goal = ceil(percent × players × games × 3); it grows as students join, so the percentage stays fair.
  `classStars` on the room counts each student's best per game once: a better try adds only the difference.
- Functions: `wnCreateRoom` takes `classGoal` (bad value → `class-goal`); `wnSubmitResult` adds the improvement in
  the same transaction and returns `classGoal`; `wnPlayRoom` returns `classGoal` (the class total only: no names,
  no other student's stars, rule 6); `wnGetRoom` and `wnListRooms` show it to the teacher.
- Student page: a "Class goal" bar under the room title (stars / goal, how many more), a line on the finish screen;
  when the goal is reached the bar turns green and confetti falls once per room on that device (localStorage).
- Teacher: "Class goal" box in the room set-up with the percentage and an example ("with 25 students and 8 games:
  420 of 600 stars"); the monitor shows the same bar.

## Verification (Memory stars, Bridge, class goal)

`npm test` 76 pass (Bridge engine, stars, class goal rules); `npm run test:emulator` 16 checks pass (now with all
eight games, a 50 % class goal: improvements only, the student sees no other names, the teacher sees the total;
the Memory test data moved to 30 moves for 1 star). Browser with the emulators: Bridge in the preview (right,
wrong, cracked plank, the figure walking, finish; at 375 px no overflow); the room set-up with the goal box; a
student's path with the bar (0 / 12, then 3 / 12 after a perfect Bridge); a 1-game room with 50 %: goal 2,
reached after Bridge, confetti, the monitor says "Class goal reached".
**Not verified**: a real phone; several students at once (the total is a Firestore increment in the result's
transaction). **Going live needs both**: `firebase deploy --only functions:wordnerd` (stars, eight games, class
goal, and the analysis prompt v5 from earlier today), then `main`.

## Texts for the new line-up (2026-11-25)

András: every text must follow the new line-up. Landing page: meta and og descriptions "eight games"; hero
(screenshots, eight games); step 1 (up to four pages, PDFs, photos or pasted screenshots); step 2 (the longer the
text, the more words, up to 40); step 3 (optional class goal); "Eight games from one list" with a Bridge card and
screenshot (`scripts/shots.mjs bridge`, 390×440); a "A goal for the whole class" feature. Cover (`og-image.png`)
re-taken from `dev/cover.html` ("Eight games"). No "seven games" left in `public/` or `scripts/` (only "seven
days"). The Hub product text (tagline, description) says seven games: updated in the Hub admin after the deploy.

Live on 2026-11-25 (approved by András): `firebase deploy --only functions:wordnerd` (prompt v5 and counts up to
40, Memory stars, Bridge, eight games per room, class goal), then `main` fast-forwarded to `09a7288`. Checked
live: the landing page says "Eight games from one list" with the Bridge card; `js/games/bridge.js`,
`engines/games/bridge.js`, `img/games/nerd.webp`, `img/landing/bridge.webp` and the new `og-image.png` served with
the right types; `play.js` has the class goal bar, `teacher.js` the 35/40 counts, `rooms.js` the new Memory rule.
Hub admin (Claude in Chrome, András's admin session): the WordNerd product's tagline and description now say
eight games, name Bridge, the class goal, up to four pages and up to 40 words; saved, and the public page
(`mrandrewshub.com/p/wordnerd`) shows it with no "seven" left. Not tried live: a room with a class goal and Bridge
on real phones (András tries it).

András tried it live on 2026-11-25 (room with a class goal and Bridge, on phones): everything works.

## QR full screen, matching on phones (2026-11-30)

András: the room's QR code should open big on a click; in Matching on phones students lose the selected word while
they scroll down to the meanings.
- Teacher room view: the QR code is a button ("Click to enlarge"); it opens a full-screen overlay with the QR code
  (up to 820 px, fits the screen height) and the room code; a click anywhere or Escape closes it.
- `dnd.js` (Matching and Gap fill): a press on a place used to drop the selected chip at once, so a swipe to scroll
  that started on a meaning card counted as a wrong answer (a mistake, and the selection was lost). Now the place is
  chosen on release only, if the finger moved at most 10 px and is still on that place; a cancelled touch (the
  browser scrolling) changes nothing, also on a chip. Places and chips are not text-selectable (iOS long press).
Checked in the browser preview at 375 px with touch pointer events: a cancelled swipe and a moving swipe on a card
keep the selection with no mistake; a real tap drops (wrong: 1 mistake, right: matched); dragging still works.
**Not checked**: the enlarged QR on screen (needs a signed-in teacher with an open room), a real phone.

Live on 2026-11-30 (approved by András): `main` fast-forwarded to `2a72a79`; checked live: `dnd.js`, `teacher.js`,
`app.css` and `games.css` serve the new code.

## A mix per try, class goal message (2026-12-02)

András: everyone in a room works on the same puzzle, so neighbours copy; each phone should mix its own. And the
teacher should be able to give a message for the class goal: when the class reaches it, every student's game stops,
a "Hurray" with the message, then they play on. Decided with him: a fresh mix on every try (also "Play again"); a
running game pauses and continues where it was.
- Mix: `attemptSeed(roomSeed, gameIndex, key)` (`engines/games/index.js`); the student page draws a random key
  (crypto) for every start and replay. Still deterministic per seed (rule 2). The server never rebuilds a puzzle
  (checkResult checks shape and item ids), so nothing changes there. A mix that cannot be built is retried 5 times,
  then the room's own seed (checked when the room was opened) is used. With the sample list all eight games built
  with 200 keys each. The teacher's monitor and word stats are per item id, so they are unaffected.
- Message: `classGoal` { percent, message } (optional, spaces collapsed, at most 160 characters, else `class-goal`).
  `classProgress` gives the message only once the goal is reached, so a student cannot read it early; the teacher
  sees it in the monitor ("When it is reached, the phones show: …"). Set-up: a text box under the target.
- Celebration (`play.js` `maybeCelebrate`): full-screen card with confetti, 3 stars, "Hurray! You did it!", the class
  total, the teacher's message and "Keep playing". Shown once per room per device (the old `wn.goal.<room>` key,
  which replaced the confetti in the bar). It comes from the existing 15 s room check, the student's own result, or
  opening the room. A running game is paused: Drowning got `pause()`/`resume()` (the water stops); for every game
  the paused time is left out of `timeMs`; page-wide keys (Hangman) are held back while the card is open.

## Verification (mix, goal message)

`npm test` 79 pass (new: attempt seeds give different mixes, every game builds with 200 keys; the goal message
rules). `npm run test:emulator` 17 checks pass (new: a too long message is refused; a student sees no message before
the goal, then gets it from the result and from wnPlayRoom; the teacher sees it). Browser with the emulators, 375 px:
three starts of Drowning gave three different first words; a second (scripted) student reached the goal while
Drowning was running: the card came within 5 s, the water stood still, "Keep playing" went on from the same level
with the cursor in the answer box; no overflow; after a reload no second card. Teacher: the set-up box with the
message and the monitor line.
**Not verified**: real phones, a whole class at once; a pause in the other seven games beyond the card covering them
(they have no running clock). **Going live needs both**: `firebase deploy --only functions:wordnerd` (the message),
then `main`. The landing page and the Hub text do not mention the message or the mixes yet.

Live on 2026-12-02 (approved by András): `firebase deploy --only functions:wordnerd` (the goal message), then `main`
fast-forwarded to `2290bc4`. Checked live: `play.js` (celebration), `engines/games/index.js` (attemptSeed),
`teacher.js` and `engines/rooms/rooms.js` (message limit), `play.css` (the card) and `drowning.js` (pause) serve
the new code with the right types. Not tried live: a room with a message on real phones (András tries it).

## Short UI text, phone header (2026-12-02)

András: the set-up texts explain too much (rule added to CLAUDE.md "UI text": a few words, more only in a "?" help
tip). Class goal box: "Class goal (?)", "Target", "Message on success (?)"; `helpTip(text)` in `teacher.js` opens on
tap, closes on a tap elsewhere or Escape. And on his phone the credit pill covered the logo ("Unlimited credits" is
long): at ≤ 480 px the account menu now sits in the flow beside the logo, which shrinks; unlimited shows "∞ credits".
Checked at 375 and 320 px with "46 credits", "∞ credits" and "Unlimited credits": no overlap, no sideways scroll;
the tip bubble stays on screen.
Live on 2026-12-02 (approved by András): `main` fast-forwarded to `98ea299`; live `teacher.js` has `helpTip` and the
∞ label (the old long text is gone), live `app.css` the tip and the phone header rules.

## Retention: delete a room, 12-month limit with the Hub pass (2026-12-08)

GDPR gap: closed rooms of Hub pass teachers were kept with no deadline, and a teacher could not delete a room, while
the Hub's Privacy Policy says they are kept "until they delete them or their account". Now:
- `wnDeleteRoom { roomId }` (`functions/rooms.js` `deleteOwnRoom`): owner only (`ownRoom`), no Hub pass needed;
  the room with its `players` and `names` (`recursiveDelete`) and its `wnCodes` doc go for good.
- `cleanupAction`: with a Hub pass a closed room goes `PASS_RETENTION_DAYS` (365) after closing (without: 30, as
  before). Same daily query, so still no index.
- Teacher page: a closed room's view has "Delete room" (confirm, then back to Results with "Room deleted.") where
  "Closed" stood; the Results title (Hub pass) has a "?" tip with the 12-month limit.

## Verification (retention)

`npm test` 79 pass (the retention test now covers the 12-month limit). `npm run test:emulator` 19 checks pass (new:
with the Hub pass a closed room stays at 364 days and goes at 366; delete room: another teacher and a student are
refused, a bad id is refused, the owner's delete removes the room, players, nickname locks and code, a second delete
says the room does not exist).
**Not verified**: the button in a browser. Not committed, not deployed. **Going live needs**
`firebase deploy --only functions:wordnerd` (the callable and the clean-up), then `main`. No rules change (only
functions touch `wnRooms`).

## Challenge Sheet connection (2026-12-15, Challenge Sheet SPEC 7.3)

- `engines/hub/cs-report.js`: copy of the Hub's `shared/cs-report.js` (in the `sync-hub` list).
- `wnJoinRoom { csToken }`: an open token for WordNerd and this room is kept on the player
  (`players/{uid}.csToken`), also on a rejoin. `wnSubmitResult { csToken }`: the token can also arrive here
  (a student who was already in the room); when every game of the room has a result, `reportResult({ done: true,
  percent: 100 })` once (`csReported`). A wrong token changes nothing.
- Play page: `?cs=` is kept per code in localStorage (the URL is cleaned), `?nick=` fills in the nickname.

**Checked:** `npm test` 79/79, syntax; the whole chain (token -> result -> XP) in Challenge Sheet's emulator
smoke test with the shared module. Not run end to end in WordNerd's own emulator.
**Deploy:** on `dev` only; `main` and `functions:wordnerd` need András's approval.
