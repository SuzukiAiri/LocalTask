import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Home, MessageCircle, Send, Users, Pencil, Trash2, ClipboardList, FileCheck, CheckCircle, ShieldAlert, FileText } from "lucide-react";
import DeleteTaskDialog from "@/components/ui/DeleteTaskDialog";
import { useTask } from "@/context/TaskContext";
import { demoPublisherUsers } from "@/data/mockData";
import { formatTaskTime, generateSafetyTips } from "@/lib/agents";
import {
  getAllowedActions,
  getConfirmedWorkerIds,
  getSelectedWorkerIds,
  getTaskHeadcount,
  getTaskStatusLabel,
  getTaskStatusTone,
  isAgreementReady,
  toneToBadgeVariant,
} from "@/lib/stateMachine";

const statusMap = {
  draft: { label: "草稿", variant: "secondary" },
  published: { label: "已发布", variant: "default" },
  worker_selected: { label: "待确认", variant: "outline" },
  worker_confirmed: { label: "已确认", variant: "default" },
  in_progress: { label: "进行中", variant: "default" },
  pending_acceptance: { label: "待验收", variant: "outline" },
  revision_required: { label: "需补充材料", variant: "outline" },
  blocked: { label: "已拦截", variant: "destructive" },
  completed: { label: "已完成", variant: "default" },
};

const riskMap = {
  low: { label: "低风险", variant: "secondary" },
  medium: { label: "中风险", variant: "default" },
  high: { label: "高风险", variant: "destructive" },
};

const relationText = (task, workerId) => {
  if (!workerId) return "未申请";
  if (getConfirmedWorkerIds(task).includes(workerId)) return "已确认";
  if (getSelectedWorkerIds(task).includes(workerId)) return "已被选择";
  if ((task.applications || []).includes(workerId)) return "已申请";
  return "未申请";
};

const ListBlock = ({ title, items }) => (
  <div className="space-y-2">
    <p className="text-sm font-semibold">{title}</p>
    {items?.length ? (
      <div className="flex flex-wrap gap-2">
        {items.map((item, idx) => (
          <Badge key={idx} variant="outline">
            {item}
          </Badge>
        ))}
      </div>
    ) : (
      <p className="text-sm text-muted-foreground">暂无</p>
    )}
  </div>
);

