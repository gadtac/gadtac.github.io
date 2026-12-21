import * as Y from "yjs";
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  runTransaction,
  setDoc,
  type Unsubscribe,
} from "firebase/firestore";
import { db } from "../firebase";

export type CollabCollection = "notebooks" | "localProblems";
export type CollabKind = "notebook" | "list" | "spreadsheet" | "flashcard" | "localProblem";

export type CollabListItem = {
  id: string;
  text: string;
  checked: boolean;
};

export type CollabCard = {
  id: string;
  front: string;
  back: string;
};

export type CollabSnapshot = {
  title: string;
  kind: CollabKind;
  pages: string[];
  items: CollabListItem[];
  cards: CollabCard[];
  grid: string[][];
  notice: string;
};

export type CollabPeer = {
  uid: string;
  name: string;
  color: string;
  pageIndex: number;
  updatedAt: number;
};

const PEER_STALE_MS = 35000;
const HEARTBEAT_MS = 12000;
const COMPACT_AFTER = 40;
const MAX_UPDATE_CHARS = 900000;
const LOCAL_ORIGIN = "local";
const REMOTE_ORIGIN = "remote";
const SEED_ORIGIN = "seed";

const PEER_COLORS = ["#1d9bf0", "#2ecc71", "#e67e22", "#ec4899", "#a855f7", "#f1c40f", "#1abc9c"];

export function collabColor(uid: string) {
  let hash = 0;
  for (let index = 0; index < uid.length; index += 1) {
    hash = (hash * 31 + uid.charCodeAt(index)) >>> 0;
  }
  return PEER_COLORS[hash % PEER_COLORS.length];
}

export function collabSnapshotsEqual(left: CollabSnapshot, right: CollabSnapshot) {
  return JSON.stringify(left) === JSON.stringify(right);
}

function bytesToBase64(bytes: Uint8Array) {
  let binary = "";
  const chunk = 0x8000;
  for (let index = 0; index < bytes.length; index += chunk) {
    binary += String.fromCharCode(...bytes.subarray(index, index + chunk));
  }
  return btoa(binary);
}

function base64ToBytes(value: string) {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}

function replaceYText(text: Y.Text, next: string) {
  const prev = text.toString();
  if (prev === next) return;
  let start = 0;
  while (start < prev.length && start < next.length && prev[start] === next[start]) start += 1;
  let endPrev = prev.length;
  let endNext = next.length;
  while (endPrev > start && endNext > start && prev[endPrev - 1] === next[endNext - 1]) {
    endPrev -= 1;
    endNext -= 1;
  }
  if (endPrev > start) text.delete(start, endPrev - start);
  if (endNext > start) text.insert(start, next.slice(start, endNext));
}

function yText(parent: Y.Map<unknown>, key: string) {
  const current = parent.get(key);
  if (current instanceof Y.Text) return current;
  const created = new Y.Text();
  parent.set(key, created);
  return created;
}

function pagesOf(doc: Y.Doc) {
  return doc.getArray<Y.Text>("pages");
}

function itemsOf(doc: Y.Doc) {
  return doc.getArray<Y.Map<unknown>>("items");
}

function cardsOf(doc: Y.Doc) {
  return doc.getArray<Y.Map<unknown>>("cards");
}

function gridOf(doc: Y.Doc) {
  return doc.getMap<Y.Text>("grid");
}

function metaOf(doc: Y.Doc) {
  return doc.getMap<unknown>("meta");
}

function titleOf(doc: Y.Doc) {
  return doc.getText("title");
}

function noticeOf(doc: Y.Doc) {
  return doc.getText("notice");
}

function ensurePage(pages: Y.Array<Y.Text>, index: number, value: string) {
  while (pages.length <= index) {
    const text = new Y.Text();
    pages.push([text]);
  }
  const page = pages.get(index);
  if (page instanceof Y.Text) {
    replaceYText(page, value);
    return;
  }
  const text = new Y.Text();
  text.insert(0, value);
  pages.delete(index, 1);
  pages.insert(index, [text]);
}

