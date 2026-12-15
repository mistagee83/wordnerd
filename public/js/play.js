// WordNerd student page (F4): join a room with the code and a nickname (anonymous account, no personal
// data), see the games as a path with stars, play them on the phone, send each result. Replays are fine:
// the best try counts (decided 2026-11-21).
import { onAuthStateChanged, signInAnonymously } from 'https://www.gstatic.com/firebasejs/12.6.0/firebase-auth.js';
import { firebase } from './firebase.js';
import { h } from './games/ui.js';
import { starRow } from './stars.js';
import { GAMES, generateGame, gameSeed, attemptSeed } from '/engines/games/index.js';
import { normalizeCode, checkNickname, ROOM_LIMITS } from '/engines/rooms/rooms.js';
import * as memory from './games/memory.js';
import * as matching from './games/matching.js';
import * as wordsearch from './games/wordsearch.js';
import * as crossword from './games/crossword.js';
import * as hangman from './games/hangman.js';
import * as gapfill from './games/gapfill.js';
import * as drowning from './games/drowning.js';
import * as bridge from './games/bridge.js';

const UI = { memory, matching, wordsearch, crossword, hangman, gapfill, drowning, bridge };
const fb = firebase('student');
const $app = document.getElementById('app');
const LOGO = '/img/brand/WordNerd_logo.png';

const REASONS = {
  code: 'There is no room with this code. Check the code and try again.',
  'room-closed': 'This room is closed. Ask your teacher for a new code.',
  'room-full': 'This room is full.',
  'nickname-taken': 'Someone in this room already uses this nickname. Choose another one.',
  'nickname-short': `Your nickname needs at least ${ROOM_LIMITS.nickname.min} characters.`,
  'nickname-long': `Your nickname can have at most ${ROOM_LIMITS.nickname.max} characters.`,
  'nickname-chars': 'Use only letters, numbers, spaces and . - _ in your nickname.',
  player: 'You are not in this room yet. Join with the code.',
  network: 'The connection was lost. Check your internet and try again.',
  timeout: 'The connection is slow. Please try again.',
};
const reasonText = (err) => REASONS[err?.reason] ?? 'Something went wrong. Please try again.';

// the room this browser joined, per code (an anonymous account stays signed in on this device)
const store = {
  get(code) { try { return localStorage.getItem(`wn.room.${code}`); } catch { return null; } },
  set(code, roomId) { try { localStorage.setItem(`wn.room.${code}`, roomId); localStorage.setItem('wn.lastCode', code); } catch { /* private mode */ } },
  last() { try { return localStorage.getItem('wn.lastCode'); } catch { return null; } },
};

const params = new URLSearchParams(location.search);
// Challenge Sheet: ?cs=<token> connects this room to a challenge (kept for the code, the URL is cleaned below);
// ?nick= fills in the nickname.
const csStore = {
  get(code) { try { return localStorage.getItem(`wn.cs.${code}`); } catch { return null; } },
  set(code, t) { try { localStorage.setItem(`wn.cs.${code}`, t); } catch { /* private mode */ } },
};
if (/^[A-Za-z0-9_-]{43}$/.test(params.get('cs') ?? '') && normalizeCode(params.get('code'))) csStore.set(normalizeCode(params.get('code')), params.get('cs'));
const csFor = (code) => { const t = csStore.get(code); return t ? { csToken: t } : {}; };
const S = {
  view: 'loading', // loading | join | path | game
  code: normalizeCode(params.get('code')) ?? store.last() ?? '',
  nickname: (params.get('nick') ?? '').slice(0, 40),
  error: '',
  busy: false,
  room: null, // { id, title, listSnapshot, games, seed, status }
  me: null, // { nickname, results, path }
  classGoal: null, // the class total only: { percent, stars, goal, maxStars, players, reached } or null
  game: null, // { index, startedAt, mounted, finished }
};
if (params.get('code')) history.replaceState(null, '', location.pathname); // keep the URL short and clean

let userReady;
const authReady = new Promise((resolve) => { userReady = resolve; });
onAuthStateChanged(fb.auth, (u) => userReady(u));

async function ensureUser() {
  const u = await authReady;
  if (fb.auth.currentUser) return fb.auth.currentUser;
  return u ?? (await signInAnonymously(fb.auth)).user;
}

// ---------------------------------------------------------------------------------------------------
async function start() {
  const u = await authReady;
  const roomId = S.code ? store.get(S.code) : null;
  if (u && roomId) {
    try { await openRoom(roomId); return; } catch { /* fall back to the join form */ }
  }
  S.view = 'join';
  render();
}

async function openRoom(roomId) {
  const res = await fb.call('wnPlayRoom', { roomId });
  S.room = res.room;
  S.me = res.me;
  S.classGoal = res.classGoal ?? null;
  S.view = 'path';
  render();
  watchRoom();
  maybeCelebrate();
}

