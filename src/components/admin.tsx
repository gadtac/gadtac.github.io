import { useEffect, useState, type FormEvent } from "react";
import styled from "styled-components";
import { Link } from "react-router-dom";
import SideMenu from "./sidemenu";
import { collection, getDocs } from "firebase/firestore";
import { auth, db } from "../firebase";
import { getUserDocument } from "../user-document";
import { backfillAllUserProgress } from "../game/user-progress";
import {
  createContentPage,
  listContentPages,
  type ContentKind,
  type ContentPage,
} from "../game/content-pages";

const Page = styled.main`
  width: 100%;
  min-height: 100vh;
  margin: 0;
  padding: 96px 24px 32px;
  box-sizing: border-box;
  color: white;
`;

const Panel = styled.section`
  width: min(720px, 100%);
  margin: 0 auto;
  padding: 32px;
  background: #151b22;
  border: 1px solid #2d3742;
  border-radius: 12px;
`;

const Title = styled.h1`
  margin: 0 0 12px;
  font-size: 28px;
`;

const Status = styled.p`
  margin: 0 0 24px;
  color: #aeb7c2;
`;

const AdminButton = styled.button`
  display: block;
  border: 1px solid #aeb7c2;
  border-radius: 6px;
  padding: 10px 16px;
  background: #d7dce1;
  color: #20252b;
  cursor: pointer;
  font-size: 15px;
  font-weight: 600;
  margin-top: 12px;

  &:hover:not(:disabled) {
    background: #f1f3f5;
  }

  &:disabled {
    cursor: wait;
    opacity: 0.65;
  }
`;

const ContentForm = styled.form`
  display: grid;
  gap: 12px;
  margin-top: 20px;
`;

const FieldLabel = styled.label`
  display: grid;
  gap: 6px;
  color: #d7dce1;
  font-size: 14px;
  font-weight: 600;
`;

const Field = styled.input`
  width: 100%;
  padding: 10px 12px;
  border: 1px solid #46525f;
  border-radius: 6px;
  background: #0e141b;
  color: white;
  font: inherit;
`;

const Select = styled.select`
  width: 100%;
  padding: 10px 12px;
  border: 1px solid #46525f;
  border-radius: 6px;
  background: #0e141b;
  color: white;
  font: inherit;
`;

const TextArea = styled.textarea`
  width: 100%;
  min-height: 120px;
  padding: 10px 12px;
  border: 1px solid #46525f;
  border-radius: 6px;
  background: #0e141b;
  color: white;
  font: inherit;
  line-height: 1.5;
  resize: vertical;
`;

const ContentList = styled.div`
  display: grid;
  gap: 10px;
  margin-top: 20px;
`;

const ContentLink = styled(Link)`
  display: block;
  padding: 14px;
  border: 1px solid #2d3742;
  border-radius: 8px;
  color: white;
  text-decoration: none;

  &:hover {
    border-color: #4e829d;
  }
`;

