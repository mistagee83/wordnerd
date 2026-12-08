# WordNerd – SPEC v0.1

Single source of truth for this repo. Translated and tightened from the Hub concept
(`D:\dev\Edtechhub\docs\koncepcio-wordnerd.md`, Hungarian, 2026-11-21). If the two disagree, this file wins for
WordNerd; shared Hub rules (accounts, credits, entitlements, Security Rules) are owned by the Hub's `docs/spec-v1.md`.

Owner: András. Background: WordNerd ran at wordnerd.hu in 2014–2017 (PHP + PostgreSQL, gamified vocabulary site).
Only the games and their rules carry over; no old code. The old material is at
`D:\Dokumentumok\Tanári segédanyagok\WordNerd` (read only).

## 1. Product in one sentence

A teacher uploads a reading text or a lesson, AI extracts the vocabulary once with everything any game will ever
need, and the app builds vocabulary games from that list deterministically, without AI. The teacher shares them
with students through a code and sees what each student completed.

## 2. Out of scope (decided 2026-11-21)

Exercise map (fixed topics × levels), student accounts, XP and levels, skill tree, achievements, room, characters,
shop, PvP arena, Wordpong. The old skill-tree difficulty steps survive as **teacher settings** (section 6).

## 3. Principles

1. **One AI call, all content up front.** The analysis produces every field any game can use. The teacher pays
   credits once; every game after that is free and instant.
2. **Games are functions, not stored copies:** `puzzle = generator(list, settings, seed)`. Same input, same puzzle,
   on every device. Each try of a student gets its own seed (2026-12-02), so neighbours get different mixes; nothing per game is stored.
3. **The model never decides structure.** Grid placement, crossword layout, which word goes where: code. The model
   only fills data fields, validated against a JSON schema.
4. **Students never talk to AI** and never see other students' answers.
5. **Nothing English-specific in engines.** `targetLang` and `supportLang` are data (section 5).
6. **No model API key in the client.** All model calls go through Cloud Functions that spend credits first.
7. **Phone first** for students; the teacher dashboard works on phone and desktop.

## 4. Flow

1. **Sign in** – teacher with the Hub account (Google or e-mail; one-click SSO from the Hub).
2. **Upload** – pasted text, PDF, or photo of a textbook page. Limit: a few MB file, about 1500–2000 words of
   extracted text (a reading or a lesson, not a book). Options: level (A1–C1), support language (translation
   language), number of words (about 15–30), optional focus (e.g. only verbs, phrasal verbs).
3. **Analysis – AI, costs credits** (`wordnerd/analyze`). Cloud Function: spend credits in a transaction, call
   Gemini with structured JSON output, validate the schema, refund on failure. The uploaded file is deleted after
   the analysis; only the source sentences of the chosen words are kept.
4. **Edit the list** – delete, rewrite, reorder. Manually added words: fields filled by hand, or a small AI call
   (`wordnerd/enrich`, open question).
5. **Build the set** – choose games (all proposed by default), difficulty settings, optionally a subset of words.
   Preview of every game.
6. **Share** – "Open a room" gives a 6-character code and a QR code. Students open the WordNerd address, enter
   the code and a nickname (anonymous Firebase account, as in Hubbaloo) and play at their own pace. The room
   lives until the teacher closes it or it expires (7 days, open question).
7. **Monitor** – live table: student × game (done / in progress / score / time), plus **per-word error stats**
   ("most students missed *reluctant*").

## 5. The word list (what the AI produces)

Per item (`term` may be a multi-word expression):

| Field | Used by | Example |
|---|---|---|
| `id` | everything (stable within the list) | `w07` |
| `term`, `lemma` | all games | *looked after* / *look after* |
| `pos` | grouping, word formation | phrasal verb |
| `level` | filtering | B1 |
| `definition` (target language, simple) | monolingual matching, crossword clues | to take care of someone |
| `translation` (support language) | bilingual games | gondoskodik valakiről |
| `sourceSentence` | context | *She looked after her little brother.* |
| `example` = `{ text, answer }` (new sentence with exactly one `___` gap, and the exact form that fills it) | later: quiz, sentence gapfill | `{ text: "Who will ___ the dog while we're away?", answer: "look after" }` |
| `distractors[3]` (same form as `example.answer`) | extra wrong words in the gapfill bank, later quiz | take after, look for, look into |
| `family` | later: word formation | care, careful, careless |
| `synonyms`, `antonyms` | later: matching variants, odd one out | take care of |
| `category` (group inside the list) | later: assigning, odd one out | family / people |

