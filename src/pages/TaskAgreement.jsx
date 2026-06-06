import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { ArrowLeft, CheckCircle, FileText, ShieldAlert } from "lucide-react";
import { useTask } from "@/context/TaskContext";
import { demoPublisherUsers } from "@/data/mockData";
import { formatTaskTime, generateChecklist, generateSafetyTips } from "@/lib/agents";
import { enhanceAgreementWithLLM, isLLMEnabled } from "@/lib/llmClient";
import {
  getAllowedActions,
  getConfirmedWorkerIds,
  getSelectedWorkerIds,
  getTaskHeadcount,
  getTaskStatusLabel,
} from "@/lib/stateMachine";

const SectionList = ({ items }) => (
  <ul className="list-disc list-inside space-y-1 text-sm text-muted-foreground">
    {(items || []).map((item, idx) => (
      <li key={idx}>{item}</li>
    ))}
  </ul>
);

const fallbackDisclaimer =
  "本确认单为 Demo 中的任务履约说明草案，用于辅助双方明确任务边界和验收标准，不替代正式法律合同或平台正式服务协议。";

const AiBadge = ({ show }) =>
  show ? (
    <Badge variant="secondary" className="text-[10px]">
      AI 增强
    </Badge>
  ) : null;

const TaskAgreement = () => {
  const navigate = useNavigate();
  const { taskId } = useParams();
  const {
    currentRole,
    currentUser,
    actor,
    allTasks,
    setCurrentTask,
    confirmAgreement,
    getWorkerById,
  } = useTask();

  const task = allTasks.find((item) => item.id === taskId);
  const actions = getAllowedActions(task, actor);
  const hasAction = (action) => actions.includes(action);
  const selectedWorkerIds = getSelectedWorkerIds(task);
  const confirmedWorkerIds = getConfirmedWorkerIds(task);
  const workerIds = [...new Set([...selectedWorkerIds, ...confirmedWorkerIds])];
  const publisher = demoPublisherUsers.find((item) => item.id === (task?.posterId || task?.publisherId));
  const checklist = task ? (task.checklist?.length ? task.checklist : generateChecklist(task)) : [];
  const safetyTips = task ? generateSafetyTips(task) : null;
  const confirmations = task?.agreementConfirmations || {};
  const workerConfirmations = confirmations.workerConfirmations || {};
  const isCompleted = task?.status === "completed";
  const canConfirm = hasAction("confirm_agreement") && !isCompleted;
  const workerIdsKey = workerIds.join("|");
  const [agreementDraft, setAgreementDraft] = useState(null);
  const hasLLMAgreement = !!agreementDraft;

  useEffect(() => {
    if (task?.id) setCurrentTask(task.id);
  }, [task?.id, setCurrentTask]);

  useEffect(() => {
    let active = true;

    const loadAgreementDraft = async () => {
      setAgreementDraft(null);
      if (!task?.id || !isLLMEnabled()) return;

      const participants = {
        publisher: {
          id: task.posterId || task.publisherId,
          name: publisher?.name || task.posterName || task.publisherName || "发布方",
          type: publisher?.type || "模拟发布方",
        },
        workers: workerIds.map((workerId) => {
          const worker = getWorkerById(workerId);
          return {
            id: workerId,
            name: worker?.name || workerId,
            type: worker?.type || "接单方",
            skills: worker?.skills || [],
          };
        }),
      };

      const result = await enhanceAgreementWithLLM(task, participants);
      if (active) setAgreementDraft(result);
    };

    loadAgreementDraft();
    return () => {
      active = false;
    };
  }, [task?.id, task?.updatedAt, workerIdsKey]);

  const handleBack = () => {
    if (currentRole === "worker") {
      navigate("/worker-tasks");
      return;
    }
    navigate("/my-tasks");
  };

  const handleConfirm = () => {
    confirmAgreement(task.id);
  };

  if (!currentUser) {
    return (
      <div className="text-center py-20 space-y-4">
        <p className="text-muted-foreground">请先选择身份后查看任务确认单</p>
        <Button onClick={() => navigate("/")}>去选择身份</Button>
      </div>
    );
  }

  if (!task) {
    return (
      <div className="text-center py-20 space-y-4">
        <p className="text-muted-foreground">任务不存在或已被删除</p>
        <Button onClick={handleBack}>返回任务列表</Button>
      </div>
    );
  }

  if (!hasAction("view_agreement")) {
    return (
      <div className="text-center py-20 space-y-4">
        <p className="text-muted-foreground">待接单方被选择后生成任务确认单</p>
        <Button onClick={handleBack}>返回任务列表</Button>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto px-4 py-8 space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div className="space-y-2">
          <h1 className="text-3xl font-bold">任务确认单 / 服务协议草稿</h1>
          <p className="text-muted-foreground">用于明确任务边界、交付物、验收标准和双方确认记录</p>
        </div>
        <Button variant="outline" onClick={handleBack}>
          <ArrowLeft className="mr-2 h-4 w-4" />
          返回任务列表
        </Button>
      </div>

      <Alert>
        <FileText className="h-4 w-4" />
        <AlertTitle className="flex items-center gap-2">
          Demo 履约说明草稿
          <AiBadge show={hasLLMAgreement} />
        </AlertTitle>
        <AlertDescription>
          {agreementDraft?.confirmationText || fallbackDisclaimer}
        </AlertDescription>
      </Alert>

      <div className="grid md:grid-cols-2 gap-4">
        <Card>
          <CardHeader>
            <CardTitle>基本信息</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <p>任务编号：{task.id}</p>
            <p>任务标题：{task.title}</p>
            <p>任务类型：{task.category}</p>
            <p>任务状态：{getTaskStatusLabel(task.status)}</p>
            <p>生成时间：{new Date(task.createdAt).toLocaleString()}</p>
            <p>最近更新：{new Date(task.updatedAt || task.createdAt).toLocaleString()}</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>双方信息</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div>
              <p className="font-semibold">{publisher?.name || task.posterName || task.publisherName || "发布方"}</p>
              <p className="text-muted-foreground">{publisher?.type || "模拟发布方"}</p>
              <Badge variant={confirmations.posterConfirmed ? "default" : "outline"}>
                发布方{confirmations.posterConfirmed ? "已确认" : "未确认"}
              </Badge>
            </div>
            <div className="space-y-2">
              <p className="font-semibold">接单方名单</p>
              {workerIds.length === 0 ? (
                <p className="text-muted-foreground">暂无已选择接单方</p>
              ) : (
                workerIds.map((workerId) => {
                  const worker = getWorkerById(workerId);
                  const workerConfirmed = confirmedWorkerIds.includes(workerId);
                  const agreementConfirmed = workerConfirmations[workerId]?.confirmed;
                  return (
                    <div key={workerId} className="flex items-center justify-between gap-2 rounded-lg border p-2">
                      <div>
                        <p className="font-semibold">{worker?.name || workerId}</p>
                        <p className="text-xs text-muted-foreground">{worker?.type || "接单方"}｜{(worker?.skills || []).slice(0, 3).join("、")}</p>
                      </div>
                      <div className="flex gap-1 flex-wrap justify-end">
                        <Badge variant={workerConfirmed ? "default" : "outline"}>{workerConfirmed ? "已确认接单" : "待确认接单"}</Badge>
                        <Badge variant={agreementConfirmed ? "default" : "outline"}>{agreementConfirmed ? "已确认单据" : "未确认单据"}</Badge>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>服务内容</CardTitle>
        </CardHeader>
        <CardContent className="grid md:grid-cols-2 gap-4 text-sm">
          {agreementDraft?.serviceSummary && (
            <div className="md:col-span-2 space-y-2">
              <div className="flex items-center gap-2">
                <p className="text-sm font-semibold">AI 服务摘要</p>
                <AiBadge show />
              </div>
              <p className="text-sm text-muted-foreground leading-6">{agreementDraft.serviceSummary}</p>
            </div>
          )}
          <div className="space-y-2">
            <p>任务描述：{task.description || task.rawInput || task.notes || "暂无"}</p>
            <p>服务时间：{formatTaskTime(task)}</p>
            <p>服务地点：{task.location}</p>
            <p>任务模式：{task.taskMode === "online" ? "线上" : task.taskMode === "hybrid" ? "混合" : "线下"}</p>
          </div>
          <div className="space-y-2">
            <p>需求人数：{getTaskHeadcount(task)} 人</p>
            <p>已选择：{selectedWorkerIds.length}/{getTaskHeadcount(task)} 人</p>
            <p>已确认：{confirmedWorkerIds.length}/{getTaskHeadcount(task)} 人</p>
            <p>预算金额：{task.budget}</p>
          </div>
        </CardContent>
      </Card>

      <div className="grid md:grid-cols-2 gap-4">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              交付与验收
              <AiBadge show={!!agreementDraft?.deliveryTerms?.length || !!agreementDraft?.acceptanceTerms?.length} />
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <p className="text-sm font-semibold mb-2">交付物要求</p>
              <SectionList items={agreementDraft?.deliveryTerms?.length ? agreementDraft.deliveryTerms : task.deliverables?.length ? task.deliverables : ["按任务描述提交约定交付物"]} />
            </div>
            <div>
              <p className="text-sm font-semibold mb-2">验收标准</p>
              <SectionList items={agreementDraft?.acceptanceTerms?.length ? agreementDraft.acceptanceTerms : task.acceptanceCriteria?.length ? task.acceptanceCriteria : ["发布方根据任务描述和履约证据进行验收"]} />
            </div>
            <div>
              <p className="text-sm font-semibold mb-2">履约证据要求</p>
              <SectionList items={checklist.map((item) => `${item.title}${item.required ? "（必填）" : ""}`)} />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              费用与变更
              <AiBadge show={!!agreementDraft?.changeTerms?.length} />
            </CardTitle>
          </CardHeader>
          <CardContent>
            <SectionList
              items={agreementDraft?.changeTerms?.length ? agreementDraft.changeTerms : [
                "本任务预算以任务卡展示金额为准，Demo 中不进行真实支付、托管或结算。",
                "真实产品中的费用结算应以平台正式交易规则、支付记录和双方确认结果为准。",
                "任务内容、时间、地点或交付物发生变化时，双方应通过任务会话或任务卡编辑进行补充确认。",
                "若发布方要求额外工作内容，原则上应重新确认预算、时间和交付标准。",
              ]}
            />
          </CardContent>
        </Card>
      </div>

      <div className="grid md:grid-cols-2 gap-4">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              安全与隐私
              <AiBadge show={!!agreementDraft?.safetyTerms?.length} />
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 text-muted-foreground" />
              <Badge variant={task.riskLevel === "high" ? "destructive" : task.riskLevel === "medium" ? "default" : "secondary"}>
                当前风险：{task.riskLevel === "high" ? "高" : task.riskLevel === "medium" ? "中" : "低"}
              </Badge>
            </div>
            <SectionList
              items={[
                ...(task.riskReasons || []),
                ...(safetyTips?.suggestions || []),
                ...(agreementDraft?.safetyTerms || []),
                "双方仅应在完成任务所需范围内使用对方信息。",
                "不应要求或上传与任务无关的身份证件、银行卡、密码、验证码或个人隐私信息。",
              ]}
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>双方义务与禁止事项</CardTitle>
          </CardHeader>
          <CardContent>
            <SectionList
              items={[
                "发布方应提供真实、清晰、可执行的任务信息，并及时回复接单方合理咨询。",
                "接单方确认接单前应阅读任务内容、服务时间地点、交付物和验收标准。",
                "接单方应按要求提交真实、完整的履约证据。",
                "禁止发布或承接违法违规、代实名、代开户、代考试、刷单、灰产引流、危险作业等任务。",
                "AI 验收建议仅供参考，不自动替代发布方最终验收决定。",
              ]}
            />
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>双方确认</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid md:grid-cols-2 gap-4">
            <div className="rounded-lg border p-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-semibold">发布方确认</span>
                <Badge variant={confirmations.posterConfirmed ? "default" : "outline"}>
                  {confirmations.posterConfirmed ? "已确认" : "未确认"}
                </Badge>
              </div>
              <p className="text-sm text-muted-foreground">我已确认任务内容、服务时间地点、预算金额、交付物、验收标准和安全提示。</p>
              {confirmations.posterConfirmedAt && (
                <p className="text-xs text-muted-foreground">确认时间：{new Date(confirmations.posterConfirmedAt).toLocaleString()}</p>
              )}
            </div>

            <div className="rounded-lg border p-3 space-y-2">
              <span className="font-semibold">接单方确认</span>
              {workerIds.map((workerId) => {
                const worker = getWorkerById(workerId);
                const item = workerConfirmations[workerId];
                return (
                  <div key={workerId} className="flex items-center justify-between gap-2 text-sm">
                    <span>{worker?.name || workerId}</span>
                    <Badge variant={item?.confirmed ? "default" : "outline"}>
                      {item?.confirmed ? `已确认 ${new Date(item.confirmedAt).toLocaleString()}` : "未确认"}
                    </Badge>
                  </div>
                );
              })}
            </div>
          </div>

          {canConfirm ? (
            <Button onClick={handleConfirm}>
              <CheckCircle className="mr-2 h-4 w-4" />
              确认任务确认单
            </Button>
          ) : (
            <p className="text-sm text-muted-foreground">
              {isCompleted ? "已完成任务的确认单为只读状态。" : "当前身份暂无可确认项。"}
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
};

export default TaskAgreement;