function syncPages(doc: Y.Doc, pages: string[]) {
  const next = pages.length > 0 ? pages : [""];
  const yPages = pagesOf(doc);
  while (yPages.length > next.length) yPages.delete(yPages.length - 1, 1);
  next.forEach((page, index) => ensurePage(yPages, index, page));
}

function findMapById(list: Y.Array<Y.Map<unknown>>, id: string) {
  for (let index = 0; index < list.length; index += 1) {
    const entry = list.get(index);
    if (entry instanceof Y.Map && entry.get("id") === id) return { entry, index };
  }
  return null;
}

function syncItems(doc: Y.Doc, items: CollabListItem[]) {
  const list = itemsOf(doc);
  const keep = new Set(items.map((item) => item.id));
  for (let index = list.length - 1; index >= 0; index -= 1) {
    const entry = list.get(index);
    const id = entry instanceof Y.Map ? entry.get("id") : null;
    if (typeof id !== "string" || !keep.has(id)) list.delete(index, 1);
  }
  items.forEach((item, targetIndex) => {
    const found = findMapById(list, item.id);
    let entry = found?.entry;
    if (!entry) {
      entry = new Y.Map<unknown>();
      entry.set("id", item.id);
      entry.set("text", new Y.Text());
      list.insert(Math.min(targetIndex, list.length), [entry]);
    } else if (found && found.index !== targetIndex) {
      list.delete(found.index, 1);
      list.insert(Math.min(targetIndex, list.length), [entry]);
    }
    replaceYText(yText(entry, "text"), item.text);
    if (entry.get("checked") !== item.checked) entry.set("checked", item.checked);
  });
}

function syncCards(doc: Y.Doc, cards: CollabCard[]) {
  const list = cardsOf(doc);
  const keep = new Set(cards.map((card) => card.id));
  for (let index = list.length - 1; index >= 0; index -= 1) {
    const entry = list.get(index);
    const id = entry instanceof Y.Map ? entry.get("id") : null;
    if (typeof id !== "string" || !keep.has(id)) list.delete(index, 1);
  }
  cards.forEach((card, targetIndex) => {
    const found = findMapById(list, card.id);
    let entry = found?.entry;
    if (!entry) {
      entry = new Y.Map<unknown>();
      entry.set("id", card.id);
      entry.set("front", new Y.Text());
      entry.set("back", new Y.Text());
      list.insert(Math.min(targetIndex, list.length), [entry]);
    } else if (found && found.index !== targetIndex) {
      list.delete(found.index, 1);
      list.insert(Math.min(targetIndex, list.length), [entry]);
    }
    replaceYText(yText(entry, "front"), card.front);
    replaceYText(yText(entry, "back"), card.back);
  });
}

function cellKey(row: number, col: number) {
  return `${row}:${col}`;
}

function syncGrid(doc: Y.Doc, grid: string[][]) {
  const rows = Math.max(1, grid.length);
  const cols = Math.max(1, grid[0]?.length ?? 1);
  const meta = metaOf(doc);
  if (meta.get("rows") !== rows) meta.set("rows", rows);
  if (meta.get("cols") !== cols) meta.set("cols", cols);
  const cells = gridOf(doc);
  const keep = new Set<string>();
  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      const key = cellKey(row, col);
      keep.add(key);
      const current = cells.get(key);
      const text = current instanceof Y.Text ? current : new Y.Text();
      if (!(current instanceof Y.Text)) cells.set(key, text);
      replaceYText(text, grid[row]?.[col] ?? "");
    }
  }
  Array.from(cells.keys()).forEach((key) => {
    if (!keep.has(key)) cells.delete(key);
  });
}

