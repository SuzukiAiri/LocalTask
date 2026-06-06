import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Home, CheckCircle, ClipboardList, Send, MessageCircle, Eye, FileText } from "lucide-react";
import { useTask } from "@/context/TaskContext";
import { formatTaskTime } from "@/lib/agents";
import {
  getAllowedActions,
  getConfirmedWorkerIds,
  getSelectedWorkerIds,
  getTaskStatusLabel,
  getTaskStatusTone,
  isAgreementReady,
  isTaskFull,
  toneToBadgeVariant,
} from "@/lib/stateMachine";

const statusMap = {
  published: { label: "可申请", variant: "default" },
  worker_selected: { label: "待确认", variant: "outline" },
  worker_confirmed: { label: "已确认", variant: "default" },
  in_progress: { label: "进行中", variant: "default" },
  pending_acceptance: { label: "待验收", variant: "outline" },
  revision_required: { label: "需补充材料", variant: "outline" },
  completed: { label: "已完成", variant: "default" },
  blocked: { label: "已拦截", variant: "destructive" },
};

const WorkerTasks = () => {
  const navigate = useNavigate();
  const {
    currentRole,
    currentUser,
    actor,
    allTasks,
    setCurrentTask,
    setSelectedWorker,
    applyTaskByWorker,
    confirmTaskByWorker,
    getWorkerById,
    createOrGetConversation,
  } = useTask();

  const myId = currentUser?.id;
  const recommendedTasks = allTasks.filter(
    (task) => task.status === "published" && !(task.applications || []).includes(myId)
  );
  const myTasks = allTasks.filter(
    (task) =>
      !["deleted", "cancelled"].includes(task.status) &&
      ((task.applications || []).includes(myId) ||
        getSelectedWorkerIds(task).includes(myId) ||
        getConfirmedWorkerIds(task).includes(myId))
  );

  const handleApply = (task) => {
    applyTaskByWorker(task.id, myId);
  };

  const handleConfirm = (task) => {
    setCurrentTask(task.id);
    setSelectedWorker(getWorkerById(myId));
    confirmTaskByWorker(task.id, myId);
  };

  const handleEnterChecklist = (task) => {
    setCurrentTask(task.id);
    setSelectedWorker(getWorkerById(getConfirmedWorkerIds(task)[0] || getSelectedWorkerIds(task)[0] || myId));
    navigate("/checklist");
  };

  const handleViewAgreement = (task) => {
    setCurrentTask(task.id);
    setSelectedWorker(getWorkerById(myId));
    navigate(`/agreement/${task.id}`);
  };

  const handleViewDetail = (task) => {
    setCurrentTask(task.id);
    setSelectedWorker(getWorkerById(myId));
    navigate("/task-detail");
  };

  const handleOpenConversation = (task, consult = false) => {
    setCurrentTask(task.id);
    setSelectedWorker(getWorkerById(myId));
    createOrGetConversation(
      task.id,
      myId,
      consult ? "系统：接单方正在咨询该任务，双方可在此确认任务细节。" : ""
    );
    navigate("/messages");
  };

  const renderTaskCard = (task, area) => {
    const actions = getAllowedActions(task, actor);
    const hasAction = (action) => actions.includes(action);
    const status = {
      label: getTaskStatusLabel(task.status),
      variant: toneToBadgeVariant[getTaskStatusTone(task.status)] || "secondary",
    };
    const hasApplied = (task.applications || []).includes(myId);
    const selectedWorkerIds = getSelectedWorkerIds(task);
    const confirmedWorkerIds = getConfirmedWorkerIds(task);
    const agreementCheck = isAgreementReady(task, (workerId) => getWorkerById(workerId)?.name || workerId);
    const isSelected = selectedWorkerIds.includes(myId) && !confirmedWorkerIds.includes(myId);
    const isConfirmedForTask = confirmedWorkerIds.includes(myId);
    const isWaitingAgreement =
      isConfirmedForTask &&
      !agreementCheck.ready &&
      !["pending_acceptance", "revision_required", "completed", "blocked", "deleted", "cancelled"].includes(task.status);
    const isInProgress =
      agreementCheck.ready &&
      (isConfirmedForTask ||
        (selectedWorkerIds.includes(myId) && ["in_progress", "pending_acceptance", "revision_required", "completed"].includes(task.status)));
    const selectedByOther = isTaskFull(task) && !selectedWorkerIds.includes(myId) && !confirmedWorkerIds.includes(myId);

    return (
      <Card key={`${area}_${task.id}`}>
        <CardHeader>
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-1">
              <CardTitle>{task.title}</CardTitle>
              <p className="text-sm text-muted-foreground">{task.category}</p>
            </div>
            <Badge variant={status.variant}>{status.label}</Badge>
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid grid-cols-2 gap-2 text-sm">
            <div>
              <span className="text-muted-foreground">预算：</span>
              <span className="font-semibold">{task.budget}</span>
            </div>
            <div>
              <span className="text-muted-foreground">时间：</span>
              <span className="font-semibold">{formatTaskTime(task)}</span>
            </div>
            <div>
              <span className="text-muted-foreground">地点：</span>
              <span className="font-semibold">{task.location}</span>
            </div>
            <div>
              <span className="text-muted-foreground">发布方：</span>
              <span className="font-semibold">{task.posterName || task.publisherName || "未知"}</span>
            </div>
          </div>

          {area === "recommended" && (
            <div className="flex gap-2 flex-wrap">
              <Button size="sm" variant="outline" onClick={() => handleViewDetail(task)}>
                <Eye className="mr-1 h-3 w-3" />
                查看详情
              </Button>
              <Button size="sm" variant="outline" disabled={!hasAction("consult_poster")} onClick={() => handleOpenConversation(task, true)}>
                <MessageCircle className="mr-1 h-3 w-3" />
                咨询发布方
              </Button>
              <Button size="sm" disabled={!hasAction("apply_task")} onClick={() => handleApply(task)}>
                <Send className="mr-1 h-3 w-3" />
                申请接单
              </Button>
            </div>
          )}

          {area === "mine" && (
            <div className="space-y-3">
              {hasApplied && selectedWorkerIds.length === 0 && (
                <p className="text-sm text-muted-foreground">已申请，等待发布方选择</p>
              )}
              {isSelected && (
                <p className="text-sm text-muted-foreground">发布方已选择你，待确认</p>
              )}
              {isWaitingAgreement && (
                <p className="text-sm text-muted-foreground">
                  已确认接单，请先完成任务确认单：{agreementCheck.missing.join("、")}。
                </p>
              )}
              {selectedByOther && (
                <p className="text-sm text-muted-foreground">该任务已被其他接单者选中</p>
              )}
              {isInProgress && (
                <p className="text-sm text-muted-foreground">
                  {task.status === "revision_required" ? "发布方要求补充材料，请继续提交证据" : "任务进行中，可以进入履约清单"}
                </p>
              )}
              <div className="flex gap-2 flex-wrap">
                <Button size="sm" variant="outline" onClick={() => handleViewDetail(task)}>
                  <Eye className="mr-1 h-3 w-3" />
                  查看详情
                </Button>
                {isSelected && (
                  <Button size="sm" disabled={!hasAction("confirm_task")} onClick={() => handleConfirm(task)}>
                    <CheckCircle className="mr-1 h-3 w-3" />
                    确认接单
                  </Button>
                )}
                {isInProgress && (
                  <Button size="sm" variant="outline" disabled={!hasAction("enter_checklist")} onClick={() => handleEnterChecklist(task)}>
                    <ClipboardList className="mr-1 h-3 w-3" />
                    进入履约清单
                  </Button>
                )}
                {hasAction("view_agreement") && (
                  <Button size="sm" variant="outline" onClick={() => handleViewAgreement(task)}>
                    <FileText className="mr-1 h-3 w-3" />
                    查看任务确认单
                  </Button>
                )}
                {hasAction("open_conversation") && (
                  <Button size="sm" variant="outline" onClick={() => handleOpenConversation(task)}>
                    <MessageCircle className="mr-1 h-3 w-3" />
                    打开会话
                  </Button>
                )}
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    );
  };

  if (!currentUser) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-blue-50 via-white to-purple-50">
        <div className="max-w-4xl mx-auto px-4 py-20">
          <Card>
            <CardContent className="p-12 text-center space-y-4">
              <p className="text-muted-foreground">请先在首页选择一个接单方身份</p>
              <Button onClick={() => navigate("/")}>去选择身份</Button>
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }

  if (currentRole !== "worker") {
    return (
      <div className="min-h-screen bg-gradient-to-br from-blue-50 via-white to-purple-50">
        <div className="max-w-4xl mx-auto px-4 py-20">
          <Card>
            <CardContent className="p-12 text-center space-y-4">
              <p className="text-muted-foreground">当前是发布方身份，请切换到接单方查看接单任务</p>
              <Button onClick={() => navigate("/")}>切换身份</Button>
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 via-white to-purple-50">
      <div className="max-w-4xl mx-auto px-4 py-8 space-y-8">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold">我的接单/推荐任务</h1>
            <p className="text-muted-foreground mt-1">
              当前接单方：{currentUser.name}
            </p>
          </div>
          <Button variant="outline" onClick={() => navigate("/")}>
            <Home className="mr-2 h-4 w-4" />
            返回首页
          </Button>
        </div>

        <div className="space-y-4">
          <div>
            <h2 className="text-xl font-bold">推荐任务</h2>
            <p className="text-sm text-muted-foreground">展示当前可申请的已发布任务</p>
          </div>
          {recommendedTasks.length === 0 ? (
            <Card>
              <CardContent className="p-8 text-center">
                <p className="text-muted-foreground">暂无推荐任务</p>
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-4">
              {recommendedTasks.map((task) => renderTaskCard(task, "recommended"))}
            </div>
          )}
        </div>

        <div className="space-y-4">
          <div>
            <h2 className="text-xl font-bold">我的接单</h2>
            <p className="text-sm text-muted-foreground">包含已申请、待确认和进行中的任务</p>
          </div>
          {myTasks.length === 0 ? (
            <Card>
              <CardContent className="p-8 text-center">
                <p className="text-muted-foreground">暂无与我相关的任务</p>
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-4">
              {myTasks.map((task) => renderTaskCard(task, "mine"))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default WorkerTasks;
