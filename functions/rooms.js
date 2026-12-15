// Rooms (F4). Only these functions touch wnRooms and wnCodes (no client rules needed; the Hubbaloo pattern).
// Teacher:  wnCreateRoom { listId, games, title?, classGoal? { percent, message? } } -> { roomId, code }
//           wnListRooms -> { rooms: [summary] }
//           wnGetRoom { roomId } -> { room, players }      (a closed room needs the Hub pass: History)
//           wnCloseRoom { roomId } -> { ok }
//           wnDeleteRoom { roomId } -> { ok }               (the room with its players, nickname locks and code)
// Student (anonymous): wnJoinRoom { code, nickname } -> { roomId, nickname }
//           wnPlayRoom { roomId } -> { room, me, classGoal }      (classGoal: the class total only, or null)
//           wnSubmitResult { roomId, index, result } -> { best, path, classGoal }
import { randomBytes } from 'node:crypto';
import { rememberToken, reportResult } from './engines/hub/cs-report.js';
import { FieldValue } from 'firebase-admin/firestore';
import { fs, fail, caller, teacher } from './common.js';
import { APP } from './config.js';
import { LISTS } from './analyze.js';
import { hasAccess } from './engines/hub/entitlements.js';
import {
  ROOM_LIMITS, ROOM_MS, codeFromBytes, normalizeCode, checkNickname, checkRoomGames, listSnapshot,
  checkResult, mergeResult, pathSummary, isOpen, cleanupAction, RETENTION_MS,
  checkClassGoal, classProgress, classStarsDelta,
} from './engines/rooms/rooms.js';

export const ROOMS = 'wnRooms';
export const CODES = 'wnCodes';
const roomRef = (id) => fs().collection(ROOMS).doc(id);
const idOf = (v, what = 'roomId') => (typeof v === 'string' && /^[A-Za-z0-9]{10,40}$/.test(v) ? v : fail('invalid-argument', what));
const titleOf = (t) => (typeof t === 'string' ? t.replace(/\s+/g, ' ').trim().slice(0, ROOM_LIMITS.titleChars) : '');

async function ownRoom(uid, id) {
  const snap = await roomRef(id).get();
  if (!snap.exists || snap.get('ownerUid') !== uid) fail('not-found', 'room');
  return snap;
}

const statusOf = (room, now) => (isOpen(room, now) ? 'open' : 'closed');

const summary = (id, r, now) => ({
  id, code: r.code, title: r.title, listTitle: r.listSnapshot?.title ?? '', status: statusOf(r, now),
  games: r.games.length, players: r.playerCount ?? 0, createdAt: r.createdAt, expiresAt: r.expiresAt, closedAt: r.closedAt ?? null,
  classGoal: classProgress(r),
});

async function hubPass(uid) {
  const user = (await fs().doc(`users/${uid}`).get()).data();
  return hasAccess(user?.entitlements, APP);
}

// ---------------------------------------------------------------------------------------------------
// teacher

export async function createRoom(req) {
  const uid = teacher(req);
  const listId = idOf(req.data?.listId, 'listId');
  const listSnap = await fs().collection(LISTS).doc(listId).get();
  if (!listSnap.exists || listSnap.get('ownerUid') !== uid) fail('not-found', 'list');
  const list = listSnap.data();
  const seed = randomBytes(8).toString('hex');
  const check = checkRoomGames(list, req.data?.games, seed);
  if (!check.ok) fail('invalid-argument', check.reason, check.type ? { type: check.type } : {});
  const classGoal = checkClassGoal(req.data?.classGoal);
  if (classGoal === undefined) fail('invalid-argument', 'class-goal');
  const now = Date.now();
  const ref = fs().collection(ROOMS).doc();
  const room = {
    ownerUid: uid, listId, title: titleOf(req.data?.title) || list.title, listSnapshot: listSnapshot(list),
    games: check.games, seed, status: 'open', playerCount: 0, createdAt: now, expiresAt: now + ROOM_MS,
    classGoal, classStars: 0,
  };
  // a free code: a code doc whose room is closed or expired may be taken over
  for (let attempt = 0; attempt < 12; attempt++) {
    const code = codeFromBytes(randomBytes(6));
    const done = await fs().runTransaction(async (tx) => {
      const codeRef = fs().collection(CODES).doc(code);
      const c = await tx.get(codeRef);
      if (c.exists && c.get('expiresAt') > now && c.get('open') !== false) return false;
      tx.set(codeRef, { roomId: ref.id, expiresAt: room.expiresAt, open: true });
      tx.set(ref, { ...room, code });
      return true;
    });
    if (done) return { roomId: ref.id, code };
  }
  fail('resource-exhausted', 'no-code');
}

