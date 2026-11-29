import { useEffect, useState } from "react";
import { styled } from "styled-components";
import { codeToHtml, codeToTokens } from "shiki";
import jsPDF from "jspdf";

const DEFAULT_CODE = `import React from "react";

interface Props {
  name: string;
}

export default function App({ name }: Props) {
  return (
    <main>
      <h1>Hello, {name}!</h1>
      <p>This code is ready to print.</p>
    </main>
  );
}`;

export default function CodePrinter() {
  const [code, setCode] = useState(DEFAULT_CODE);
  const [highlightedCode, setHighlightedCode] = useState("");
  const [inverted, setInverted] = useState(false);
  const [isHighlighting, setIsHighlighting] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);

  // 기본 모드: 라이트 모드 (github-light)
  // 반전 모드(inverted): 다크 모드 (github-dark)
  const currentTheme = inverted ? "github-dark" : "github-light";

  /*
   * TSX syntax highlighting (Web Preview)
   */
  useEffect(() => {
    let cancelled = false;

    const highlight = async () => {
      if (!code.trim()) {
        setHighlightedCode("");
        return;
      }

      setIsHighlighting(true);

      try {
        const html = await codeToHtml(code, {
          lang: "tsx",
          theme: currentTheme,
        });

        if (!cancelled) {
          setHighlightedCode(html);
        }
      } catch (error) {
        console.error("Failed to highlight code:", error);

        if (!cancelled) {
          setHighlightedCode(
            `<pre><code>${escapeHtml(code)}</code></pre>`
          );
        }
      } finally {
        if (!cancelled) {
          setIsHighlighting(false);
        }
      }
    };

    highlight();

    return () => {
      cancelled = true;
    };
  }, [code, currentTheme]);

  /*
   * Generate PDF directly from source code with Syntax Highlighting.
   */
  const handleGeneratePDF = async () => {
    if (!code.trim()) return;

    setIsGenerating(true);

    try {
      const pdf = new jsPDF({
        orientation: "portrait",
        unit: "mm",
        format: "a4",
        compress: true,
      });

      const pageWidth = 210;
      const pageHeight = 297;

      const marginLeft = 15;
      const marginRight = 15;
      const marginTop = 15;
      const marginBottom = 15;

      const contentWidth = pageWidth - marginLeft - marginRight;
      const contentHeight = pageHeight - marginTop - marginBottom;

      // 라이트 모드 (기본): 흰색 배경 + 어두운 텍스트
      // 반전 모드 (inverted): 어두운 배경 + 밝은 텍스트
      const backgroundColor = inverted ? "#0d1117" : "#ffffff";
      const defaultTextColor = inverted ? "#e6edf3" : "#111111";
      const lineNumberColor = inverted ? "#484f58" : "#999999";

      /*
       * Shiki 토큰 추출
       */
      const tokenResult = await codeToTokens(code, {
        lang: "tsx",
        theme: currentTheme,
      });

      const drawBackground = () => {
        const bgRgb = hexToRgb(backgroundColor);
        pdf.setFillColor(bgRgb.r, bgRgb.g, bgRgb.b);
        pdf.rect(0, 0, pageWidth, pageHeight, "F");
      };

      drawBackground();

      pdf.setFont("courier", "normal");
      pdf.setFontSize(8);

      const charWidth = 1.55;
      const lineNumberWidth = 12;
      const codeWidth = contentWidth - lineNumberWidth;
      const maxCharacters = Math.max(1, Math.floor(codeWidth / charWidth));
      const lineHeight = 4;
      const linesPerPage = Math.max(1, Math.floor(contentHeight / lineHeight));

      /*
       * 토큰 기반 줄바꿈(Word Wrap) 처리
       */
      interface ProcessedLine {
        sourceLineNumber: number;
        tokens: { content: string; color: string }[];
      }

      const processedLines: ProcessedLine[] = [];

      tokenResult.tokens.forEach((lineTokens, lineIdx) => {
        let currentLineWidth = 0;
        let currentSubLineTokens: { content: string; color: string }[] = [];

        if (lineTokens.length === 0) {
          processedLines.push({
            sourceLineNumber: lineIdx + 1,
            tokens: [],
          });
          return;
        }

        lineTokens.forEach((token) => {
          let tokenText = token.content;
          const tokenColor = token.color || defaultTextColor;

          while (tokenText.length > 0) {
            const availableChars = maxCharacters - currentLineWidth;

            if (tokenText.length <= availableChars) {
              currentSubLineTokens.push({
                content: tokenText,
                color: tokenColor,
              });
              currentLineWidth += tokenText.length;
              tokenText = "";
            } else {
              const part = tokenText.slice(0, availableChars);
              currentSubLineTokens.push({
                content: part,
                color: tokenColor,
              });

              processedLines.push({
                sourceLineNumber: lineIdx + 1,
                tokens: currentSubLineTokens,
              });

              tokenText = tokenText.slice(availableChars);
              currentSubLineTokens = [];
              currentLineWidth = 0;
            }
          }
        });

        if (currentSubLineTokens.length > 0) {
          processedLines.push({
            sourceLineNumber: lineIdx + 1,
            tokens: currentSubLineTokens,
          });
        }
      });

      /*
       * PDF 페이지 및 토큰 렌더링
       */
      let currentLineIdx = 0;

      while (currentLineIdx < processedLines.length) {
        if (currentLineIdx > 0) {
          pdf.addPage();
          drawBackground();
        }

        let y = marginTop;
        const pageLines = processedLines.slice(
          currentLineIdx,
          currentLineIdx + linesPerPage
        );

        pageLines.forEach((lineData, idx) => {
          const isFirstSubLine =
            idx === 0 ||
            pageLines[idx - 1].sourceLineNumber !== lineData.sourceLineNumber;

          // 줄 번호 출력
          if (isFirstSubLine) {
            const numRgb = hexToRgb(lineNumberColor);
            pdf.setTextColor(numRgb.r, numRgb.g, numRgb.b);
            pdf.text(
              String(lineData.sourceLineNumber).padStart(4, " "),
              marginLeft,
              y
            );
          }

          // 코드 토큰 출력 (구문 강조 색상 적용)
          let currentX = marginLeft + lineNumberWidth;

          lineData.tokens.forEach((token) => {
            const tokenRgb = hexToRgb(token.color);
            pdf.setTextColor(tokenRgb.r, tokenRgb.g, tokenRgb.b);
            pdf.text(token.content, currentX, y);
            currentX += token.content.length * charWidth;
          });

          y += lineHeight;
        });

        currentLineIdx += linesPerPage;
      }

      pdf.save("code-print.pdf");
    } catch (error) {
      console.error("PDF Generation failed:", error);
      const message =
        error instanceof Error ? error.message : String(error);
      alert(`PDF Generation failed:\n\n${message}`);
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <Page>
      <Header>
        <HeaderLeft>
          <Title>CODE PRINTER</Title>
          <Subtitle>TSX → PRINT</Subtitle>
        </HeaderLeft>
        <HeaderRight>
          <Status>
            {isHighlighting ? "HIGHLIGHTING..." : "READY"}
          </Status>
        </HeaderRight>
      </Header>

      <Workspace>
        {/* CODE INPUT */}
        <Panel>
          <PanelHeader>
            <PanelTitle>INPUT</PanelTitle>
            <LanguageBadge>TSX</LanguageBadge>
          </PanelHeader>

          <EditorWrapper>
            <LineNumbers>
              {code.split("\n").map((_, index) => (
                <span key={index}>{index + 1}</span>
              ))}
            </LineNumbers>

            <Editor
              value={code}
              onChange={(event) => setCode(event.target.value)}
              spellCheck={false}
              autoCapitalize="off"
              autoCorrect="off"
              autoComplete="off"
              placeholder="// Paste your TSX code here..."
            />
          </EditorWrapper>
        </Panel>

        {/* PREVIEW */}
        <Panel>
          <PanelHeader>
            <PanelTitle>PREVIEW</PanelTitle>
            <ModeBadge inverted={inverted}>
              {inverted ? "DARK MODE" : "LIGHT MODE"}
            </ModeBadge>
          </PanelHeader>

          <PreviewViewport>
            <A4Page inverted={inverted}>
              <CodeContent
                dangerouslySetInnerHTML={{
                  __html: highlightedCode,
                }}
              />
            </A4Page>
          </PreviewViewport>
        </Panel>
      </Workspace>

      {/* CONTROLS */}
      <Controls>
        <ControlGroup>
          <ControlLabel>PRINT MODE</ControlLabel>
          <ModeSwitch>
            <ModeButton
              active={!inverted}
              onClick={() => setInverted(false)}
            >
              LIGHT
            </ModeButton>
            <ModeButton
              active={inverted}
              onClick={() => setInverted(true)}
            >
              DARK
            </ModeButton>
          </ModeSwitch>
        </ControlGroup>

        <ButtonGroup>
          <ClearButton
            onClick={() => setCode("")}
            disabled={!code}
          >
            CLEAR
          </ClearButton>

          <GenerateButton
            onClick={handleGeneratePDF}
            disabled={!code.trim() || isGenerating}
          >
            {isGenerating ? "GENERATING..." : "GENERATE PDF"}
          </GenerateButton>
        </ButtonGroup>
      </Controls>
    </Page>
  );
}

