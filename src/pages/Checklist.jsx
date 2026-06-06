import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Textarea } from "@/components/ui/textarea";
import { Camera, MapPin, FileCheck, UserCheck, FileText, Video, Home, Sparkles, AlertTriangle, CheckCircle } from "lucide-react";
import { useTask } from "@/context/TaskContext";
import { generateAcceptanceReport, generateChecklist } from "@/lib/agents";
import { getAllowedActions, getConfirmedWorkerIds, getSelectedWorkerIds, isAgreementReady } from "@/lib/stateMachine";

const iconMap = {
  checkin: MapPin,
  photo: Camera,
  video: Video,
  file: FileText,
  text: FileText,
  confirmation: UserCheck,
};

const statusMap = {
  not_submitted: { label: "未提交", variant: "secondary" },
  submitted: { label: "已提交", variant: "default" },
  needs_revision: { label: "需补充", variant: "outline" },
  accepted: { label: "已采纳", variant: "default" },
};

const evidenceExamples = {
  checkin: "已到达任务地点，并与现场联系人确认任务开始。",
  photo: "已拍摄门店门头、活动区域和交付现场。",
  video: "已完成短视频素材采集，素材覆盖现场环境和关键交付过程。",
  file: "已整理交付文件，文件内容与任务要求一致。",
  text: "本次任务已按约定完成，现场沟通顺利，相关材料已提交。",
  confirmation: "已与发布方确认核心交付内容，等待最终验收。",
};

const mockFileMap = {
  photo: ["现场照片_1.jpg", "现场照片_2.jpg"],
  video: ["短视频素材_1.mp4"],
  file: ["交付说明.docx", "巡检表.xlsx"],
};

const inputLabelMap = {
  checkin: "到场说明",
  photo: "照片说明",
  video: "视频说明",
  file: "文件说明",
  text: "履约总结",
  confirmation: "确认说明",
};

const submitLabelMap = {
  checkin: "提交到场确认",
  photo: "提交照片证据",
  video: "提交视频素材",
  file: "提交文件交付",
  text: "提交文字总结",
  confirmation: "提交确认说明",
};

const uploadLabelMap = {
  photo: "模拟上传照片",
  video: "模拟上传视频",
  file: "模拟上传文件",
};

const makeEvidencePayload = (item, draft = {}) => {
  const type = item.evidenceType || "text";
  const base = {
    checklistItemId: item.id,
    type,
    title: item.title,
    description: item.description,
    required: item.required,
  };
  return {
    ...base,
    content: (draft.content || "").trim() || evidenceExamples[type] || evidenceExamples.text,
    mockFiles: draft.mockFiles?.length ? draft.mockFiles : mockFileMap[type] || [],
  };
};