export default function Admin() {
  const [isAdmin, setIsAdmin] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [backfillBusy, setBackfillBusy] = useState(false);
  const [backfillStatus, setBackfillStatus] = useState("");
  const [contentPages, setContentPages] = useState<ContentPage[]>([]);
  const [contentKind, setContentKind] = useState<ContentKind>("announcement");
  const [contentTitle, setContentTitle] = useState("");
  const [contentSummary, setContentSummary] = useState("");
  const [contentBody, setContentBody] = useState("");
  const [contentBusy, setContentBusy] = useState(false);
  const [contentStatus, setContentStatus] = useState("");
  const [mismatchReports, setMismatchReports] = useState<
    {
      id: string;
      summary: string;
      suspectUid: string;
      storedRating: number | null;
      computedRating: number | null;
      timestamp: string;
    }[]
  >([]);

  useEffect(() => {
    const loadAdminStatus = async () => {
      const user = auth.currentUser;

      if (!user) {
        setIsLoading(false);
        return;
      }
    
      try {
        const userDocument = await getUserDocument(user.uid);
        const userData = userDocument?.data();
        setIsAdmin(userData?.isAdmin === true || userData?.nickname === "goto");
      } catch (error) {
        console.error("Error loading admin status:", error);
        setIsAdmin(false);
      } finally {
        setIsLoading(false);
      }
    };

    loadAdminStatus();
  }, []);

  useEffect(() => {
    if (!isAdmin) return;
    let active = true;
    listContentPages()
      .then((pages) => {
        if (active) setContentPages(pages);
      })
      .catch((error: unknown) => {
        console.error("Error loading admin content:", error);
        if (active) setContentStatus("Could not load existing content pages.");
      });
    return () => {
      active = false;
    };
  }, [isAdmin]);

  useEffect(() => {
    if (!isAdmin) return;
    let active = true;
    getDocs(collection(db, "mismatchReports"))
      .then((snapshot) => {
        if (!active) return;
        const reports = snapshot.docs.map((entry) => {
          const data = entry.data();
          return {
            id: entry.id,
            summary: typeof data.summary === "string" ? data.summary : entry.id,
            suspectUid: typeof data.suspectUid === "string" ? data.suspectUid : "",
            storedRating: typeof data.storedRating === "number" ? data.storedRating : null,
            computedRating: typeof data.computedRating === "number" ? data.computedRating : null,
            timestamp: typeof data.timestamp === "string" ? data.timestamp : "",
          };
        });
        reports.sort((left, right) => right.timestamp.localeCompare(left.timestamp));
        setMismatchReports(reports);
      })
      .catch((error: unknown) => {
        console.error("Error loading mismatch reports:", error);
      });
    return () => {
      active = false;
    };
  }, [isAdmin]);

  const handleAdminCheck = () => {
    if (isAdmin) {
      alert("Yes, you are an admin");
    }
  };

  const handleBackfill = async () => {
    if (!isAdmin || backfillBusy) return;
    setBackfillBusy(true);
    setBackfillStatus("Updating ratings and badges for every user...");
    try {
      const result = await backfillAllUserProgress();
      setBackfillStatus(`Updated ${result.updated} of ${result.users} users.`);
    } catch (error) {
      console.error(error);
      setBackfillStatus(error instanceof Error ? error.message : "Backfill failed.");
    } finally {
      setBackfillBusy(false);
    }
  };

  const handleCreateContentPage = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const user = auth.currentUser;
    if (!isAdmin || !user || contentBusy) return;
    if (!contentTitle.trim() || !contentBody.trim()) {
      setContentStatus("A title and page content are required.");
      return;
    }

    setContentBusy(true);
    setContentStatus("");
    try {
      await createContentPage({
        kind: contentKind,
        title: contentTitle,
        summary: contentSummary,
        body: contentBody,
        authorId: user.uid,
      });
      setContentTitle("");
      setContentSummary("");
      setContentBody("");
      setContentStatus("Page published successfully.");
      try {
        setContentPages(await listContentPages());
      } catch (refreshError) {
        console.error("Page was published, but the admin list could not be refreshed:", refreshError);
        setContentStatus("Page published, but the existing pages could not be refreshed.");
      }
    } catch (error) {
      console.error("Error creating content page:", error);
      setContentStatus(
        error instanceof Error ? `Page could not be published: ${error.message}` : "Page could not be published."
      );
    } finally {
      setContentBusy(false);
    }
  };

  return (
    <>
      <SideMenu />
      <Page>
        <Panel>
          <Title>Admin Panel</Title>
          <Status>
            {isLoading
              ? "Checking admin status..."
              : isAdmin
                ? "Administrator access confirmed."
                : "You do not have administrator access."}
          </Status>
          <AdminButton onClick={handleAdminCheck} disabled={isLoading}>
            Am I an admin?
          </AdminButton>
          {isAdmin && (
            <>
              <ContentList>
                <ContentLink to="/create-contest">
                  <strong>Host a contest</strong> — type every problem by hand and set scoring.
                </ContentLink>
                <ContentLink to="/admin/contests">
                  <strong>Legacy contest host</strong> — assign existing local problems.
                </ContentLink>
              </ContentList>
              <div style={{ height: 24 }} />
              <Title>Publish a page</Title>
              <Status>Create an announcement or a blog post for the homepage.</Status>
              <ContentForm onSubmit={handleCreateContentPage}>
                <FieldLabel>
                  Page type
                  <Select
                    value={contentKind}
                    onChange={(event) =>
                      setContentKind(event.target.value === "blog" ? "blog" : "announcement")
                    }
                  >
                    <option value="announcement">Announcement</option>
                    <option value="blog">Blog post</option>
                  </Select>
                </FieldLabel>
                <FieldLabel>
                  Title
                  <Field
                    value={contentTitle}
                    onChange={(event) => setContentTitle(event.target.value)}
                    maxLength={160}
                    required
                  />
                </FieldLabel>
                <FieldLabel>
                  Summary (optional)
                  <TextArea
                    value={contentSummary}
                    onChange={(event) => setContentSummary(event.target.value)}
                    maxLength={500}
                    rows={3}
                  />
                </FieldLabel>
                <FieldLabel>
                  Page content
                  <TextArea
                    value={contentBody}
                    onChange={(event) => setContentBody(event.target.value)}
                    required
                    rows={10}
                  />
                </FieldLabel>
                <AdminButton type="submit" disabled={contentBusy}>
                  {contentBusy ? "Publishing..." : "Publish page"}
                </AdminButton>
              </ContentForm>
              {contentStatus && <Status role="status" style={{ marginTop: 16 }}>{contentStatus}</Status>}
              <Title style={{ marginTop: 32 }}>Published pages</Title>
              {contentPages.length > 0 ? (
                <ContentList>
                  {contentPages.map((page) => (
                    <ContentLink
                      key={page.id}
                      to={page.kind === "announcement" ? `/announcements/${page.id}` : `/blog/${page.id}`}
                    >
                      <strong>{page.kind === "announcement" ? "Announcement" : "Blog"}:</strong>{" "}
                      {page.title}
                    </ContentLink>
                  ))}
                </ContentList>
              ) : (
                <Status>No pages have been published yet.</Status>
              )}
              <div style={{ height: 16 }} />
              <AdminButton onClick={handleBackfill} disabled={backfillBusy}>
                {backfillBusy ? "Updating users..." : "Give ratings and badges to all users"}
              </AdminButton>
              {backfillStatus && <Status style={{ marginTop: 16 }}>{backfillStatus}</Status>}
              <Title style={{ marginTop: 32 }}>Suspected rating mismatches</Title>
              {mismatchReports.length > 0 ? (
                <ContentList>
                  {mismatchReports.map((report) => (
                    <div
                      key={report.id}
                      style={{
                        padding: 14,
                        border: "1px solid #2d3742",
                        borderRadius: 8,
                      }}
                    >
                      <strong>{report.summary}</strong>
                      <Status style={{ margin: "8px 0 0" }}>
                        {report.suspectUid}
                        {report.storedRating !== null && report.computedRating !== null
                          ? ` · stored ${report.storedRating} → computed ${report.computedRating}`
                          : ""}
                        {report.timestamp ? ` · ${report.timestamp}` : ""}
                      </Status>
                    </div>
                  ))}
                </ContentList>
              ) : (
                <Status>No rating mismatches reported.</Status>
              )}
            </>
          )}
        </Panel>
      </Page>
    </>
  );
}
