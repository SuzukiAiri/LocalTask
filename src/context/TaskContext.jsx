import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { demoWorkerUsers, mockWorkers } from "@/data/mockData";
import { formatTaskTime, generateAcceptanceReport, generateChecklist } from "@/lib/agents";
import {
  areRequiredEvidenceSubmitted,
  getConfirmedWorkerIds,
  getSelectedWorkerIds,
  getTaskHeadcount,
  isAgreementReady,
  makeActor,
  validateAction,
} from "@/lib/stateMachine";

const TaskContext = createContext();

const storageKeys = {
  tasks: "localtask_tasks",
  currentTaskId: "localtask_currentTaskId",
  currentConversationId: "localtask_currentConversationId",
  currentRole: "localtask_currentRole",
  currentUser: "localtask_currentUser",
  selectedRole: "localtask_selectedRole",
  selectedUser: "localtask_selectedUser",
  checklist: "localtask_checklist",
  evidence: "localtask_evidence",
  acceptanceReport: "localtask_acceptanceReport",
  conversations: "localtask_conversations",
};

const legacyStorageKeys = [
  "tasks",
  "currentTaskId",
  "currentConversationId",
  "currentRole",
  "currentUser",
  "selectedRole",
  "selectedUser",
  "checklist",
  "evidence",
  "acceptanceReport",
  "conversations",
  "localtask-state",
];

const safeLoad = (key, fallback) => {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
};

const safeSave = (key, value) => {
  if (typeof window === "undefined") return;
  if (
    value === null ||
    value === "" ||
    (Array.isArray(value) && value.length === 0)
  ) {
    window.localStorage.removeItem(key);
    return;
  }
  window.localStorage.setItem(key, JSON.stringify(value));
};

const clearDemoStorage = () => {
  if (typeof window === "undefined") return;

  Object.values(storageKeys).forEach((key) => window.localStorage.removeItem(key));
  legacyStorageKeys.forEach((key) => window.localStorage.removeItem(key));

  Object.keys(window.localStorage)
    .filter((key) => key.startsWith("localtask_"))
    .forEach((key) => window.localStorage.removeItem(key));
};

const normalizeTask = (task) => {
  const now = new Date().toISOString();
  const posterId = task.posterId || task.publisherId || "";

  const timeFields = {
    startDate: task.startDate || "",
    startTime: task.startTime || "",
    endDate: task.endDate || "",
    endTime: task.endTime || "",
    rawTimeText: task.rawTimeText || task.timeWindow || "",
  };
  const selectedWorkerIds = [
    ...new Set([...(task.selectedWorkerIds || []), ...(task.confirmedWorkerIds || []), task.selectedWorkerId, task.confirmedWorkerId].filter(Boolean)),
  ];
  const confirmedWorkerIds = [
    ...new Set([...(task.confirmedWorkerIds || []), task.confirmedWorkerId].filter(Boolean)),
  ];
  const agreementConfirmations = task.agreementConfirmations || {
    posterConfirmed: false,
    posterConfirmedAt: null,
    workerConfirmations: {},
  };

  return {
    id: task.id || `task_${Date.now()}`,
    title: task.title || "未命名任务",
    rawInput: task.rawInput || task.description || "",
    category: task.category || "通用短期任务",
    scenario: task.scenario || "通用",
    location: task.location || "待定",
    timeWindow: task.startDate ? formatTaskTime(timeFields) : task.timeWindow || "尽快",
    ...timeFields,
    headcount: task.headcount || 1,
    budget: task.budget || "面议",
    taskMode: task.taskMode || "offline",
    requiredSkills: task.requiredSkills || [],
    deliverables: task.deliverables || [],
    acceptanceCriteria: task.acceptanceCriteria || [],
    riskLevel: task.riskLevel || "low",
    riskReasons: task.riskReasons || [],
    followUpQuestions: task.followUpQuestions || [],
    aiReasoningSteps: task.aiReasoningSteps || [],
    posterId,
    publisherId: posterId,
    posterName: task.posterName || task.publisherName || "",
    publisherName: task.publisherName || task.posterName || "",
    status: task.status || "draft",
    applications: task.applications || [],
    selectedWorkerIds,
    confirmedWorkerIds,
    selectedWorkerId: selectedWorkerIds[0] || "",
    confirmedWorkerId: confirmedWorkerIds[0] || "",
    checklist: task.checklist || [],
    evidence: task.evidence || [],
    acceptanceReport: task.acceptanceReport || null,
    agreementConfirmations,
    notes: task.notes || "",
    parseSource: task.parseSource || "local",
    createdAt: task.createdAt || now,
    updatedAt: task.updatedAt || task.createdAt || now,
    description: task.description || task.rawInput || "",
  };
};