const Checklist = () => {
  const navigate = useNavigate();
  const {
    currentRole,
    currentUser,
    actor,
    task,
    selectedWorker,
    checklist,
    setChecklist,
    getTaskEvidence,
    submitEvidence,
    requestAcceptance,
    approveAcceptance,
    requestRevision,
    getWorkerById,
  } = useTask();
  const [missingTips, setMissingTips] = useState([]);
  const [evidenceDrafts, setEvidenceDrafts] = useState({});

  useEffect(() => {
    const agreementReady = task ? isAgreementReady(task).ready || task.status === "completed" : false;
    if (task && agreementReady && (!task.checklist || task.checklist.length === 0) && (!checklist || checklist.length === 0)) {
      setChecklist(generateChecklist(task));
    }
  }, [task, checklist, setChecklist]);

  const items = useMemo(() => {
    if (!task) return [];
    return checklist?.length ? checklist : task.checklist || [];
  }, [task, checklist]);

  const allEvidenceItems = task ? getTaskEvidence(task.id) : [];
  const evidenceItems =
    currentRole === "worker"
      ? allEvidenceItems.filter((item) => (item.workerId || item.submittedBy) === currentUser?.id)
      : allEvidenceItems;
  const submittedCount = items.filter((item) =>
    evidenceItems.some((e) => e.checklistItemId === item.id && ["submitted", "accepted"].includes(e.status))
  ).length;
  const requiredItems = items.filter((item) => item.required);
  const requiredSubmitted = requiredItems.filter((item) =>
    evidenceItems.some((e) => e.checklistItemId === item.id && ["submitted", "accepted"].includes(e.status))
  ).length;
  const progress = items.length ? Math.round((submittedCount / items.length) * 100) : 0;
  const report = task ? generateAcceptanceReport({ ...task, checklist: items }, evidenceItems) : null;

  if (!currentUser) {
    return (
      <div className="text-center py-20 space-y-4">
        <p className="text-muted-foreground">请先选择身份</p>
        <Button onClick={() => navigate("/")}>去选择身份</Button>
      </div>
    );
  }

  if (!task) {
    return (
      <div className="text-center py-20 space-y-4">
        <p className="text-muted-foreground">请先选择一个任务</p>
        <Button onClick={() => navigate(currentRole === "worker" ? "/worker-tasks" : "/my-tasks")}>
          返回任务列表
        </Button>
      </div>
    );
  }

  const isPublisher = currentRole === "publisher" && (task.posterId || task.publisherId) === currentUser.id;
  const isConfirmedWorker = currentRole === "worker" && getConfirmedWorkerIds(task).includes(currentUser.id);
  const actions = getAllowedActions(task, actor, { evidenceItems: allEvidenceItems });
  const hasAction = (action) => actions.includes(action);
  const agreementCheck = isAgreementReady(task, (workerId) => getWorkerById(workerId)?.name || workerId);
  const canViewChecklist = hasAction("enter_checklist") || hasAction("view_acceptance") || hasAction("view_history") || isPublisher || isConfirmedWorker;

  if (!canViewChecklist || ["blocked", "deleted", "cancelled"].includes(task.status)) {
    return (
      <div className="text-center py-20 space-y-4">
        <p className="text-muted-foreground">当前身份无权查看该任务履约内容</p>
        <Button onClick={() => navigate(currentRole === "worker" ? "/worker-tasks" : "/my-tasks")}>
          返回任务列表
        </Button>
      </div>
    );
  }

  if (!selectedWorker && getConfirmedWorkerIds(task).length === 0 && getSelectedWorkerIds(task).length === 0) {
    return (
      <div className="text-center py-20 space-y-4">
        <p className="text-muted-foreground">请先等待接单方确认接单</p>
        <Button onClick={() => navigate("/my-tasks")}>返回我的发布任务</Button>
      </div>
    );
  }

  if (!agreementCheck.ready && task.status !== "completed") {
    return (
      <div className="max-w-3xl mx-auto py-16 space-y-4">
        <Card>
          <CardContent className="p-8 text-center space-y-4">
            <p className="font-semibold">任务确认单尚未完成确认</p>
            <p className="text-sm text-muted-foreground">
              {agreementCheck.missing.join("、")}。确认完成后才能进入履约清单、提交证据或申请验收。
            </p>
            <div className="flex gap-2 justify-center flex-wrap">
              <Button onClick={() => navigate(`/agreement/${task.id}`)}>
                查看任务确认单
              </Button>
              <Button variant="outline" onClick={() => navigate(currentRole === "publisher" ? "/my-tasks" : "/worker-tasks")}>
                返回任务列表
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  const canSubmitEvidence = hasAction("submit_evidence");
  const canRequestAcceptance = hasAction("request_acceptance");
  const canApprove = hasAction("approve_acceptance");

  const handleDraftChange = (itemId, key, value) => {
    setEvidenceDrafts((prev) => ({
      ...prev,
      [itemId]: {
        ...(prev[itemId] || {}),
        [key]: value,
      },
    }));
  };

  const handleFillExample = (item) => {
    handleDraftChange(item.id, "content", evidenceExamples[item.evidenceType] || evidenceExamples.text);
  };

  const handleMockUpload = (item) => {
    handleDraftChange(item.id, "mockFiles", mockFileMap[item.evidenceType] || []);
  };

  const handleSubmitEvidence = (item) => {
    const draft = evidenceDrafts[item.id] || {};
    const autoDraft = {
      ...draft,
      mockFiles: draft.mockFiles?.length ? draft.mockFiles : mockFileMap[item.evidenceType] || [],
    };
    const payload = makeEvidencePayload(item, autoDraft);
    const ok = submitEvidence(task.id, payload);
    if (ok) {
      setEvidenceDrafts((prev) => ({
        ...prev,
        [item.id]: {
          content: payload.content,
          mockFiles: payload.mockFiles,
        },
      }));
    }
    setMissingTips([]);
  };

  const handleRequestAcceptance = () => {
    const result = requestAcceptance(task.id);
    if (!result.ok) {
      setMissingTips(result.missing || []);
      return;
    }
    setMissingTips([]);
  };

  const handleApprove = () => {
    approveAcceptance(task.id);
  };

  const handleRevision = () => {
    const note = window.prompt("请填写补充材料要求", "请补充短视频素材或扫码人数截图。");
    if (!note) return;
    requestRevision(task.id, note);
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div className="space-y-2">
          <h1 className="text-3xl font-bold">{isPublisher ? "任务验收" : "履约证据提交"}</h1>
          <p className="text-muted-foreground">
            「{task.title}」的履约清单与证据记录
          </p>
        </div>
        <Button variant="outline" onClick={() => navigate(currentRole === "publisher" ? "/my-tasks" : "/worker-tasks")}>
          <Home className="mr-2 h-4 w-4" />
          {currentRole === "publisher" ? "返回我的发布任务" : "返回我的接单"}
        </Button>
      </div>

      {task.status === "revision_required" && task.revisionNote && (
        <Alert>
          <AlertTriangle className="h-4 w-4" />
          <AlertTitle>发布方要求补充材料</AlertTitle>
          <AlertDescription>{task.revisionNote}</AlertDescription>
        </Alert>
      )}

      <Card>
        <CardContent className="p-4 space-y-2">
          <div className="flex justify-between text-sm">
            <span>必填证据 {requiredSubmitted}/{requiredItems.length}，总进度 {submittedCount}/{items.length}</span>
            <span>{progress}%</span>
          </div>
          <Progress value={progress} className="h-2" />
        </CardContent>
      </Card>

      {missingTips.length > 0 && (
        <Alert variant="destructive">
          <AlertTriangle className="h-4 w-4" />
          <AlertTitle>还缺少必填证据</AlertTitle>
          <AlertDescription>{missingTips.join("、")}</AlertDescription>
        </Alert>
      )}

      {isPublisher && (
        <Card>
          <CardHeader>
            <CardTitle>按接单者分组的履约证据</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {getConfirmedWorkerIds(task).length === 0 ? (
              <p className="text-sm text-muted-foreground">暂无已确认接单者。</p>
            ) : (
              getConfirmedWorkerIds(task).map((workerId) => {
                const worker = getWorkerById(workerId);
                const workerEvidence = allEvidenceItems.filter((item) => (item.workerId || item.submittedBy) === workerId);
                return (
                  <div key={workerId} className="rounded-lg border p-3 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold">{worker?.name || workerId}</span>
                      <Badge variant="outline">{workerEvidence.length} 项证据</Badge>
                    </div>
                    {workerEvidence.length === 0 ? (
                      <p className="text-sm text-muted-foreground">该接单者暂未提交证据。</p>
                    ) : (
                      <div className="space-y-1">
                        {workerEvidence.map((item) => (
                          <div key={item.id} className="rounded-md bg-muted/40 p-2 text-sm text-muted-foreground space-y-1">
                            <p className="font-medium text-foreground">{item.title}</p>
                            <p>{item.content || "已提交"}</p>
                            {(item.mockFiles || []).length > 0 && (
                              <p className="text-xs">模拟文件：{item.mockFiles.join("、")}</p>
                            )}
                            {item.submittedAt && (
                              <p className="text-xs">提交时间：{new Date(item.submittedAt).toLocaleString()}</p>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </CardContent>
        </Card>
      )}

      <div className="space-y-3">
        {items.map((item) => {
          const evidence = evidenceItems.find((e) => e.checklistItemId === item.id);
          const status = statusMap[evidence?.status || "not_submitted"];
          const Icon = iconMap[item.evidenceType] || FileCheck;
          const draft = evidenceDrafts[item.id] || {
            content: evidence?.content || "",
            mockFiles: evidence?.mockFiles || [],
          };
          const currentFiles = draft.mockFiles?.length ? draft.mockFiles : evidence?.mockFiles || [];
          const inputLabel = inputLabelMap[item.evidenceType] || "履约说明";
          const submitLabel = submitLabelMap[item.evidenceType] || "提交证据";
          const canMockUpload = ["photo", "video", "file"].includes(item.evidenceType);
          const isCheckin = item.evidenceType === "checkin";

          return (
            <Card key={item.id} className={evidence ? "border-green-200 bg-green-50/30" : ""}>
              <CardContent className="p-4 space-y-4">
                <div className="flex items-start gap-4">
                  <div className="mt-1 rounded-full bg-muted p-2">
                    <Icon className="h-4 w-4 text-muted-foreground" />
                  </div>
                  <div className="flex-1 space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-semibold">{item.title}</span>
                      {item.required && <Badge variant="destructive" className="text-[10px]">必填</Badge>}
                      <Badge variant={status.variant} className="text-[10px]">{status.label}</Badge>
                    </div>
                    <p className="text-sm text-muted-foreground">{item.description}</p>
                    <p className="text-xs text-muted-foreground">证据类型：{item.evidenceType}</p>
                    {evidence && (
                      <div className="text-xs text-muted-foreground space-y-1 pt-2">
                        <p>{evidence.content}</p>
                        {(evidence.mockFiles || []).length > 0 && (
                          <p>模拟文件：{evidence.mockFiles.join("、")}</p>
                        )}
                        {evidence.submittedAt && (
                          <p>提交时间：{new Date(evidence.submittedAt).toLocaleString()}</p>
                        )}
                      </div>
                    )}
                  </div>
                </div>
                {canSubmitEvidence && (
                  <div className="rounded-lg border bg-background p-3 space-y-3">
                    {isCheckin && (
                      <div className="grid md:grid-cols-2 gap-2 text-xs text-muted-foreground">
                        <p>任务地点：{task.location || "待定"}</p>
                        <p>模拟提交时间：{new Date().toLocaleString()}</p>
                      </div>
                    )}
                    {canMockUpload && (
                      <div className="space-y-2">
                        <Button type="button" size="sm" variant="outline" onClick={() => handleMockUpload(item)}>
                          {uploadLabelMap[item.evidenceType]}
                        </Button>
                        {currentFiles.length > 0 && (
                          <div className="flex flex-wrap gap-2">
                            {currentFiles.map((file) => (
                              <Badge key={file} variant="secondary" className="text-[10px]">
                                {file}
                              </Badge>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                    <div className="space-y-1">
                      <p className="text-sm font-medium">{inputLabel}</p>
                      <Textarea
                        value={draft.content}
                        onChange={(event) => handleDraftChange(item.id, "content", event.target.value)}
                        rows={3}
                        placeholder={evidenceExamples[item.evidenceType] || evidenceExamples.text}
                      />
                    </div>
                    <div className="flex gap-2 flex-wrap">
                      <Button type="button" size="sm" variant="outline" onClick={() => handleFillExample(item)}>
                        填入示例
                      </Button>
                      <Button type="button" size="sm" variant={evidence ? "outline" : "default"} onClick={() => handleSubmitEvidence(item)}>
                        <Sparkles className="mr-1 h-3 w-3" />
                        {evidence ? `重新${submitLabel}` : submitLabel}
                      </Button>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          );
        })}
      </div>

      {isConfirmedWorker && (
        <Card>
          <CardContent className="p-4 space-y-3">
            {task.status === "pending_acceptance" ? (
              <p className="text-sm text-muted-foreground">已申请验收，等待发布方确认。</p>
            ) : task.status === "completed" ? (
              <p className="text-sm text-muted-foreground">任务已完成，证据记录仅供查看。</p>
            ) : (
              <>
                <Button className="w-full" disabled={!canRequestAcceptance} onClick={handleRequestAcceptance}>
                  申请验收
                </Button>
                <p className="text-xs text-muted-foreground text-center">必填证据全部提交后，才能提交给发布方验收。</p>
              </>
            )}
          </CardContent>
        </Card>
      )}

      {isPublisher && report && (
        <Card className="border-blue-200 bg-blue-50/30">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-blue-600" />
              AI 验收建议
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm text-muted-foreground">AI 仅提供验收建议，最终验收由发布方确认。</p>
            <div className="flex items-center justify-between text-sm">
              <span>完成度评分</span>
              <Badge>{report.completionScore}分</Badge>
            </div>
            <Progress value={report.completionScore} className="h-2" />
            <p className="text-sm">{report.acceptanceSummary}</p>
            {report.missingEvidence.length > 0 && (
              <div className="text-sm text-muted-foreground">
                缺失证据：{report.missingEvidence.join("、")}
              </div>
            )}
            {canApprove && (
              <div className="flex gap-2">
                <Button className="flex-1" onClick={handleApprove}>
                  <CheckCircle className="mr-2 h-4 w-4" />
                  通过验收
                </Button>
                <Button className="flex-1" variant="outline" onClick={handleRevision}>
                  要求补充材料
                </Button>
              </div>
            )}
            {task.status === "completed" && (
              <p className="text-sm text-muted-foreground">发布方已通过验收，任务已完成。</p>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
};

export default Checklist;
