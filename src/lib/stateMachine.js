import { generateChecklist } from "@/lib/agents";

export const taskStatusLabels = {
  draft: "草稿",
  published: "已发布",
  worker_selected: "待接单方确认",
  worker_confirmed: "接单方已确认",
  in_progress: "进行中",
  pending_acceptance: "待验收",
  revision_required: "需补充材料",
  blocked: "已拦截",
  completed: "已完成",
  cancelled: "已取消",
  deleted: "已删除",
};

export const taskStatusTones = {
  draft: "neutral",
  published: "info",
  worker_selected: "warning",
  worker_confirmed: "info",
  in_progress: "info",
  pending_acceptance: "warning",
  revision_required: "warning",
  blocked: "danger",
  completed: "success",
  cancelled: "neutral",
  deleted: "neutral",
};

export const toneToBadgeVariant = {
  neutral: "secondary",
  info: "default",
  warning: "outline",
  success: "default",
  danger: "destructive",
};

const terminalStatuses = ["completed", "cancelled", "deleted"];
const blockedFlowStatuses = ["blocked", "cancelled", "deleted"];

export const makeActor = (role, userId) => ({
  role: role === "publisher" ? "poster" : role || "",
  userId: userId || "",
});

export const getTaskStatusLabel = (status) => taskStatusLabels[status] || "未知状态";

export const getTaskStatusTone = (status) => taskStatusTones[status] || "neutral";

export const getPosterId = (task) => task?.posterId || task?.publisherId || "";

export const getTaskHeadcount = (task) => Math.max(Number(task?.headcount) || 1, 1);

export const getSelectedWorkerIds = (task) => {
  const ids = Array.isArray(task?.selectedWorkerIds) ? task.selectedWorkerIds : [];
  const confirmedIds = Array.isArray(task?.confirmedWorkerIds) ? task.confirmedWorkerIds : [];
  return [...new Set([...ids, ...confirmedIds, task?.selectedWorkerId, task?.confirmedWorkerId].filter(Boolean))];
};

export const getConfirmedWorkerIds = (task) => {
  const ids = Array.isArray(task?.confirmedWorkerIds) ? task.confirmedWorkerIds : [];
  return [...new Set([...ids, task?.confirmedWorkerId].filter(Boolean))];
};

export const isTaskFull = (task) => getSelectedWorkerIds(task).length >= getTaskHeadcount(task);

export const isPoster = (task, actor) =>
  actor?.role === "poster" && getPosterId(task) && getPosterId(task) === actor?.userId;

export const isWorker = (actor) => actor?.role === "worker" && !!actor?.userId;

export const isApplicant = (task, actor) =>
  isWorker(actor) && (task?.applications || []).includes(actor.userId);

export const isSelectedWorker = (task, actor) =>
  isWorker(actor) && getSelectedWorkerIds(task).includes(actor.userId);

export const isConfirmedWorker = (task, actor) =>
  isWorker(actor) && getConfirmedWorkerIds(task).includes(actor.userId);

export const isRelatedWorker = (task, actor) =>
  isApplicant(task, actor) || isSelectedWorker(task, actor) || isConfirmedWorker(task, actor);

export const isAgreementReady = (task, getWorkerName = (workerId) => workerId) => {
  if (!task) return { ready: false, missing: ["任务不存在"] };

  const confirmations = task.agreementConfirmations || {};
  const workerConfirmations = confirmations.workerConfirmations || {};
  const confirmedWorkerIds = getConfirmedWorkerIds(task);
  const missing = [];

  if (confirmedWorkerIds.length === 0) {
    missing.push("等待接单方确认接单");
  }

  if (!confirmations.posterConfirmed) {
    missing.push("发布方未确认任务确认单");
  }

  confirmedWorkerIds.forEach((workerId) => {
    if (!workerConfirmations[workerId]?.confirmed) {
      const workerName = getWorkerName(workerId) || workerId;
      missing.push(`${workerName} 未确认任务确认单`);
    }
  });

  return {
    ready: missing.length === 0,
    missing,
  };
};

const getEvidenceList = (task, evidenceItems = []) => {
  if (Array.isArray(evidenceItems) && evidenceItems.length > 0) return evidenceItems;
  return Array.isArray(task?.evidence) ? task.evidence : [];
};

