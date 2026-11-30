import styled from "styled-components";
import { useLanguage } from "../language";
import { getPrivacyCopy } from "../legal/privacy-policy";

const Page = styled.main`
  width: min(920px, calc(100% - 32px));
  margin: 28px auto 48px;
  color: #d5dee8;
  line-height: 1.75;
`;

const Title = styled.h1`
  margin: 0;
  color: #fff;
  font-size: clamp(28px, 4vw, 40px);
  font-weight: 750;
  letter-spacing: -0.03em;
  text-decoration: underline;
  text-underline-offset: 6px;
`;

const Updated = styled.p`
  margin: 10px 0 22px;
  color: #93a3b4;
  font-size: 14px;
`;

const Intro = styled.p`
  margin: 0 0 24px;
  color: #e7eef5;
  font-size: 16px;
`;

const OperatorCard = styled.aside`
  margin: 0 0 28px;
  padding: 18px 20px;
  color: #dce6f0;
  background: #101a26;
  border: 1px solid #2d4256;
  border-radius: 12px;

  h2 {
    margin: 0 0 10px;
    color: #fff;
    font-size: 15px;
    font-weight: 750;
    letter-spacing: 0.04em;
    text-transform: uppercase;
  }

  p {
    margin: 0 0 6px;
    font-size: 14px;
  }

  a {
    color: #9dc5e8;
  }
`;

const Toc = styled.nav`
  margin: 0 0 32px;
  padding: 16px 20px;
  background: #0c1520;
  border: 1px solid #243445;
  border-radius: 12px;

  h2 {
    margin: 0 0 10px;
    color: #fff;
    font-size: 14px;
  }

  ol {
    margin: 0;
    padding-left: 22px;
  }

  li {
    margin: 4px 0;
  }

  a {
    color: #9dc5e8;
    text-decoration: none;
  }

  a:hover {
    text-decoration: underline;
  }
`;

const Article = styled.section`
  margin-top: 28px;
  padding-top: 8px;
  border-top: 1px solid #24313d;

  h2 {
    margin: 16px 0 10px;
    color: #fff;
    font-size: 20px;
    font-weight: 700;
  }

  p {
    margin: 0 0 10px;
  }

  ul {
    margin: 0 0 12px;
    padding-left: 22px;
  }

  li {
    margin: 6px 0;
  }

  a {
    color: #9dc5e8;
  }
`;

function mailize(text: string) {
  return text.split(/(imagment(?:\.official)?@gmail\.com)/g).map((part, index) =>
    part.includes("@gmail.com") ? (
      <a key={`${part}-${index}`} href={`mailto:${part}`}>
        {part}
      </a>
    ) : (
      part
    )
  );
}

export default function PrivacyPolicy() {
  const { language } = useLanguage();
  const copy = getPrivacyCopy(language);

  return (
    <Page>
      <Title>{copy.title}</Title>
      <Updated>{copy.effectiveDate}</Updated>
      <OperatorCard>
        <h2>{copy.operatorCard.heading}</h2>
        {copy.operatorCard.lines.map((line) => (
          <p key={line}>{mailize(line)}</p>
        ))}
      </OperatorCard>
      <Intro>{copy.intro}</Intro>
      <Toc aria-label="Contents">
        <h2>{copy.title}</h2>
        <ol>
          {copy.articles.map((article) => (
            <li key={article.id}>
              <a href={`#${article.id}`}>{article.title}</a>
            </li>
          ))}
        </ol>
      </Toc>
      {copy.articles.map((article) => (
        <Article key={article.id} id={article.id}>
          <h2>{article.title}</h2>
          {article.blocks.map((block, index) =>
            block.type === "ul" ? (
              <ul key={`${article.id}-ul-${index}`}>
                {block.items.map((item) => (
                  <li key={item}>{mailize(item)}</li>
                ))}
              </ul>
            ) : (
              <p key={`${article.id}-p-${index}`}>{mailize(block.text)}</p>
            )
          )}
        </Article>
      ))}
    </Page>
  );
}