List level: `title`, `topic`, `level`, `targetLang`, `supportLang`, and **`cloze`: a new connected text written by
the AI** with the list words, the gaps marked (the gapfill game, decided 2026-11-21, as in the old WordNerd
"complex gapfill"):

```
cloze: {
  text: "Every summer all our {{1}} meet at my grandparents' farm. My father {{2}} there…",
  gaps: [ { n: 1, itemId: "w07", answer: "relatives" }, { n: 2, itemId: "w05", answer: "grew up" } ]
}
```

Every `{{n}}` has exactly one gap entry and vice versa; `answer` is the form that fits (it may be inflected).
About 8–12 gaps, roughly 120–200 words. New text, not a copy of the source: copyright, and the gaps fall on list
words.

**Languages.** Start: target language English, support language chosen by the teacher. The schema has no language
in field names. Adding target languages later stays cheap if: the prompt is parameterised; the letter games (word
search, hangman, crossword) handle letters through one per-language helper (alphabet, diacritics, upper case,
spaces and hyphens in expressions); language-specific fields (e.g. German article/gender) are optional extensions.

## 6. Games

All deterministic (list + settings + seed). First version (decided 2026-11-21): seven games; Bridge added 2026-11-25.

| Game | Mono/bilingual | Source fields | Teacher settings (from the old skill tree) |
|---|---|---|---|
| Memory | both | term ↔ translation / definition | square board 3×3 / 4×4 / 5×5 / 6×6 (4 / 8 / 12 / 18 pairs; odd boards have a logo tile in the centre), wrong-pair display time |
| Matching | definition by default (translation possible) | term → definition | pairs (4–10) |
| Word search | both (clue: translation or definition) | term | grid size, directions (diagonal, backwards), number of words |
| Crossword (hidden word) | both | term + definition / translation | hidden word length (7 →), number of reveal helps, guesses at the secret word (default 3) |
| Hangman (balloons) | both | term (+ clue) | number of words (default 4) and lives shared by them (default 12, 4–12) |
| Gapfill (connected text) | monolingual | `cloze` + distractors | extra wrong words in the bank (0–4) |
| Drowning (type against rising water) | bilingual | translation → term | water speed |
| Bridge (2026-11-25) | monolingual | `example` (sentence with a gap) + `distractors` | number of sentences (5–20, default 10) |

Later (fields already exist, no new analysis needed): quiz, anagrams, Oxford minute, sentence gapfill, odd one out,
assigning, word formation.

**How the games play (decided 2026-11-21, after András tried the F1 preview):**

- **Memory** – wooden cards with the logo that flip in 3D; a found pair glows green; the board is always square.
- **Matching** – definition cards in a column, the words in a bank above; drag a word onto its definition (or tap
  the word, then the definition). Correct: it snaps in and the card turns green. Wrong: the card shakes, the word
  flies back, and it counts as a mistake.
- **Word search** – drag across the letters (mouse or finger); a found word gets a coloured capsule; tapping the
  first and the last letter still works. Directions are balanced: on "medium" about a quarter of the words go
  across, down, and along each diagonal.
- **Crossword** – the goal is the secret word in the yellow column. Each solved row turns green and puts its letter
  into the secret-word tiles; the student can guess the secret word at any time (3 guesses by default). A right
  guess, or solving every row, ends the game; unsolved rows then show their answers greyed, so the words are still
  seen. Typing moves the cursor to the next cell and on to the next row; Backspace goes back, arrow keys move; a
  paste or mobile autocomplete fills the following cells. "Reveal a letter" fills the focused cell. Result:
  rows solved, secret found, early or not, guesses and reveals used.
- **Hangman** – a game is several words (default 4) with one shared set of lives (default 12 balloons). A basket of
  books hangs from the balloons; every wrong letter pops one and the basket sinks; with the last one gone it falls
  and the game ends. Dots under the basket show the words won and lost; after the last word it flies away.
- **Gapfill** – the connected text with gaps and a word bank (answers + extra wrong words); drag words into gaps,
  swap or move them back, check everything at the end. Wrong words are marked and the answer shown.
- **Drowning** – a red British telephone box fills with water, a mortarboard floats on the surface; a correct
  answer drains some water; Skip sends the word to the end of the queue.
