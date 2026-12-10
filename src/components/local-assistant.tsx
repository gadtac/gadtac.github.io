import { FormEvent, useEffect, useRef, useState } from "react";
import styled from "styled-components";
import { useLanguage } from "../language";
import { LOCAL_MODELS, loadLocalModel, loadedLocalModelId, localModelEngine, watchLocalModel, type LocalModelId } from "../game/local-model";
import SideMenu from "./sidemenu";
import GadtacMarkdown from "./gadtac-markdown";

type ChatMessage = { id: string; role: "user" | "assistant"; content: string };

const Page = styled.main`
  width: min(840px, calc(100% - 32px));
  margin: 28px auto 48px;
  display: flex;
  flex-direction: column;
  gap: 16px;
`;

const Title = styled.h1`
  margin: 0;
  font-size: 32px;
  font-weight: 700;
`;

const Lead = styled.p`
  margin: 0;
  color: #c5d0dc;
  line-height: 1.5;
`;

const Meta = styled.p`
  margin: 0;
  color: #8ea0b5;
  font-size: 14px;
  line-height: 1.45;
`;

const Status = styled.p`
  margin: 0;
  color: #d6e4f0;
`;

const Track = styled.div`
  height: 8px;
  border-radius: 999px;
  background: #1c2836;
  overflow: hidden;
`;

const Fill = styled.div<{ $value: number }>`
  height: 100%;
  width: ${(props) => Math.max(0, Math.min(100, props.$value))}%;
  background: #1a73e8;
`;

const Log = styled.div`
  min-height: 280px;
  max-height: 52vh;
  overflow: auto;
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 16px;
  border: 1px solid #243244;
  border-radius: 12px;
  background: rgba(8, 14, 24, 0.72);
`;

const Bubble = styled.article<{ $role: "user" | "assistant" }>`
  align-self: ${(props) => (props.$role === "user" ? "flex-end" : "flex-start")};
  max-width: min(100%, 640px);
  padding: 10px 12px;
  border-radius: 12px;
  background: ${(props) => (props.$role === "user" ? "#1a3f73" : "#152033")};
  line-height: 1.45;
  white-space: ${(props) => (props.$role === "user" ? "pre-wrap" : "normal")};
`;

const Row = styled.form`
  display: flex;
  gap: 8px;
  align-items: flex-end;
`;

const Field = styled.textarea`
  flex: 1;
  min-height: 72px;
  resize: vertical;
  padding: 10px 12px;
  border-radius: 10px;
  border: 1px solid #31445c;
  background: #0d1520;
  color: white;
  font: inherit;
`;

const Button = styled.button<{ $primary?: boolean }>`
  border: 0;
  border-radius: 10px;
  padding: 10px 14px;
  color: white;
  background: ${(props) => (props.$primary ? "#1a73e8" : "#31445c")};
  cursor: pointer;
  font: inherit;

  &:disabled {
    opacity: 0.55;
    cursor: default;
  }
`;