export function readCollabSnapshot(doc: Y.Doc, fallbackKind: CollabKind): CollabSnapshot {
  const meta = metaOf(doc);
  const kindValue = meta.get("kind");
  const kind: CollabKind =
    kindValue === "list" ||
    kindValue === "spreadsheet" ||
    kindValue === "flashcard" ||
    kindValue === "localProblem"
      ? kindValue
      : fallbackKind;
  const pages = pagesOf(doc)
    .toArray()
    .map((page) => (page instanceof Y.Text ? page.toString() : ""));
  const items = itemsOf(doc)
    .toArray()
    .flatMap((entry) => {
      if (!(entry instanceof Y.Map)) return [];
      const id = entry.get("id");
      if (typeof id !== "string" || !id) return [];
      const text = entry.get("text");
      return [
        {
          id,
          text: text instanceof Y.Text ? text.toString() : "",
          checked: entry.get("checked") === true,
        },
      ];
    });
  const cards = cardsOf(doc)
    .toArray()
    .flatMap((entry) => {
      if (!(entry instanceof Y.Map)) return [];
      const id = entry.get("id");
      if (typeof id !== "string" || !id) return [];
      const front = entry.get("front");
      const back = entry.get("back");
      return [
        {
          id,
          front: front instanceof Y.Text ? front.toString() : "",
          back: back instanceof Y.Text ? back.toString() : "",
        },
      ];
    });
  const rows = typeof meta.get("rows") === "number" ? Math.max(1, meta.get("rows") as number) : 1;
  const cols = typeof meta.get("cols") === "number" ? Math.max(1, meta.get("cols") as number) : 1;
  const cells = gridOf(doc);
  const grid = Array.from({ length: rows }, (_, row) =>
    Array.from({ length: cols }, (_, col) => {
      const cell = cells.get(cellKey(row, col));
      return cell instanceof Y.Text ? cell.toString() : "";
    }),
  );
  return {
    title: titleOf(doc).toString(),
    kind,
    pages: pages.length > 0 ? pages : [""],
    items,
    cards,
    grid,
    notice: noticeOf(doc).toString(),
  };
}

export function writeCollabSnapshot(doc: Y.Doc, snapshot: CollabSnapshot, origin: unknown) {
  doc.transact(() => {
    replaceYText(titleOf(doc), snapshot.title);
    replaceYText(noticeOf(doc), snapshot.notice);
    const meta = metaOf(doc);
    if (meta.get("kind") !== snapshot.kind) meta.set("kind", snapshot.kind);
    syncPages(doc, snapshot.pages);
    syncItems(doc, snapshot.items);
    syncCards(doc, snapshot.cards);
    syncGrid(doc, snapshot.grid);
  }, origin);
}

function snapshotIsBlank(snapshot: CollabSnapshot) {
  return (
    !snapshot.title.trim() &&
    !snapshot.notice.trim() &&
    snapshot.pages.every((page) => !page.trim()) &&
    snapshot.items.length === 0 &&
    snapshot.cards.length === 0 &&
    snapshot.grid.every((row) => row.every((cell) => !cell.trim()))
  );
}

function yDocIsBlank(doc: Y.Doc, kind: CollabKind) {
  return snapshotIsBlank(readCollabSnapshot(doc, kind));
}

function applyEncodedUpdate(doc: Y.Doc, encoded: unknown) {
  if (typeof encoded !== "string" || !encoded) return;
  try {
    Y.applyUpdate(doc, base64ToBytes(encoded), REMOTE_ORIGIN);
  } catch (error) {
    console.error("Could not apply a collaborative update:", error);
  }
}

export type DocumentCollabSession = {
  ready: Promise<void>;
  publish: (snapshot: CollabSnapshot) => void;
  setPageIndex: (pageIndex: number) => void;
  destroy: () => void;
};

