export type AIProvider = "openai-compatible" | "anthropic";

export interface AIConfig {
  provider: AIProvider;
  apiKey: string;
  baseUrl: string;
  model: string;
  timeoutMs: number;
  temperature: number;
}

export interface PatchAIPrompt {
  title: string;
  category: string;
  findingId: string;
  findingTitle: string;
  severity: string;
  file: string;
  line: number | null;
  message: string;
  imports: string[];
  declaration: string | null;
  relatedCalls: string[];
  nearbyCode: string;
}

function readEnvValue(...names: string[]) {
  for (const name of names) {
    const value = process.env[name]?.trim();

    if (value) {
      return value;
    }
  }

  return null;
}

export function loadAIConfig(): AIConfig | null {
  const provider = (readEnvValue("AI_PROVIDER") ?? (process.env.ANTHROPIC_API_KEY ? "anthropic" : "openai-compatible")) as AIProvider;
  const apiKey = readEnvValue("AI_API_KEY", "OPENAI_API_KEY", "ANTHROPIC_API_KEY");

  if (!apiKey) {
    return null;
  }

  const baseUrl =
    readEnvValue("AI_BASE_URL") ??
    (provider === "anthropic" ? "https://api.anthropic.com/v1" : "https://api.openai.com/v1");

  return {
    provider,
    apiKey,
    baseUrl,
    model: readEnvValue("AI_MODEL") ?? (provider === "anthropic" ? "claude-3-5-sonnet-latest" : "gpt-5.3-codex"),
    timeoutMs: Number(readEnvValue("AI_TIMEOUT_MS") ?? "60000"),
    temperature: Number(readEnvValue("AI_TEMPERATURE") ?? "0.0"), // Lower temperature for more deterministic patches
  };
}

function buildPatchPrompt(input: PatchAIPrompt) {
  const sections = [
    "You are a specialized security hardening agent. Your goal is to generate precise, correct, and minimal patches to fix security vulnerabilities.",
    "",
    "# System",
    "- Output must be ONLY valid JSON.",
    "- Never include markdown fences (```json) or conversational filler.",
    "- Ground all changes in the provided source code.",
    "- Prefer the smallest safe change that effectively addresses the security concern.",
    "",
    "# Doing Tasks",
    "- Read relevant code before changing it and keep changes tightly scoped to the request.",
    "- Do not add speculative abstractions, compatibility shims, or unrelated cleanup.",
    "- Be careful not to introduce NEW security vulnerabilities (e.g. command injection, XSS, or SQL injection) while fixing existing ones.",
    "- If using search-replace operations, ensure `oldString` matches the original code exactly, including indentation.",
    "",
    "# Task",
    `Address security finding: ${input.title}`,
    `Category: ${input.category}`,
    `Message: ${input.message}`,
    `Finding ID: ${input.findingId}`,
    `Severity: ${input.severity}`,
    "",
    "# Context",
    `File: ${input.file}`,
    `Reference Line: ${input.line ?? "unknown"}`,
    `Declaration: ${input.declaration ?? "none"}`,
    `Imports context: ${input.imports.join(", ") || "none"}`,
    `Related calls: ${input.relatedCalls.join(", ") || "none"}`,
    "",
    "## Code Snippet",
    input.nearbyCode,
    "",
    "# Output Format",
    "Return a JSON object with this exact shape:",
    JSON.stringify({
      title: "Brief title of the fix",
      explanation: "Detailed security explanation of the change",
      confidence: 0.95,
      riskReductionEstimate: 0.8,
      affectedFiles: [input.file],
      operations: [
        {
          file: input.file,
          operation: "replace",
          oldString: "exact literal string to find",
          newString: "replacement string",
          reason: "why this specific change was made"
        }
      ]
    }, null, 2)
  ];

  return sections.join("\n");
}

async function fetchWithTimeout(url: string, init: RequestInit, timeoutMs: number) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  try {
    return await fetch(url, {
      ...init,
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timeout);
  }
}

async function callOpenAICompatible(config: AIConfig, prompt: string) {
  const response = await fetchWithTimeout(
    `${config.baseUrl.replace(/\/$/, "")}/chat/completions`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${config.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: config.model,
        temperature: config.temperature,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: "Respond only with valid JSON." },
          { role: "user", content: prompt },
        ],
      }),
    },
    config.timeoutMs
  );

  const payload = (await response.json().catch(() => null)) as
    | { error?: { message?: string }; choices?: Array<{ message?: { content?: string | null } }> }
    | null;

  if (!response.ok) {
    throw new Error(payload?.error?.message ?? `AI request failed with status ${response.status}`);
  }

  return payload?.choices?.[0]?.message?.content ?? null;
}

async function callAnthropic(config: AIConfig, prompt: string) {
  const response = await fetchWithTimeout(
    `${config.baseUrl.replace(/\/$/, "")}/messages`,
    {
      method: "POST",
      headers: {
        "x-api-key": config.apiKey,
        "anthropic-version": "2023-06-01",
        "content-type": "application/json",
      },
      body: JSON.stringify({
        model: config.model,
        temperature: config.temperature,
        max_tokens: 4096,
        system: "Respond only with valid JSON.",
        messages: [{ role: "user", content: prompt }],
      }),
    },
    config.timeoutMs
  );

  const payload = (await response.json().catch(() => null)) as
    | { error?: { message?: string }; content?: Array<{ type?: string; text?: string }> }
    | null;

  if (!response.ok) {
    throw new Error(payload?.error?.message ?? `AI request failed with status ${response.status}`);
  }

  return payload?.content?.find((block) => block.type === "text")?.text ?? null;
}

export async function generatePatchJSONFromAI(config: AIConfig, input: PatchAIPrompt) {
  const prompt = buildPatchPrompt(input);
  const content =
    config.provider === "anthropic" ? await callAnthropic(config, prompt) : await callOpenAICompatible(config, prompt);

  if (!content) {
    throw new Error("AI response did not contain patch JSON");
  }

  return content;
}