- **Bridge** (2026-11-25) – a gorge with a rope bridge; the WordNerd figure from the old game (`public/img/games/
  nerd.webp`, from `mentés/images/hangman/nerd-1.png`) stands on the left cliff. Each sentence (the item's example
  with its gap) offers the answer and up to three distractors (at least two). A right word lays a plank and the
  figure steps onto it; a wrong one cracks a plank that falls into the river, the right word is shown, and the
  sentence comes back at the end. All planks laid: across. Hand-added words (no example) are skipped.

Game UIs: `public/js/games/<game>.js`, each `render(puzzle, ctx) → { el, destroy }` with
`ctx.onFinish({ score, max, misses })`; drag and drop with tap fallback in `public/js/games/dnd.js`; styles in
`public/css/games.css`; graphics are inline SVG/CSS (no image files besides the logo). The F4 student pages use
these modules as they are.

Generators are pure ES modules in `engines/games/`, use only `engines/prng.js` for randomness, and are covered by
`node:test` tests: same seed → same puzzle; every word placed or explicitly reported as skipped; the crossword is
connected; output works for multi-word terms and non-ASCII letters.

Engine contract (built in F1): each game module exports `meta`, `defaults`, `limits`, `normalizeSettings()` and
`generate(list, settings, seed)`, which returns `{ ok: true, game, settings, … }` or `{ ok: false, reason }` and
never throws. Settings are clamped to `limits`; unknown values fall back to the defaults. The seed of one game in a
room is `gameSeed(roomSeed, gameIndex)`; a student's try uses `attemptSeed(roomSeed, gameIndex, key)` with a fresh random key
for every start and "Play again" (2026-12-02; the room seed is the fallback if a mix cannot be built). Rules settled in F1:

