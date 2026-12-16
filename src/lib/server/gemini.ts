import { getGeminiEnv } from "@/lib/server/env";
import { ApiError } from "@/lib/server/http";

export interface GeminiHistoryTurn {
  role: "user" | "model";
  text: string;
}

export interface GenerateGeminiReplyInput {
  systemInstruction: string;
  history: GeminiHistoryTurn[];
  userMessage: string;
  modelOverride?: string;
}

export interface GenerateGeminiReplyResult {
  reply: string;
  model: string;
}

interface GeminiCandidatePart {
  text?: string;
  thought?: boolean;
}

interface GeminiResponsePayload {
  candidates?: Array<{
    content?: {
      parts?: GeminiCandidatePart[];
    };
    finishReason?: string;
  }>;
  error?: {
    code?: number;
    message?: string;
    status?: string;
  };
}

function buildGenerateEndpoint(model: string, apiKey: string): string {
  const safeModel = model.replace(/^models\//, "").trim();
  return `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    safeModel,
  )}:generateContent?key=${encodeURIComponent(apiKey)}`;
}

async function callGeminiOnce(
  model: string,
  apiKey: string,
  body: Record<string, unknown>,
): Promise<{ status: number; payload: GeminiResponsePayload | null }> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 30_000);
  try {
    const res = await fetch(buildGenerateEndpoint(model, apiKey), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
      signal: controller.signal,
      cache: "no-store",
    });

    const text = await res.text();
    let payload: GeminiResponsePayload | null = null;
    try {
      payload = text ? (JSON.parse(text) as GeminiResponsePayload) : null;
    } catch {
      payload = null;
    }
    return { status: res.status, payload };
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      throw new ApiError(
        504,
        "Asisten AI membutuhkan waktu terlalu lama. Coba ringkas pertanyaanmu.",
        "GEMINI_TIMEOUT",
      );
    }
    throw new ApiError(
      502,
      "Tidak dapat terhubung ke layanan Gemini AI saat ini.",
      "GEMINI_NETWORK_ERROR",
    );
  } finally {
    clearTimeout(timeout);
  }
}

export async function generateGeminiReply(
  input: GenerateGeminiReplyInput,
): Promise<GenerateGeminiReplyResult> {
  const { apiKey, model: configuredModel } = getGeminiEnv();
  const primaryModel = (input.modelOverride || configuredModel || "gemini-3.5-flash-lite").trim();
  const fallbackModel = "gemini-3-flash-preview";

  const trimmedHistory = input.history
    .filter((t) => t.text.trim().length > 0)
    .slice(-10)
    .map((t) => ({
      role: t.role,
      parts: [{ text: t.text.trim().slice(0, 3000) }],
    }));

  const requestBody: Record<string, unknown> = {
    system_instruction: {
      parts: [{ text: input.systemInstruction }],
    },
    contents: [
      ...trimmedHistory,
      {
        role: "user",
        parts: [{ text: input.userMessage.trim() }],
      },
    ],
    generationConfig: {
      temperature: 0.25,
      maxOutputTokens: 1400,
    },
  };

  let activeModel = primaryModel;
  let result = await callGeminiOnce(activeModel, apiKey, requestBody);

  if (result.status === 404 && activeModel !== fallbackModel) {
    activeModel = fallbackModel;
    result = await callGeminiOnce(activeModel, apiKey, requestBody);
  }

  if (result.status < 200 || result.status >= 300) {
    const providerMsg = result.payload?.error?.message || "";
    if (result.status === 429) {
      throw new ApiError(
        429,
        "Kuota permintaan Gemini AI sedang penuh. Tunggu beberapa saat lalu coba lagi.",
        "GEMINI_RATE_LIMIT",
      );
    }
    if (result.status === 401 || result.status === 403) {
      throw new ApiError(
        502,
        "Koneksi kunci Gemini AI ditolak server Google. Hubungi Admin untuk memeriksa GEMINI_API_KEY.",
        "GEMINI_AUTH_FAILED",
      );
    }
    throw new ApiError(
      502,
      providerMsg
        ? `Layanan Gemini AI mengembalikan kendala (${result.status}): ${providerMsg}`
        : `Layanan Gemini AI mengembalikan status ${result.status}.`,
      "GEMINI_API_ERROR",
    );
  }

  const parts = result.payload?.candidates?.[0]?.content?.parts ?? [];
  const replyText = parts
    .filter((part) => !part.thought && typeof part.text === "string")
    .map((part) => part.text ?? "")
    .join("")
    .trim();

  if (!replyText) {
    throw new ApiError(
      502,
      "Asisten AI tidak mengembalikan jawaban. Silakan ulangi pertanyaanmu.",
      "GEMINI_EMPTY_REPLY",
    );
  }

  return {
    reply: replyText,
    model: activeModel,
  };
}
