const TASK_MODES = ["online", "offline", "hybrid"];
const RISK_LEVELS = ["low", "medium", "high"];
const AGREEMENT_DISCLAIMER =
  "本确认单为 Demo 中的任务履约说明草案，用于辅助双方明确任务边界和验收标准，不替代正式法律合同或平台正式服务协议。";

const getLLMConfig = () => ({
  enabled: import.meta.env.VITE_ENABLE_LLM === "true",
  endpoint: import.meta.env.VITE_LLM_ENDPOINT || "",
  agreementEndpoint: import.meta.env.VITE_LLM_AGREEMENT_ENDPOINT || "",
  apiKey: import.meta.env.VITE_LLM_API_KEY || "",
  model: import.meta.env.VITE_LLM_MODEL || "",
});

export const isLLMEnabled = () => {
  const config = getLLMConfig();
  return config.enabled && !!config.endpoint;
};

const toArray = (value) => {
  if (Array.isArray(value)) {
    return value.map((item) => String(item || "").trim()).filter(Boolean);
  }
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
  if (TASK_MODES.includes(text)) return text;
  if (text.includes("线上")) return "online";
  if (text.includes("混合")) return "hybrid";
  return "offline";
};

const normalizeRiskLevel = (value) => {
  const text = String(value || "").toLowerCase();
  if (RISK_LEVELS.includes(text)) return text;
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

const extractContent = (data) => {
  if (typeof data === "string") return data;
  if (!data || typeof data !== "object") return "";
  return (
    data.choices?.[0]?.message?.content ||
    data.choices?.[0]?.text ||
    data.output_text ||
    data.text ||
    data.content ||
    data.message ||
    data.result ||
    data
  );
};

const isProxyEndpoint = (endpoint) =>
  Boolean(endpoint && (endpoint.startsWith("/api/") || endpoint.startsWith("/api")));

const postProxyJSON = async (endpoint, body, timeoutMs = 10000) => {
  const controller = new AbortController();
  const timer = globalThis.setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: controller.signal,
      body: JSON.stringify(body),
    });
    const data = await response.json().catch(() => null);
    if (!response.ok || !data?.ok) {
      throw new Error(data?.errorCode || `Proxy request failed with status ${response.status}`);
    }
    return data;
  } catch (error) {
    if (error?.name === "AbortError") {
      throw new Error("Proxy request timeout");
    }
    throw new Error(error?.message || "Proxy request failed");
  } finally {
    globalThis.clearTimeout(timer);
  }
};