export async function listRooms(req) {
  const uid = teacher(req);
  const now = Date.now();
  const [snap, pass] = await Promise.all([fs().collection(ROOMS).where('ownerUid', '==', uid).limit(500).get(), hubPass(uid)]);
  const rooms = snap.docs.map((d) => summary(d.id, d.data(), now)).sort((a, b) => b.createdAt - a.createdAt);
  return { rooms, hubPass: pass };
}

export async function getRoom(req) {
  const uid = teacher(req);
  const snap = await ownRoom(uid, idOf(req.data?.roomId));
  const r = snap.data();
  const now = Date.now();
  // the History (played rooms after they closed) belongs to the Hub pass (SPEC 7)
  if (statusOf(r, now) === 'closed' && !(await hubPass(uid))) fail('permission-denied', 'hub-pass');
  const players = (await snap.ref.collection('players').get()).docs.map((d) => {
    const p = d.data();
    return { nickname: p.nickname, joinedAt: p.joinedAt, results: p.results ?? {}, path: pathSummary(r, p.results ?? {}) };
  }).sort((a, b) => a.joinedAt - b.joinedAt);
  const { ownerUid, seed, ...room } = r;
  return { room: { id: snap.id, ...room, status: statusOf(r, now), classProgress: classProgress(r) }, players };
}

export async function closeRoom(req) {
  const uid = teacher(req);
  const snap = await ownRoom(uid, idOf(req.data?.roomId));
  const now = Date.now();
  await fs().runTransaction(async (tx) => {
    const codeRef = fs().collection(CODES).doc(snap.get('code'));
    const c = await tx.get(codeRef);
    tx.update(snap.ref, { status: 'closed', closedAt: now });
    if (c.exists && c.get('roomId') === snap.id) tx.update(codeRef, { open: false });
  });
  return { ok: true };
}

// The teacher deletes a room (open or closed) for good: the room, its players and nickname locks, and its code.
// No Hub pass needed: a teacher may always delete their own data (GDPR).
export async function deleteOwnRoom(req) {
  const uid = teacher(req);
  const snap = await ownRoom(uid, idOf(req.data?.roomId));
  await deleteRoom(snap.ref, snap.get('code'));
  return { ok: true };
}

// ---------------------------------------------------------------------------------------------------
// students (anonymous accounts; a signed-in teacher may join too, to try a room)

export async function joinRoom(req) {
  const uid = caller(req);
  const code = normalizeCode(req.data?.code) ?? fail('invalid-argument', 'code');
  const nick = checkNickname(req.data?.nickname);
  if (!nick.ok) fail('invalid-argument', nick.reason);
  const now = Date.now();
  const codeSnap = await fs().collection(CODES).doc(code).get();
  if (!codeSnap.exists) fail('not-found', 'code');
  const roomId = codeSnap.get('roomId');
  // Challenge Sheet (its SPEC 7.3): a student who came from a challenge sheet brings a token; the player keeps it
  // and the room reports "done" once every game has a result. A wrong token changes nothing.
  const csToken = req.data?.csToken ? await rememberToken(fs(), req.data.csToken, 'wordnerd', roomId) : null;
  return fs().runTransaction(async (tx) => {
    const ref = roomRef(roomId);
    const room = await tx.get(ref);
    if (!room.exists || !isOpen(room.data(), now)) fail('failed-precondition', 'room-closed');
    const playerRef = ref.collection('players').doc(uid);
    const me = await tx.get(playerRef);
    if (me.exists) { // same device: back in
      if (csToken && !me.get('csToken')) tx.update(playerRef, { csToken });
      return { roomId, nickname: me.get('nickname'), rejoined: true };
    }
    if ((room.get('playerCount') ?? 0) >= ROOM_LIMITS.maxPlayers) fail('resource-exhausted', 'room-full');
    const nameRef = ref.collection('names').doc(nick.key);
    if ((await tx.get(nameRef)).exists) fail('already-exists', 'nickname-taken');
    tx.set(nameRef, { uid });
    tx.set(playerRef, { nickname: nick.nickname, key: nick.key, joinedAt: now, results: {}, ...(csToken ? { csToken } : {}) });
    tx.update(ref, { playerCount: FieldValue.increment(1) });
    return { roomId, nickname: nick.nickname, rejoined: false };
  });
}

