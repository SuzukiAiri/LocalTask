import cors from "cors";
import dotenv from "dotenv";
import express from "express";

dotenv.config({ path: ".env.local" });
dotenv.config();

const app = express();
const PORT = Number(process.env.PORT || 8787);
const LLM_ENDPOINT = process.env.LLM_ENDPOINT || "";
const LLM_API_KEY = process.env.LLM_API_KEY || "";
const LLM_MODEL = process.env.LLM_MODEL || "qwen3.5-122b-a10b";
const REQUEST_TIMEOUT_MS = Number(process.env.LLM_TIMEOUT_MS || 30000);
const AGREEMENT_DISCLAIMER =
  "本确认单为 Demo 中的任务履约说明草案，用于辅助双方明确任务边界和验收标准，不替代正式法律合同或平台正式服务协议。";

app.use(cors());
app.use(express.json({ limit: "1mb" }));

const isLLMConfigured = () => Boolean(LLM_ENDPOINT && LLM_API_KEY);

const errorCodeFromStatus = (status) => {
  if (status === 401 || status === 403) return "LLM_AUTH_ERROR";
  if (status === 429) return "LLM_RATE_LIMIT";
  return "LLM_PROVIDER_ERROR";
};

const stripJsonFence = (value) =>
  String(value || "")
    .trim()
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/```$/i, "")
    .trim();

const parseJsonContent = (value) => {
  if (value && typeof value === "object") return value;
  const cleaned = stripJsonFence(value);
  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf("{");
    const end = cleaned.lastIndexOf("}");
    if (start >= 0 && end > start) {
      return JSON.parse(cleaned.slice(start, end + 1));
    }
    throw new Error("LLM response is not JSON");
  }
};

const extractContent = (data) =>
  data?.choices?.[0]?.message?.content ||
  data?.choices?.[0]?.text ||
  data?.output_text ||
  data?.text ||
  data?.content ||
  data?.message ||
  "";

const toArray = (value) => {
  if (Array.isArray(value)) return value.map((item) => String(item || "").trim()).filter(Boolean);
  if (typeof value === "string") {
    return value
      .split(/\n|,|，|;|；/)
      .map((item) => item.trim())
      .filter(Boolean);
  }
  return [];
};

const pickString = (...values) => {
  const hit = values.find((value) => typeof value === "string" && value.trim());
  return hit ? hit.trim() : "";
};

const normalizeTaskMode = (value) => {
  const text = String(value || "").toLowerCase();
  if (["online", "offline", "hybrid"].includes(text)) return text;
  if (text.includes("线上")) return "online";
  if (text.includes("混合")) return "hybrid";
  return "offline";
};

const normalizeRiskLevel = (value) => {
  const text = String(value || "").toLowerCase();
  if (["low", "medium", "high"].includes(text)) return text;
  if (text.includes("高")) return "high";
  if (text.includes("中")) return "medium";
  if (text.includes("低")) return "low";
  return "medium";
};

const parseNumber = (value, fallback = 1) => {
  const match = String(value ?? "").match(/\d+/);
  const parsed = match ? Number(match[0]) : Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
};

const normalizeTask = (raw, inputText = "") => {
  const source = raw?.task || raw || {};
  return {
    title: pickString(source.title, source.taskTitle, inputText.slice(0, 22), "未命名任务"),
    category: pickString(source.category, source.taskCategory, "通用短期任务"),
    scenario: pickString(source.scenario, source.category, "通用"),
    taskMode: normalizeTaskMode(source.taskMode),
    location: pickString(source.location, source.address, "待补充"),
    startDate: pickString(source.startDate),
    startTime: pickString(source.startTime),
    endDate: pickString(source.endDate, source.startDate),
    endTime: pickString(source.endTime),
    timeWindow: pickString(source.timeWindow, source.rawTimeText, "待补充"),
    headcount: parseNumber(source.headcount, 1),
    budget: pickString(source.budget, "待补充"),
    requiredSkills: toArray(source.requiredSkills),
    deliverables: toArray(source.deliverables),
    acceptanceCriteria: toArray(source.acceptanceCriteria),
    description: pickString(source.description, source.notes, inputText),
    notes: pickString(source.notes, source.description, inputText),
    followUpQuestions: toArray(source.followUpQuestions),
    riskLevel: normalizeRiskLevel(source.riskLevel),
    riskReasons: toArray(source.riskReasons),
    safetyTips: toArray(source.safetyTips),
  };
};

const normalizeAgreement = (raw) => {
  const source = raw?.agreement || raw || {};
  const confirmationText = pickString(source.confirmationText);
  return {
    serviceSummary: pickString(source.serviceSummary),
    deliveryTerms: toArray(source.deliveryTerms),
    acceptanceTerms: toArray(source.acceptanceTerms),
    safetyTerms: toArray(source.safetyTerms),
    changeTerms: toArray(source.changeTerms),
    confirmationText: confirmationText.includes(AGREEMENT_DISCLAIMER)
      ? confirmationText
      : [confirmationText, AGREEMENT_DISCLAIMER].filter(Boolean).join(" "),
  };
};

const callProvider = async (messages, options = {}) => {
  if (!isLLMConfigured()) {
    return {
      ok: false,
      status: 503,
      body: {
        ok: false,
        errorCode: "LLM_NOT_CONFIGURED",
        message: "LLM provider is not configured",
      },
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(LLM_ENDPOINT, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${LLM_API_KEY}`,
      },
      signal: controller.signal,
      body: JSON.stringify({
        model: LLM_MODEL,
        temperature: options.temperature ?? 0.2,
        response_format: { type: "json_object" },
        messages,
      }),
    });

    const text = await response.text();
    if (!response.ok) {
      return {
        ok: false,
        status: response.status,
        body: {
          ok: false,
          errorCode: errorCodeFromStatus(response.status),
          message: `LLM provider returned ${response.status}`,
        },
      };
    }

    let envelope;
    try {
      envelope = JSON.parse(text);
    } catch {
      return {
        ok: false,
        status: 502,
        body: {
          ok: false,
          errorCode: "LLM_BAD_RESPONSE",
          message: "LLM provider returned non-JSON response",
        },
      };
    }

    return { ok: true, content: extractContent(envelope) };
  } catch (error) {
    if (error?.name === "AbortError") {
      return {
        ok: false,
        status: 504,
        body: { ok: false, errorCode: "LLM_TIMEOUT", message: "LLM provider request timeout" },
      };
    }
    return {
      ok: false,
      status: 502,
      body: { ok: false, errorCode: "LLM_PROVIDER_ERROR", message: "LLM provider request failed" },
    };
  } finally {
    clearTimeout(timer);
  }
};

