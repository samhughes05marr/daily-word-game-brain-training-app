/**
 * Cloud saves when Lexathlon runs as a Claude artifact.
 *
 * The artifact viewer may not keep localStorage between visits, so progress also lives in the
 * artifact's per-person database: `data/users/<id>/profile` plus one document per played day,
 * private to the player. Outside Claude (a plain browser or the installed PWA) this module does
 * nothing and localStorage remains the store.
 *
 * Safety rules: nothing is written before the cloud copy has been read in full; the two copies
 * are merged (never overwritten) so no completed day is lost; each document is written only
 * when its content changed, one write at a time.
 */
import { useEffect, useState } from 'preact/hooks';
import { getState, mergeIn, subscribe } from './store';
import { joinSave, splitSave, stableJSON } from './merge';

export type CloudStatus =
  | 'local' // not inside Claude: saved in this browser
  | 'connecting'
  | 'synced' // saved to the player's Claude account
  | 'saving'
  | 'offline' // the store can't be reached right now; retrying
  | 'readonly' // signed in, but this share level can't save
  | 'unavailable'; // inside Claude but no account store (signed out)

/* minimal shapes of the platform API we use */
interface Snap {
  id: string;
  exists: boolean;
  data(): Record<string, unknown> | undefined;
}
interface QuerySnap {
  docs: Snap[];
  metadata: { fromCache: boolean };
}
interface DocRef {
  set(d: Record<string, unknown>): Promise<void>;
  delete(): Promise<void>;
}
interface ColRef {
  doc(id: string): DocRef;
  onSnapshot(next: (s: QuerySnap) => void, err?: (e: { code: string }) => void): () => void;
}
interface Host {
  use(name: string): Promise<unknown>;
}

let status: CloudStatus = 'local';
const statusListeners = new Set<(s: CloudStatus) => void>();
function setStatus(s: CloudStatus) {
  if (s === status) return;
  status = s;
  statusListeners.forEach((l) => l(s));
}
export const cloudStatus = () => status;
export function useCloudStatus(): CloudStatus {
  const [s, set] = useState(status);
  useEffect(() => {
    set(status);
    statusListeners.add(set);
    return () => void statusListeners.delete(set);
  }, []);
  return s;
}

let gateResolve: () => void = () => {};
const gate = new Promise<void>((r) => (gateResolve = r));
/** Resolves once the cloud copy has arrived (or there is none to wait for), capped at `ms`. */
export const cloudSettled = (ms: number) => Promise.race([gate, new Promise<void>((r) => setTimeout(r, ms))]);

const host = (): Host | null => {
  const c = (globalThis as unknown as { claude?: Host }).claude;
  return c && typeof c.use === 'function' ? c : null;
};

let col: ColRef | null = null;
let loaded = false; // a full (non-cache) read has landed: writes are allowed
const remote = new Map<string, string>(); // doc id -> content the server holds
const inflight = new Set<string>();
let timer: ReturnType<typeof setTimeout> | null = null;
let failures = 0;

function schedule(ms = 600) {
  if (!loaded || !col || status === 'readonly') return;
  if (timer) clearTimeout(timer);
  timer = setTimeout(syncNow, ms);
}

function syncNow() {
  timer = null;
  if (!loaded || !col) return;
  const docs = splitSave(getState());
  const want = new Map(Object.entries(docs).map(([id, body]) => [id, stableJSON(body)]));
  const jobs: Array<[string, Promise<void>, string | null]> = [];
  for (const [id, json] of want) {
    if (remote.get(id) === json || inflight.has(id)) continue;
    jobs.push([id, col.doc(id).set(JSON.parse(json)), json]);
  }
  // a day document the merged state no longer has was cleared by a reset
  for (const id of remote.keys()) {
    if (!want.has(id) && id.startsWith('day-') && !inflight.has(id)) jobs.push([id, col.doc(id).delete(), null]);
  }
  if (!jobs.length) return;
  setStatus('saving');
  for (const [id, p, json] of jobs) {
    inflight.add(id);
    p.then(
      () => {
        if (json === null) remote.delete(id);
        else remote.set(id, json);
        failures = 0;
      },
      (e: { code?: string }) => {
        failures++;
        if (e?.code === 'invalid_argument' && failures > 2) setStatus('readonly');
        else if (e?.code === 'quota_exceeded') setStatus('offline');
      },
    ).finally(() => {
      inflight.delete(id);
      if (inflight.size) return;
      if (status === 'readonly') return;
      const pending = [...want.keys()].some((k) => remote.get(k) !== stableJSON(splitSave(getState())[k]));
      if (failures) {
        setStatus('offline');
        schedule(Math.min(30_000, 2000 * 2 ** Math.min(failures, 4)));
      } else if (pending) schedule(300);
      else setStatus('synced');
    });
  }
}

export async function startCloud() {
  // the host object is injected by the viewer; give it a moment in case it lands after us
  let c = host();
  for (let i = 0; !c && i < 3; i++) {
    await new Promise((r) => setTimeout(r, 150));
    c = host();
  }
  if (!c) {
    setStatus('local');
    gateResolve();
    return;
  }
  setStatus('connecting');
  try {
    const [db, user] = (await Promise.all([c.use('db'), c.use('user')])) as [{ collection(p: string): ColRef } | null, { id(): Promise<string | null> } | null];
    const uid = db && user ? await user.id() : null;
    if (!db || !uid) {
      setStatus('unavailable');
      gateResolve();
      return;
    }
    col = db.collection(`data/users/${uid}`);
  } catch {
    setStatus('unavailable');
    gateResolve();
    return;
  }

  const slow = setTimeout(() => {
    if (!loaded) setStatus('offline');
    gateResolve();
  }, 10_000);

  col.onSnapshot(
    (snap) => {
      const docs: Record<string, Record<string, unknown>> = {};
      for (const d of snap.docs) {
        const body = d.exists ? d.data() : undefined;
        if (!body) continue;
        docs[d.id] = body;
      }
      if (!snap.metadata.fromCache) {
        remote.clear();
        for (const [id, body] of Object.entries(docs)) remote.set(id, stableJSON(body));
      }
      const fromCloud = joinSave(docs);
      if (fromCloud) mergeIn(fromCloud);
      if (!snap.metadata.fromCache && !loaded) {
        loaded = true;
        clearTimeout(slow);
        setStatus('synced');
      }
      if (loaded || fromCloud) gateResolve();
      schedule(loaded ? 200 : 600);
    },
    () => {
      clearTimeout(slow);
      setStatus('offline');
      gateResolve();
    },
  );

  subscribe(() => schedule());
  const flush = () => {
    if (timer) {
      clearTimeout(timer);
      syncNow();
    }
  };
  addEventListener('pagehide', flush);
  document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && flush());
}
