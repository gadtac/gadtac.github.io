import React, { useEffect, useRef, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import {
  collection,
  doc,
  getDoc,
  updateDoc,
  query,
  where,
  getDocs,
  setDoc,
} from "firebase/firestore";
import { getAuth, User } from "firebase/auth";
import { db } from "../firebase";
import SideMenu from "./sidemenu";
import { usePageTitle } from "../page-title";
import GadtacTextEditor, {
  Button,
  ErrorMessage,
  ProjectList,
  ProjectListItem,
  ProjectTitleClickable,
  type GadtacTextEditorHandle,
} from "./gadtac-text-editor";

type Notebook = {
  id: string;
  title?: string;
  context?: string;
  owner?: string;
  authors?: string[];
};

export default function Notes() {
  const auth = getAuth();
  const navigate = useNavigate();
  const { projectId } = useParams<{ projectId: string }>();
  const editorRef = useRef<GadtacTextEditorHandle>(null);

  const [user, setUser] = useState<User | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [readonly, setReadonly] = useState(false);
  const [isCtrlPressed, setIsCtrlPressed] = useState(false);
  const [title, setTitle] = useState("");
  usePageTitle(title);
  const [input, setInput] = useState("");
  const [currentProjectId, setCurrentProjectId] = useState<string | null>(null);
  const [notebooks, setNotebooks] = useState<Notebook[]>([]);
  const [showList, setShowList] = useState(false);

  useEffect(() => {
    const unsubscribe = auth.onAuthStateChanged((nextUser) => {
      if (!nextUser) {
        navigate("/login");
        return;
      }
      setUser(nextUser);
    });
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Control") setIsCtrlPressed(true);
    };
    const onKeyUp = (event: KeyboardEvent) => {
      if (event.key === "Control") setIsCtrlPressed(false);
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      unsubscribe();
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, [auth, navigate]);

  useEffect(() => {
    const fetchNotebook = async () => {
      if (!user) return;
      if (!projectId) {
        setReadonly(false);
        setError(null);
        setTitle("");
        setInput("");
        setCurrentProjectId(null);
        return;
      }

      try {
        const notebookSnap = await getDoc(doc(db, "notebooks", projectId));
        if (!notebookSnap.exists()) {
          setError("Notebook not found");
          setTitle("");
          setInput("");
          setCurrentProjectId(null);
          setReadonly(true);
          return;
        }

        const notebook = notebookSnap.data();
        const isOwner = notebook.owner === user.uid;
        const isAuthor = Array.isArray(notebook.authors) && notebook.authors.includes(user.uid);
        setReadonly(!(isOwner || isAuthor));
        setError(null);
        setTitle(notebook.title || "");
        setInput(notebook.context || "");
        setCurrentProjectId(projectId);
        editorRef.current?.closeFind();
      } catch (err) {
        setError("Error loading notebook: " + (err instanceof Error ? err.message : String(err)));
      }
    };

    void fetchNotebook();
  }, [projectId, user]);

  useEffect(() => {
    const fetchUserNotebooks = async () => {
      if (!user) return;
      try {
        const querySnapshot = await getDocs(
          query(collection(db, "notebooks"), where("owner", "==", user.uid))
        );
        setNotebooks(
          querySnapshot.docs.map((docSnap) => ({ id: docSnap.id, ...docSnap.data() }))
        );
      } catch (err) {
        setError("Error fetching your notebooks: " + (err instanceof Error ? err.message : String(err)));
      }
    };

    void fetchUserNotebooks();
  }, [user]);

  const resetToNewNote = () => {
    setTitle("");
    setInput("");
    setCurrentProjectId(null);
    setError(null);
    setShowList(false);
    setReadonly(false);
    editorRef.current?.closeFind();
    navigate("/notes");
  };

  const handleSave = async (): Promise<boolean> => {
    setError(null);
    if (!user) {
      setError("You must be logged in.");
      return false;
    }
    if (!title.trim()) {
      setError("Title cannot be empty.");
      return false;
    }
    if (!input.trim()) {
      setError("Note content cannot be empty.");
      return false;
    }

    try {
      setSaving(true);
      if (currentProjectId) {
        await updateDoc(doc(db, "notebooks", currentProjectId), {
          title,
          context: input,
          updatedAt: new Date().toISOString(),
        });
      } else {
        const newNotebookRef = doc(collection(db, "notebooks"));
        await setDoc(newNotebookRef, {
          title,
          context: input,
          authors: [user.uid],
          owner: user.uid,
          timestamp: new Date().toISOString(),
        });
        setCurrentProjectId(newNotebookRef.id);
        navigate(`/notes/${newNotebookRef.id}`);
      }
      return true;
    } catch (err) {
      setError("Error saving notebook: " + (err instanceof Error ? err.message : String(err)));
      return false;
    } finally {
      setSaving(false);
    }
  };

  const handleSaveAndExitOrExit = async () => {
    if (readonly) return;
    if (isCtrlPressed) {
      if (
        window.confirm(
          "Are you sure you want to exit without saving? Unsaved changes will be lost."
        )
      ) {
        resetToNewNote();
      }
      return;
    }
    const success = await handleSave();
    if (success) {
      alert("Notebook saved successfully!");
      resetToNewNote();
    }
  };

  return (
    <>
      <SideMenu />
      <GadtacTextEditor
        ref={editorRef}
        user={user}
        status={currentProjectId ? `Editing "${currentProjectId}"` : "New Unsaved Note"}
        statusAction={
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {user && (
              <Button
                style={{ padding: "4px 10px", fontSize: "13px" }}
                onClick={() => setShowList((open) => !open)}
              >
                {showList ? "Hide My Notes" : "View My Notes"}
              </Button>
            )}
            {currentProjectId && !readonly ? (
              <Button style={{ padding: "4px 10px", fontSize: "13px" }} onClick={resetToNewNote}>
                Start New Note
              </Button>
            ) : null}
          </div>
        }
        error={error ? <ErrorMessage>{error}</ErrorMessage> : null}
        title={title}
        onTitleChange={(next) => {
          setTitle(next);
          setError(null);
        }}
        titlePlaceholder="Enter notebook title..."
        titleDisabled={readonly}
        value={input}
        onChange={(next) => {
          setInput(next);
          setError(null);
        }}
        placeholder="Write your notes here..."
        readOnly={readonly}
        onSave={async () => {
          const success = await handleSave();
          if (success) alert("Notebook saved successfully!");
          return success;
        }}
        onExit={handleSaveAndExitOrExit}
        onNew={resetToNewNote}
        overlay={
          showList ? (
            <>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
                <strong style={{ color: "#fff", fontSize: 18 }}>My Notes</strong>
                <Button type="button" onClick={() => setShowList(false)}>
                  Hide My Notes
                </Button>
              </div>
              <ProjectList>
                {notebooks.length === 0 ? (
                  <ProjectListItem>No saved notes found.</ProjectListItem>
                ) : (
                  notebooks.map((notebook) => (
                    <ProjectListItem key={notebook.id}>
                      <ProjectTitleClickable
                        onClick={() => {
                          setTitle(notebook.title || "");
                          setInput(notebook.context || "");
                          setCurrentProjectId(notebook.id);
                          setReadonly(false);
                          setShowList(false);
                          setError(null);
                          editorRef.current?.closeFind();
                          navigate(`/notes/${notebook.id}`);
                        }}
                      >
                        {notebook.title || "(Untitled)"}
                      </ProjectTitleClickable>
                    </ProjectListItem>
                  ))
                )}
              </ProjectList>
            </>
          ) : null
        }
        toolbar={
          <>
            {user && !readonly && (
              <Button
                onClick={async () => {
                  const success = await handleSave();
                  if (success) alert("Notebook saved successfully!");
                }}
                disabled={saving}
              >
                {saving ? "Saving..." : currentProjectId ? "Update Notebook" : "Save Notebook"}
              </Button>
            )}
            {user && !readonly && (
              <Button
                warning={isCtrlPressed}
                onClick={handleSaveAndExitOrExit}
                disabled={saving || (!isCtrlPressed && !user)}
              >
                {isCtrlPressed ? "Exit without saving" : "Save and exit"}
              </Button>
            )}
            {user && !readonly && (
              <Button onClick={() => setShowList(!showList)}>
                {showList ? "Hide My Notes" : "View My Notes"}
              </Button>
            )}
            {currentProjectId && !readonly && (
              <Button
                onClick={() => {
                  navigator.clipboard.writeText(
                    `${window.location.origin}/notes/${currentProjectId}`
                  );
                  alert(`Copied link for notebook ID: ${currentProjectId}`);
                }}
              >
                Copy Share Link
              </Button>
            )}
          </>
        }
      />
    </>
  );
}
