import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Star, AlertTriangle, CheckCircle, TrendingUp, Home, ArrowRight, FileCheck } from "lucide-react";
import { useTask } from "@/context/TaskContext";
import { generateAcceptanceReport } from "@/lib/agents";
import { getAllowedActions, getConfirmedWorkerIds, getSelectedWorkerIds, isAgreementReady } from "@/lib/stateMachine";

const Acceptance = () => {
  const navigate = useNavigate();
  const {
    currentRole,
    currentUser,
    actor,
    task,
    selectedWorker,
    getTaskEvidence,
    approveAcceptance,
    requestRevision,
    getWorkerById,
  } = useTask();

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
  const isWorker =
    currentRole === "worker" &&
    [...getSelectedWorkerIds(task), ...getConfirmedWorkerIds(task)].includes(currentUser.id);
  const actions = getAllowedActions(task, actor);
  const hasAction = (action) => actions.includes(action);
  const agreementCheck = isAgreementReady(task, (workerId) => getWorkerById(workerId)?.name || workerId);

  if ((isPublisher || isWorker) && !agreementCheck.ready && task.status !== "completed") {
    return (
      <div className="max-w-3xl mx-auto py-16 space-y-4">
        <Card>
          <CardContent className="p-8 text-center space-y-4">
            <p className="font-semibold">任务确认单尚未完成确认</p>
            <p className="text-sm text-muted-foreground">
              {agreementCheck.missing.join("、")}。确认完成后才能进入履约和验收流程。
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

  if (
    (!isPublisher && !isWorker) ||
    ["blocked", "deleted", "cancelled"].includes(task.status) ||
    (!hasAction("view_acceptance") && !hasAction("approve_acceptance") && !hasAction("view_history"))
  ) {
    return (
      <div className="text-center py-20 space-y-4">
        <p className="text-muted-foreground">当前身份无权查看该任务验收内容</p>
        <Button onClick={() => navigate(currentRole === "worker" ? "/worker-tasks" : "/my-tasks")}>
          返回任务列表
        </Button>
      </div>
    );
  }

  const evidenceItems = getTaskEvidence(task.id);
  const report = task.acceptanceReport || generateAcceptanceReport(task, evidenceItems);
  const workerName = selectedWorker?.name || "接单者";
  const resultColor =
    report.result === "建议通过"
      ? "default"
      : report.result === "建议补充材料"
      ? "secondary"
      : "destructive";
  const disputeRiskLabel = {
    low: "低",
    medium: "中",
    high: "高",
    低: "低",
    中: "中",
    高: "高",
  }[report.disputeRisk] || "中";
  const riskColor =
    disputeRiskLabel === "低"
      ? "secondary"
      : disputeRiskLabel === "中"
      ? "default"
      : "destructive";

  const handleApprove = () => {
    approveAcceptance(task.id);
  };

  const handleRevision = () => {
    const note = window.prompt("请填写补充材料要求", "请补充短视频素材或扫码人数截图。");
    if (!note) return;
    requestRevision(task.id, note);
    navigate("/my-tasks");
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div className="space-y-2">
          <h1 className="text-3xl font-bold">验收报告</h1>
          <p className="text-muted-foreground">任务「{task.title}」的证据与验收建议</p>
        </div>
        <Button variant="outline" onClick={() => navigate(currentRole === "publisher" ? "/my-tasks" : "/worker-tasks")}>
          <Home className="mr-2 h-4 w-4" />
          {currentRole === "publisher" ? "返回我的发布任务" : "返回我的接单"}
        </Button>
      </div>

      <Alert>
        <FileCheck className="h-4 w-4" />
        <AlertTitle>验收角色边界</AlertTitle>
        <AlertDescription>AI 仅提供验收建议，最终通过或要求补充材料由发布方确认。</AlertDescription>
      </Alert>

      <Card className="border-blue-200 bg-blue-50/30">
        <CardHeader>
          <CardTitle className="flex items-center justify-between">
            <span>完成度评分</span>
            <Badge variant={resultColor} className="text-lg px-4 py-1">
              {report.completionScore}分
            </Badge>
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <Progress value={report.completionScore} className="h-3" />
          <div className="flex items-center justify-between">
            <span className="text-sm text-muted-foreground">验收建议</span>
            <Badge variant={resultColor}>{report.result}</Badge>
          </div>
          <p className="text-sm text-muted-foreground">{report.acceptanceSummary}</p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <CheckCircle className="h-5 w-5 text-green-600" />
            已提交证据
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {evidenceItems.length === 0 ? (
            <p className="text-sm text-muted-foreground">暂无证据记录。</p>
          ) : (
            evidenceItems.map((item) => (
              <div key={item.id} className="p-3 border rounded-lg space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-semibold">{item.title}</span>
                  <Badge variant={item.status === "accepted" ? "default" : "outline"}>
                    {item.status === "accepted" ? "已采纳" : "已提交"}
                  </Badge>
                </div>
                <p className="text-sm text-muted-foreground">{item.content}</p>
                {(item.mockFiles || []).length > 0 && (
                  <p className="text-xs text-muted-foreground">模拟文件：{item.mockFiles.join("、")}</p>
                )}
                {item.submittedAt && (
                  <p className="text-xs text-muted-foreground">提交时间：{new Date(item.submittedAt).toLocaleString()}</p>
                )}
              </div>
            ))
          )}
        </CardContent>
      </Card>

      {isPublisher && (
        <Card>
          <CardHeader>
            <CardTitle>按接单者分组的证据</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {getConfirmedWorkerIds(task).map((workerId) => {
              const worker = getWorkerById(workerId);
              const workerEvidence = evidenceItems.filter((item) => (item.workerId || item.submittedBy) === workerId);
              return (
                <div key={workerId} className="rounded-lg border p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold">{worker?.name || workerId}</span>
                    <Badge variant="outline">{workerEvidence.length} 项证据</Badge>
                  </div>
                  {workerEvidence.length === 0 ? (
                    <p className="text-sm text-muted-foreground">该接单者暂未提交证据。</p>
                  ) : (
                    <div className="space-y-2">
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
            })}
          </CardContent>
        </Card>
      )}

      {report.missingEvidence.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-yellow-600" />
              缺失证据
            </CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="space-y-2">
              {report.missingEvidence.map((item, idx) => (
                <li key={idx} className="flex items-start gap-2 text-sm">
                  <AlertTriangle className="h-4 w-4 text-yellow-600 mt-0.5 flex-shrink-0" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>争议风险评估</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-sm text-muted-foreground">风险等级</span>
            <Badge variant={riskColor}>{disputeRiskLabel}</Badge>
          </div>
          <p className="text-sm text-muted-foreground">{report.acceptanceSummary}</p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Star className="h-5 w-5 text-yellow-500" />
            信用更新建议
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground mb-3">接单方 {workerName} 可能获得：</p>
          <ul className="space-y-2">
            {report.creditUpdate.map((item, idx) => (
              <li key={idx} className="flex items-start gap-2 text-sm">
                <Star className="h-4 w-4 text-yellow-500 mt-0.5 flex-shrink-0" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <TrendingUp className="h-5 w-5 text-blue-600" />
            下一步建议
          </CardTitle>
        </CardHeader>
        <CardContent>
          <ul className="space-y-2">
            {report.nextRecommendations.map((item, idx) => (
              <li key={idx} className="flex items-start gap-2 text-sm">
                <TrendingUp className="h-4 w-4 text-blue-600 mt-0.5 flex-shrink-0" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>

      {isPublisher && hasAction("approve_acceptance") && (
        <div className="flex gap-4">
          <Button className="flex-1" onClick={handleApprove}>
            <CheckCircle className="mr-2 h-4 w-4" />
            通过验收
          </Button>
          <Button variant="outline" className="flex-1" onClick={handleRevision}>
            要求补充材料
          </Button>
        </div>
      )}

      <div className="flex gap-4">
        <Button variant="outline" className="flex-1" onClick={() => navigate(currentRole === "publisher" ? "/my-tasks" : "/worker-tasks")}>
          <Home className="mr-2 h-4 w-4" />
          返回任务列表
        </Button>
        <Button className="flex-1" onClick={() => navigate("/profile")}>
          查看技能画像 <ArrowRight className="ml-2 h-4 w-4" />
        </Button>
      </div>
    </div>
  );
};

export default Acceptance;