const parseJsonPayload = (value) => {
  if (value && typeof value === "object") return value;
  if (typeof value !== "string") throw new Error("LLM response is empty");

  const cleaned = value
    .trim()
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/```$/i, "")
    .trim();

  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf("{");
    const end = cleaned.lastIndexOf("}");
    if (start >= 0 && end > start) {
      return JSON.parse(cleaned.slice(start, end + 1));
    }
    throw new Error("LLM response is not valid JSON");
  }
};

export const safeCallLLM = async (payload, options = {}) => {
  const config = getLLMConfig();
  const endpoint = options.endpoint || config.endpoint;
  if (!config.enabled || !endpoint) {
    throw new Error("LLM is disabled");
  }

  const timeoutMs = options.timeoutMs || 10000;
  const controller = new AbortController();
  const timer = globalThis.setTimeout(() => controller.abort(), timeoutMs);
  const headers = { "Content-Type": "application/json" };
  if (config.apiKey) headers.Authorization = `Bearer ${config.apiKey}`;

  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers,
      signal: controller.signal,
      body: JSON.stringify({
        ...(config.model && !payload.model ? { model: config.model } : {}),
        ...payload,
      }),
    });

    if (!response.ok) {
      throw new Error(`LLM request failed with status ${response.status}`);
    }

    const text = await response.text();
    if (!text.trim()) return "";

    try {
      return extractContent(JSON.parse(text));
    } catch {
      return text;
    }
  } catch (error) {
    if (error?.name === "AbortError") {
      throw new Error("LLM request timeout");
    }
    throw new Error(error?.message || "LLM request failed");
  } finally {
    globalThis.clearTimeout(timer);
  }
};

export const normalizeLLMTask = (raw, inputText = "") => {
  const source = raw?.task || raw || {};
  const title = pickString(source.title, source.taskTitle, inputText.slice(0, 22), "未命名任务");
  const category = pickString(source.category, source.taskCategory, "通用短期任务");
  const requiredSkills = toArray(source.requiredSkills).length
    ? toArray(source.requiredSkills)
    : ["沟通", "按时交付"];
  const deliverables = toArray(source.deliverables).length
    ? toArray(source.deliverables)
    : ["按任务要求提交交付物"];
  const acceptanceCriteria = toArray(source.acceptanceCriteria).length
    ? toArray(source.acceptanceCriteria)
    : ["发布方根据任务描述和交付物进行验收"];

  return {
    title,
    rawInput: pickString(source.rawInput, inputText),
    category,
    scenario: pickString(source.scenario, category),
    taskMode: normalizeTaskMode(source.taskMode),
    location: pickString(source.location, source.address, "待定"),
    startDate: pickString(source.startDate),
    startTime: pickString(source.startTime),
    endDate: pickString(source.endDate, source.startDate),
    endTime: pickString(source.endTime),
    rawTimeText: pickString(source.rawTimeText, source.timeWindow),
    timeWindow: pickString(source.timeWindow, source.rawTimeText, "尽快"),
    headcount: parseNumber(source.headcount, 1),
    budget: pickString(source.budget, "面议"),
    requiredSkills,
    deliverables,
    acceptanceCriteria,
    description: pickString(source.description, source.notes, inputText),
    notes: pickString(source.notes, source.description, inputText),
    followUpQuestions: toArray(source.followUpQuestions),
    riskLevel: normalizeRiskLevel(source.riskLevel),
    riskReasons: toArray(source.riskReasons),
    safetyTips: toArray(source.safetyTips),
    aiReasoningSteps: [],
    parseSource: "llm",
  };
};

export const validateStructuredTask = (task) => {
  const errors = [];
  if (!task || typeof task !== "object") errors.push("任务结构为空");
  if (!task?.title) errors.push("缺少任务标题");
  if (!task?.category) errors.push("缺少任务类型");
  if (!TASK_MODES.includes(task?.taskMode)) errors.push("任务模式不合法");
  if (!RISK_LEVELS.includes(task?.riskLevel)) errors.push("风险等级不合法");
  if (!Number.isFinite(Number(task?.headcount)) || Number(task?.headcount) <= 0) errors.push("人数不合法");
  if (!Array.isArray(task?.requiredSkills)) errors.push("技能要求不是数组");
  if (!Array.isArray(task?.deliverables)) errors.push("交付物不是数组");
  if (!Array.isArray(task?.acceptanceCriteria)) errors.push("验收标准不是数组");
  return { valid: errors.length === 0, errors };
};

export const structureTaskWithLLM = async (inputText) => {
  const config = getLLMConfig();
  if (isProxyEndpoint(config.endpoint)) {
    const data = await postProxyJSON(config.endpoint, { inputText }, 30000);
    const normalized = normalizeLLMTask(data.task, inputText);
    const validation = validateStructuredTask(normalized);
    if (!validation.valid) {
      throw new Error(validation.errors.join("；"));
    }
    return normalized;
  }

  const content = await safeCallLLM(
    {
      temperature: 0.2,
      response_format: { type: "json_object" },
      messages: [
        {
          role: "system",
          content:
            "你是 LocalTask AI 的任务结构化助手。只返回 JSON，不要输出 Markdown。请从中文本地生活/轻技能任务中提取结构化字段。",
        },
        {
          role: "user",
          content: `请将以下任务描述结构化为 JSON：
${inputText}

返回字段：
{
  "title": "任务标题",
  "category": "任务类型",
  "scenario": "任务场景",
  "taskMode": "online/offline/hybrid",
  "location": "地点",
  "startDate": "YYYY-MM-DD 或空字符串",
  "startTime": "HH:mm 或空字符串",
  "endDate": "YYYY-MM-DD 或空字符串",
  "endTime": "HH:mm 或空字符串",
  "timeWindow": "可读时间描述",
  "headcount": 1,
  "budget": "预算",
  "requiredSkills": ["技能"],
  "deliverables": ["交付物"],
  "acceptanceCriteria": ["验收标准"],
  "description": "补充说明",
  "notes": "补充说明",
  "followUpQuestions": ["发布前需要确认的问题"],
  "riskLevel": "low/medium/high",
  "riskReasons": ["风险原因"],
  "safetyTips": ["安全提示"]
}`,
        },
      ],
    },
    { timeoutMs: 10000 }
  );

  const normalized = normalizeLLMTask(parseJsonPayload(content), inputText);
  const validation = validateStructuredTask(normalized);
  if (!validation.valid) {
    throw new Error(validation.errors.join("；"));
  }
  return normalized;
};

const normalizeAgreementResult = (raw) => {
  const data = raw?.agreement || raw || {};
  const result = {
    serviceSummary: pickString(data.serviceSummary),
    deliveryTerms: toArray(data.deliveryTerms),
    acceptanceTerms: toArray(data.acceptanceTerms),
    safetyTerms: toArray(data.safetyTerms),
    changeTerms: toArray(data.changeTerms),
    confirmationText: pickString(data.confirmationText),
  };

  if (!result.confirmationText.includes(AGREEMENT_DISCLAIMER)) {
    result.confirmationText = [result.confirmationText, AGREEMENT_DISCLAIMER].filter(Boolean).join(" ");
  }

  const hasContent =
    result.serviceSummary ||
    result.deliveryTerms.length ||
    result.acceptanceTerms.length ||
    result.safetyTerms.length ||
    result.changeTerms.length;

  return hasContent ? result : null;
};

export const enhanceAgreementWithLLM = async (task, participants = {}) => {
  if (!isLLMEnabled()) return null;
  const config = getLLMConfig();
  const agreementEndpoint = config.agreementEndpoint || "";

  if (isProxyEndpoint(agreementEndpoint)) {
    try {
      const data = await postProxyJSON(agreementEndpoint, { task, participants }, 30000);
      return normalizeAgreementResult(data.agreement);
    } catch {
      return null;
    }
  }

  try {
    const content = await safeCallLLM(
      {
        temperature: 0.2,
        response_format: { type: "json_object" },
        messages: [
          {
            role: "system",
            content:
              "你是 LocalTask AI 的任务确认单助手。只返回 JSON，不输出 Markdown。文本应简洁、产品化、非正式法律合同。",
          },
          {
            role: "user",
            content: `请基于任务和参与方生成简短确认单增强文案。
任务：${JSON.stringify({
              title: task?.title,
              category: task?.category,
              timeWindow: task?.timeWindow,
              location: task?.location,
              budget: task?.budget,
              deliverables: task?.deliverables,
              acceptanceCriteria: task?.acceptanceCriteria,
              riskLevel: task?.riskLevel,
              riskReasons: task?.riskReasons,
            })}
参与方：${JSON.stringify(participants)}

返回 JSON：
{
  "serviceSummary": "一段 60 字以内服务摘要",
  "deliveryTerms": ["交付条款"],
  "acceptanceTerms": ["验收条款"],
  "safetyTerms": ["安全条款"],
  "changeTerms": ["变更条款"],
  "confirmationText": "双方确认文案，必须包含：${AGREEMENT_DISCLAIMER}"
}`,
          },
        ],
      },
      { timeoutMs: 10000 }
    );
    return normalizeAgreementResult(parseJsonPayload(content));
  } catch {
    return null;
  }
};