export async function playRoom(req) {
  const uid = caller(req);
  const id = idOf(req.data?.roomId);
  const [room, me] = await Promise.all([roomRef(id).get(), roomRef(id).collection('players').doc(uid).get()]);
  if (!room.exists || !me.exists) fail('not-found', 'player');
  const r = room.data();
  return {
    room: { id, title: r.title, listSnapshot: r.listSnapshot, games: r.games, seed: r.seed, status: statusOf(r, Date.now()), expiresAt: r.expiresAt },
    me: { nickname: me.get('nickname'), results: me.get('results') ?? {}, path: pathSummary(r, me.get('results') ?? {}) },
    classGoal: classProgress(r),
  };
}

export async function submitResult(req) {
  const uid = caller(req);
  const id = idOf(req.data?.roomId);
  const index = Number(req.data?.index);
  const now = Date.now();
  const csToken = req.data?.csToken ? await rememberToken(fs(), req.data.csToken, 'wordnerd', id) : null;
  let report = null; // Challenge Sheet: "done" once, when every game of the room has a result
  const out = await fs().runTransaction(async (tx) => {
    const ref = roomRef(id);
    const playerRef = ref.collection('players').doc(uid);
    const [room, me] = await Promise.all([tx.get(ref), tx.get(playerRef)]);
    if (!room.exists || !me.exists) fail('not-found', 'player');
    const r = room.data();
    if (!isOpen(r, now)) fail('failed-precondition', 'room-closed');
    const check = checkResult(r, index, req.data?.result);
    if (!check.ok) fail('invalid-argument', check.reason);
    const results = { ...(me.get('results') ?? {}) };
    const prev = results[index];
    results[index] = mergeResult(prev, check.result, now);
    tx.update(playerRef, { [`results.${index}`]: results[index] });
    const token = me.get('csToken') ?? csToken;
    if (token && !me.get('csReported') && r.games.every((_, i) => results[i])) {
      tx.update(playerRef, { csToken: token, csReported: true });
      report = token;
    }
    // the class total counts each student's best per game once: only an improvement is added
    const delta = r.classGoal ? classStarsDelta(prev, results[index]) : 0;
    if (delta) tx.update(ref, { classStars: FieldValue.increment(delta) });
    const classGoal = classProgress({ ...r, classStars: (r.classStars ?? 0) + delta });
    return { stars: check.result.stars, best: results[index], path: pathSummary(r, results), classGoal };
  });
  if (report) await reportResult(fs(), report, { done: true, percent: 100 });
  return out;
}

// ---------------------------------------------------------------------------------------------------
// daily clean-up (F5): close rooms past their 7 days; delete closed rooms RETENTION_DAYS (30) after closing when
// the owner has no Hub pass, PASS_RETENTION_DAYS (365) after closing with a Hub pass (the History has an upper
// limit too, 2026-12-08). Single-field queries only (no index).

async function deleteRoom(ref, code) {
  const codeRef = fs().collection(CODES).doc(code);
  const c = await codeRef.get();
  if (c.exists && c.get('roomId') === ref.id) await codeRef.delete();
  await fs().recursiveDelete(ref); // the room with its players and nickname locks
}

export async function cleanupRooms(now = Date.now()) {
  let expired = 0;
  let deleted = 0;
  const open = await fs().collection(ROOMS).where('status', '==', 'open').get();
  for (const d of open.docs) {
    if (cleanupAction(d.data(), now, false) !== 'expire') continue;
    const codeRef = fs().collection(CODES).doc(d.get('code'));
    await fs().runTransaction(async (tx) => {
      const c = await tx.get(codeRef);
      tx.update(d.ref, { status: 'closed', closedAt: d.get('expiresAt') });
      if (c.exists && c.get('roomId') === d.id) tx.update(codeRef, { open: false });
    });
    expired++;
  }
  const old = await fs().collection(ROOMS).where('closedAt', '<', now - RETENTION_MS).get();
  const passes = new Map();
  for (const d of old.docs) {
    const owner = d.get('ownerUid');
    if (!passes.has(owner)) passes.set(owner, await hubPass(owner));
    if (cleanupAction(d.data(), now, passes.get(owner)) !== 'delete') continue;
    await deleteRoom(d.ref, d.get('code'));
    deleted++;
  }
  return { expired, deleted };
}

// Emulator only: run the clean-up at a chosen time (for the emulator checks).
export async function devCleanup(req) {
  teacher(req);
  return cleanupRooms(Number(req.data?.now) || Date.now());
}