- Letter games use `engines/lang.js`: graphemes (an accented letter is one letter), locale upper case (a letter
  whose upper case is longer, like German ß, stays as it is), grid letters without spaces/hyphens/apostrophes,
  per-language filler alphabets and hangman keyboards (en, hu, de, es, fr, it; other languages fall back to Latin
  plus the list's own letters). Typed answers ignore case, extra spaces and typographic apostrophes; accents count.
- Word search: automatic grid size (8–16) unless the teacher fixes it; with a fixed size, words longer than the grid
  are left out. Every position is tried in seeded order, so a word is skipped only if it truly cannot fit.
- Crossword: the hidden word is 0–3 letters longer than the asked length; rows are assigned rarest letter first.
  If no layout exists the game reports it instead of producing a broken puzzle.
- Gapfill: the text must have at least 4 gaps and match its gap list one to one, otherwise the game reports it.
  Extra bank words come from the distractors of the gap words and are never an answer anywhere in the text.
- Memory: a list too short for the asked board gets the largest square board it can fill.
- Word search: up to 12 seeded layout attempts; the first one with every word placed wins, otherwise the one that
  placed the most.
- Drowning: water fills in 60 / 40 / 25 seconds (slow / normal / fast); a correct answer drains 20 / 15 / 12 %.

Local preview of all eight games with the sample list: `npm run serve`, then `/dev/preview.html`.

## 7. Access and credits

| What | Condition |
|---|---|
| Analysis (`wordnerd/analyze`) | credit balance (signup gift counts), no subscription needed |
| The teacher's own word lists (the library: all of them, any age), editing them, previewing all games, starting a room from any list, live monitor of a running room | signed-in teacher, free |
| **History**: the played rooms and their results after they closed | **Hub pass** (`entitlements.wordnerd` or `entitlements.all` active) |

Correction (András, 2026-11-21): the word lists are the teacher's library and always visible; only the history of
played rooms needs the Hub pass. Room results without a Hub pass are kept for 30 days after the room closed
(decided 2026-11-22), so a teacher who subscribes within that time sees them; with a Hub pass they are kept for
12 months after closing (GDPR upper limit, 2026-12-08). The teacher can delete a room sooner (`wnDeleteRoom`).
Credit prices come from the Hub's `settings/credits` (`"wordnerd/analyze"`, `"wordnerd/enrich"`); numbers are set
by András after testing. No Stripe code in this repo; buying happens on the Hub's `/account`.

## 8. Data model (draft)

Firestore, collections prefixed `wn`. The rules block lives in the Hub's `firestore.rules` between
`// ---- WordNerd` and `// ---- end WordNerd` markers; this repo keeps a copy for the emulators only.

- `wnLists/{listId}` – `ownerUid`, `title`, `topic`, `level`, `targetLang`, `supportLang`, `items[]` (section 5),
  `text` (the new AI text), `source` (`{ kind: text|pdf|image, title, wordCount }`, with `files: n` for more than one file; never the file),
  `createdAt`, `updatedAt`. Owner reads; the analysis function creates; the owner edits allowed fields.
- `wnRooms/{roomId}` – `ownerUid`, `code`, `listSnapshot` (copy at start, so later edits do not change a
  running set), `games[]` (`{ type, settings }`), `seed`, `status` (open|closed), `expiresAt`, `createdAt`.
- `wnRooms/{roomId}/players/{anonUid}` – `nickname`, `joinedAt`, `results{ <gameIndex>: { score, max,
  timeMs, completedAt, misses: { <itemId>: n } } }`.
- `wnCodes/{code}` → `roomId` (function only).
- `users/{uid}` and `creditLedger` belong to the Hub: read only, except the credit spend/refund that the Hub's
  credit pattern prescribes for every app (copy of `shared/credits.js` in `engines/hub/`).

Open: students write their own results through narrow rules (simple, cheap; cheating risk accepted for a
vocabulary practice tool) or through a callable.

## 9. Functions

Codebase `wordnerd`, Node 22, 2nd gen, europe-west1, secrets in Secret Manager.

- `wnAnalyze` (callable, teacher; built in F2) – see "Analysis" below.
- `joinRoom` (callable, anonymous) – code check, room open, nickname unique in the room.
- `wnListLists`, `wnGetList`, `wnSaveList`, `wnDeleteList` (callables, teacher; F3): the library. Only functions touch
  `wnLists` (no client rules needed; the Hubbaloo pattern). `wnSaveList` applies `engines/lists/edit.js`: title; per
  word term, translation, definition, category; delete; reorder; add a word by hand (term, translation and
  definition required; it has no example sentence and no gap, so the gapfill text leaves it out); a deleted word's
  gapfill gap becomes plain text and the other gaps are renumbered; 4–40 words. Someone else's list answers
  exactly like a missing one (`not-found` / `list`).
- `wnDevSeed` exists only in the emulator: 50 credits and a price for the caller, for local trials.
- `wnCleanup` (scheduled, every day 03:30 Europe/Budapest; F5) – see "Monitor and History" below.
- Later: `enrichItem`.

### Analysis (F2)

Flow (`functions/analyze.js`, logic in the pure `engines/analysis/`, so it is testable without Firebase):

1. Teacher check (signed in, not anonymous) → `teacher-only` / `sign-in`.
2. Input check (`engines/analysis/input.js`, the same rules run in the browser in F3), before any credit is spent:
   `kind` `text` (40–2500 words, at most 20 000 characters) or `file` (`files`: 1–4 PDF, PNG, JPEG or WebP
   files in reading order, base64 in the request, each at most 4 MB and 6 MB together before encoding; a single
   `file` is still accepted; 2026-11-25); `level` A1–C1; `supportLang` from `engines/analysis/languages.js`
   (30 languages); `count` `"auto"` (default since 2026-11-21; since 2026-11-25 with a length-based target: about one item per 15
   running words, 10–40, fewer only if the material has no more worth learning; for files the model estimates the
   length) or a number 10–40; optional `focus` (120 chars) and `title` (80 chars).
   Target language: English only for now.
3. Credits: `wordnerd/analyze` spent in a transaction (the Hub's pattern) → `insufficient` (with balance and cost)
   or `no-price` (no price in `settings/credits`: never a free call).
4. Model: `gemini-3.8-flash` through the `generateContent` endpoint (the file goes in as an inline part), JSON
   answer bound to `engines/analysis/schema.js`; versioned prompt `engines/analysis/prompt.js` (`analyze-v2` since the first live runs).
   The schema keeps to type/properties/required/items/description: Gemini refused array length limits and enums
   ("too many states for serving"); lengths and levels are checked in code.
   The material is treated as data (prompt-injection guard in the system text). Secret: `WN_GEMINI_API_KEY`.
5. Code checks (`engines/analysis/normalize.js`): bad or duplicate items dropped; a broken example sentence or
   distractor list cleared (the games skip that word); the teacher's count caps the list; ids `w01…`; gapfill
   gaps that do not point at a list word are written into the text and the rest renumbered; at least 8 items and
   4 gaps, else the answer is unusable. One retry after a broken or unusable answer.
6. Success: `wnLists/{id}` written (list + `ownerUid`, `analysis: { promptVersion, model, attempts[] }` with token
   usage per attempt, for pricing), returns `{ listId, cost, warnings }`. Failure after the spend: credits
   refunded; `unsuitable` (the model says the material is not usable, with its reason; no retry),
   `model-unavailable` (stop and tell András), `analysis-failed`.
7. The uploaded file is never stored; it lives only in the request.

Mock model in the emulator (`functions/llm/mock.js`): answers with the sample list; "MOCK:BROKEN",
"MOCK:UNSUITABLE", "MOCK:UNAVAILABLE" in the text trigger the failure paths.

### Rooms (F4)

Decisions (András, 2026-11-21): 1–3 stars per game and a path; a room lives until the teacher closes it, at most
7 days; a student may replay a game and the best try counts.

- **Rules** (`engines/rooms/rooms.js`, pure, tested): 6-character codes without look-alikes (no 0/O, 1/I/L);
  nicknames 2–20 characters, letters/digits/space/. - _ ', unique in a room ignoring case and spacing; the room
  set-up (each game at most once, at most eight, settings normalised, every game must build from the list);
  result checks (bounds, item ids; stars computed on the server, never taken from the client); stars per game
  (memory: moves per pair, 3 stars ≤ 2.2, 2 stars ≤ 3.2 since 2026-11-25; bridge: cracked planks 0 / ≤ 2 / more;
  matching: first-try matches; word search: wrong drags; crossword: help used; hangman:
  words and lives kept; gapfill: share right; drowning: survived and misses); best try kept, tries counted, the
  first try's misses kept for the teacher.
- **Data**: `wnRooms/{roomId}` (`ownerUid`, `code`, `title`, `listId`, `listSnapshot`, `games[]`, `seed`,
  `status`, `playerCount`, `createdAt`, `expiresAt`, `closedAt`, `classGoal` { percent, message } or null (message: optional, at most 160 characters, given to students only once the goal is reached), `classStars`), `wnRooms/{id}/players/{uid}` (`nickname`,
  `key`, `joinedAt`, `results{ index: best try }`), `wnRooms/{id}/names/{key}` (nickname lock), `wnCodes/{code}`
  (`roomId`, `expiresAt`, `open`; a closed or expired code can be reused). Only functions touch them.
- **Callables**: `wnCreateRoom`, `wnListRooms` (with `hubPass`), `wnGetRoom` (a closed room = History → Hub
  pass), `wnCloseRoom`, `wnDeleteRoom` (owner only; the room with its players, nickname locks and code, for good),
  `wnJoinRoom` (same device = back in), `wnPlayRoom`, `wnSubmitResult`.
- **Teacher**: "Open a room" in the list editor → set-up (title, games with their settings, all available games on)
  → the room view: join address, big code, QR (qrcode-generator 1.4.4 from jsDelivr, as Hubbaloo), copy link, the
  students table with stars per game and in total, Close room. Rooms tab: open rooms and "Start a room" (choose a
  list, then the same set-up; 2026-11-22). The list editor's words fold away, closed by default (phone scrolling).
- **Student**: `/play` (`play.html`, `js/play.js`, `css/play.css`), also `/play?code=…` from the QR and the join
  box on the home page. Anonymous account (own Firebase app instance), code + nickname, the path of games as numbered
  stops with stars and the total, a game, then the stars of this try, "Play again" / "Back to the path". The room is
  remembered on the device (localStorage per code), so a reload goes straight back in. A closed room shows the stars
  but no play.

### Monitor and History (F5)

Decisions (András, 2026-11-22): the hardest words as a list under the students table; the Results tab is the
History; closed rooms are deleted 30 days after closing without a Hub pass (12 months with one, 2026-12-08); the monitor refreshes every 5 s
through `wnGetRoom` (no client rules, nothing to change in the Hub's rules).

- **Monitor** (room view): the students table and **Hardest words** refresh every 5 s while the room is open ("Live").
  Hardest words (`wordStats` in `engines/rooms/rooms.js`): from each student's FIRST try of each game
  (`firstMisses`), a word counts once per student; "missed by n of m" where m = students with at least one result;
  hardest first (students, then misses, then list order); top 10, "Show all" for the rest; the games a word was
  missed in as a tooltip.
- **Results tab** = History: closed rooms (by the teacher or after 7 days) with the same table and hardest words;
  Hub pass needed (without it: a count, the 30-day note and a link). A closed room's view belongs to Results and
  has "Delete room" (confirm, then `wnDeleteRoom`); the Results title has a "?" tip with the 12-month limit.
- **Clean-up** `wnCleanup` (daily): an open room past `expiresAt` is closed (`closedAt = expiresAt`, code freed);
  a closed room whose `closedAt` is more than `RETENTION_DAYS` (30) ago is deleted with its players, nickname locks
  and code; if the owner has a Hub pass at that moment, only after `PASS_RETENTION_DAYS` (365) (`cleanupAction`,
  tested; the upper limit since 2026-12-08, before that Hub pass rooms had no deadline). Single-field queries only.
  `wnDevCleanup` (emulator only) runs it at a chosen time for the emulator checks.

## 10. Brand and UI (decided 2026-11-21)

WordNerd keeps its own look, not the Hub design system (apps have their own brand; the sign-in modal is the Hub's
shared one).

- **Logo as it is:** `public/img/brand/WordNerd_logo.png` (flat) and `_bump.png` (embossed); vector sources in
  `design/brand-source/` (`.ai`, `.eps`). Never redraw or recolour. An SVG export is still to do.
- **Colours as they were:** dark textured brown board, wooden tabs and panels, amber/orange lettering. Tokens in
  `public/css/tokens.css`, role variables only in `public/css/base.css`.
- **Type (decided 2026-11-21):** Luckiest Guy for the fixed English headings, tab labels and short UI titles;
  Lexend for everything else. Luckiest Guy has capitals only and no Latin Extended-A letters (ő, ű…), so any
  text a teacher or the analysis writes (list titles, words, prompts) stays in Lexend.
- **Dashboard modelled on the old one** (`reference/screens/dashboard-empty.jpg`, `dictionary.png`): main panel in
  the middle, wooden tabs on both sides, credits and the account menu top right.

  | Old | New |
  |---|---|
  | My dictionary: word list \| word groups \| game picker + "Load exercise" | **My lists**: list editor \| the teacher's lists \| games + settings + "Open a room" |
  | My statistics | **Results**: live monitor; History (Hub pass) |
  | Exercise map, Rewards, Skills, Shop, My room (the old avatar room) | gone; in their place **New list** (upload) and **Rooms** |
  | Name bar: player name, level, XP bar, basket | top right: credit balance (→ Hub `/account`) + account menu (name, e-mail, Sign out) |

- The old character (Word Nerd figure) is optional decoration at most (empty states, loading).
- Modern, phone-first translation: textures as small repeating images or CSS, side tabs become a bottom bar on
  narrow screens, the three columns stack. The flags, leaves and columns of the old background are not used.
- Old game graphics (`mentés/images/hangman`, `memory_game`, `drowing`) may be reused if they were made for
  WordNerd; third-party images are not.
- UI text in English, sentence case.

### Teacher page (F3)

`public/teacher.html` + `public/js/teacher.js`. Sign-in with the Hub's shared sign-in modal
(2026-11-30; `public/js/hub/auth-modal.js`, copied by `npm run sync:hub`): Sign in / Create account (Google or
e-mail, the e-mail sign-up works here too), and before the dashboard shows, the consent check (`modal.guard`)
against the Hub's `settings/legal`; signed out, a short card with Sign in / Create account, the modal opens on
load; one click from the Hub with `#sso=`. The dashboard follows the
old layout: logo plank on top, wooden tabs **My lists**, **New list** (left) and **Rooms**, **Results** (right)
around the central panel. In the top right corner (2026-11-30, the former name bar at the bottom moved there): the
live credit balance as a link to the Hub `/account` ("Get credits"; the Hub's `users/{uid}` read directly, the price
from `settings/credits`), then the account menu. Under 900 px the four tabs become a bottom
bar. The Hub's shared account menu (2026-11-30, `public/js/hub/account-menu.js`) sits in the top right corner: the
avatar (`users/{uid}.avatar`, live), the Hub account and settings, and the only "Sign out" (unsaved list changes
are confirmed first), which ends on the landing page `/`. Views: My lists (cards), New list (paste or file, level, translation language – remembered –, number of words,
title, focus, the price and the balance; about 30 s waiting screen), the list editor (words left, games right,
sticky save bar, unsaved-changes guard, delete list), and a preview overlay for every game with its settings.
Rooms (F4) and Results (F5) are described in section 9. Locally the page uses the emulators; `?live` uses the project.

## 11. Hosting

- Address: `https://wordnerd.mrandrewshub.com` (decided 2026-11-21).
- No Netlify (decided 2026-11-21): testing happens on the live address, which is fine while the Hub does not list
  WordNerd (the Hub is not advertised before December 2026). Since launch (F6, 2026-11-22) only the
  landing page is indexed; `/teacher`, `/play` and `/dev/` send `X-Robots-Tag: noindex` (`_headers`, `robots.txt`).
- Hub product: slug `wordnerd`, `appUrl` the root; the landing page forwards `#sso=<code>` to `/teacher`.
- Static front end on Cloudflare Pages from `main` (build `node scripts/build-web.mjs`, output `dist`), like the Hub
  and Hubbaloo (decided 2026-11-21). Live since 2026-11-21: Pages project `wordnerd` (`wordnerd-ecl.pages.dev`),
  custom domain `wordnerd.mrandrewshub.com` (CNAME created by Cloudflare), Firebase Auth authorized domain added.
  Every push to `main` goes live. Pages treats the repo's `functions/` folder as Pages Functions; it finds no
  routes and skips it (harmless; if it ever breaks a build, set a Pages root directory that has no functions/ folder).
  Pages serves `/teacher.html` as `/teacher` (308 redirect).
- The Hub's `shared/sso.js` lists `https://wordnerd.mrandrewshub.com` in `APP_ORIGINS` / `APP_NAMES` (Hub commit
  2026-11-21, live after the Hub's functions are deployed). Firebase Auth authorized domains: add
  `wordnerd.mrandrewshub.com` (András, console).

## 12. Phases

Each phase ends with a DEVLOG entry, a demo of what was built and how it was verified, then a stop for approval.

- **F0 Repo** – skeleton, scripts, Hub copies, brand files, placeholder page, SPEC/CLAUDE/DEVLOG, GitHub repo.
- **F1 Game engines** – the seven generators with settings, a fixture word list, tests; a local preview page.
- **F2 Analysis** – JSON schema, versioned prompt, `analyzeText` with credit spend/refund, emulator tests,
  Hub rules block, price row in `settings/credits`.
- **F3 Teacher app** – sign-in and SSO, dashboard in the old layout, upload, list editor, game previews; hosting.
- **F4 Rooms** (named "Rooms", not "Sessions": András, 2026-11-21) – open a room (code, QR), student join, the seven games playable on a phone, results.
- **F5 Monitor and History** – live monitor with per-word stats, History behind the Hub pass, retention.
- **F6 Launch** – Hub product (`slug: wordnerd`), end-to-end test with a new teacher account, Hub listing.

## 13. Open questions

- **A goal for the whole set (András, 2026-11-21: "later").** Proposal to decide in F4: each game ends with
  1–3 stars from its own result (e.g. memory moves, matching mistakes, crossword rows before the secret word);
  the student sees the set as a path of games with their stars and a total; the teacher's monitor shows the same.
  No accounts, so it lives only inside the room.

- Upload limits: set in F2 as 40–2500 words of text or a 4 MB PDF/image (photo upload included); to revisit after
  real use. 2026-11-25 (András): up to 4 files (e.g. pasted screenshots of the pages), 6 MB together.
- Price of `wordnerd/analyze`: to set by András. Measured 2026-11-21 (gemini-3.8-flash, Hubbaloo price table):
  20 words from a 330-word text ≈ 1.1k input + 4.1k output tokens ≈ $0.016 (28 s); 12 words from a PDF ≈ 1.3k + 2.6k
  ≈ $0.011 (18 s). From 2027-01-01 the model price doubles (≈ $0.03). Against the Hub's scale (1 credit ≈ one
  Writing Review check, QotD generate = 3 credits at $0.033) **2 credits** looks right.
- Manually added word: fill by hand or `wordnerd/enrich` for credits.
- Room expiry; can a closed room be reopened.
- Deleting nicknames on request (GDPR); the Hub's account deletion must also remove WordNerd data (retention
  without a Hub pass: 30 days, decided 2026-11-22; with a Hub pass: 12 months, and the teacher can delete a room,
  2026-12-08).
- Results: narrow client writes or callable.