/* -------------------------------------------------------------------------- */
/* HELPERS                                                                    */
/* -------------------------------------------------------------------------- */

function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function hexToRgb(hex: string) {
  let normalized = hex.replace("#", "");

  if (normalized.length === 3 || normalized.length === 4) {
    normalized = normalized
      .slice(0, 3)
      .split("")
      .map((char) => char + char)
      .join("");
  }

  if (normalized.length > 6) {
    normalized = normalized.slice(0, 6);
  }

  return {
    r: parseInt(normalized.slice(0, 2), 16) || 0,
    g: parseInt(normalized.slice(2, 4), 16) || 0,
    b: parseInt(normalized.slice(4, 6), 16) || 0,
  };
}

/* -------------------------------------------------------------------------- */
/* STYLES                                                                     */
/* -------------------------------------------------------------------------- */

const Page = styled.main`
  width: 100%;
  min-height: 100vh;
  padding: 32px;
  color: #fff;
  font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto,
    Oxygen, Ubuntu, Cantarell, "Open Sans", "Helvetica Neue", sans-serif;
  overflow-x: hidden;
`;

const Header = styled.header`
  width: 100%;
  max-width: 1600px;
  margin: 0 auto 28px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  border-bottom: 1px solid #252525;
  padding-bottom: 20px;
`;