const getRequiredChecklist = (task) =>
  (task?.checklist?.length ? task.checklist : generateChecklist(task)).filter((item) => item.required);

export const areRequiredEvidenceSubmitted = (task, evidenceItems = [], workerIds = null) => {
  if (!task) return { passed: false, missingItems: ["任务不存在"] };

  const checklist = getRequiredChecklist(task);
  const submittedEvidence = getEvidenceList(task, evidenceItems).filter((item) =>
    ["submitted", "accepted"].includes(item.status)
  );
  const workers = workerIds || getConfirmedWorkerIds(task);
  const targetWorkers = workers.length > 0 ? workers : [""];

  const missingItems = [];
  targetWorkers.forEach((workerId) => {
    checklist.forEach((item) => {
      const matched = submittedEvidence.some((evidence) => {
        const sameChecklist = evidence.checklistItemId === item.id;
        const sameWorker = workerId ? evidence.workerId === workerId || evidence.submittedBy === workerId : true;
        return sameChecklist && sameWorker;
      });
      if (!matched) {
        missingItems.push(workerId ? `${workerId}：${item.title}` : item.title);
      }
    });
  });

  return {
    passed: missingItems.length === 0,
    missingItems,
  };
};

export const canTransition = (task, nextStatus, actor, extraContext = {}) => {
  if (!task || !actor?.userId || !nextStatus) return false;
  const currentStatus = task.status || "draft";

  if (currentStatus === "completed") return false;
  if (["cancelled", "deleted"].includes(currentStatus)) return false;
  if (currentStatus === "blocked" && !["draft", "blocked"].includes(nextStatus)) return false;

  if (currentStatus === "draft" && nextStatus === "published") return isPoster(task, actor);
  if (["published", "worker_selected"].includes(currentStatus) && nextStatus === "worker_selected") {
    return isPoster(task, actor) && !isTaskFull(task);
  }
  if (currentStatus === "worker_selected" && ["worker_confirmed", "in_progress"].includes(nextStatus)) {
    return isSelectedWorker(task, actor);
  }
  if (["in_progress", "worker_confirmed", "revision_required"].includes(currentStatus) && nextStatus === "pending_acceptance") {
    return isAgreementReady(task).ready && isConfirmedWorker(task, actor) && areRequiredEvidenceSubmitted(task, extraContext.evidenceItems).passed;
  }
  if (currentStatus === "pending_acceptance" && nextStatus === "completed") return isAgreementReady(task).ready && isPoster(task, actor);
  if (currentStatus === "pending_acceptance" && nextStatus === "revision_required") return isAgreementReady(task).ready && isPoster(task, actor);

  return false;
};