const taskSystemPrompt = `你是 LocalTask AI 的任务结构化助手。你需要把中文自然语言任务需求转为严格 JSON。只返回 JSON，不要返回 Markdown，不要解释。

JSON 字段必须包含：
{
  "title": string,
  "category": string,
  "scenario": string,
  "taskMode": "offline" | "online" | "hybrid",
  "location": string,
  "startDate": string,
  "startTime": string,
  "endDate": string,
  "endTime": string,
  "timeWindow": string,
  "headcount": number,
  "budget": string,
  "requiredSkills": string[],
  "deliverables": string[],
  "acceptanceCriteria": string[],
  "description": string,
  "notes": string,
  "followUpQuestions": string[],
  "riskLevel": "low" | "medium" | "high",
  "riskReasons": string[],
  "safetyTips": string[]
}

规则：
- 不确定的字段填“待补充”或空字符串。
- headcount 无法确定时填 1。
- taskMode 只能是 offline、online、hybrid。
- riskLevel 只能是 low、medium、high。
- 数组字段必须是数组。
- 不要编造不存在的具体地址或身份证明信息。
- 如果涉及夜间、独自上门、儿童、隐私、证件、顾客正脸、危险作业，riskLevel 至少 high。
- 如果涉及代实名、代开户、代考试、刷单、灰产引流、代收款、违法违规，应在 riskReasons 中明确指出。`;

app.get("/api/health", (_req, res) => {
  res.json({
    ok: true,
    service: "localtask-ai-llm-proxy",
    llmConfigured: isLLMConfigured(),
    model: LLM_MODEL,
  });
});

app.post("/api/structure-task", async (req, res) => {
  const inputText = String(req.body?.inputText || "").trim();
  if (!inputText) {
    res.status(400).json({ ok: false, errorCode: "BAD_REQUEST", message: "inputText is required" });
    return;
  }

  const result = await callProvider([
    { role: "system", content: taskSystemPrompt },
    { role: "user", content: `请结构化以下任务需求：\n${inputText}` },
  ]);

  if (!result.ok) {
    res.status(result.status).json(result.body);
    return;
  }

  try {
    const task = normalizeTask(parseJsonContent(result.content), inputText);
    res.json({ ok: true, source: "qwen", task });
  } catch {
    res.status(502).json({
      ok: false,
      errorCode: "LLM_BAD_RESPONSE",
      message: "LLM provider returned invalid task JSON",
    });
  }
});

app.post("/api/enhance-agreement", async (req, res) => {
  const task = req.body?.task;
  const participants = req.body?.participants || {};
  if (!task || typeof task !== "object") {
    res.status(400).json({ ok: false, errorCode: "BAD_REQUEST", message: "task is required" });
    return;
  }

  const result = await callProvider([
    {
      role: "system",
      content: `你是 LocalTask AI 的任务确认单助手。生成正式但简洁的任务确认单草案片段，不要生成完整法律合同，不要写“本协议自动具有完整法律效力”。必须包含免责声明：“${AGREEMENT_DISCLAIMER}”。只返回 JSON，不要 Markdown。`,
    },
    {
      role: "user",
      content: `请基于以下任务和参与方生成 JSON：
任务：${JSON.stringify(task)}
参与方：${JSON.stringify(participants)}

返回格式：
{
  "serviceSummary": "简短服务摘要",
  "deliveryTerms": ["交付条款"],
  "acceptanceTerms": ["验收条款"],
  "safetyTerms": ["安全条款"],
  "changeTerms": ["变更条款"],
  "confirmationText": "双方确认文案，必须包含指定免责声明"
}`,
    },
  ]);

  if (!result.ok) {
    res.status(result.status).json(result.body);
    return;
  }

  try {
    const agreement = normalizeAgreement(parseJsonContent(result.content));
    res.json({ ok: true, source: "qwen", agreement });
  } catch {
    res.status(502).json({
      ok: false,
      errorCode: "LLM_BAD_RESPONSE",
      message: "LLM provider returned invalid agreement JSON",
    });
  }
});

app.listen(PORT, () => {
  console.log(`localtask-ai-llm-proxy listening on http://localhost:${PORT}`);
  console.log(`llmConfigured=${isLLMConfigured()} model=${LLM_MODEL}`);
});