const HeaderLeft = styled.div`
  display: flex;
  align-items: baseline;
  gap: 14px;
`;

const HeaderRight = styled.div`
  display: flex;
  align-items: center;
`;

const Title = styled.h1`
  margin: 0;
  font-size: 28px;
  font-weight: 800;
  letter-spacing: -0.8px;
`;

const Subtitle = styled.span`
  color: #777;
  font-size: 13px;
  font-weight: 700;
  letter-spacing: 1.5px;
`;

const Status = styled.span`
  color: #28a745;
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 1.5px;
`;

const Workspace = styled.section`
  width: 100%;
  max-width: 1600px;
  margin: 0 auto;
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  gap: 20px;
`;

const Panel = styled.section`
  min-width: 0;
  border: 1px solid #242424;
  border-radius: 8px;
  overflow: hidden;
  background: #080808;
`;

const PanelHeader = styled.div`
  height: 48px;
  padding: 0 16px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  border-bottom: 1px solid #242424;
  background: #0b0b0b;
`;

const PanelTitle = styled.span`
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 1.5px;
  color: #aaa;
`;

const LanguageBadge = styled.span`
  padding: 4px 8px;
  border-radius: 4px;
  background: #007bff;
  color: white;
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 0.8px;
`;

const ModeBadge = styled.span<{ inverted: boolean }>`
  padding: 4px 8px;
  border-radius: 4px;
  background: ${({ inverted }) => (inverted ? "#333" : "#28a745")};
  color: white;
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 0.8px;
`;

const EditorWrapper = styled.div`
  height: 650px;
  display: flex;
  background: #0d1117;
  overflow: hidden;
`;

const LineNumbers = styled.div`
  width: 54px;
  flex-shrink: 0;
  padding: 18px 12px;
  display: flex;
  flex-direction: column;
  text-align: right;
  background: #0a0e13;
  color: #484f58;
  font-family: "SFMono-Regular", Consolas, "Liberation Mono", Menlo, monospace;
  font-size: 13px;
  line-height: 1.6;
  user-select: none;
  overflow: hidden;

  span {
    height: 20.8px;
  }
`;

