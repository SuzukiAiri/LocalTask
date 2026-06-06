import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Home, Plus, Users, ClipboardList, FileCheck, Pencil, Trash2, MessageCircle, Eye, FileText } from "lucide-react";
import DeleteTaskDialog from "@/components/ui/DeleteTaskDialog";
import { useTask } from "@/context/TaskContext";
import { formatTaskTime } from "@/lib/agents";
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

const MyTasks = () => {
  const navigate = useNavigate();
  const { currentRole, currentUser, actor, allTasks, setCurrentTask, setSelectedWorker, getWorkerById, deleteTask, createOrGetConversation } = useTask();
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleteError, setDeleteError] = useState("");
  const [deleteLoading, setDeleteLoading] = useState(false);

  const myTasks = allTasks.filter(
    (task) =>
      (task.posterId || task.publisherId) === currentUser?.id &&
      !["deleted", "cancelled"].includes(task.status)
  );

  const handleViewApplicants = (task) => {
    setCurrentTask(task.id);
    setSelectedWorker(getWorkerById(getSelectedWorkerIds(task)[0]));
    navigate("/match");
  };

  const handleViewDetail = (task) => {
    setCurrentTask(task.id);
    setSelectedWorker(getWorkerById(getConfirmedWorkerIds(task)[0] || getSelectedWorkerIds(task)[0]));
    navigate("/task-detail");
  };

  const handleViewChecklist = (task) => {
    setCurrentTask(task.id);
    setSelectedWorker(getWorkerById(getConfirmedWorkerIds(task)[0] || getSelectedWorkerIds(task)[0]));
    navigate("/checklist");
  };

  const handleViewAcceptance = (task) => {
    setCurrentTask(task.id);
    setSelectedWorker(getWorkerById(getConfirmedWorkerIds(task)[0] || getSelectedWorkerIds(task)[0]));
    navigate("/acceptance");
  };

  const handleViewAgreement = (task) => {
    setCurrentTask(task.id);
    setSelectedWorker(getWorkerById(getConfirmedWorkerIds(task)[0] || getSelectedWorkerIds(task)[0]));
    navigate(`/agreement/${task.id}`);
  };

  const handleEditTask = (task) => {
    setCurrentTask(task.id);
    setSelectedWorker(getWorkerById(getConfirmedWorkerIds(task)[0] || getSelectedWorkerIds(task)[0]));
    navigate("/publish?edit=1");
  };

  const handleOpenConversation = (task) => {
    const workerId = getConfirmedWorkerIds(task)[0] || getSelectedWorkerIds(task)[0] || task.applications?.[0];
    if (!workerId) return;
    setCurrentTask(task.id);
    setSelectedWorker(getWorkerById(workerId));
    createOrGetConversation(task.id, workerId);
    navigate("/messages");
  };

  const handleDeleteTask = (task) => {
    setDeleteTarget(task);
    setDeleteError("");
  };

  const handleCancelDelete = () => {
    if (deleteLoading) return;
    setDeleteTarget(null);
    setDeleteError("");
  };

  const handleConfirmDelete = () => {
    if (!deleteTarget) return;
    setDeleteLoading(true);
    const result = deleteTask(deleteTarget.id);
    if (result === false || result?.ok === false) {
      setDeleteError(result?.reason || "当前任务无法删除");
      setDeleteLoading(false);
      return;
    }
    setCurrentTask("");
    setSelectedWorker(null);
    setDeleteLoading(false);
    setDeleteTarget(null);
    setDeleteError("");
  };

  if (!currentUser) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-blue-50 via-white to-purple-50">
        <div className="max-w-4xl mx-auto px-4 py-20">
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
        <div className="max-w-4xl mx-auto px-4 py-20">
          <Card>
            <CardContent className="p-12 text-center space-y-4">
              <p className="text-muted-foreground">当前是接单方身份，请切换到发布方查看我的发布任务</p>
              <Button onClick={() => navigate("/")}>切换身份</Button>
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 via-white to-purple-50">
      <div className="max-w-4xl mx-auto px-4 py-8 space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold">我的发布任务</h1>
            <p className="text-muted-foreground mt-1">
              当前发布方：{currentUser.name}
            </p>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => navigate("/")}>
              <Home className="mr-2 h-4 w-4" />
              返回首页
            </Button>
            <Button onClick={() => navigate("/publish")}>
              <Plus className="mr-2 h-4 w-4" />
              发布新任务
            </Button>
          </div>
        </div>

        {myTasks.length === 0 ? (
          <Card>
            <CardContent className="p-12 text-center space-y-4">
              <p className="text-muted-foreground">暂无发布任务</p>
              <Button onClick={() => navigate("/publish")}>
                <Plus className="mr-2 h-4 w-4" />
                发布第一个任务
              </Button>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-4">
            {myTasks.map((task) => {
              const actions = getAllowedActions(task, actor);
              const hasAction = (action) => actions.includes(action);
              const status = {
                label: getTaskStatusLabel(task.status),
                variant: toneToBadgeVariant[getTaskStatusTone(task.status)] || "secondary",
              };
              const risk = riskMap[task.riskLevel] || riskMap.low;
              const selectedWorkerIds = getSelectedWorkerIds(task);
              const confirmedWorkerIds = getConfirmedWorkerIds(task);
              const selectedWorker = getWorkerById(selectedWorkerIds[0]);
              const confirmedWorker = getWorkerById(confirmedWorkerIds[0]);
              const headcount = getTaskHeadcount(task);
              const canDelete = hasAction("delete_task");
              const agreementCheck = isAgreementReady(task, (workerId) => getWorkerById(workerId)?.name || workerId);

              return (
                <Card key={task.id}>
                  <CardHeader>
                    <div className="flex items-start justify-between gap-4">
                      <div className="space-y-1">
                        <CardTitle>{task.title}</CardTitle>
                        <p className="text-sm text-muted-foreground">{task.category}</p>
                      </div>
                      <div className="flex gap-2">
                        <Badge variant={risk.variant}>{risk.label}</Badge>
                        <Badge variant={status.variant}>{status.label}</Badge>
                      </div>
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
                        <span className="text-muted-foreground">申请人数：</span>
                        <span className="font-semibold">{task.applications?.length || 0}人</span>
                      </div>
                      <div>
                        <span className="text-muted-foreground">需求人数：</span>
                        <span className="font-semibold">{headcount}人</span>
                      </div>
                      <div>
                        <span className="text-muted-foreground">已选择：</span>
                        <span className="font-semibold">{selectedWorkerIds.length}/{headcount}人</span>
                      </div>
                      <div>
                        <span className="text-muted-foreground">已确认：</span>
                        <span className="font-semibold">{confirmedWorkerIds.length}/{headcount}人</span>
                      </div>
                    </div>

                    {task.status === "worker_selected" && selectedWorkerIds.length > 0 && (
                      <p className="text-sm text-muted-foreground">
                        {confirmedWorkerIds.length > 0 ? "部分接单者已确认，等待其他接单者确认" : `等待接单者确认接单，首位已选：${selectedWorker?.name || "接单者"}`}
                      </p>
                    )}
                    {["worker_confirmed", "in_progress"].includes(task.status) && !agreementCheck.ready && (
                      <p className="text-sm text-muted-foreground">
                        任务确认单尚未完成确认：{agreementCheck.missing.join("、")}。确认完成后才能进入履约清单。
                      </p>
                    )}
                    {["worker_confirmed", "in_progress"].includes(task.status) && agreementCheck.ready && (
                      <p className="text-sm text-muted-foreground">
                        任务进行中，可查看履约清单
                      </p>
                    )}

                    <div className="flex gap-2 flex-wrap">
                      <Button size="sm" variant="outline" onClick={() => handleViewDetail(task)}>
                        <Eye className="mr-1 h-3 w-3" />
                        查看详情
                      </Button>
                      {hasAction("view_matches") && (
                        <Button size="sm" onClick={() => handleViewApplicants(task)}>
                          <Users className="mr-1 h-3 w-3" />
                          查看推荐接单者
                        </Button>
                      )}
                      {hasAction("edit_task") && (
                        <Button size="sm" variant="outline" onClick={() => handleEditTask(task)}>
                          <Pencil className="mr-1 h-3 w-3" />
                          编辑任务卡
                        </Button>
                      )}
                      {task.status === "worker_selected" && hasAction("view_matches") && (
                        <Button size="sm" variant="outline" onClick={() => handleViewApplicants(task)}>
                          <Users className="mr-1 h-3 w-3" />
                          查看已选接单方
                        </Button>
                      )}
                      {hasAction("enter_checklist") && (
                        <Button size="sm" variant="outline" onClick={() => handleViewChecklist(task)}>
                          <ClipboardList className="mr-1 h-3 w-3" />
                          查看履约清单
                        </Button>
                      )}
                      {hasAction("view_agreement") && (
                        <Button size="sm" variant="outline" onClick={() => handleViewAgreement(task)}>
                          <FileText className="mr-1 h-3 w-3" />
                          查看任务确认单
                        </Button>
                      )}
                      {(hasAction("approve_acceptance") || hasAction("view_acceptance") || hasAction("view_history")) && (
                        <Button size="sm" onClick={() => handleViewAcceptance(task)}>
                          <FileCheck className="mr-1 h-3 w-3" />
                          {task.status === "pending_acceptance" ? "验收任务" : "查看验收报告"}
                        </Button>
                      )}
                      {hasAction("open_conversation") && (
                        <Button size="sm" variant="outline" onClick={() => handleOpenConversation(task)}>
                          <MessageCircle className="mr-1 h-3 w-3" />
                          打开会话
                        </Button>
                      )}
                      {canDelete && (
                        <Button type="button" size="sm" variant="outline" onClick={() => handleDeleteTask(task)}>
                          <Trash2 className="mr-1 h-3 w-3" />
                          删除任务
                        </Button>
                      )}
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </div>
      <DeleteTaskDialog
        open={!!deleteTarget}
        taskTitle={deleteTarget?.title}
        error={deleteError}
        loading={deleteLoading}
        onCancel={handleCancelDelete}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
};

export default MyTasks;
