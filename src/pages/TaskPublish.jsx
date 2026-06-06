import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Sparkles, AlertTriangle, CheckCircle, ArrowRight, Home, Pencil, Save } from "lucide-react";
import { useTask } from "@/context/TaskContext";
import { parseTaskFromText, auditTaskRisk, formatTaskTime, generateSupplementaryQuestions, generateSafetyTips } from "@/lib/agents";
import { isLLMEnabled, structureTaskWithLLM, validateStructuredTask } from "@/lib/llmClient";

const exampleTasks = [
  {
    title: "本地餐饮门店活动",
    text: "我周六下午2点到6点想找两个人帮新店开业做试吃引导，地点在五角场，预算每人300元，最好会拍短视频。",
  },
  {
    title: "探店拍摄",
    text: "我想找一个会拍小红书风格照片和短视频的人，周日下午来店里拍探店素材，预算500元，需要提交原始照片和3条短视频素材。",
  },
  {
    title: "简历修改",
    text: "我想找人今晚帮我修改一份英文简历，目标岗位是产品经理，预算120元，希望明天中午前完成。",
  },
  {
    title: "PPT 美化",
    text: "我需要找人帮我美化一份20页的商业计划书PPT，要求风格简洁专业，预算300元，两天内完成。",
  },
  {
    title: "门店巡检",
    text: "我想找人明天下午帮我去3家门店做巡检，拍照记录陈列情况并填写表格，预算400元。",
  },
  {
    title: "高风险安全示例",
    text: "我想找人晚上独自上门拍摄儿童室内活动，需要拍摄人物正脸，预算600元。",
  },
];

const splitList = (value) =>
  (value || "")
    .split(/\n|,|，/)
    .map((item) => item.trim())
    .filter(Boolean);

const joinList = (value) => (value || []).join("\n");

const taskModeLabel = {
  online: "线上",
  offline: "线下",
  hybrid: "混合",
};

const downstreamStatuses = [
  "worker_selected",
  "worker_confirmed",
  "in_progress",
  "pending_acceptance",
  "revision_required",
];

const shouldResetOnEdit = (task) =>
  downstreamStatuses.includes(task?.status) ||
  (task?.applications || []).length > 0 ||
  !!task?.selectedWorkerId ||
  !!task?.confirmedWorkerId ||
  (task?.checklist || []).length > 0 ||
  !!task?.acceptanceReport;

const canShowFollowUpQuestions = (task, isExistingEdit) => {
  if (!task) return false;
  if (!isExistingEdit) return true;
  return ["draft", "clarification_required"].includes(task.status);
};

const parseSourceLabel = {
  llm: "LLM 增强",
  local_fallback: "已使用本地解析生成",
  local: "AI 解析生成",
};

const buildQuestions = (task, auditResult) => {
  const qs = [
    ...(task.followUpQuestions || []),
    ...generateSupplementaryQuestions(task),
    ...(auditResult.requiredClarifications || []),
  ];
  return [...new Set(qs)];
};

const toDraft = (task) => ({
  title: task.title || "",
  category: task.category || "",
  taskMode: task.taskMode || "offline",
  startDate: task.startDate || "",
  startTime: task.startTime || "",
  endDate: task.endDate || task.startDate || "",
  endTime: task.endTime || "",
  location: task.location || "",
  headcount: task.headcount || 1,
  budget: task.budget || "",
  requiredSkills: joinList(task.requiredSkills),
  deliverables: joinList(task.deliverables),
  acceptanceCriteria: joinList(task.acceptanceCriteria),
  description: task.description || task.rawInput || "",
});