export function connectDocumentCollab(options: {
  collectionName: CollabCollection;
  documentId: string;
  uid: string;
  name: string;
  seed: CollabSnapshot;
  onRemote: (snapshot: CollabSnapshot) => void;
  onPeers: (peers: CollabPeer[]) => void;
}): DocumentCollabSession {
  const { collectionName, documentId, uid, name, seed, onRemote, onPeers } = options;
  const ydoc = new Y.Doc();
  const color = collabColor(uid);
  const metaRef = doc(db, collectionName, documentId, "collab", "meta");
  const snapshotRef = doc(db, collectionName, documentId, "collab", "snapshot");
  const updatesRef = collection(db, collectionName, documentId, "collabUpdates");
  const presenceRef = collection(db, collectionName, documentId, "collabPresence");
  const ownPresenceRef = doc(db, collectionName, documentId, "collabPresence", uid);

  let destroyed = false;
  let ready = false;
  let applyingRemote = false;
  let pageIndex = 0;
  let pendingPublish: CollabSnapshot | null = null;
  let writeChain = Promise.resolve();
  let pendingWrites = 0;
  const seenUpdates = new Set<string>();
  const unsubscribers: Unsubscribe[] = [];

  const emitRemote = () => {
    if (destroyed) return;
    onRemote(readCollabSnapshot(ydoc, seed.kind));
  };

  const enqueueWrite = (update: Uint8Array) => {
    if (destroyed || update.length === 0) return;
    const encoded = bytesToBase64(update);
    if (!encoded || encoded.length > MAX_UPDATE_CHARS) return;
    pendingWrites += 1;
    writeChain = writeChain
      .then(async () => {
        if (destroyed) return;
        await addDoc(updatesRef, {
          uid,
          update: encoded,
          createdAt: Date.now(),
        });
        if (pendingWrites + seenUpdates.size >= COMPACT_AFTER) {
          await compactUpdates();
        }
      })
      .catch((error: unknown) => {
        console.error("Could not publish a collaborative update:", error);
      })
      .finally(() => {
        pendingWrites = Math.max(0, pendingWrites - 1);
      });
  };

  const compactUpdates = async () => {
    if (destroyed) return;
    const encoded = bytesToBase64(Y.encodeStateAsUpdate(ydoc));
    if (!encoded || encoded.length > MAX_UPDATE_CHARS) return;
    const known = Array.from(seenUpdates);
    await setDoc(snapshotRef, {
      update: encoded,
      updatedAt: Date.now(),
      by: uid,
    });
    await Promise.all(
      known.map((updateId) =>
        deleteDoc(doc(db, collectionName, documentId, "collabUpdates", updateId)).catch(() => undefined),
      ),
    );
  };

  ydoc.on("update", (update: Uint8Array, origin: unknown) => {
    if (destroyed || origin === REMOTE_ORIGIN) return;
    enqueueWrite(update);
    if (origin !== LOCAL_ORIGIN && origin !== SEED_ORIGIN) emitRemote();
  });

  const writePresence = () => {
    if (destroyed) return;
    void setDoc(ownPresenceRef, {
      uid,
      name: name.slice(0, 40) || uid.slice(0, 8),
      color,
      pageIndex,
      updatedAt: Date.now(),
    }).catch((error: unknown) => {
      console.error("Could not publish editor presence:", error);
    });
  };

  const readPeers = (docs: Array<{ id: string; data: () => Record<string, unknown> }>) => {
    const now = Date.now();
    const peers = docs.flatMap((entry) => {
      if (entry.id === uid) return [];
      const data = entry.data();
      const updatedAt = typeof data.updatedAt === "number" ? data.updatedAt : 0;
      if (now - updatedAt > PEER_STALE_MS) return [];
      const peerName = typeof data.name === "string" && data.name.trim() ? data.name.trim() : entry.id.slice(0, 8);
      return [
        {
          uid: entry.id,
          name: peerName.slice(0, 40),
          color: typeof data.color === "string" && data.color ? data.color : collabColor(entry.id),
          pageIndex: typeof data.pageIndex === "number" ? data.pageIndex : 0,
          updatedAt,
        },
      ];
    });
    onPeers(peers);
  };

  const start = async () => {
    const snapshotDoc = await getDoc(snapshotRef);
    if (destroyed) return;
    if (snapshotDoc.exists()) applyEncodedUpdate(ydoc, snapshotDoc.data()?.update);

    const existingUpdates = await getDocs(updatesRef);
    if (destroyed) return;
    existingUpdates.forEach((entry) => {
      seenUpdates.add(entry.id);
      applyEncodedUpdate(ydoc, entry.data()?.update);
    });

    let seededHere = false;
    try {
      seededHere = await runTransaction(db, async (transaction) => {
        const meta = await transaction.get(metaRef);
        if (meta.exists()) return false;
        transaction.set(metaRef, { seeded: true, by: uid, createdAt: Date.now() });
        return true;
      });
    } catch (error) {
      console.error("Could not start collaborative editing:", error);
    }
    if (destroyed) return;

    if (seededHere) {
      writeCollabSnapshot(ydoc, seed, SEED_ORIGIN);
      const encoded = bytesToBase64(Y.encodeStateAsUpdate(ydoc));
      if (encoded && encoded.length <= MAX_UPDATE_CHARS) {
        await setDoc(snapshotRef, {
          update: encoded,
          updatedAt: Date.now(),
          by: uid,
        });
      }
    } else if (yDocIsBlank(ydoc, seed.kind)) {
      for (let attempt = 0; attempt < 12 && yDocIsBlank(ydoc, seed.kind); attempt += 1) {
        await new Promise((resolve) => window.setTimeout(resolve, 150));
        if (destroyed) return;
        const latestSnapshot = await getDoc(snapshotRef);
        if (latestSnapshot.exists()) applyEncodedUpdate(ydoc, latestSnapshot.data()?.update);
        const latestUpdates = await getDocs(updatesRef);
        latestUpdates.forEach((entry) => {
          seenUpdates.add(entry.id);
          applyEncodedUpdate(ydoc, entry.data()?.update);
        });
      }
    }

    const remoteSnapshot = readCollabSnapshot(ydoc, seed.kind);
    if (!snapshotIsBlank(remoteSnapshot) || snapshotIsBlank(seed)) {
      applyingRemote = true;
      emitRemote();
      applyingRemote = false;
    }
    ready = true;
    if (pendingPublish) {
      const next = pendingPublish;
      pendingPublish = null;
      const current = readCollabSnapshot(ydoc, seed.kind);
      if (!collabSnapshotsEqual(current, next)) writeCollabSnapshot(ydoc, next, LOCAL_ORIGIN);
    }

    unsubscribers.push(
      onSnapshot(snapshotRef, (next) => {
        if (destroyed || !next.exists()) return;
        applyingRemote = true;
        applyEncodedUpdate(ydoc, next.data()?.update);
        emitRemote();
        applyingRemote = false;
      }),
    );
    unsubscribers.push(
      onSnapshot(updatesRef, (next) => {
        if (destroyed) return;
        let changed = false;
        next.docChanges().forEach((change) => {
          if (change.type === "removed") {
            seenUpdates.delete(change.doc.id);
            return;
          }
          if (seenUpdates.has(change.doc.id) && change.type !== "added") return;
          seenUpdates.add(change.doc.id);
          applyingRemote = true;
          applyEncodedUpdate(ydoc, change.doc.data()?.update);
          applyingRemote = false;
          changed = true;
        });
        if (changed) emitRemote();
      }),
    );
    unsubscribers.push(
      onSnapshot(presenceRef, (next) => {
        if (destroyed) return;
        readPeers(next.docs.map((entry) => ({ id: entry.id, data: () => entry.data() })));
      }),
    );

    writePresence();
  };

  const readyPromise = start().catch((error: unknown) => {
    console.error("Could not connect collaborative editing:", error);
  });

  const heartbeat = window.setInterval(() => {
    writePresence();
  }, HEARTBEAT_MS);

  return {
    ready: readyPromise,
    publish(snapshot) {
      if (destroyed || applyingRemote) return;
      if (!ready) {
        pendingPublish = snapshot;
        return;
      }
      const current = readCollabSnapshot(ydoc, seed.kind);
      if (collabSnapshotsEqual(current, snapshot)) return;
      writeCollabSnapshot(ydoc, snapshot, LOCAL_ORIGIN);
    },
    setPageIndex(next) {
      pageIndex = Math.max(0, Math.floor(next));
      writePresence();
    },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      window.clearInterval(heartbeat);
      unsubscribers.forEach((stop) => stop());
      ydoc.destroy();
      void deleteDoc(ownPresenceRef).catch(() => undefined);
      onPeers([]);
    },
  };
}
