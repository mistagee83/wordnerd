// COPY of D:/dev/Edtechhub/shared/cs-report.js (Mr. Andrew's EdTech Hub). Do not edit here: change the Hub's file,
// then run `npm run sync:hub` in this repo.
// Challenge Sheet app connection (Challenge Sheet SPEC 7.2-7.3, 2026-12-15): the shared, dependency-free part for
// the connected apps' functions (Worksheep, WordNerd, Writing Review). Source: the Hub repo (shared/cs-report.js);
// the apps copy it (like sso.js) – change it ONLY here.
// No Firebase import on purpose: the apps use different SDK versions. The caller passes its Admin Firestore.
//
// A student opens an auto-challenge from Challenge Sheet: the link carries `cs=<token>` (32 random bytes,
// base64url). csTokens/{token}: roomId, studentId, challengeId, owner, app, targetId, status (open | done),
// result, createdAt, deleteAt. Challenge Sheet's trigger (csOnTokenResult) turns `result` into XP.
//   rememberToken – when the attempt / play / submission starts: is the token open and for this app and
//                   activity? Then the app stores it on its own document. A wrong token: nothing (no auto XP).
//   reportResult  – the app's function writes the result. Never throws: Challenge Sheet must never break the app.

export const CS_TOKENS = 'csTokens';
export const CS_APPS = Object.freeze(['worksheep', 'wordnerd', 'writing-review']);
const TOKEN_RE = /^[A-Za-z0-9_-]{43}$/;
export const isCsToken = (t) => typeof t === 'string' && TOKEN_RE.test(t);

/** The token, if it is open and belongs to this app and activity; otherwise null. Never throws. */
export async function rememberToken(db, token, app, targetId) {
  if (!isCsToken(token) || !CS_APPS.includes(app) || !targetId) return null;
  try {
    const d = (await db.collection(CS_TOKENS).doc(token).get()).data();
    if (!d || d.status !== 'open' || d.app !== app || d.targetId !== String(targetId)) return null;
    return token;
  } catch {
    return null;
  }
}

const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);
/** { score, max, percent, done } with only the fields that make sense; percent 0-100 (from score/max if missing). */
export function cleanResult(r) {
  const out = {};
  const score = num(r?.score);
  const max = num(r?.max);
  let percent = num(r?.percent);
  if (score != null) out.score = score;
  if (max != null) out.max = max;
  if (percent == null && score != null && max > 0) percent = (score / max) * 100;
  if (percent != null) out.percent = Math.max(0, Math.min(100, Math.round(percent)));
  if (r?.done === true) out.done = true;
  return out;
}

/**
 * Writes the result on the token (`result` with `at`). `best: true` keeps a better earlier result (Worksheep: the
 * best attempt counts). A `done` result closes the token (status done). A deleted token (the room was closed)
 * is not written: the result is lost on purpose (SPEC 7.4). Returns true if written. Never throws.
 */
export async function reportResult(db, token, result, { best = false, now = Date.now() } = {}) {
  if (!isCsToken(token)) return false;
  const ref = db.collection(CS_TOKENS).doc(token);
  try {
    return await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists) return false;
      const r = cleanResult(result);
      if (r.percent == null && !r.done) return false;
      const prev = snap.get('result');
      if (best && prev && (prev.percent ?? 0) >= (r.percent ?? 0)) return false;
      tx.update(ref, { result: { ...r, at: now }, ...(r.done ? { status: 'done' } : {}) });
      return true;
    });
  } catch (err) {
    console.warn('cs-report', err?.message);
    return false;
  }
}