export const getAllowedActions = (task, actor, extraContext = {}) => {
  if (!task || !actor?.userId) return [];

  const status = task.status || "draft";
  if (["cancelled", "deleted"].includes(status)) return [];

  const actions = new Set();
  const blocked = blockedFlowStatuses.includes(status);
  const completed = terminalStatuses.includes(status);
  const ownPoster = isPoster(task, actor);
  const workerRelated = isRelatedWorker(task, actor);
  const selectedWorker = isSelectedWorker(task, actor);
  const confirmedWorker = isConfirmedWorker(task, actor);
  const workerCanSeePublished = isWorker(actor) && status === "published";
  const hasAnyWorker = getSelectedWorkerIds(task).length > 0 || getConfirmedWorkerIds(task).length > 0;
  const agreementReady = isAgreementReady(task).ready;
  const agreementFlowReady = agreementReady || completed;

  if (ownPoster || workerRelated || workerCanSeePublished) actions.add("view_detail");

  if (ownPoster) {
    if (!completed) actions.add("edit_task");
    if (!completed) actions.add("delete_task");
    if (status === "draft") actions.add("publish_task");
    if (!blocked && ["published", "worker_selected"].includes(status)) actions.add("view_matches");
    if (!blocked && ["published", "worker_selected"].includes(status) && !isTaskFull(task)) actions.add("select_worker");
    if (!blocked && !completed) actions.add("consult_worker");
    if (!blocked && ((task.applications || []).length > 0 || hasAnyWorker || completed)) actions.add("open_conversation");
    if (!blocked && agreementFlowReady && ["worker_confirmed", "in_progress", "pending_acceptance", "revision_required", "completed"].includes(status)) {
      actions.add("enter_checklist");
    }
    if (!blocked && hasAnyWorker) {
      actions.add("view_agreement");
    }
    if (!blocked && hasAnyWorker && !completed) {
      actions.add("confirm_agreement");
    }
    if (!blocked && agreementFlowReady && ["pending_acceptance", "revision_required", "completed"].includes(status)) {
      actions.add("view_acceptance");
    }
    if (agreementReady && status === "pending_acceptance") {
      actions.add("approve_acceptance");
      actions.add("request_revision");
    }
    if (completed) actions.add("view_history");
  }

  if (isWorker(actor)) {
    if (!blocked && status === "published" && !workerRelated && !isTaskFull(task)) {
      actions.add("consult_poster");
      actions.add("apply_task");
    }

    if (!blocked && workerRelated) actions.add("open_conversation");

    if (!blocked && selectedWorker && !confirmedWorker && status === "worker_selected") {
      actions.add("confirm_task");
    }

    if (!blocked && (selectedWorker || confirmedWorker)) {
      actions.add("view_agreement");
    }

    if (!blocked && (selectedWorker || confirmedWorker) && !completed) {
      actions.add("confirm_agreement");
    }

    if (!blocked && agreementReady && confirmedWorker && ["worker_confirmed", "in_progress", "revision_required"].includes(status)) {
      actions.add("enter_checklist");
      actions.add("submit_evidence");
      if (areRequiredEvidenceSubmitted(task, extraContext.evidenceItems).passed) {
        actions.add("request_acceptance");
      }
    }

    if (!blocked && agreementFlowReady && confirmedWorker && ["pending_acceptance", "completed"].includes(status)) {
      actions.add("enter_checklist");
      actions.add("view_acceptance");
    }

    if (completed && confirmedWorker) actions.add("view_history");
  }

  return [...actions];
};

