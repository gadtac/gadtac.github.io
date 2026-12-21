import { useEffect, useRef, useState } from "react";
import {
  collabSnapshotsEqual,
  connectDocumentCollab,
  type CollabCollection,
  type CollabPeer,
  type CollabSnapshot,
} from "../game/document-collab";

export function useDocumentCollab(options: {
  enabled: boolean;
  collectionName: CollabCollection;
  documentId: string | null;
  uid: string;
  name: string;
  pageIndex: number;
  snapshot: CollabSnapshot;
  onRemote: (snapshot: CollabSnapshot) => void;
}) {
  const { enabled, collectionName, documentId, uid, name, pageIndex, snapshot, onRemote } = options;
  const [peers, setPeers] = useState<CollabPeer[]>([]);
  const snapshotRef = useRef(snapshot);
  const onRemoteRef = useRef(onRemote);
  const sessionRef = useRef<ReturnType<typeof connectDocumentCollab> | null>(null);
  const applyingRemoteRef = useRef(false);
  const lastPublishedRef = useRef<CollabSnapshot | null>(null);

  snapshotRef.current = snapshot;
  onRemoteRef.current = onRemote;

  useEffect(() => {
    if (!enabled || !documentId || !uid) {
      setPeers([]);
      return;
    }
    const session = connectDocumentCollab({
      collectionName,
      documentId,
      uid,
      name,
      seed: snapshotRef.current,
      onRemote: (remote) => {
        applyingRemoteRef.current = true;
        lastPublishedRef.current = remote;
        onRemoteRef.current(remote);
        queueMicrotask(() => {
          applyingRemoteRef.current = false;
        });
      },
      onPeers: setPeers,
    });
    sessionRef.current = session;
    const seedAtConnect = snapshotRef.current;
    void session.ready.then(() => {
      if (sessionRef.current !== session) return;
      const local = snapshotRef.current;
      if (!collabSnapshotsEqual(local, seedAtConnect)) {
        session.publish(local);
        lastPublishedRef.current = local;
      }
    });
    return () => {
      session.destroy();
      if (sessionRef.current === session) sessionRef.current = null;
      lastPublishedRef.current = null;
    };
  }, [collectionName, documentId, enabled, name, uid]);

  useEffect(() => {
    const session = sessionRef.current;
    if (!session) return;
    if (applyingRemoteRef.current) {
      applyingRemoteRef.current = false;
      lastPublishedRef.current = snapshot;
      return;
    }
    if (lastPublishedRef.current && collabSnapshotsEqual(lastPublishedRef.current, snapshot)) return;
    session.publish(snapshot);
    lastPublishedRef.current = snapshot;
  }, [snapshot]);

  useEffect(() => {
    sessionRef.current?.setPageIndex(pageIndex);
  }, [pageIndex]);

  return peers;
}