const Editor = styled.textarea`
  width: 100%;
  height: 100%;
  resize: none;
  border: 0;
  outline: 0;
  padding: 18px;
  background: transparent;
  color: #e6edf3;
  font-family: "SFMono-Regular", Consolas, "Liberation Mono", Menlo, monospace;
  font-size: 13px;
  line-height: 1.6;
  tab-size: 2;

  &::placeholder {
    color: #484f58;
  }
`;

const PreviewViewport = styled.div`
  height: 650px;
  padding: 28px;
  background: #111;
  overflow: auto;
  display: flex;
  justify-content: center;
  align-items: flex-start;
`;

const A4Page = styled.div<{ inverted: boolean }>`
  width: 794px;
  min-height: 1123px;
  flex-shrink: 0;
  padding: 54px;
  /* 기본(false): 라이트 모드 (흰 배경, 어두운 글자) */
  /* 반전(true): 다크 모드 (어두운 배경, 밝은 글자) */
  background: ${({ inverted }) => (inverted ? "#0d1117" : "#ffffff")};
  color: ${({ inverted }) => (inverted ? "#e6edf3" : "#111111")};
  box-shadow: 0 10px 40px rgba(0, 0, 0, 0.5);
  overflow: hidden;
  transform-origin: top center;
  transition: background 0.2s ease, color 0.2s ease;

  @media (max-width: 1000px) {
    transform: scale(0.75);
    margin-bottom: -280px;
  }

  @media (max-width: 700px) {
    transform: scale(0.55);
    margin-bottom: -500px;
  }
`;

const CodeContent = styled.div`
  width: 100%;
  font-family: "SFMono-Regular", Consolas, "Liberation Mono", Menlo, monospace;
  font-size: 14px;
  line-height: 1.65;
  white-space: pre-wrap;
  overflow-wrap: break-word;

  pre {
    margin: 0;
    padding: 0;
    background: transparent !important;
    white-space: pre-wrap;
    overflow-wrap: break-word;
  }

  code {
    font-family: inherit;
    white-space: pre-wrap;
  }

  .line {
    display: block;
  }
`;

const Controls = styled.footer`
  width: 100%;
  max-width: 1600px;
  margin: 20px auto 0;
  padding: 18px 20px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  border: 1px solid #242424;
  border-radius: 8px;
  background: #080808;

  @media (max-width: 700px) {
    flex-direction: column;
    align-items: stretch;
    gap: 20px;
  }
`;

const ControlGroup = styled.div`
  display: flex;
  align-items: center;
  gap: 14px;
`;

const ControlLabel = styled.span`
  color: #666;
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 1.2px;
`;

const ModeSwitch = styled.div`
  display: flex;
  border: 1px solid #303030;
  border-radius: 5px;
  overflow: hidden;
`;

const ModeButton = styled.button<{ active: boolean }>`
  border: 0;
  padding: 8px 13px;
  background: ${({ active }) => (active ? "#fff" : "#111")};
  color: ${({ active }) => (active ? "#000" : "#777")};
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 0.8px;
  cursor: pointer;
  transition: 0.15s ease;

  &:hover {
    color: ${({ active }) => (active ? "#000" : "#fff")};
  }
`;

const ButtonGroup = styled.div`
  display: flex;
  gap: 8px;
`;

const ClearButton = styled.button`
  padding: 10px 16px;
  border: 1px solid #303030;
  border-radius: 5px;
  background: transparent;
  color: #777;
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 0.8px;
  cursor: pointer;

  &:hover:not(:disabled) {
    color: white;
    border-color: #555;
  }

  &:disabled {
    opacity: 0.35;
    cursor: default;
  }
`;

const GenerateButton = styled.button`
  padding: 10px 18px;
  border: 0;
  border-radius: 5px;
  background: #fff;
  color: #000;
  font-size: 10px;
  font-weight: 900;
  letter-spacing: 0.8px;
  cursor: pointer;
  transition: 0.15s ease;

  &:hover:not(:disabled) {
    background: #ddd;
  }

  &:disabled {
    opacity: 0.4;
    cursor: default;
  }
`;