const normalizeTasks = (tasks) => (tasks || []).map(normalizeTask);

const findWorkerById = (workerId) => {
  if (!workerId) return null;
  const demoUser = demoWorkerUsers.find((user) => user.id === workerId || user.workerId === workerId);
  const worker = mockWorkers.find((item) => item.id === (demoUser?.workerId || workerId));

  if (!worker) return null;

  return {
    ...worker,
    id: demoUser?.id || worker.id,
    workerId: worker.id,
    name: demoUser?.name || worker.name,
    desc: demoUser?.desc || worker.desc,
  };
};

export const TaskProvider = ({ children }) => {
  const [currentRole, setCurrentRole] = useState(() => safeLoad(storageKeys.currentRole, ""));
  const [currentUser, setCurrentUser] = useState(() => safeLoad(storageKeys.currentUser, null));
  const [selectedRole, setSelectedRole] = useState("");
  const [selectedUser, setSelectedUser] = useState(null);
  const [currentTaskId, setCurrentTaskId] = useState(() => safeLoad(storageKeys.currentTaskId, ""));
  const [currentConversationId, setCurrentConversationId] = useState(() => safeLoad(storageKeys.currentConversationId, ""));
  const [allTasks, setAllTasksState] = useState(() => normalizeTasks(safeLoad(storageKeys.tasks, [])));
  const [selectedWorkerOverride, setSelectedWorkerOverride] = useState(null);
  const [checklist, setChecklistState] = useState([]);
  const [evidence, setEvidence] = useState(() => safeLoad(storageKeys.evidence, []));
  const [acceptanceReport, setAcceptanceReportState] = useState(null);
  const [conversations, setConversations] = useState(() => safeLoad(storageKeys.conversations, []));
  const [resetMessage, setResetMessage] = useState("");
  const actor = useMemo(() => makeActor(currentRole, currentUser?.id), [currentRole, currentUser?.id]);

  const task = useMemo(
    () => allTasks.find((item) => item.id === currentTaskId) || null,
    [allTasks, currentTaskId]
  );

  const selectedWorker = useMemo(() => {
    const workerId = getConfirmedWorkerIds(task)[0] || getSelectedWorkerIds(task)[0];
    return findWorkerById(workerId) || selectedWorkerOverride;
  }, [task, selectedWorkerOverride]);

  useEffect(() => {
    safeSave(storageKeys.tasks, allTasks);
  }, [allTasks]);

  useEffect(() => {
    safeSave(storageKeys.currentTaskId, currentTaskId);
  }, [currentTaskId]);

  useEffect(() => {
    safeSave(storageKeys.currentConversationId, currentConversationId);
  }, [currentConversationId]);

  useEffect(() => {
    if (currentUser) {
      safeSave(storageKeys.currentRole, currentRole);
    } else if (typeof window !== "undefined") {
      window.localStorage.removeItem(storageKeys.currentRole);
    }
  }, [currentRole, currentUser]);

  useEffect(() => {
    safeSave(storageKeys.currentUser, currentUser);
  }, [currentUser]);

  useEffect(() => {
    safeSave(storageKeys.evidence, evidence || []);
  }, [evidence]);

  useEffect(() => {
    safeSave(storageKeys.conversations, conversations || []);
  }, [conversations]);

  useEffect(() => {
    setChecklistState(task?.checklist || []);
    setAcceptanceReportState(task?.acceptanceReport || null);
    if (getSelectedWorkerIds(task).length === 0 && getConfirmedWorkerIds(task).length === 0) {
      setSelectedWorkerOverride(null);
    }
  }, [task]);

  const setAllTasks = (updater) => {
    setAllTasksState((prev) => {
      const next = typeof updater === "function" ? updater(prev) : updater;
      return normalizeTasks(next);
    });
  };

  const setTask = (nextTask) => {
    if (!nextTask) {
      setCurrentTaskId("");
      setSelectedWorkerOverride(null);
      setChecklistState([]);
      setAcceptanceReportState(null);
      return;
    }

    const normalized = normalizeTask(nextTask);
    setAllTasksState((prev) => {
      const exists = prev.some((item) => item.id === normalized.id);
      return exists
        ? prev.map((item) => (item.id === normalized.id ? normalized : item))
        : [normalized, ...prev];
    });
    setCurrentTaskId(normalized.id);
  };

  const createTask = (taskInput) => {
    if (!currentUser?.id || currentRole !== "publisher") return null;

    const now = new Date().toISOString();
    const nextTask = normalizeTask({
      ...taskInput,
      id: `task_${Date.now()}`,
      posterId: currentUser?.id || "",
      publisherId: currentUser?.id || "",
      posterName: currentUser?.name || "",
      publisherName: currentUser?.name || "",
      status: taskInput.status || "published",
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
      createdAt: now,
      updatedAt: now,
    });

    setAllTasksState((prev) => [nextTask, ...prev]);
    setCurrentTaskId(nextTask.id);
    setSelectedWorkerOverride(null);
    setChecklistState([]);
    setAcceptanceReportState(null);

    return nextTask;
  };

  const setCurrentTask = (taskId) => {
    setCurrentTaskId(taskId || "");
  };

  const updateTask = (taskId, updates) => {
    const now = new Date().toISOString();
    setAllTasksState((prev) =>
      normalizeTasks(
        prev.map((item) =>
          item.id === taskId
            ? {
                ...item,
                ...updates,
                updatedAt: updates.updatedAt || now,
              }
            : item
        )
      )
    );
  };

  const updateTaskCard = (taskId, updates) => {
    const targetTask = allTasks.find((item) => item.id === taskId);
    const check = validateAction(targetTask, "edit_task", actor);
    if (!check.allowed) return { ok: false, reason: check.reason };

    const now = new Date().toISOString();
    const nextTask = normalizeTask({
      ...targetTask,
      ...updates,
      updatedAt: updates.updatedAt || now,
    });

    setAllTasksState((prev) =>
      normalizeTasks(prev.map((item) => (item.id === taskId ? nextTask : item)))
    );
    setSelectedWorkerOverride(null);
    setEvidence((prev) => (prev || []).filter((item) => item.taskId !== taskId));
    setConversations((prev) => (prev || []).filter((item) => item.taskId !== taskId));
    setCurrentConversationId((prev) => {
      const current = conversations.find((item) => item.id === prev);
      return current?.taskId === taskId ? "" : prev;
    });

    if (currentTaskId === taskId) {
      setChecklistState(nextTask.checklist || []);
      setAcceptanceReportState(nextTask.acceptanceReport || null);
    }

    return { ok: true, task: nextTask };
  };

  const makeMessage = (content, type = "system") => ({
    id: `msg_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    senderId: type === "system" ? "system" : currentUser?.id,
    senderName: type === "system" ? "系统" : currentUser?.name,
    senderRole: type === "system" ? "system" : currentRole,
    content,
    createdAt: new Date().toISOString(),
    type,
  });

  const createOrGetConversation = (taskId, workerId, firstMessage = "") => {
    const targetTask = allTasks.find((item) => item.id === taskId);
    const posterId = targetTask?.posterId || targetTask?.publisherId;
    if (!targetTask || targetTask.status === "blocked" || !posterId || !workerId) return null;
    const check = validateAction(targetTask, "open_conversation", actor, { workerId });
    if (!check.allowed) return null;

    const worker = findWorkerById(workerId);
    const conversationId = `conv_${taskId}_${workerId}`;
    const participantIds = [...new Set([posterId, workerId])];
    const participantNames = {
      [posterId]: targetTask.posterName || targetTask.publisherName || "发布方",
      [workerId]: worker?.name || "接单方",
    };
    const systemMessage = firstMessage ? makeMessage(firstMessage, "system") : null;
    const now = new Date().toISOString();
    const title = firstMessage.includes("咨询") ? `任务咨询｜${targetTask.title}` : targetTask.title;

    setConversations((prev) => {
      const existing = (prev || []).find((item) => item.id === conversationId);
      if (existing) {
        if (!systemMessage || (existing.messages || []).some((message) => message.content === firstMessage)) {
          return prev;
        }

        return (prev || []).map((item) =>
          item.id === conversationId
            ? {
                ...item,
                messages: [...(item.messages || []), systemMessage],
                lastMessage: firstMessage,
                unreadBy: participantIds,
                updatedAt: now,
              }
            : item
        );
      }

      return [
        {
          id: conversationId,
          taskId,
          participantIds,
          participantNames,
          title,
          lastMessage: firstMessage || "会话已创建",
          unreadBy: systemMessage ? participantIds : [],
          messages: systemMessage ? [systemMessage] : [],
          createdAt: now,
          updatedAt: now,
        },
        ...(prev || []),
      ];
    });

    setCurrentConversationId(conversationId);
    return conversationId;
  };

  const getTaskConversationWorkerId = (targetTask) =>
    getConfirmedWorkerIds(targetTask)[0] || getSelectedWorkerIds(targetTask)[0] || targetTask?.applications?.[0] || "";

  const sendSystemMessage = (taskId, content) => {
    const targetTask = allTasks.find((item) => item.id === taskId);
    const workerId = getTaskConversationWorkerId(targetTask);
    return createOrGetConversation(taskId, workerId, content);
  };

  const sendMessage = (conversationId, content) => {
    const text = (content || "").trim();
    if (!currentUser?.id || !text) return false;

    const message = makeMessage(text, "text");
    setConversations((prev) =>
      (prev || []).map((item) => {
        if (item.id !== conversationId || !(item.participantIds || []).includes(currentUser.id)) return item;
        const unreadBy = (item.participantIds || []).filter((id) => id !== currentUser.id);
        return {
          ...item,
          messages: [...(item.messages || []), message],
          lastMessage: text,
          unreadBy,
          updatedAt: message.createdAt,
        };
      })
    );
    return true;
  };

  const markConversationRead = (conversationId, userId = currentUser?.id) => {
    if (!userId) return;
    setConversations((prev) =>
      (prev || []).map((item) =>
        item.id === conversationId
          ? { ...item, unreadBy: (item.unreadBy || []).filter((id) => id !== userId) }
          : item
      )
    );
  };

  const getTaskEvidence = (taskId) =>
    (evidence || []).filter((item) => item.taskId === taskId);

  const submitEvidence = (taskId, evidenceItem) => {
    const targetTask = allTasks.find((item) => item.id === taskId);
    const check = validateAction(targetTask, "submit_evidence", actor);
    if (!check.allowed) {
      return false;
    }

    const now = new Date().toISOString();
    const worker = findWorkerById(currentUser.id);
    const normalizedEvidence = {
      id: evidenceItem.id || `${taskId}_${currentUser.id}_${evidenceItem.checklistItemId || evidenceItem.type}`,
      taskId,
      workerId: currentUser.id,
      workerName: worker?.name || currentUser.name || "接单方",
      type: evidenceItem.type || evidenceItem.evidenceType || "text",
      title: evidenceItem.title || "履约证据",
      description: evidenceItem.description || "",
      required: !!evidenceItem.required,
      status: "submitted",
      submittedBy: currentUser.id,
      submittedAt: now,
      content: evidenceItem.content || "",
      mockFiles: evidenceItem.mockFiles || [],
      checklistItemId: evidenceItem.checklistItemId || evidenceItem.id || "",
    };

    setEvidence((prev) => {
      const list = prev || [];
      const filtered = list.filter(
        (item) =>
          !(
            item.taskId === taskId &&
            (item.workerId || item.submittedBy) === currentUser.id &&
            item.checklistItemId &&
            item.checklistItemId === normalizedEvidence.checklistItemId
          )
      );
      return [normalizedEvidence, ...filtered];
    });

    if (targetTask.status === "revision_required") {
      updateTask(taskId, { status: "in_progress", revisionNote: targetTask.revisionNote || "" });
    } else {
      updateTask(taskId, {});
    }

    return true;
  };

  const requestAcceptance = (taskId) => {
    const targetTask = allTasks.find((item) => item.id === taskId);
    if (
      !targetTask ||
      targetTask.status === "blocked" ||
      targetTask.status === "completed" ||
      !getConfirmedWorkerIds(targetTask).includes(currentUser?.id)
    ) {
      return { ok: false, missing: ["当前身份不能申请验收"] };
    }

    const list = targetTask.checklist?.length ? targetTask.checklist : generateChecklist(targetTask);
    const taskEvidence = getTaskEvidence(taskId).filter((item) => ["submitted", "accepted"].includes(item.status));
    const check = validateAction(
      { ...targetTask, checklist: list },
      "request_acceptance",
      actor,
      { evidenceItems: taskEvidence }
    );
    if (!check.allowed) {
      return { ok: false, missing: check.missingItems || [check.reason] };
    }

    const missing = areRequiredEvidenceSubmitted({ ...targetTask, checklist: list }, taskEvidence).missingItems;

    if (missing.length > 0) {
      return { ok: false, missing };
    }

    const report = generateAcceptanceReport({ ...targetTask, checklist: list }, taskEvidence);
    setAcceptanceReportState(report);
    updateTask(taskId, {
      status: "pending_acceptance",
      checklist: list,
      acceptanceReport: report,
      revisionNote: "",
    });
    getConfirmedWorkerIds(targetTask).forEach((workerId) => {
      createOrGetConversation(taskId, workerId, "系统：接单方已提交履约证据并申请验收。");
    });
    return { ok: true, missing: [] };
  };

  const approveAcceptance = (taskId) => {
    const targetTask = allTasks.find((item) => item.id === taskId);
    const check = validateAction(targetTask, "approve_acceptance", actor);
    if (!check.allowed) {
      return false;
    }
    if (
      !targetTask ||
      targetTask.status !== "pending_acceptance" ||
      (targetTask.posterId || targetTask.publisherId) !== currentUser?.id
    ) {
      return false;
    }

    const taskEvidence = getTaskEvidence(taskId);
    const report = generateAcceptanceReport(targetTask, taskEvidence);
    setEvidence((prev) =>
      (prev || []).map((item) => (item.taskId === taskId ? { ...item, status: "accepted" } : item))
    );
    setAcceptanceReportState(report);
    updateTask(taskId, {
      status: "completed",
      acceptanceReport: report,
      completedAt: new Date().toISOString(),
    });
    [...new Set([...getConfirmedWorkerIds(targetTask), ...getSelectedWorkerIds(targetTask)])].forEach((workerId) => {
      createOrGetConversation(taskId, workerId, "系统：发布方已通过验收，任务已完成。");
    });
    return true;
  };

  const requestRevision = (taskId, revisionNote) => {
    const targetTask = allTasks.find((item) => item.id === taskId);
    const check = validateAction(targetTask, "request_revision", actor);
    if (!check.allowed) {
      return false;
    }
    if (
      !targetTask ||
      targetTask.status !== "pending_acceptance" ||
      (targetTask.posterId || targetTask.publisherId) !== currentUser?.id
    ) {
      return false;
    }

    const report = generateAcceptanceReport(targetTask, getTaskEvidence(taskId));
    setAcceptanceReportState(report);
    updateTask(taskId, {
      status: "revision_required",
      revisionNote: revisionNote || "请补充履约材料后再次申请验收。",
      acceptanceReport: report,
    });
    [...new Set([...getConfirmedWorkerIds(targetTask), ...getSelectedWorkerIds(targetTask)])].forEach((workerId) => {
      createOrGetConversation(taskId, workerId, "系统：发布方要求补充材料，请查看验收意见。");
    });
    return true;
  };

  const resetDemo = () => {
    clearDemoStorage();
    setCurrentRole("");
    setCurrentUser(null);
    setSelectedRole("");
    setSelectedUser(null);
    setCurrentTaskId("");
    setCurrentConversationId("");
    setAllTasksState([]);
    setSelectedWorkerOverride(null);
    setChecklistState([]);
    setEvidence([]);
    setAcceptanceReportState(null);
    setConversations([]);
    setResetMessage("Demo 状态已重置");
    if (typeof window !== "undefined") {
      window.setTimeout(clearDemoStorage, 100);
    }
  };

  const clearResetMessage = () => {
    setResetMessage("");
  };

  const logoutIdentity = () => {
    setCurrentRole("");
    setCurrentUser(null);
    setSelectedRole("");
    setSelectedUser(null);
    setCurrentTaskId("");
    setCurrentConversationId("");
    setSelectedWorkerOverride(null);
    setChecklistState([]);
    setEvidence([]);
    setAcceptanceReportState(null);
    if (typeof window !== "undefined") {
      [
        storageKeys.currentRole,
        storageKeys.currentUser,
        storageKeys.currentTaskId,
        storageKeys.currentConversationId,
        storageKeys.selectedRole,
        storageKeys.selectedUser,
      ].forEach((key) => window.localStorage.removeItem(key));
    }
  };

  const applyTaskByWorker = (taskId, workerId = currentUser?.id) => {
    if (!workerId) return;
    const targetTask = allTasks.find((item) => item.id === taskId);
    const check = validateAction(targetTask, "apply_task", makeActor(currentRole, workerId));
    if (!check.allowed || workerId !== currentUser?.id) return;
    if (!targetTask || targetTask.status !== "published") return;
    const now = new Date().toISOString();

    setAllTasksState((prev) =>
      normalizeTasks(
        prev.map((item) => {
          if (item.id !== taskId || item.status !== "published") return item;
          const applications = item.applications || [];
          if (applications.includes(workerId)) return item;

          return {
            ...item,
            applications: [...applications, workerId],
            updatedAt: now,
          };
        })
      )
    );
    createOrGetConversation(taskId, workerId, "系统：接单方已申请该任务，可先沟通任务细节。");
  };

  const selectWorkerForTask = (taskId, worker) => {
    const workerId = worker?.id || worker?.workerId;
    if (!workerId) return;
    const targetTask = allTasks.find((item) => item.id === taskId);
    const check = validateAction(targetTask, "select_worker", actor, { workerId });
    if (!check.allowed) return;
    if (!targetTask || targetTask.status === "blocked") return;
    const now = new Date().toISOString();

    setAllTasksState((prev) =>
      normalizeTasks(
        prev.map((item) => {
          if (item.id !== taskId || item.status === "blocked") return item;
          const applications = item.applications || [];
          const selectedWorkerIds = getSelectedWorkerIds(item);
          if (selectedWorkerIds.includes(workerId) || selectedWorkerIds.length >= getTaskHeadcount(item)) return item;
          const nextSelectedWorkerIds = [...selectedWorkerIds, workerId];

          return {
            ...item,
            applications: applications.includes(workerId) ? applications : [...applications, workerId],
            selectedWorkerIds: nextSelectedWorkerIds,
            selectedWorkerId: nextSelectedWorkerIds[0] || "",
            status: "worker_selected",
            updatedAt: now,
          };
        })
      )
    );
    setCurrentTaskId(taskId);
    setSelectedWorkerOverride(worker);
    createOrGetConversation(taskId, workerId, "系统：发布方已选择你为该任务接单者，请确认是否接单。");
  };

  const confirmTaskByWorker = (taskId, workerId = currentUser?.id) => {
    if (!workerId) return;
    const targetTask = allTasks.find((item) => item.id === taskId);
    const check = validateAction(targetTask, "confirm_task", makeActor(currentRole, workerId));
    if (!check.allowed || workerId !== currentUser?.id) return;
    if (!targetTask || !getSelectedWorkerIds(targetTask).includes(workerId) || targetTask.status === "blocked") return;
    const now = new Date().toISOString();

    setAllTasksState((prev) =>
      normalizeTasks(
        prev.map((item) => {
          if (item.id !== taskId || !getSelectedWorkerIds(item).includes(workerId) || item.status === "blocked") return item;
          const confirmedWorkerIds = getConfirmedWorkerIds(item);
          if (confirmedWorkerIds.includes(workerId)) return item;
          const nextConfirmedWorkerIds = [...confirmedWorkerIds, workerId];
          const nextTask = {
            ...item,
            confirmedWorkerIds: nextConfirmedWorkerIds,
            confirmedWorkerId: nextConfirmedWorkerIds[0] || "",
          };
          const allWorkersConfirmed = nextConfirmedWorkerIds.length >= getTaskHeadcount(item);
          const nextStatus =
            allWorkersConfirmed && isAgreementReady(nextTask).ready
              ? "in_progress"
              : allWorkersConfirmed
              ? "worker_confirmed"
              : "worker_selected";
          return {
            ...item,
            confirmedWorkerIds: nextConfirmedWorkerIds,
            confirmedWorkerId: nextConfirmedWorkerIds[0] || "",
            status: nextStatus,
            updatedAt: now,
          };
        })
      )
    );
    setCurrentTaskId(taskId);
    setSelectedWorkerOverride(findWorkerById(workerId));
    const workerName = findWorkerById(workerId)?.name || "接单方";
    createOrGetConversation(taskId, workerId, `系统：${workerName} 已确认接单。`);
    const nextConfirmedCount = [...new Set([...getConfirmedWorkerIds(targetTask), workerId])].length;
    if (nextConfirmedCount >= getTaskHeadcount(targetTask)) {
      getSelectedWorkerIds(targetTask).forEach((id) => {
        createOrGetConversation(taskId, id, "系统：任务所需接单者已全部确认，请双方确认任务确认单后进入履约。");
      });
    }
  };

  const confirmAgreement = (taskId) => {
    const targetTask = allTasks.find((item) => item.id === taskId);
    const check = validateAction(targetTask, "confirm_agreement", actor);
    if (!check.allowed) return false;

    const now = new Date().toISOString();
    const nextAgreementConfirmations =
      currentRole === "publisher"
        ? {
            ...(targetTask.agreementConfirmations || {}),
            posterConfirmed: true,
            posterConfirmedAt: now,
          }
        : {
            ...(targetTask.agreementConfirmations || {}),
            workerConfirmations: {
              ...(targetTask.agreementConfirmations?.workerConfirmations || {}),
              [currentUser.id]: {
                confirmed: true,
                confirmedAt: now,
              },
            },
          };

    const candidateTask = normalizeTask({
      ...targetTask,
      agreementConfirmations: nextAgreementConfirmations,
      updatedAt: now,
    });
    const allWorkersConfirmed = getConfirmedWorkerIds(candidateTask).length >= getTaskHeadcount(candidateTask);
    const shouldStart =
      allWorkersConfirmed &&
      isAgreementReady(candidateTask).ready &&
      ["worker_confirmed", "worker_selected"].includes(candidateTask.status);
    const nextTask = {
      ...candidateTask,
      status: shouldStart ? "in_progress" : candidateTask.status,
      updatedAt: now,
    };

    setAllTasksState((prev) =>
      normalizeTasks(prev.map((item) => (item.id === taskId ? nextTask : item)))
    );

    if (shouldStart) {
      getConfirmedWorkerIds(nextTask).forEach((workerId) => {
        createOrGetConversation(taskId, workerId, "系统：任务确认单已由相关参与方确认，任务进入进行中。");
      });
    }
    return true;
  };

  const setChecklist = (nextChecklist) => {
    const value = typeof nextChecklist === "function" ? nextChecklist(checklist) : nextChecklist;
    setChecklistState(value || []);
    if (currentTaskId) {
      updateTask(currentTaskId, { checklist: value || [] });
    }
  };

  const setAcceptanceReport = (nextReport) => {
    const value = typeof nextReport === "function" ? nextReport(acceptanceReport) : nextReport;
    setAcceptanceReportState(value || null);
    if (currentTaskId) {
      updateTask(currentTaskId, { acceptanceReport: value || null });
    }
  };

  const deleteTask = (taskId) => {
    const target = allTasks.find((item) => item.id === taskId);
    const check = validateAction(target, "delete_task", actor);
    if (!check.allowed) return { ok: false, reason: check.reason || "当前任务不可删除" };
    if (
      !target ||
      target.status === "completed" ||
      (target.posterId || target.publisherId) !== currentUser?.id
    ) {
      return { ok: false, reason: "当前身份或任务状态不允许删除" };
    }

    setAllTasksState((prev) => {
      const nextTasks = (prev || []).filter((item) => item.id !== taskId);
      safeSave(storageKeys.tasks, nextTasks);
      return nextTasks;
    });

    setCurrentTaskId((prev) => (prev === taskId ? "" : prev));
    setCurrentConversationId((prev) => {
      const current = (conversations || []).find((item) => item.id === prev);
      return current?.taskId === taskId ? "" : prev;
    });
    setSelectedWorkerOverride(null);
    setChecklistState((prev) => (currentTaskId === taskId ? [] : prev));
    setAcceptanceReportState((prev) => (currentTaskId === taskId ? null : prev));

    setConversations((prev) => {
      const nextConversations = (prev || []).filter((item) => item.taskId !== taskId);
      safeSave(storageKeys.conversations, nextConversations);
      return nextConversations;
    });
    setEvidence((prev) => {
      const nextEvidence = (prev || []).filter((item) => item.taskId !== taskId);
      safeSave(storageKeys.evidence, nextEvidence);
      return nextEvidence;
    });

    if (typeof window !== "undefined") {
      if (currentTaskId === taskId) {
        window.localStorage.removeItem(storageKeys.currentTaskId);
        window.localStorage.removeItem(storageKeys.currentConversationId);
        window.localStorage.removeItem(storageKeys.checklist);
        window.localStorage.removeItem(storageKeys.acceptanceReport);
      }
      window.localStorage.removeItem(`localtask_checklist_${taskId}`);
      window.localStorage.removeItem(`localtask_evidence_${taskId}`);
      window.localStorage.removeItem(`localtask_acceptanceReport_${taskId}`);
    }

    return { ok: true };
  };

  const value = {
    currentRole,
    setCurrentRole,
    currentUser,
    setCurrentUser,
    actor,
    selectedRole,
    setSelectedRole,
    selectedUser,
    setSelectedUser,
    currentTaskId,
    setCurrentTaskId,
    currentConversationId,
    setCurrentConversationId,
    task,
    setTask,
    selectedWorker,
    setSelectedWorker: setSelectedWorkerOverride,
    checklist,
    setChecklist,
    evidence,
    setEvidence,
    acceptanceReport,
    setAcceptanceReport,
    conversations,
    setConversations,
    allTasks,
    tasks: allTasks,
    setAllTasks,
    createTask,
    setCurrentTask,
    updateTask,
    updateTaskCard,
    deleteTask,
    getTaskEvidence,
    submitEvidence,
    requestAcceptance,
    approveAcceptance,
    requestRevision,
    createOrGetConversation,
    sendSystemMessage,
    sendMessage,
    markConversationRead,
    applyTaskByWorker,
    selectWorkerForTask,
    confirmTaskByWorker,
    confirmAgreement,
    getWorkerById: findWorkerById,
    resetDemo,
    logoutIdentity,
    resetMessage,
    clearResetMessage,
  };

  return <TaskContext.Provider value={value}>{children}</TaskContext.Provider>;
};

export const useTask = () => {
  const context = useContext(TaskContext);
  if (!context) {
    throw new Error("useTask must be used within TaskProvider");
  }
  return context;
};
