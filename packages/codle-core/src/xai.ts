export const XAI_BASE = (process.env.XAI_BASE_URL || "https://api.x.ai/v1").replace(/\/+$/, "");
export const DEFAULT_XAI_MODEL = "grok-4";

export interface XaiMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface XaiResult {
  ok: boolean;
  text?: string;
  models?: string[];
  error?: string;
  status?: number;
}

function headers(apiKey: string): Record<string, string> {
  return {
    "Content-Type": "application/json",
    Authorization: `Bearer ${apiKey}`,
  };
}

function cleanError(status: number): string {
  if (status === 401 || status === 403) {
    return "The xAI key was rejected. Check the key and try again.";
  }
  if (status === 429) {
    return "xAI rate limit reached. Wait and try again.";
  }
  if (status === 404) {
    return "The selected xAI model is not available for this key.";
  }
  return `xAI returned HTTP ${status}.`;
}

export async function testXaiKey(apiKey: string): Promise<XaiResult> {
  try {
    const response = await fetch(`${XAI_BASE}/models`, {
      headers: headers(apiKey),
      signal: AbortSignal.timeout(15_000),
    });
    if (!response.ok) {
      return { ok: false, status: response.status, error: cleanError(response.status) };
    }
    const body = (await response.json()) as { data?: Array<{ id?: string }> };
    return {
      ok: true,
      status: response.status,
      models: (body.data || []).map((item) => item.id).filter((id): id is string => Boolean(id)),
    };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Could not reach xAI.",
    };
  }
}

export async function xaiChat(
  apiKey: string,
  model: string,
  messages: XaiMessage[],
  timeoutMs = 60_000
): Promise<XaiResult> {
  try {
    const response = await fetch(`${XAI_BASE}/chat/completions`, {
      method: "POST",
      headers: headers(apiKey),
      body: JSON.stringify({
        model,
        messages,
        temperature: 0.1,
        max_tokens: 900,
      }),
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!response.ok) {
      return { ok: false, status: response.status, error: cleanError(response.status) };
    }
    const body = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const text = body.choices?.[0]?.message?.content;
    if (!text) {
      return { ok: false, error: "xAI returned an empty response." };
    }
    return { ok: true, text };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Could not reach xAI.",
    };
  }
}