// The teacher may close the room at any time (fixed 2026-11-21: a phone kept playing a closed room, its results
// were refused but the student was not told). The path and a running game check the room every 15 s and when
// the page comes back to the front; a closed room stops the game and says so.
const WATCH_MS = 15000;
let watchTimer = null;
function watchRoom() {
  clearInterval(watchTimer);
  watchTimer = setInterval(checkRoom, WATCH_MS);
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && S.room) checkRoom(); });

async function checkRoom() {
  if (!S.room || S.room.status !== 'open') return S.room?.status === 'open';
  try {
    const res = await fb.call('wnPlayRoom', { roomId: S.room.id });
    S.room.status = res.room.status;
    S.me = res.me;
    S.classGoal = res.classGoal ?? null;
  } catch { return true; } // offline for a moment: keep playing, the result is checked when it is sent
  if (S.room.status !== 'open') { roomClosed(); return false; }
  if (S.view === 'path') render(); // fresh stars (e.g. the same student on another device)
  maybeCelebrate(); // someone else's stars may have just reached the class goal
  return true;
}

function roomClosed(text = 'Your teacher closed the room. Your stars are saved.') {
  clearInterval(watchTimer);
  S.room.status = 'closed';
  S.closedNote = text;
  S.view = 'path';
  render();
  window.scrollTo(0, 0);
}

async function join(e) {
  e.preventDefault();
  const code = normalizeCode(e.target.code.value);
  const nick = checkNickname(e.target.nickname.value);
  S.code = e.target.code.value; S.nickname = e.target.nickname.value;
  if (!code) { S.error = 'The code has 6 letters and numbers.'; render(); return; }
  if (!nick.ok) { S.error = REASONS[nick.reason]; render(); return; }
  S.busy = true; S.error = ''; render();
  try {
    await ensureUser();
    const res = await fb.call('wnJoinRoom', { code, nickname: nick.nickname, ...csFor(code) });
    store.set(code, res.roomId);
    S.code = code;
    await openRoom(res.roomId);
  } catch (err) {
    S.error = reasonText(err);
  }
  S.busy = false;
  render();
}

// ---------------------------------------------------------------------------------------------------
function render() {
  if (S.view !== 'game' && S.game?.mounted) { S.game.mounted.destroy(); S.game = null; }
  const views = { loading, join: joinView, path: pathView, game: gameView };
  $app.replaceChildren(...[views[S.view]()].flat().filter(Boolean));
}

const loading = () => h('div', { class: 'p-center' }, h('img', { src: LOGO, alt: 'WordNerd', class: 'p-logo pulse' }));
const errorLine = () => (S.error ? h('p', { class: 'msg msg-error', role: 'alert' }, S.error) : null);

