import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import styled from "styled-components";
import SideMenu from "../components/sidemenu";
import { usePageTitle } from "../page-title";
import {
  getPublishedContentPage,
  type ContentKind,
  type ContentPage as ContentPageData,
} from "../game/content-pages";

const Page = styled.main`
  width: min(900px, calc(100% - 32px));
  min-height: calc(100vh - 60px);
  margin: 0 auto;
  padding: 96px 0 40px;
`;

const Article = styled.article`
  padding: 32px;
  border: 1px solid #2d3742;
  border-radius: 12px;
  background: #151b22;
`;

const BackLink = styled(Link)`
  display: inline-block;
  margin-bottom: 24px;
  color: #86c8e5;
  text-decoration: none;

  &:hover {
    text-decoration: underline;
  }
`;

const KindLabel = styled.p`
  margin: 0 0 10px;
  color: #86c8e5;
  font-size: 13px;
  font-weight: 700;
  text-transform: uppercase;
`;

const Title = styled.h1`
  margin: 0 0 12px;
  font-size: clamp(26px, 5vw, 38px);
`;

const Summary = styled.p`
  margin: 0 0 24px;
  color: #b4c0cc;
  font-size: 18px;
  line-height: 1.6;
  white-space: pre-wrap;
`;

const Body = styled.div`
  color: #e4e9ef;
  line-height: 1.8;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
`;

export default function ContentPage({
  kind,
}: {
  kind: ContentKind;
}) {
  const { pageId } = useParams<{ pageId: string }>();
  const [page, setPage] = useState<ContentPageData | null>(null);
  usePageTitle(page?.title);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    const loadPage = async () => {
      if (!pageId) {
        setPage(null);
        setIsLoading(false);
        return;
      }

      setIsLoading(true);
      setError("");
      try {
        const contentPage = await getPublishedContentPage(pageId, kind);
        if (active) setPage(contentPage);
      } catch (loadError) {
        console.error("Error loading content page:", loadError);
        if (active) setError("This page could not be loaded.");
      } finally {
        if (active) setIsLoading(false);
      }
    };
    void loadPage();
    return () => {
      active = false;
    };
  }, [kind, pageId]);

  return (
    <>
      <SideMenu />
      <Page>
        <Article>
          <BackLink to="/">Back to home</BackLink>
          {isLoading ? (
            <p>Loading page...</p>
          ) : error ? (
            <p role="alert">{error}</p>
          ) : page ? (
            <>
              <KindLabel>{kind === "blog" ? "Blog" : "Announcement"}</KindLabel>
              <Title>{page.title}</Title>
              {page.summary && <Summary>{page.summary}</Summary>}
              <Body>{page.body}</Body>
            </>
          ) : (
            <p>This page could not be found.</p>
          )}
        </Article>
      </Page>
    </>
  );
}
