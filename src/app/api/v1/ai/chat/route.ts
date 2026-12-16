import { z } from "zod";
import {
  buildScopedAiContext,
  canUseOfficerAssistant,
} from "@/lib/server/ai-context";
import { generateGeminiReply, type GeminiHistoryTurn } from "@/lib/server/gemini";
import {
  ApiError,
  apiError,
  apiOk,
  parseJsonBody,
  requireAuth,
} from "@/lib/server/http";

export const dynamic = "force-dynamic";

const historyItemSchema = z.object({
  role: z.enum(["user", "assistant"]),
  text: z.string().trim().min(1).max(3000),
});

const chatPostSchema = z
  .object({
    message: z
      .string()
      .trim()
      .min(1, "Pertanyaan tidak boleh kosong")
      .max(2000, "Pertanyaan maksimal 2000 karakter"),
    history: z.array(historyItemSchema).max(16).optional().default([]),
  })
  .strict();

export async function GET(request: Request) {
  try {
    const auth = await requireAuth(request);
    if (!canUseOfficerAssistant(auth.perms)) {
      throw new ApiError(
        403,
        "Asisten AI Pengurus hanya tersedia untuk akun pengurus organisasi.",
        "FORBIDDEN",
      );
    }

    const context = await buildScopedAiContext(auth.perms);
    return apiOk({
      scope: context.scope,
      suggestedPrompts: context.suggestedPrompts,
      readOnly: true,
    });
  } catch (error) {
    return apiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireAuth(request);
    if (!canUseOfficerAssistant(auth.perms)) {
      throw new ApiError(
        403,
        "Asisten AI Pengurus hanya tersedia untuk akun pengurus organisasi.",
        "FORBIDDEN",
      );
    }

    const body = chatPostSchema.parse(await parseJsonBody(request));
    const context = await buildScopedAiContext(auth.perms);

    const historyTurns: GeminiHistoryTurn[] = body.history.map((item) => ({
      role: item.role === "assistant" ? "model" : "user",
      text: item.text,
    }));

    const result = await generateGeminiReply({
      systemInstruction: context.systemInstruction,
      history: historyTurns,
      userMessage: body.message,
    });

    return apiOk({
      reply: result.reply,
      model: result.model,
      scope: context.scope,
      readOnly: true,
      generatedAt: new Date().toISOString(),
    });
  } catch (error) {
    return apiError(error);
  }
}