function joinView() {
  return h('div', { class: 'p-center' },
    h('img', { src: LOGO, alt: 'WordNerd', class: 'p-logo' }),
    h('form', { class: 'p-card', onsubmit: join, novalidate: true },
      h('h1', {}, 'Join the game'),
      errorLine(),
      h('label', { class: 'p-field' }, 'Code from your teacher',
        h('input', { name: 'code', value: S.code, autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', inputmode: 'text', maxlength: 9, class: 'p-code', placeholder: 'ABC 234' })),
      h('label', { class: 'p-field' }, 'Your nickname',
        h('input', { name: 'nickname', value: S.nickname, autocomplete: 'nickname', maxlength: ROOM_LIMITS.nickname.max, placeholder: 'e.g. Zsofi K.' })),
      h('p', { class: 'p-hint' }, 'No account, no e-mail: your teacher sees only this nickname.'),
      h('button', { class: 'btn btn-primary btn-wide', disabled: S.busy }, S.busy ? 'Joining…' : 'Join')));
}

// The class goal (2026-11-25): one bar with the class total; nobody else's stars.
function classGoalBar() {
  const g = S.classGoal;
  if (!g || !g.goal) return null;
  const pct = Math.min(100, Math.round((g.stars / g.goal) * 100));
  return h('section',{ class: `goal${g.reached ? ' is-reached' : ''}`, 'aria-label': 'Class goal' },
    h('div', { class: 'goal-head' },
      h('span', { class: 'goal-title' }, g.reached ? 'Class goal reached!' : 'Class goal'),
      h('span', { class: 'goal-count' }, starRow(1, 1, 16), ` ${g.stars} / ${g.goal}`)),
    h('div', { class: 'goal-track', role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': g.goal, 'aria-valuenow': Math.min(g.stars, g.goal) },
      h('div', { class: 'goal-fill', style: { width: `${pct}%` } })),
    h('p', { class: 'goal-note' }, g.reached
      ? 'Well done, everyone! Keep playing: every star still counts.'
      : `Collect stars together: the class needs ${g.goal - g.stars} more.`));
}

// The celebration (2026-12-02, András): when the class reaches its goal, every phone stops for a moment, whatever
// it is doing: a full-screen "Hurray" with the teacher's message, then the student plays on where they were. The
// room is checked every 15 s (watchRoom), so all phones see it within about 15 s. Once per room on this device.
let $cheer = null;
function maybeCelebrate() {
  const g = S.classGoal;
  if (!g?.reached || $cheer || !S.room) return;
  const key = `wn.goal.${S.room.id}`;
  try { if (localStorage.getItem(key) === '1') return; localStorage.setItem(key, '1'); } catch { /* private mode: show it */ }
  const running = S.view === 'game' && S.game && !S.game.finished ? S.game : null;
  const pausedAt = performance.now();
  running?.mounted?.pause?.();
  const before = document.activeElement;
  // a game that listens to the whole page (Hangman's keyboard) must not get the keys meant for this screen
  const keys = (e) => { if (!$cheer?.contains(e.target)) { e.stopPropagation(); e.preventDefault(); } };
  window.addEventListener('keydown', keys, true);
  const close = () => {
    window.removeEventListener('keydown', keys, true);
    $cheer?.remove(); $cheer = null;
    if (running && S.game === running) {
      running.pausedMs += performance.now() - pausedAt;
      running.mounted?.resume?.();
      if (!running.mounted?.resume) before?.focus?.();
    }
    if (S.view === 'path') render();
  };
  const btn = h('button', { type: 'button', class: 'btn btn-primary btn-wide', onclick: close }, S.view === 'game' ? 'Keep playing' : 'Back to the games');
  $cheer = h('div', { class: 'cheer', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'cheer-title', onkeydown: (e) => { if (e.key === 'Escape') close(); } },
    confetti(),
    h('div', { class: 'cheer-card' },
      h('div', { class: 'cheer-stars', 'aria-hidden': 'true' }, starRow(3, 3, 44)),
      h('h2', { id: 'cheer-title', class: 'cheer-title' }, 'Hurray! You did it!'),
      h('p', { class: 'cheer-sub' }, `Your class collected ${g.stars} stars together and reached the goal.`),
      g.message ? h('blockquote', { class: 'cheer-msg' }, h('span', { class: 'cheer-from' }, 'Your teacher says'), g.message) : null,
      btn));
  document.body.append($cheer);
  btn.focus();
}

function confetti() {
  const colors = ['#f8b856', '#72d90a', '#3a8fd6', '#e2702b', '#fcf4e7'];
  return h('div', { class: 'confetti', 'aria-hidden': 'true' }, Array.from({ length: 36 }, (_, i) => h('span', {
    style: { left: `${(i * 37) % 100}%`, background: colors[i % colors.length], '--d': `${(i % 9) * 0.12}s`, '--x': `${((i * 53) % 60) - 30}px` },
  })));
}

function pathView() {
  const { room, me } = S;
  const p = me.path;
  const closed = room.status !== 'open';
  return [
    h('header', { class: 'p-top' },
      h('img', { src: LOGO, alt: 'WordNerd', class: 'p-logo-small' }),
      h('div', { class: 'p-who' }, h('span', { class: 'p-nick' }, me.nickname), h('span', { class: 'p-total' }, starRow(1, 1, 16), ` ${p.stars} / ${p.maxStars}`))),
    h('main', { class: 'p-main' },
      h('h1', { class: 'p-title' }, room.title),
      classGoalBar(),
      closed ? h('p', { class: 'msg msg-error', role: 'alert' }, S.closedNote ?? 'This room is closed. You can still see your stars.') : h('p', { class: 'p-hint' }, `${p.done} of ${p.games.length} games done. Play them in any order. You can play again to get more stars.`),
      errorLine(),
      h('ol', { class: 'path' }, p.games.map((g) => h('li', { class: `stop${g.done ? ' is-done' : ''}` },
        h('button', { type: 'button', class: 'stop-btn', disabled: closed || S.busy, onclick: () => playGame(g.index) },
          h('span', { class: 'stop-num' }, g.index + 1),
          h('span', { class: 'stop-body' }, h('span', { class: 'stop-name' }, g.title), starRow(g.stars, 3, 20)),
          h('span', { class: 'stop-go' }, closed ? '' : g.done ? 'Play again' : 'Play')))))),
  ];
}

// ---------------------------------------------------------------------------------------------------
async function playGame(index) {
  // ask the server first: the teacher may have closed the room since the path was shown
  S.busy = true; render();
  const open = await checkRoom();
  S.busy = false;
  if (!open) return;
  const g = S.room.games[index];
  const puzzle = buildPuzzle(g, index);
  S.error = '';
  if (!puzzle.ok) { S.error = 'This game cannot start. Tell your teacher.'; render(); return; }
  S.game?.mounted?.destroy(); // "Play again": stop the timers of the previous round
  S.game = { index, startedAt: performance.now(), pausedMs: 0, mounted: null, finished: null };
  S.game.mounted = UI[g.type].render(puzzle, { lang: S.room.listSnapshot.targetLang, onFinish: (r) => finish(index, r) });
  S.view = 'game';
  render();
  window.scrollTo(0, 0);
}

// Every start and every "Play again" gets its own mix of words and layout (2026-12-02): neighbours do not work on
// the same puzzle, and a replay is fresh practice. The room was checked with its own seed when it was opened; a
// rare mix that cannot be built (e.g. no hidden word fits the crossword) is retried, then the room's seed is used.
function attemptKey() {
  const b = new Uint32Array(2);
  crypto.getRandomValues(b);
  return `${b[0].toString(36)}${b[1].toString(36)}`;
}
function buildPuzzle(g, index) {
  for (let i = 0; i < 5; i += 1) {
    const p = generateGame(g.type, S.room.listSnapshot, g.settings, attemptSeed(S.room.seed, index, attemptKey()));
    if (p.ok) return p;
  }
  return generateGame(g.type, S.room.listSnapshot, g.settings, gameSeed(S.room.seed, index));
}

async function finish(index, r) {
  if (!S.game || S.game.index !== index || S.game.finished) return;
  const timeMs = Math.max(0, Math.round(performance.now() - S.game.startedAt - (S.game.pausedMs ?? 0)));
  S.game.finished = { sending: true };
  renderFinish();
  try {
    const res = await fb.call('wnSubmitResult', { roomId: S.room.id, index, result: { ...r, timeMs }, ...csFor(normalizeCode(S.code)) });
    S.me.results[index] = res.best;
    S.me.path = res.path;
    S.classGoal = res.classGoal ?? S.classGoal;
    S.game.finished = { stars: res.stars, best: res.best.stars, attempts: res.best.attempts };
  } catch (err) {
    if (err.reason === 'room-closed') { roomClosed('Your teacher closed the room, so this last result could not be saved. Your earlier stars are kept.'); return; }
    S.game.finished = { error: reasonText(err), retry: () => { S.game.finished = null; finish(index, r); } };
  }
  renderFinish();
  maybeCelebrate(); // this result may be the one that reached the class goal
}

let $finish = null;
function renderFinish() {
  if (!$finish) return;
  const f = S.game?.finished;
  if (!f) { $finish.hidden = true; return; }
  $finish.hidden = false;
  if (f.sending) { $finish.replaceChildren(h('p', { class: 'p-hint' }, 'Saving your result…')); return; }
  if (f.error) {
    $finish.replaceChildren(h('p', { class: 'msg msg-error' }, f.error), h('button', { type: 'button', class: 'btn', onclick: f.retry }, 'Try again'));
    return;
  }
  const better = f.best > f.stars;
  $finish.replaceChildren(...[
    h('div', { class: 'finish-stars' }, starRow(f.stars, 3, 46)),
    h('p', { class: 'finish-line' }, f.stars === 3 ? 'Perfect!' : f.stars === 2 ? 'Great job!' : f.stars === 1 ? 'Well done!' : 'Keep practising!'),
    better ? h('p', { class: 'p-hint' }, `Your best in this game: ${f.best} stars.`) : null,
    S.classGoal?.goal ? h('p', { class: 'p-hint' }, S.classGoal.reached ? 'Your class reached its goal!' : `Class goal: ${S.classGoal.stars} of ${S.classGoal.goal} stars together.`) : null,
    h('p', { class: 'finish-actions' },
      h('button', { type: 'button', class: 'btn', onclick: () => playGame(S.game.index) }, 'Play again'),
      h('button', { type: 'button', class: 'btn btn-primary', onclick: backToPath }, 'Back to the path')),
  ].filter(Boolean)); // replaceChildren would print a null as text
  $finish.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

function backToPath() {
  S.view = 'path';
  render();
  window.scrollTo(0, 0);
}

function gameView() {
  const g = S.room.games[S.game.index];
  $finish = h('section', { class: 'finish', hidden: true, 'aria-live': 'polite' });
  return [
    h('header', { class: 'p-top' },
      h('button', { type: 'button', class: 'p-back', onclick: () => { if (!S.game.finished && !confirm('Leave this game? Your progress in it is lost.')) return; backToPath(); } }, '← Path'),
      h('span', { class: 'p-game-title' }, GAMES[g.type].meta.title),
      h('span', { class: 'p-nick' }, S.me.nickname)),
    h('main', { class: 'p-main p-game' }, S.game.mounted.el, $finish),
  ];
}

render();
start();