const TaskPublish = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const {
    currentRole,
    currentUser,
    task,
    createTask,
    updateTask,
    updateTaskCard,
    setSelectedWorker,
    setEvidence,
    setConversations,
    setCurrentConversationId,
  } = useTask();
  const [input, setInput] = useState("");
  const [parsed, setParsed] = useState(null);
  const [audit, setAudit] = useState(null);
  const [questions, setQuestions] = useState([]);
  const [safetyTips, setSafetyTips] = useState(null);
  const [isEditing, setIsEditing] = useState(false);
  const [draft, setDraft] = useState(null);
  const [isParsing, setIsParsing] = useState(false);
  const [parseNotice, setParseNotice] = useState("");

  const isExistingEdit =
    searchParams.get("edit") === "1" &&
    task &&
    (task.posterId || task.publisherId) === currentUser?.id;

  useEffect(() => {
    if (!isExistingEdit || !task) return;
    const auditResult = auditTaskRisk(task);
    const qs = buildQuestions(task, auditResult);

    setInput(task.rawInput || task.description || "");
    setParsed(task);
    setAudit(auditResult);
    setQuestions(qs);
    setSafetyTips(generateSafetyTips({ ...task, riskLevel: auditResult.riskLevel }));

    if (task.status === "completed") {
      setIsEditing(false);
      setDraft(null);
      return;
    }

    if (shouldResetOnEdit(task) && !window.confirm("修改任务内容会重置接单选择和履约状态，是否继续？")) {
      navigate("/my-tasks");
      return;
    }

    setDraft(toDraft(task));
    setIsEditing(true);
  }, [isExistingEdit, task?.id, navigate]);

  const runReview = (nextTask) => {
    const auditResult = auditTaskRisk(nextTask);
    const qs = buildQuestions(nextTask, auditResult);
    const reviewedTask = {
      ...nextTask,
      riskLevel: auditResult.riskLevel,
      riskReasons: auditResult.riskReasons,
      followUpQuestions: qs,
    };

    setParsed(reviewedTask);
    setAudit(auditResult);
    setQuestions(qs);
    setSafetyTips(generateSafetyTips(reviewedTask));

    return { auditResult, qs, reviewedTask };
  };

  const handleExampleClick = (text) => {
    setInput(text);
    setParsed(null);
    setAudit(null);
    setQuestions([]);
    setSafetyTips(null);
    setIsEditing(false);
    setDraft(null);
    setIsParsing(false);
    setParseNotice("");
  };

  const handleParse = async () => {
    if (!input.trim() || isParsing) return;
    setIsParsing(true);
    setParseNotice("");

    try {
      let result;
      if (isLLMEnabled()) {
        try {
          const llmTask = await structureTaskWithLLM(input);
          const validation = validateStructuredTask(llmTask);
          if (!validation.valid) {
            throw new Error(validation.errors.join("；"));
          }
          result = { ...llmTask, rawInput: input, parseSource: "llm" };
          setParseNotice("LLM 增强解析完成，本地风控已二次审核。");
        } catch {
          result = { ...parseTaskFromText(input), rawInput: input, parseSource: "local_fallback" };
          setParseNotice("LLM 暂不可用，已使用本地解析生成。");
        }
      } else {
        result = { ...parseTaskFromText(input), rawInput: input, parseSource: "local" };
        setParseNotice("已使用本地解析生成。");
      }

      runReview(result);
      setIsEditing(false);
      setDraft(null);
    } finally {
      setIsParsing(false);
    }
  };

  const handleStartEdit = () => {
    if (parsed?.status === "completed") return;
    if (isExistingEdit && shouldResetOnEdit(parsed) && !window.confirm("修改任务内容会重置接单选择和履约状态，是否继续？")) {
      return;
    }
    setDraft(toDraft(parsed));
    setIsEditing(true);
  };

  const handleDraftChange = (key, value) => {
    setDraft((prev) => ({ ...prev, [key]: value }));
  };

  const handleSaveEdit = () => {
    if (!draft || !parsed) return;

    const nextTask = {
      ...parsed,
      title: draft.title.trim() || "未命名任务",
      category: draft.category.trim() || "通用短期任务",
      taskMode: draft.taskMode,
      startDate: draft.startDate,
      startTime: draft.startTime,
      endDate: draft.endDate || draft.startDate,
      endTime: draft.endTime,
      rawTimeText: parsed.rawTimeText || parsed.timeWindow || "",
      timeWindow: formatTaskTime({
        startDate: draft.startDate,
        startTime: draft.startTime,
        endDate: draft.endDate || draft.startDate,
        endTime: draft.endTime,
        timeWindow: parsed.rawTimeText || parsed.timeWindow || "尽快",
      }),
      location: draft.location.trim() || "待定",
      headcount: Number(draft.headcount) || 1,
      budget: draft.budget.trim() || "面议",
      requiredSkills: splitList(draft.requiredSkills),
      deliverables: splitList(draft.deliverables),
      acceptanceCriteria: splitList(draft.acceptanceCriteria),
      rawInput: draft.description.trim() || parsed.rawInput || "",
      description: draft.description.trim() || parsed.description || "",
      notes: draft.description.trim() || "",
    };
    if (isExistingEdit && parsed.id) {
      const auditResult = auditTaskRisk(nextTask);
      const qs = buildQuestions(nextTask, auditResult);
      const nextStatus =
        parsed.status === "draft"
          ? "draft"
          : auditResult.blocked || auditResult.riskLevel === "high"
          ? "blocked"
          : "published";
      const savedTask = {
        ...nextTask,
        riskLevel: auditResult.riskLevel,
        riskReasons: auditResult.riskReasons,
        followUpQuestions: qs,
        applications: [],
        selectedWorkerIds: [],
        confirmedWorkerIds: [],
        selectedWorkerId: "",
        confirmedWorkerId: "",
        checklist: [],
        evidence: [],
        acceptanceReport: null,
        agreementConfirmations: {
          posterConfirmed: false,
          posterConfirmedAt: null,
          workerConfirmations: {},
        },
        revisionNote: "",
        status: nextStatus,
      };

      const result = updateTaskCard(parsed.id, savedTask);
      if (!result?.ok) {
        window.alert(result?.reason || "当前任务不能编辑");
        return;
      }
      setParsed(savedTask);
      setAudit(auditResult);
      setQuestions(qs);
      setSafetyTips(generateSafetyTips({ ...savedTask, riskLevel: auditResult.riskLevel }));
      setSelectedWorker(null);
      setEvidence((prev) => (prev || []).filter((item) => item.taskId !== parsed.id));
      setConversations((prev) => (prev || []).filter((item) => item.taskId !== parsed.id));
      setCurrentConversationId("");
    } else {
      runReview(nextTask);
    }

    setIsEditing(false);
  };

  const highRiskBlocked = audit?.blocked || audit?.riskLevel === "high";
  const canPublish = parsed && audit && !highRiskBlocked;

  const handlePublish = () => {
    if (!canPublish || !currentUser) return;

    if (isExistingEdit && parsed.id) {
      updateTask(parsed.id, {
        ...parsed,
        riskLevel: audit.riskLevel,
        riskReasons: audit.riskReasons,
        followUpQuestions: questions,
        status: "published",
      });
      navigate("/my-tasks");
      return;
    }

    createTask({
      ...parsed,
      riskLevel: audit.riskLevel,
      riskReasons: audit.riskReasons,
      followUpQuestions: questions,
      aiReasoningSteps: parsed.aiReasoningSteps || [],
      status: "published",
    });
    navigate("/my-tasks");
  };

  const riskColor = audit?.riskLevel === "high" ? "destructive" : audit?.riskLevel === "medium" ? "default" : "secondary";

  if (!currentUser) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-blue-50 via-white to-purple-50">
        <div className="max-w-3xl mx-auto px-4 py-20">
          <Card>
            <CardContent className="p-12 text-center space-y-4">
              <p className="text-muted-foreground">请先在首页选择一个发布方身份</p>
              <Button onClick={() => navigate("/")}>去选择身份</Button>
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }

  if (currentRole !== "publisher") {
    return (
      <div className="min-h-screen bg-gradient-to-br from-blue-50 via-white to-purple-50">
        <div className="max-w-3xl mx-auto px-4 py-20">
          <Card>
            <CardContent className="p-12 text-center space-y-4">
              <p className="text-muted-foreground">当前是接单方身份，请切换到发布方后再发布任务</p>
              <Button onClick={() => navigate("/")}>切换身份</Button>
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 via-white to-purple-50">
      <div className="max-w-3xl mx-auto px-4 py-8 space-y-6">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold">AI 任务发布</h1>
            <p className="text-muted-foreground mt-1">
              当前发布方：{currentUser.name}，输入任务描述后由 AI 生成结构化任务卡
            </p>
          </div>
          <Button variant="outline" onClick={() => navigate("/my-tasks")}>
            <Home className="mr-2 h-4 w-4" />
            返回我的发布任务
          </Button>
        </div>

        <Alert>
          <Sparkles className="h-4 w-4" />
          <AlertTitle>AI 生成结构化任务卡</AlertTitle>
          <AlertDescription>系统会自动提取时间、地点、预算、技能要求和验收标准，发布前可人工编辑确认。</AlertDescription>
        </Alert>

        {!isExistingEdit && (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Sparkles className="h-5 w-5 text-blue-600" />
                任务描述
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
                {exampleTasks.map((item) => (
                  <Button
                    key={item.title}
                    variant="outline"
                    size="sm"
                    className="justify-start h-auto py-2 text-left"
                    onClick={() => handleExampleClick(item.text)}
                  >
                    {item.title}
                  </Button>
                ))}
              </div>
              <Textarea
                placeholder="例如：明天下午需要1个人到朝阳区某咖啡店帮忙拍摄探店短视频，预算300元，需要会用手机拍摄和简单剪辑"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                rows={5}
                className="resize-none"
              />
              <Button onClick={handleParse} disabled={!input.trim() || isParsing} className="w-full">
                <Sparkles className="mr-2 h-4 w-4" />
                {isParsing ? "AI 正在理解任务需求…" : "生成任务"}
              </Button>
              {parseNotice && (
                <p className="text-xs text-muted-foreground">{parseNotice}</p>
              )}
            </CardContent>
          </Card>
        )}

        {parsed && (
          <>
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between gap-4">
                  <div className="flex items-center gap-2 flex-wrap">
                    <CardTitle>结构化任务卡</CardTitle>
                    <Badge variant={parsed.parseSource === "llm" ? "default" : "outline"}>
                      {parseSourceLabel[parsed.parseSource] || "AI 解析生成"}
                    </Badge>
                  </div>
                  {!isEditing ? (
                    parsed.status === "completed" ? (
                      <Badge variant="outline">已完成任务不可编辑</Badge>
                    ) : (
                      <Button variant="outline" size="sm" onClick={handleStartEdit}>
                        <Pencil className="mr-1 h-3 w-3" />
                        编辑任务卡
                      </Button>
                    )
                  ) : (
                    <Button size="sm" onClick={handleSaveEdit}>
                      <Save className="mr-1 h-3 w-3" />
                      保存修改
                    </Button>
                  )}
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <p className="text-xs text-muted-foreground">
                  AI 生成结果可人工编辑确认。
                </p>

                {isEditing ? (
                  <div className="space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                      <div className="space-y-1">
                        <span className="text-muted-foreground">任务标题</span>
                        <Input value={draft.title} onChange={(e) => handleDraftChange("title", e.target.value)} />
                      </div>
                      <div className="space-y-1">
                        <span className="text-muted-foreground">任务类型</span>
                        <Input value={draft.category} onChange={(e) => handleDraftChange("category", e.target.value)} />
                      </div>
                      <div className="space-y-1">
                        <span className="text-muted-foreground">任务模式</span>
                        <select
                          value={draft.taskMode}
                          onChange={(e) => handleDraftChange("taskMode", e.target.value)}
                          className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                        >
                          <option value="online">线上</option>
                          <option value="offline">线下</option>
                          <option value="hybrid">混合</option>
                        </select>
                      </div>
                      <div className="space-y-1">
                        <span className="text-muted-foreground">开始日期</span>
                        <Input type="date" value={draft.startDate} onChange={(e) => handleDraftChange("startDate", e.target.value)} />
                      </div>
                      <div className="space-y-1">
                        <span className="text-muted-foreground">开始时间</span>
                        <Input type="time" value={draft.startTime} onChange={(e) => handleDraftChange("startTime", e.target.value)} />
                      </div>
                      <div className="space-y-1">
                        <span className="text-muted-foreground">结束日期</span>
                        <Input type="date" value={draft.endDate} onChange={(e) => handleDraftChange("endDate", e.target.value)} />
                      </div>
                      <div className="space-y-1">
                        <span className="text-muted-foreground">结束时间</span>
                        <Input type="time" value={draft.endTime} onChange={(e) => handleDraftChange("endTime", e.target.value)} />
                      </div>
                      <div className="space-y-1">
                        <span className="text-muted-foreground">地点</span>
                        <Input value={draft.location} onChange={(e) => handleDraftChange("location", e.target.value)} />
                      </div>
                      <div className="space-y-1">
                        <span className="text-muted-foreground">人数</span>
                        <Input type="number" min="1" value={draft.headcount} onChange={(e) => handleDraftChange("headcount", e.target.value)} />
                      </div>
                      <div className="space-y-1 md:col-span-2">
                        <span className="text-muted-foreground">预算</span>
                        <Input value={draft.budget} onChange={(e) => handleDraftChange("budget", e.target.value)} />
                      </div>
                    </div>
                    <div className="space-y-1">
                      <span className="text-muted-foreground text-sm">技能要求（换行或逗号分隔）</span>
                      <Textarea value={draft.requiredSkills} onChange={(e) => handleDraftChange("requiredSkills", e.target.value)} rows={3} />
                    </div>
                    <div className="space-y-1">
                      <span className="text-muted-foreground text-sm">交付物（换行或逗号分隔）</span>
                      <Textarea value={draft.deliverables} onChange={(e) => handleDraftChange("deliverables", e.target.value)} rows={3} />
                    </div>
                    <div className="space-y-1">
                      <span className="text-muted-foreground text-sm">验收标准（换行或逗号分隔）</span>
                      <Textarea value={draft.acceptanceCriteria} onChange={(e) => handleDraftChange("acceptanceCriteria", e.target.value)} rows={3} />
                    </div>
                    <div className="space-y-1">
                      <span className="text-muted-foreground text-sm">补充说明</span>
                      <Textarea value={draft.description} onChange={(e) => handleDraftChange("description", e.target.value)} rows={4} />
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="grid grid-cols-2 gap-4 text-sm">
                      <div>
                        <span className="text-muted-foreground">任务标题：</span>
                        <p className="font-semibold">{parsed.title}</p>
                      </div>
                      <div>
                        <span className="text-muted-foreground">任务类型：</span>
                        <p className="font-semibold">{parsed.category}</p>
                      </div>
                      <div>
                        <span className="text-muted-foreground">场景：</span>
                        <p className="font-semibold">{parsed.scenario}</p>
                      </div>
                      <div>
                        <span className="text-muted-foreground">模式：</span>
                        <Badge variant={parsed.taskMode === "online" ? "secondary" : "default"}>
                          {taskModeLabel[parsed.taskMode] || "线下"}
                        </Badge>
                      </div>
                      <div>
                        <span className="text-muted-foreground">地点：</span>
                        <p className="font-semibold">{parsed.location}</p>
                      </div>
                      <div>
                        <span className="text-muted-foreground">时间：</span>
                        <p className="font-semibold">{formatTaskTime(parsed)}</p>
                      </div>
                      <div>
                        <span className="text-muted-foreground">人数：</span>
                        <p className="font-semibold">{parsed.headcount}人</p>
                      </div>
                      <div>
                        <span className="text-muted-foreground">预算：</span>
                        <p className="font-semibold">{parsed.budget}</p>
                      </div>
                    </div>
                    <div>
                      <span className="text-muted-foreground text-sm">技能要求：</span>
                      <div className="flex flex-wrap gap-2 mt-2">
                        {parsed.requiredSkills.map((skill, idx) => (
                          <Badge key={idx} variant="outline">{skill}</Badge>
                        ))}
                      </div>
                    </div>
                    <div>
                      <span className="text-muted-foreground text-sm">交付物：</span>
                      <ul className="list-disc list-inside mt-2 text-sm space-y-1">
                        {parsed.deliverables.map((d, idx) => (
                          <li key={idx}>{d}</li>
                        ))}
                      </ul>
                    </div>
                    <div>
                      <span className="text-muted-foreground text-sm">验收标准：</span>
                      <ul className="list-disc list-inside mt-2 text-sm space-y-1">
                        {parsed.acceptanceCriteria.map((c, idx) => (
                          <li key={idx}>{c}</li>
                        ))}
                      </ul>
                    </div>
                    {parsed.description && (
                      <div>
                        <span className="text-muted-foreground text-sm">补充说明：</span>
                        <p className="text-sm mt-1">{parsed.description}</p>
                      </div>
                    )}
                  </>
                )}
              </CardContent>
            </Card>

            {audit && (
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    {audit.riskLevel === "high" ? (
                      <AlertTriangle className="h-5 w-5 text-red-600" />
                    ) : audit.riskLevel === "medium" ? (
                      <AlertTriangle className="h-5 w-5 text-yellow-600" />
                    ) : (
                      <CheckCircle className="h-5 w-5 text-green-600" />
                    )}
                    风险审核
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-muted-foreground">风险等级</span>
                    <Badge variant={riskColor}>
                      {audit.riskLevel === "high" ? "高风险" : audit.riskLevel === "medium" ? "中风险" : "低风险"}
                    </Badge>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-muted-foreground">风险评分</span>
                    <span className="font-semibold">{audit.riskScore}/100</span>
                  </div>
                  {audit.riskReasons.length > 0 && (
                    <div>
                      <span className="text-sm text-muted-foreground">风险原因：</span>
                      <ul className="list-disc list-inside mt-2 text-sm space-y-1">
                        {audit.riskReasons.map((r, idx) => (
                          <li key={idx}>{r}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-muted-foreground">发布建议</span>
                    <Badge variant={audit.blocked ? "destructive" : "outline"}>
                      {audit.publishSuggestion}
                    </Badge>
                  </div>
                </CardContent>
              </Card>
            )}

            {safetyTips && (
              <Alert variant={safetyTips.level === "high" ? "destructive" : "default"}>
                <AlertTriangle className="h-4 w-4" />
                <AlertTitle>安全提示</AlertTitle>
                <AlertDescription>
                  <p className="font-semibold mb-2">{safetyTips.title}</p>
                  <ul className="list-disc list-inside space-y-1 text-sm">
                    {safetyTips.suggestions.map((s, idx) => (
                      <li key={idx}>{s}</li>
                    ))}
                  </ul>
                </AlertDescription>
              </Alert>
            )}

            {questions.length > 0 && canShowFollowUpQuestions(parsed, isExistingEdit) && (
              <Card>
                <CardHeader>
                  <CardTitle>AI 补充问题</CardTitle>
                </CardHeader>
                <CardContent>
                  <ul className="list-disc list-inside space-y-2 text-sm">
                    {questions.map((q, idx) => (
                      <li key={idx}>{q}</li>
                    ))}
                  </ul>
                </CardContent>
              </Card>
            )}

            {highRiskBlocked && (
              <Alert variant="destructive">
                <AlertTriangle className="h-4 w-4" />
                <AlertTitle>该任务需要安全复核</AlertTitle>
                <AlertDescription>
                  高风险或违规任务在 Demo 中不会直接发布，也不会进入接单匹配流程。
                </AlertDescription>
              </Alert>
            )}

            {isExistingEdit ? (
              <Button
                className="w-full"
                size="lg"
                variant="outline"
                onClick={() => navigate("/task-detail")}
                disabled={isEditing}
              >
                返回任务详情 <ArrowRight className="ml-2 h-4 w-4" />
              </Button>
            ) : (
              <Button
                className="w-full"
                size="lg"
                onClick={handlePublish}
                disabled={!canPublish || isEditing}
              >
                发布任务 <ArrowRight className="ml-2 h-4 w-4" />
              </Button>
            )}
          </>
        )}
      </div>
    </div>
  );
};

export default TaskPublish;