const Actions = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
`;

const taskPrompt: Record<string, string> = {
  en: "Answer in the user's language. A greeting gets one short greeting back.",
  "zh-CN": "用用户的语言回答。问候就用一句话问候。",
  "zh-TW": "用使用者的語言回答。問候就用一句話問候。",
  ko: "사용자가 쓴 언어로 답한다. 인사에는 한 문장으로 인사한다.",
  "ko-HJ": "사용자가 쓴 언어로 답한다. 인사에는 한 문장으로 인사한다.",
  ja: "ユーザーの言語で答える。挨拶には一文で挨拶する。",
};

const greetingReply: Record<string, string> = {
  en: "Hello.",
  "zh-CN": "你好。",
  "zh-TW": "你好。",
  ko: "안녕하세요.",
  "ko-HJ": "안녕하세요.",
  ja: "こんにちは。",
};

function isRefusal(content: string) {
  return /죄송|申し訳ありません|对不起|抱歉|\bsorry\b|i cannot|i can't|as an ai|저는\s*ai|제가\s*ai|ai 앱|ai 암|불가능|자연어 처리|작성하거나|생성하는 것|できません|无法写|不能写/.test(content);
}

function line(table: Record<string, string>, language: string) {
  return table[language] ?? table.en;
}

function visibleAnswer(text: string) {
  const start = text.indexOf("<think>");
  if (start < 0) return text;
  const end = text.indexOf("</think>", start);
  if (end < 0) return text.slice(0, start).trim();
  return `${text.slice(0, start)}${text.slice(end + "</think>".length)}`.trim();
}

function collapseIndex(text: string) {
  const patterns = [/(.)\1{4,}/, /(?:\d{1,8}\s*[,，]\s*){6,}/, /(.{2,16}?)\1{3,}/];
  let index = -1;
  for (const pattern of patterns) {
    const match = pattern.exec(text);
    if (match && (index < 0 || match.index < index)) index = match.index;
  }
  return index;
}

function looksLikeGarbage(text: string) {
  const letters = text.match(/[A-Za-z\u3131-\uD79D\u3040-\u30ff\u4e00-\u9fff]/g)?.length ?? 0;
  const digits = text.match(/\d/g)?.length ?? 0;
  return letters < 4 || digits > letters * 2;
}

function isGreeting(text: string) {
  return /^(안녕(하세요)?|hello|hi|hey|こんにちは|你好)[.!?…\s]*$/i.test(text.trim());
}

function wantsLongAnswer(text: string) {
  return /소설|이야기|증명|prove|story|novel|설명|explain|証明|小説|왜|why|how|어떻게/.test(text);
}

type LocalEngine = NonNullable<ReturnType<typeof localModelEngine>>;

async function streamReply(
  engine: LocalEngine,
  messages: { role: "system" | "user" | "assistant"; content: string }[],
  maxTokens: number,
  stopRef: { current: boolean },
  onText: (text: string) => void,
) {
  const stream = await engine.chat.completions.create({
    stream: true,
    temperature: maxTokens > 80 ? 0.8 : 0.6,
    top_p: 0.9,
    repetition_penalty: 1.12,
    frequency_penalty: 0.3,
    max_tokens: maxTokens,
    messages,
  });
  let content = "";
  try {
    for await (const chunk of stream) {
      if (stopRef.current) break;
      content += chunk.choices[0]?.delta?.content ?? "";
      const visible = visibleAnswer(content);
      if (visible && isRefusal(visible)) {
        content = "";
        void engine.interruptGenerate();
        break;
      }
      const cut = collapseIndex(visible);
      if (cut >= 0) {
        content = visible.slice(0, cut).trim();
        void engine.interruptGenerate();
        break;
      }
      onText(visible);
    }
  } catch {
    // Stopping the stream closes it.
  }
  const visible = visibleAnswer(content);
  return looksLikeGarbage(visible) ? "" : visible.trim();
}

function errorText(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}

export default function LocalAssistant() {
  const { language, t } = useLanguage();
  const [supported, setSupported] = useState<boolean | null>(null);
  const [modelId, setModelId] = useState<LocalModelId>(LOCAL_MODELS[0].id);
  const [ready, setReady] = useState(() => loadedLocalModelId() === LOCAL_MODELS[0].id);
  const [progress, setProgress] = useState(ready ? 1 : 0);
  const [progressText, setProgressText] = useState("");
  const [loading, setLoading] = useState(false);
  const [writing, setWriting] = useState(false);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const logRef = useRef<HTMLDivElement>(null);
  const stopRef = useRef(false);

  useEffect(() => {
    let active = true;
    if (!navigator.gpu) {
      setSupported(false);
      return;
    }
    void navigator.gpu.requestAdapter().then(
      (adapter) => {
        if (active) setSupported(Boolean(adapter));
      },
      () => {
        if (active) setSupported(false);
      },
    );
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => watchLocalModel((report) => {
    setProgress(report.progress);
    setProgressText(report.text);
  }), []);

  useEffect(() => {
    const log = logRef.current;
    if (log) log.scrollTop = log.scrollHeight;
  }, [messages, writing]);

  const load = () => {
    setError("");
    setLoading(true);
    void loadLocalModel(modelId)
      .then(() => {
        setReady(loadedLocalModelId() === modelId);
        setProgress(1);
      })
      .catch((reason: unknown) => {
        if (errorText(reason) !== "cancelled") setError(t("assistant.failed", { message: errorText(reason) }));
      })
      .finally(() => setLoading(false));
  };

  const ask = async (event?: FormEvent) => {
    event?.preventDefault();
    const question = draft.trim();
    const engine = localModelEngine();
    if (!question || !engine || writing) return;
    const history = [...messages, { id: crypto.randomUUID(), role: "user" as const, content: question }];
    const answerId = crypto.randomUUID();
    setMessages([...history, { id: answerId, role: "assistant", content: "" }]);
    setDraft("");
    setError("");
    setWriting(true);
    stopRef.current = false;
    const prior = history
      .slice(0, -1)
      .filter((message) => message.role === "user" || (message.content.trim() && !isRefusal(message.content) && !looksLikeGarbage(message.content)))
      .slice(-4)
      .map((message) => ({ role: message.role, content: message.content }));
    const show = (content: string) => {
      setMessages((current) => current.map((message) => (message.id === answerId ? { ...message, content } : message)));
    };
    const deepseek = loadedLocalModelId().includes("DeepSeek");
    const long = wantsLongAnswer(question);
    const request = [
      { role: "system" as const, content: line(taskPrompt, language) },
      ...prior,
      { role: "user" as const, content: question },
    ];
    try {
      let content = await streamReply(engine, request, deepseek ? (long ? 2048 : 256) : long ? 768 : 80, stopRef, show);
      if (!content.trim()) {
        content = isGreeting(question) ? line(greetingReply, language) : t("assistant.hint");
      }
      show(content.trim());
    } catch (reason: unknown) {
      if (!stopRef.current) setError(t("assistant.failed", { message: errorText(reason) }));
    } finally {
      setWriting(false);
      stopRef.current = false;
    }
  };

  const stop = () => {
    stopRef.current = true;
    void localModelEngine()?.interruptGenerate();
  };

  return (
    <>
      <SideMenu />
      <Page>
        <Title>{t("assistant.title")}</Title>
        <Lead>{t("assistant.lead")}</Lead>
        <Meta>{t("assistant.hint")}</Meta>
        <Actions>
          {LOCAL_MODELS.map((model) => (
            <Button
              key={model.id}
              type="button"
              $primary={modelId === model.id}
              disabled={loading || writing}
              onClick={() => {
                setModelId(model.id);
                setReady(loadedLocalModelId() === model.id);
                setProgress(loadedLocalModelId() === model.id ? 1 : 0);
                setError("");
              }}
            >
              {model.name} · {model.note}
            </Button>
          ))}
        </Actions>
        {supported === false && <Status role="alert">{t("assistant.unsupported")}</Status>}
        {supported !== false && !ready && (
          <Actions>
            <Button type="button" $primary disabled={loading || supported === null} onClick={load}>
              {loading ? t("assistant.loading") : t("assistant.load")}
            </Button>
          </Actions>
        )}
        {(loading || (ready && progress < 1)) && (
          <Track aria-hidden="true">
            <Fill $value={progress * 100} />
          </Track>
        )}
        {loading && progressText && <Meta>{progressText}</Meta>}
        {ready && <Status>{t("assistant.ready")}</Status>}
        {error && <Status role="alert">{error}</Status>}
        <Log ref={logRef}>
          {messages.length === 0 && <Meta>{t("assistant.empty")}</Meta>}
          {messages.map((message) => (
            <Bubble key={message.id} $role={message.role}>
              {message.role === "assistant" ? (
                message.content ? <GadtacMarkdown>{message.content}</GadtacMarkdown> : t("assistant.thinking")
              ) : (
                message.content
              )}
            </Bubble>
          ))}
        </Log>
        <Row
          onSubmit={(event) => {
            void ask(event);
          }}
        >
          <Field
            value={draft}
            placeholder={t("assistant.placeholder")}
            aria-label={t("assistant.placeholder")}
            disabled={!ready || writing}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey) {
                event.preventDefault();
                void ask();
              }
            }}
          />
          {writing ? (
            <Button type="button" onClick={stop}>
              {t("assistant.stop")}
            </Button>
          ) : (
            <Button type="submit" $primary disabled={!ready || !draft.trim()}>
              {t("assistant.send")}
            </Button>
          )}
        </Row>
        {messages.length > 0 && (
          <Actions>
            <Button type="button" disabled={writing} onClick={() => setMessages([])}>
              {t("assistant.clear")}
            </Button>
          </Actions>
        )}
      </Page>
    </>
  );
}
