import type { InitProgressReport, MLCEngineInterface } from "@mlc-ai/web-llm";

export const LOCAL_MODELS = [
  {
    id: "Qwen2.5-0.5B-Instruct-q4f16_1-MLC",
    name: "Qwen 0.5B",
    note: "1 GB",
  },
  {
    id: "DeepSeek-R1-Distill-Qwen-7B-q4f16_1-MLC",
    name: "DeepSeek R1 7B",
    note: "5 GB",
  },
] as const;

export type LocalModelId = (typeof LOCAL_MODELS)[number]["id"];

type ProgressListener = (report: InitProgressReport) => void;

let engine: MLCEngineInterface | null = null;
let loadedId = "";
let loadGeneration = 0;
let loading: Promise<MLCEngineInterface> | null = null;
const listeners = new Set<ProgressListener>();

export function localModelEngine() {
  return engine;
}

export function loadedLocalModelId() {
  return loadedId;
}

export function watchLocalModel(listener: ProgressListener) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function loadLocalModel(modelId: LocalModelId) {
  if (engine && loadedId === modelId) return Promise.resolve(engine);
  const generation = ++loadGeneration;
  const previous = engine;
  engine = null;
  loadedId = "";
  loading = import("@mlc-ai/web-llm")
    .then(async ({ CreateMLCEngine, prebuiltAppConfig }) => {
      if (previous) {
        try {
          await previous.unload();
        } catch {
          // The previous model is already gone.
        }
      }
      if (generation !== loadGeneration) throw new Error("cancelled");
      const created = await CreateMLCEngine(
        modelId,
        {
          appConfig: { ...prebuiltAppConfig, cacheBackend: "indexeddb" },
          initProgressCallback: (report) => {
            for (const listener of listeners) listener(report);
          },
        },
        { context_window_size: 2048 },
      );
      if (generation !== loadGeneration) {
        await created.unload();
        throw new Error("cancelled");
      }
      engine = created;
      loadedId = modelId;
      return created;
    })
    .catch((error: unknown) => {
      if (generation === loadGeneration) loading = null;
      throw error;
    });
  return loading;
}