export const validateAction = (task, action, actor, extraContext = {}) => {
  if (!actor?.userId) return { allowed: false, reason: "请先选择身份" };
  if (!task) return { allowed: false, reason: "任务不存在" };

  const status = task.status || "draft";
  if (["cancelled", "deleted"].includes(status)) {
    return { allowed: false, reason: "该任务已取消或删除，不能继续操作" };
  }

  const normalFlowActions = [
    "apply_task",
    "select_worker",
    "confirm_task",
    "submit_evidence",
    "request_acceptance",
    "approve_acceptance",
    "request_revision",
    "open_conversation",
    "enter_checklist",
    "view_agreement",
    "confirm_agreement",
  ];

  if (status === "blocked" && normalFlowActions.includes(action)) {
    return { allowed: false, reason: "该任务已被风险拦截，不能进入正常流程" };
  }

  if (
    status === "completed" &&
    !["view_detail", "view_acceptance", "view_history", "open_conversation", "view_agreement"].includes(action)
  ) {
    return { allowed: false, reason: "已完成任务不可继续操作" };
  }

  const agreementRequiredActions = [
    "enter_checklist",
    "submit_evidence",
    "request_acceptance",
    "approve_acceptance",
    "request_revision",
  ];

  if (agreementRequiredActions.includes(action) && status !== "completed") {
    const agreementCheck = isAgreementReady(task, extraContext.getWorkerName);
    if (!agreementCheck.ready) {
      return {
        allowed: false,
        reason: "任务确认单尚未完成确认，不能进入履约或验收流程",
        missingItems: agreementCheck.missing,
      };
    }
  }

  if (action === "edit_task") {
    if (!isPoster(task, actor)) return { allowed: false, reason: "只有发布方可以编辑自己的任务" };
    if (status === "completed") return { allowed: false, reason: "已完成任务不可编辑" };
    return { allowed: true };
  }

  if (action === "delete_task") {
    if (!isPoster(task, actor)) return { allowed: false, reason: "只有发布方可以删除自己的任务" };
    if (status === "completed") return { allowed: false, reason: "已完成任务不可删除" };
    return { allowed: true };
  }

  if (action === "apply_task") {
    if (!isWorker(actor)) return { allowed: false, reason: "只有接单方可以申请接单" };
    if (status !== "published") return { allowed: false, reason: "当前任务状态不能申请接单" };
    if (isTaskFull(task)) return { allowed: false, reason: "任务人数已满" };
    return { allowed: true };
  }

  if (action === "select_worker") {
    if (!isPoster(task, actor)) return { allowed: false, reason: "只有发布方可以选择接单者" };
    if (!["published", "worker_selected"].includes(status)) return { allowed: false, reason: "当前任务状态不能选择接单者" };
    if (!extraContext.workerId) return { allowed: false, reason: "请选择接单者" };
    if (getSelectedWorkerIds(task).includes(extraContext.workerId)) return { allowed: false, reason: "该接单者已被选择" };
    if (isTaskFull(task)) return { allowed: false, reason: "任务人数已满" };
    return { allowed: true };
  }

  if (action === "confirm_task") {
    if (!isSelectedWorker(task, actor)) return { allowed: false, reason: "只有被选中的接单方可以确认接单" };
    if (isConfirmedWorker(task, actor)) return { allowed: false, reason: "你已确认接单" };
    if (status !== "worker_selected") return { allowed: false, reason: "当前任务状态不能确认接单" };
    return { allowed: true };
  }

  if (action === "submit_evidence") {
    if (!isConfirmedWorker(task, actor)) return { allowed: false, reason: "只有已确认接单方可以提交证据" };
    if (!["worker_confirmed", "in_progress", "revision_required"].includes(status)) {
      return { allowed: false, reason: "当前任务状态不能提交证据" };
    }
    return { allowed: true };
  }

  if (action === "request_acceptance") {
    if (!isConfirmedWorker(task, actor)) return { allowed: false, reason: "只有已确认接单方可以申请验收" };
    if (!["worker_confirmed", "in_progress", "revision_required"].includes(status)) {
      return { allowed: false, reason: "当前任务状态不能申请验收" };
    }
    const evidenceCheck = areRequiredEvidenceSubmitted(task, extraContext.evidenceItems);
    if (!evidenceCheck.passed) {
      return {
        allowed: false,
        reason: "接单方未提交全部必填证据，不能申请验收",
        missingItems: evidenceCheck.missingItems,
      };
    }
    return { allowed: true };
  }

  if (action === "approve_acceptance") {
    if (!isPoster(task, actor)) return { allowed: false, reason: "只有发布方可以验收任务" };
    if (status !== "pending_acceptance") return { allowed: false, reason: "当前任务状态不能通过验收" };
    return { allowed: true };
  }

  if (action === "request_revision") {
    if (!isPoster(task, actor)) return { allowed: false, reason: "只有发布方可以要求补充材料" };
    if (status !== "pending_acceptance") return { allowed: false, reason: "当前任务状态不能要求补充材料" };
    return { allowed: true };
  }

  if (action === "open_conversation") {
    if (isPoster(task, actor) && extraContext.workerId) return { allowed: true };
    if (isWorker(actor) && (status === "published" || isRelatedWorker(task, actor))) return { allowed: true };
    return { allowed: false, reason: "当前身份无权打开该任务会话" };
  }

  if (action === "enter_checklist") {
    if (isPoster(task, actor) && ["worker_confirmed", "in_progress", "pending_acceptance", "revision_required", "completed"].includes(status)) return { allowed: true };
    if (isConfirmedWorker(task, actor) && ["worker_confirmed", "in_progress", "pending_acceptance", "revision_required", "completed"].includes(status)) return { allowed: true };
    return { allowed: false, reason: "当前身份无权进入履约清单" };
  }

  if (action === "view_agreement") {
    if (isPoster(task, actor) && (getSelectedWorkerIds(task).length > 0 || getConfirmedWorkerIds(task).length > 0)) return { allowed: true };
    if (isSelectedWorker(task, actor) || isConfirmedWorker(task, actor)) return { allowed: true };
    return { allowed: false, reason: "当前身份无权查看任务确认单" };
  }

  if (action === "confirm_agreement") {
    if (status === "completed") return { allowed: false, reason: "已完成任务确认单只读" };
    if (isPoster(task, actor)) return { allowed: true };
    if (isSelectedWorker(task, actor) || isConfirmedWorker(task, actor)) return { allowed: true };
    return { allowed: false, reason: "当前身份无权确认任务确认单" };
  }

  const allowedActions = getAllowedActions(task, actor, extraContext);
  return allowedActions.includes(action)
    ? { allowed: true }
    : { allowed: false, reason: "当前身份或任务状态不允许该操作" };
};