const TaskDetail = () => {
  const navigate = useNavigate();
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const [deleteLoading, setDeleteLoading] = useState(false);
  const {
    currentRole,
    currentUser,
    actor,
    task,
    setCurrentTask,
    setSelectedWorker,
    getWorkerById,
    applyTaskByWorker,
    selectWorkerForTask,
    confirmTaskByWorker,
    createOrGetConversation,
    deleteTask,
  } = useTask();

  const publisher = demoPublisherUsers.find((item) => item.id === (task?.posterId || task?.publisherId));
  const status = {
    label: getTaskStatusLabel(task?.status),
    variant: toneToBadgeVariant[getTaskStatusTone(task?.status)] || "secondary",
  };
  const risk = riskMap[task?.riskLevel] || riskMap.low;
  const selectedWorkerIds = getSelectedWorkerIds(task);
  const confirmedWorkerIds = getConfirmedWorkerIds(task);
  const headcount = getTaskHeadcount(task);
  const selectedWorker = getWorkerById(selectedWorkerIds[0]);
  const confirmedWorker = getWorkerById(confirmedWorkerIds[0]);
  const safetyTips = task ? generateSafetyTips(task) : null;
  const showFollowUpQuestions = ["draft", "clarification_required"].includes(task?.status);

  const relatedWorkers = useMemo(() => {
    if (!task) return [];
    const workerIds = [
      ...(task.applications || []),
      ...getSelectedWorkerIds(task),
      ...getConfirmedWorkerIds(task),
    ].filter(Boolean);
    return [...new Set(workerIds)].map((id) => getWorkerById(id)).filter(Boolean);
  }, [task, getWorkerById]);

  if (!currentUser) {
    return (
      <div className="text-center py-20 space-y-4">
        <p className="text-muted-foreground">请先选择身份后查看任务详情</p>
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

  const actions = getAllowedActions(task, actor);
  const hasAction = (action) => actions.includes(action);
  const isPublisher = currentRole === "publisher" && (task.posterId || task.publisherId) === currentUser.id;
  const isWorker = currentRole === "worker";
  const hasApplied = (task.applications || []).includes(currentUser.id);
  const isSelectedWorker = selectedWorkerIds.includes(currentUser.id);
  const isConfirmedWorker = confirmedWorkerIds.includes(currentUser.id);
  const canWorkerView = isWorker && (task.status === "published" || hasApplied || isSelectedWorker || isConfirmedWorker);
  const canView = hasAction("view_detail") || isPublisher || canWorkerView;
  const agreementCheck = isAgreementReady(task, (workerId) => getWorkerById(workerId)?.name || workerId);

  if (!canView) {
    return (
      <div className="text-center py-20 space-y-4">
        <p className="text-muted-foreground">当前身份无权查看该任务详情</p>
        <Button onClick={() => navigate("/")}>返回首页</Button>
      </div>
    );
  }

  const handleBack = () => {
    navigate(currentRole === "worker" ? "/worker-tasks" : "/my-tasks");
  };

  const handleConsultPublisher = () => {
    if (task.status === "blocked") return;
    setCurrentTask(task.id);
    setSelectedWorker(getWorkerById(currentUser.id));
    createOrGetConversation(task.id, currentUser.id, "系统：接单方正在咨询该任务，双方可在此确认任务细节。");
    navigate("/messages");
  };

  const handleOpenWorkerConversation = (workerId, consult = false) => {
    if (!workerId || task.status === "blocked") return;
    setCurrentTask(task.id);
    setSelectedWorker(getWorkerById(workerId));
    createOrGetConversation(
      task.id,
      workerId,
      consult ? "系统：发布方正在咨询该接单者，尚未完成接单选择。" : ""
    );
    navigate("/messages");
  };

  const handleSelectApplicant = (worker) => {
    if (!worker || !hasAction("select_worker") || selectedWorkerIds.includes(worker.id) || selectedWorkerIds.length >= headcount) return;
    setCurrentTask(task.id);
    setSelectedWorker(worker);
    selectWorkerForTask(task.id, worker);
  };

  const handleApply = () => {
    applyTaskByWorker(task.id, currentUser.id);
  };

  const handleConfirm = () => {
    setSelectedWorker(getWorkerById(currentUser.id));
    confirmTaskByWorker(task.id, currentUser.id);
    navigate("/worker-tasks");
  };

  const handleDelete = () => {
    setDeleteError("");
    setDeleteDialogOpen(true);
  };

  const handleCancelDelete = () => {
    if (deleteLoading) return;
    setDeleteDialogOpen(false);
    setDeleteError("");
  };

  const handleConfirmDelete = () => {
    setDeleteLoading(true);
    const result = deleteTask(task.id);
    if (result === false || result?.ok === false) {
      setDeleteError(result?.reason || "当前任务无法删除");
      setDeleteLoading(false);
      return;
    }
    setDeleteDialogOpen(false);
    setDeleteError("");
    setDeleteLoading(false);
    navigate("/my-tasks");
  };

  return (
    <div className="max-w-5xl mx-auto px-4 py-8 space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div className="space-y-2">
          <h1 className="text-3xl font-bold">任务详情</h1>
          <p className="text-muted-foreground">查看任务完整信息、双方基础信息和任务会话入口</p>
        </div>
        <Button variant="outline" onClick={handleBack}>
          <Home className="mr-2 h-4 w-4" />
          返回任务列表
        </Button>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-2">
              <CardTitle className="text-2xl">{task.title}</CardTitle>
              <p className="text-sm text-muted-foreground">{task.category}｜{task.scenario}</p>
            </div>
            <div className="flex gap-2 flex-wrap justify-end">
              <Badge variant={risk.variant}>{risk.label}</Badge>
              <Badge variant={status.variant}>{status.label}</Badge>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="grid md:grid-cols-3 gap-3 text-sm">
            <div>
              <span className="text-muted-foreground">时间：</span>
              <span className="font-semibold">{formatTaskTime(task)}</span>
            </div>
            <div>
              <span className="text-muted-foreground">地点：</span>
              <span className="font-semibold">{task.location}</span>
            </div>
            <div>
              <span className="text-muted-foreground">预算：</span>
              <span className="font-semibold">{task.budget}</span>
            </div>
            <div>
              <span className="text-muted-foreground">人数：</span>
              <span className="font-semibold">{task.headcount || 1}人</span>
            </div>
            <div>
              <span className="text-muted-foreground">申请人数：</span>
              <span className="font-semibold">{task.applications?.length || 0}人</span>
            </div>
            <div>
              <span className="text-muted-foreground">已选择：</span>
              <span className="font-semibold">{selectedWorkerIds.length}/{headcount}人</span>
            </div>
            <div>
              <span className="text-muted-foreground">已确认：</span>
              <span className="font-semibold">{confirmedWorkerIds.length}/{headcount}人</span>
            </div>
            <div>
              <span className="text-muted-foreground">任务模式：</span>
              <span className="font-semibold">{task.taskMode === "online" ? "线上" : task.taskMode === "hybrid" ? "混合" : "线下"}</span>
            </div>
          </div>

          <div className="grid md:grid-cols-3 gap-4">
            <ListBlock title="技能要求" items={task.requiredSkills} />
            <ListBlock title="交付物" items={task.deliverables} />
            <ListBlock title="验收标准" items={task.acceptanceCriteria} />
          </div>

          <div className="space-y-2">
            <p className="text-sm font-semibold">补充说明</p>
            <p className="text-sm text-muted-foreground leading-6">{task.notes || task.description || task.rawInput || "暂无"}</p>
          </div>

          {showFollowUpQuestions && (task.followUpQuestions || []).length > 0 && (
            <div className="space-y-2">
              <p className="text-sm font-semibold">AI 补充问题</p>
              <div className="space-y-1">
                {task.followUpQuestions.map((item, idx) => (
                  <p key={idx} className="text-sm text-muted-foreground">· {item}</p>
                ))}
              </div>
            </div>
          )}

          {(task.riskReasons || []).length > 0 && (
            <Alert variant={task.riskLevel === "high" ? "destructive" : "default"}>
              <ShieldAlert className="h-4 w-4" />
              <AlertTitle>风险与安全提醒</AlertTitle>
              <AlertDescription>{task.riskReasons.join("；")}</AlertDescription>
            </Alert>
          )}

          {safetyTips && (
            <Alert>
              <ShieldAlert className="h-4 w-4" />
              <AlertTitle>{safetyTips.title}</AlertTitle>
              <AlertDescription>{safetyTips.suggestions.join("；")}</AlertDescription>
            </Alert>
          )}
        </CardContent>
      </Card>

      <div className="grid md:grid-cols-2 gap-4">
        <Card>
          <CardHeader>
            <CardTitle>发布方信息</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="flex items-center justify-between">
              <span className="font-semibold">{publisher?.name || task.posterName || task.publisherName || "发布方"}</span>
              <Badge variant="outline">{publisher?.trustBadge || "模拟认证用户"}</Badge>
            </div>
            <p className="text-muted-foreground">类型：{publisher?.type || "模拟发布方"}</p>
            <p className="text-muted-foreground">历史发布：{publisher?.publishedCount || 3} 次｜完成任务：{publisher?.completedCount || 2} 次</p>
            <p className="text-muted-foreground">响应速度：{publisher?.responseSpeed || "响应较快"}</p>
            <div className="flex flex-wrap gap-2">
              {(publisher?.commonTasks || []).map((item, idx) => (
                <Badge key={idx} variant="secondary">{item}</Badge>
              ))}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>接单状态</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <p className="text-muted-foreground">已选择：<span className="font-semibold text-foreground">{selectedWorkerIds.length}/{headcount}人{selectedWorker ? `，首位：${selectedWorker.name}` : ""}</span></p>
            <p className="text-muted-foreground">已确认：<span className="font-semibold text-foreground">{confirmedWorkerIds.length}/{headcount}人{confirmedWorker ? `，首位：${confirmedWorker.name}` : ""}</span></p>
            <p className="text-muted-foreground">当前申请人数：{task.applications?.length || 0} 人</p>
            {isWorker && (
              <p className="text-muted-foreground">你与当前任务关系：{relationText(task, currentUser.id)}</p>
            )}
          </CardContent>
        </Card>
      </div>

      {confirmedWorkerIds.length > 0 && !agreementCheck.ready && !["completed", "blocked", "deleted", "cancelled"].includes(task.status) && (
        <Alert>
          <FileText className="h-4 w-4" />
          <AlertTitle>需要先完成任务确认单</AlertTitle>
          <AlertDescription>
            {agreementCheck.missing.join("、")}。确认单完成后，双方才能进入履约清单、提交证据和验收。
          </AlertDescription>
        </Alert>
      )}

      {isPublisher && relatedWorkers.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>相关接单者</CardTitle>
          </CardHeader>
          <CardContent className="grid md:grid-cols-2 gap-3">
            {relatedWorkers.map((worker) => {
              const hasAppliedWorker = (task.applications || []).includes(worker.id);
              const isSelectedApplicant = selectedWorkerIds.includes(worker.id);
              const isConfirmedApplicant = confirmedWorkerIds.includes(worker.id);
              const isFull = selectedWorkerIds.length >= headcount;
              const canSelectApplicant = hasAction("select_worker") && hasAppliedWorker && !isSelectedApplicant && !isFull;

              return (
                <div key={worker.id} className="border rounded-lg p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold">{worker.name}</span>
                    <Badge variant="outline">{relationText(task, worker.id)}</Badge>
                  </div>
                  <p className="text-xs text-muted-foreground">{worker.type}｜准时率 {worker.onTimeRate}%｜完成率 {worker.completionRate}%</p>
                  <div className="flex flex-wrap gap-1">
                    {(worker.skills || []).slice(0, 4).map((skill, idx) => (
                      <Badge key={idx} variant="secondary" className="text-[10px]">{skill}</Badge>
                    ))}
                  </div>
                  <div className="flex gap-2 flex-wrap">
                    <Button size="sm" variant="outline" onClick={() => handleOpenWorkerConversation(worker.id, true)}>
                      <MessageCircle className="mr-1 h-3 w-3" />
                      咨询接单者
                    </Button>
                    {canSelectApplicant && (
                      <Button size="sm" onClick={() => handleSelectApplicant(worker)}>
                        <CheckCircle className="mr-1 h-3 w-3" />
                        同意申请
                      </Button>
                    )}
                    {isConfirmedApplicant && (
                      <Badge variant="default">已确认</Badge>
                    )}
                    {isSelectedApplicant && !isConfirmedApplicant && (
                      <Badge variant="default">已选择</Badge>
                    )}
                    {!isSelectedApplicant && isFull && (
                      <Badge variant="outline">人数已满</Badge>
                    )}
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>
      )}

      <div className="flex gap-2 flex-wrap">
        {isWorker && hasAction("apply_task") && (
          <>
            <Button variant="outline" onClick={handleConsultPublisher}>
              <MessageCircle className="mr-1 h-4 w-4" />
              咨询发布方
            </Button>
            <Button onClick={handleApply}>
              <Send className="mr-1 h-4 w-4" />
              申请接单
            </Button>
          </>
        )}
        {isWorker && hasAction("open_conversation") && (
          <Button variant="outline" onClick={handleConsultPublisher}>
            <MessageCircle className="mr-1 h-4 w-4" />
            打开任务会话
          </Button>
        )}
        {isWorker && hasAction("confirm_task") && (
          <Button onClick={handleConfirm}>
            <CheckCircle className="mr-1 h-4 w-4" />
            确认接单
          </Button>
        )}
        {isWorker && hasAction("enter_checklist") && (
          <Button variant="outline" onClick={() => navigate("/checklist")}>
            <ClipboardList className="mr-1 h-4 w-4" />
            进入履约清单
          </Button>
        )}
        {hasAction("view_agreement") && (
          <Button variant="outline" onClick={() => navigate(`/agreement/${task.id}`)}>
            <FileText className="mr-1 h-4 w-4" />
            查看任务确认单
          </Button>
        )}
        {isPublisher && hasAction("view_matches") && (
          <Button onClick={() => navigate("/match")}>
            <Users className="mr-1 h-4 w-4" />
            查看推荐接单者
          </Button>
        )}
        {isPublisher && hasAction("edit_task") && (
          <Button variant="outline" onClick={() => navigate("/publish?edit=1")}>
            <Pencil className="mr-1 h-4 w-4" />
            编辑任务卡
          </Button>
        )}
        {isPublisher && (hasAction("approve_acceptance") || hasAction("view_acceptance") || hasAction("view_history")) && (
          <Button onClick={() => navigate("/acceptance")}>
            <FileCheck className="mr-1 h-4 w-4" />
            {task.status === "pending_acceptance" ? "验收任务" : "查看历史记录"}
          </Button>
        )}
        {isPublisher && hasAction("delete_task") && (
          <Button type="button" variant="outline" onClick={handleDelete}>
            <Trash2 className="mr-1 h-4 w-4" />
            删除任务
          </Button>
        )}
      </div>
      <DeleteTaskDialog
        open={deleteDialogOpen}
        taskTitle={task.title}
        error={deleteError}
        loading={deleteLoading}
        onCancel={handleCancelDelete}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
};

export default TaskDetail;
