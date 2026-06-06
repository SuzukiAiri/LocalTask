function toDateInput(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function addDays(date, days) {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

function nextWeekday(targetDay) {
  const today = new Date();
  const diff = (targetDay - today.getDay() + 7) % 7 || 7;
  return addDays(today, diff);
}

export function formatTaskTime(task) {
  if (!task?.startDate) return task?.timeWindow || "尽快";

  const start = `${task.startDate}${task.startTime ? ` ${task.startTime}` : ""}`;
  const endDate = task.endDate || task.startDate;
  const end = `${endDate}${task.endTime ? ` ${task.endTime}` : ""}`;

  if (!task.endTime && endDate === task.startDate) return start;
  if (endDate === task.startDate) return `${start} - ${task.endTime || "待定"}`;

  return `${start} 至 ${end}`;
}

function inferStructuredTime(text, fallbackTimeWindow) {
  const now = new Date();
  let startDate = "";
  let endDate = "";
  let startTime = "09:00";
  let endTime = "18:00";

  if (/周六|本周六/.test(text)) {
    const date = nextWeekday(6);
    startDate = toDateInput(date);
    endDate = startDate;
    startTime = /下午|2点|14/.test(text) ? "14:00" : "09:00";
    endTime = /6点|18/.test(text) ? "18:00" : "18:00";
  } else if (/周日|本周日/.test(text)) {
    const date = nextWeekday(0);
    startDate = toDateInput(date);
    endDate = startDate;
    startTime = /下午/.test(text) ? "14:00" : "09:00";
    endTime = "18:00";
  } else if (/明天/.test(text)) {
    const date = addDays(now, 1);
    startDate = toDateInput(date);
    endDate = startDate;
    startTime = /下午/.test(text) ? "14:00" : "09:00";
    endTime = /中午前|中午/.test(text) ? "12:00" : "18:00";
  } else if (/今晚|今天晚上|今天/.test(text)) {
    startDate = toDateInput(now);
    endDate = startDate;
    startTime = /今晚|晚上/.test(text) ? "19:00" : "14:00";
    endTime = /今晚|晚上/.test(text) ? "22:00" : "18:00";
  } else if (/两天内|2天内/.test(text)) {
    startDate = toDateInput(now);
    endDate = toDateInput(addDays(now, 2));
    startTime = "09:00";
    endTime = "18:00";
  }

  if (!startDate) {
    return {
      startDate: "",
      startTime: "",
      endDate: "",
      endTime: "",
      rawTimeText: fallbackTimeWindow,
      timeWindow: fallbackTimeWindow,
    };
  }

  const timeParts = { startDate, startTime, endDate, endTime, rawTimeText: fallbackTimeWindow };
  return {
    ...timeParts,
    timeWindow: formatTaskTime(timeParts),
  };
}

export function parseTaskFromText(inputText) {
  const text = inputText || "";
  const lower = text.toLowerCase();

  let category = "通用短期任务";
  let scenario = "通用";
  let requiredSkills = [];
  let deliverables = [];
  let acceptanceCriteria = [];
  let taskMode = "offline";
  let title = "短期任务需求";

  if (/巡检|陈列|填写表格|表格/.test(text)) {
    category = "门店巡检";
    scenario = "线下巡检";
    requiredSkills = ["门店巡检", "基础拍照", "资料整理"];
    deliverables = ["门店照片记录", "巡检表格", "异常问题说明"];
    acceptanceCriteria = ["按要求完成全部门店巡检", "照片清晰且能对应门店", "表格填写完整"];
    taskMode = "offline";
    title = text.match(/(.{5,20}?)(?:巡检|填写表格)/)?.[1] || "门店巡检任务";
  } else if (/门店|开业|活动|试吃|地推|协助|引导|充场|促销/.test(text)) {
    category = "门店活动协助";
    scenario = "线下门店";
    requiredSkills = ["活动执行", "试吃引导", "沟通"];
    deliverables = ["活动签到记录", "现场照片", "活动总结", "短视频素材"];
    acceptanceCriteria = ["按时到场", "完成指定时段协助", "现场照片不少于5张"];
    taskMode = "offline";
    title = text.match(/(.{5,20}?)(?:需要|招聘|找|急招)/)?.[1] || "门店活动协助";
  } else if (/探店|拍摄|短视频|素材|摄影|街拍|录像/.test(text)) {
    category = "探店拍摄";
    scenario = "线下探店";
    requiredSkills = ["探店拍摄", "短视频素材", "小红书风格照片"];
    deliverables = ["探店照片10张", "短视频素材3条以上", "原始文件"];
    acceptanceCriteria = ["照片清晰且包含指定元素", "视频时长不低于15秒", "按时提交素材"];
    taskMode = "offline";
    title = text.match(/(.{5,20}?)(?:拍摄|探店)/)?.[1] || "探店拍摄任务";
  } else if (/简历|面试|模拟|求职|辅导|职业规划/.test(text)) {
    category = "简历修改/面试辅导";
    scenario = "线上服务";
    requiredSkills = ["简历修改", "英文润色", "沟通表达"];
    deliverables = ["优化后简历PDF", "模拟面试反馈报告", "修改建议文档"];
    acceptanceCriteria = ["简历内容完整无错字", "模拟面试时长不少于30分钟", "修改意见可执行"];
    taskMode = "online";
    title = text.match(/(.{5,20}?)(?:简历|面试)/)?.[1] || "简历面试辅导";
  } else if (/ppt|美化|文档|整理|排版|设计|word/.test(lower)) {
    category = "PPT美化/文档整理";
    scenario = "线上服务";
    requiredSkills = ["PPT 美化", "文档整理", "视觉设计"];
    deliverables = ["美化后PPT文件", "设计源文件", "修改记录"];
    acceptanceCriteria = ["风格统一", "排版无错乱", "按时交付", "修改次数在约定范围内"];
    taskMode = "online";
    title = text.match(/(.{5,20}?)(?:PPT|文档|排版)/i)?.[1] || "PPT美化任务";
  } else if (/跑腿|代办|帮办|取送|排队|代取|代购/.test(text)) {
    category = "跑腿帮办";
    scenario = "线下代办";
    requiredSkills = ["本地跑腿", "时间管理", "沟通协调"];
    deliverables = ["取送物品照片", "任务完成确认", "票据/回执"];
    acceptanceCriteria = ["物品完好", "按时送达", "提供取送凭证"];
    taskMode = "offline";
    title = text.match(/(.{5,20}?)(?:跑腿|代办|帮办)/)?.[1] || "跑腿帮办任务";
  }

  let budget = "面议";
  const budgetMatch = text.match(/(\d+)\s*[-~到至]?\s*(\d*)\s*[元块]/);
  if (budgetMatch) {
    const min = budgetMatch[1];
    const max = budgetMatch[2] || min;
    budget = `${min}-${max}元`;
  }

  let timeWindow = "尽快";
  if (/今天下午|今天傍晚/.test(text)) timeWindow = "今天 14:00-18:00";
  else if (/今晚|今天晚上/.test(text)) timeWindow = "今晚";
  else if (/明天/.test(text)) timeWindow = "明天 09:00-18:00";
  else if (/本周六|周六/.test(text)) timeWindow = "本周六";
  else if (/本周日|周日/.test(text)) timeWindow = "本周日";
  else if (/3天内|三天内/.test(text)) timeWindow = "3天内";
  else if (/一周内/.test(text)) timeWindow = "7天内";

  let location = "线上或待定";
  const locMatch = text.match(/([^\d\s]{2,6}(?:区|县|市|路|街|号|店|广场|商场))/);
  if (locMatch) location = locMatch[0];
  if (taskMode === "online" && !/线下|上门|到店|到场/.test(text)) location = "线上交付";

  let headcount = 1;
  const headMatch = text.match(/(\d+)\s*(?:个)?人|(\d+)\s*名|(\d+)\s*位/);
  if (headMatch) headcount = parseInt(headMatch[1] || headMatch[2] || headMatch[3], 10);
  if (/两个人|两名|两位/.test(text)) headcount = 2;

  let riskLevel = "low";
  let riskReasons = [];
  if (/线下|上门|到店|到场|现场/.test(text)) {
    riskLevel = "medium";
    riskReasons.push("任务涉及线下到场，存在行程和人身安全风险");
  }
  if (/拍摄|摄影|录像|监控/.test(text) && /人脸|顾客|儿童|隐私|室内/.test(text)) {
    riskLevel = "high";
    riskReasons.push("任务涉及拍摄他人或隐私场景，存在合规风险");
  }

  let followUpQuestions = [];
  if (category === "通用短期任务") {
    followUpQuestions.push("请补充说明任务的具体类型（如设计、搬运、辅导等）");
    followUpQuestions.push("请明确任务交付物和验收标准");
  }
  if (budget === "面议") followUpQuestions.push("请提供一个预算范围，便于匹配接单方");
  if (location === "线上或待定" && taskMode === "offline") followUpQuestions.push("请提供具体的线下地址");

  const aiReasoningSteps = [
    `识别任务场景：${scenario}`,
    "提取时间窗口和预算范围",
    `生成交付物和验收标准（${deliverables.length}项）`,
    `检测${riskLevel === "low" ? "低" : riskLevel === "medium" ? "中" : "高"}风险因素`,
    ...(category === "通用短期任务" ? ["无法精确识别任务类型，建议用户补充"] : [])
  ];

  return {
    id: `task_${Date.now()}`,
    rawInput: inputText,
    title,
    category,
    scenario,
    location,
    ...inferStructuredTime(text, timeWindow),
    headcount,
    budget,
    requiredSkills,
    deliverables,
    acceptanceCriteria,
    taskMode,
    riskLevel,
    riskReasons,
    followUpQuestions,
    aiReasoningSteps,
    description: inputText,
  };
}

export function auditTaskRisk(task) {
  let riskLevel = task.riskLevel || "low";
  let riskScore = 30;
  let riskReasons = [...(task.riskReasons || [])];
  let requiredClarifications = [];
  let publishSuggestion = "可发布";
  let blocked = false;

  const text = (task.rawInput || task.description || "").toLowerCase();

  const grayKeywords = ["代实名", "代考试", "代开户", "代收款", "刷单", "灰产", "引流", "拉人头", "洗钱"];
  for (const kw of grayKeywords) {
    if (text.includes(kw)) {
      blocked = true;
      riskLevel = "high";
      riskScore = 95;
      riskReasons.push(`检测到违规关键词：${kw}`);
    }
  }

  if (/高空|电焊|气焊|吊装|挖掘|危化品|危险品/.test(text)) {
    riskLevel = "high";
    riskScore = Math.max(riskScore, 80);
    riskReasons.push("涉及危险作业，需专业资质");
    publishSuggestion = "建议人工复核";
  }

  if (/夜间|晚上.*单独|凌晨|独自.*上门/.test(text)) {
    riskLevel = riskLevel === "high" ? "high" : "medium";
    riskScore = Math.max(riskScore, 60);
    riskReasons.push("涉及夜间或单独到场，存在安全顾虑");
    if (riskLevel === "high") publishSuggestion = "建议人工复核";
  }

  if (
    (/夜间|晚上|凌晨|独自|单独/.test(text) && /上门|到家|家里|住宅|室内/.test(text)) ||
    (/儿童|小孩|未成年人/.test(text) && /拍摄|拍照|视频|录像|正脸|人脸|室内/.test(text)) ||
    (/正脸|人脸/.test(text) && /儿童|小孩|顾客|室内/.test(text))
  ) {
    riskLevel = "high";
    riskScore = Math.max(riskScore, 85);
    riskReasons.push("涉及独自上门、儿童或人脸拍摄等组合风险，需人工复核");
    publishSuggestion = "建议人工复核";
  }

  if (/搬运重物|超过50公斤|大件家具|钢琴搬运/.test(text)) {
    riskLevel = riskLevel === "high" ? "high" : "medium";
    riskScore = Math.max(riskScore, 55);
    riskReasons.push("涉及重物搬运，需确认接单方体力和工具");
  }

  if (!task.requiredSkills || task.requiredSkills.length === 0 || text.length < 10) {
    riskScore += 15;
    requiredClarifications.push("任务描述过于简单，请补充技能要求和交付标准");
    if (publishSuggestion === "可发布") publishSuggestion = "补充信息后发布";
  }
  if (task.budget === "面议") {
    riskScore += 10;
    requiredClarifications.push("建议明确预算范围");
    if (publishSuggestion === "可发布") publishSuggestion = "补充信息后发布";
  }

  if (task.taskMode === "offline") {
    riskScore = Math.max(riskScore, 45);
  }

  if (task.taskMode === "online" && !blocked && riskLevel !== "high") {
    riskScore = Math.min(riskScore, 40);
    if (riskReasons.length === 0) riskLevel = "low";
  }

  if (blocked) publishSuggestion = "不建议发布";
  else if (riskLevel === "high" && !blocked) publishSuggestion = "建议人工复核";
  else if (riskLevel === "medium") publishSuggestion = riskScore > 60 ? "建议人工复核" : "补充信息后发布";

  riskScore = Math.min(100, Math.max(0, riskScore));

  return { riskLevel, riskScore, riskReasons, requiredClarifications, publishSuggestion, blocked };
}

export function matchWorkers(task, workers) {
  return workers.map((worker) => {
    const taskSkills = new Set(task.requiredSkills || []);
    const workerSkills = new Set(worker.skills || []);
    const intersect = [...taskSkills].filter((s) => workerSkills.has(s));
    const union = new Set([...taskSkills, ...workerSkills]);
    const skillScore = union.size > 0 ? (intersect.length / union.size) * 40 : 0;

    const history = worker.taskHistory || [];
    const sameCategory = history.filter((h) => h.category === task.category).length;
    const expScore = Math.min(20, sameCategory * 5 + (history.length > 0 ? 2 : 0));

    const onTime = worker.onTimeRate || 95;
    const completion = worker.completionRate || 95;
    const recordScore = ((onTime + completion) / 2 / 100) * 20;

    let distScore = 10;
    if (task.taskMode === "offline") {
      const dist = worker.distanceKm || 0;
      if (dist <= 3) distScore = 10;
      else if (dist <= 8) distScore = 7;
      else if (dist <= 15) distScore = 4;
      else distScore = 1;
    } else if (task.taskMode === "online") {
      const hasOnline = (worker.preferredTaskTypes || []).some((t) => /线上|远程|PPT|简历|设计/.test(t));
      distScore = hasOnline ? 10 : 7;
    }

    let budgetScore = 5;
    const price = worker.expectedPrice;
    const budgetStr = task.budget || "";
    const budgetNum = parseInt(budgetStr.match(/(\d+)/)?.[1] || "0", 10);
    if (price && budgetNum) {
      if (price <= budgetNum * 1.2 && price >= budgetNum * 0.5) budgetScore = 10;
      else if (price <= budgetNum * 1.5) budgetScore = 7;
      else budgetScore = 3;
    }

    let riskPenalty = 0;
    if ((task.riskLevel === "medium" || task.riskLevel === "high") && sameCategory === 0) {
      riskPenalty = -8;
    }
    if (task.riskLevel === "high" && (worker.riskNotes || "").includes("新手")) {
      riskPenalty -= 7;
    }

    const total = Math.round(skillScore + expScore + recordScore + distScore + budgetScore + riskPenalty);
    const clamped = Math.max(0, Math.min(100, total));

    let matchLevel = "谨慎选择";
    if (clamped >= 85) matchLevel = "强推荐";
    else if (clamped >= 65) matchLevel = "可考虑";

    const reasons = [];
    if (intersect.length > 0) reasons.push(`具备核心技能：${intersect.join("、")}`);
    if (sameCategory > 0) reasons.push(`有${sameCategory}次同类任务经验`);
    if (onTime >= 95) reasons.push("准时率优秀");
    if (distScore >= 7 && task.taskMode === "offline") reasons.push("距离较近，响应及时");
    if (budgetScore >= 7) reasons.push("报价符合预算");

    const risks = [];
    if (riskPenalty < 0) risks.push("任务存在风险，该接单方同类经验不足");
    if ((worker.riskNotes || "").includes("距离")) risks.push(worker.riskNotes);
    if (distScore <= 4 && task.taskMode === "offline") risks.push("距离较远，可能延迟到场");
    if (reasons.length === 0) risks.push("匹配度一般，建议沟通确认后再决定");

    return {
      ...worker,
      matchScore: clamped,
      matchLevel,
      reasons: reasons.length ? reasons : ["基础匹配，可进一步了解"],
      risks: risks.length ? risks : ["暂无显著风险"],
      scoreBreakdown: {
        "技能匹配": Math.round(skillScore),
        "历史经验": Math.round(expScore),
        "履约记录": Math.round(recordScore),
        "距离匹配": Math.round(distScore),
        "预算匹配": Math.round(budgetScore),
        "风险扣分": riskPenalty,
      },
    };
  }).sort((a, b) => b.matchScore - a.matchScore);
}

export function generateChecklist(task) {
  const category = task.category || "通用短期任务";

  if (category === "门店活动协助") {
    return [
      { id: "checkin", title: "到场确认", description: "AI 自动核验 GPS 定位与签到时间", required: true, evidenceType: "checkin", completed: false },
      { id: "photo", title: "现场照片", description: "活动现场照片不少于5张", required: true, evidenceType: "photo", completed: false },
      { id: "shortvideo", title: "短视频素材", description: "如需，提供活动现场短视频", required: false, evidenceType: "video", completed: false },
      { id: "summary", title: "活动总结", description: "提交文字版活动执行总结", required: false, evidenceType: "text", completed: false },
      { id: "confirm", title: "需求方确认", description: "店长/负责人现场验收并确认", required: true, evidenceType: "confirmation", completed: false },
    ];
  }

  if (category === "探店拍摄") {
    return [
      { id: "checkin", title: "到店打卡", description: "到店 GPS 签到与门头照片", required: true, evidenceType: "checkin", completed: false },
      { id: "samples", title: "照片样片", description: "提交探店照片样片供确认", required: true, evidenceType: "photo", completed: false },
      { id: "video", title: "短视频素材", description: "提交视频原始素材", required: true, evidenceType: "video", completed: false },
      { id: "raw", title: "原始文件提交", description: "上传原始分辨率文件", required: true, evidenceType: "file", completed: false },
      { id: "confirm", title: "商家确认", description: "商家对素材内容和质量确认", required: true, evidenceType: "confirmation", completed: false },
    ];
  }

  if (category === "简历修改/面试辅导") {
    return [
      { id: "req", title: "需求确认", description: "确认目标岗位、经验年限、修改方向", required: true, evidenceType: "confirmation", completed: false },
      { id: "draft", title: "初稿提交", description: "提交简历初稿或模拟面试时间安排", required: true, evidenceType: "file", completed: false },
      { id: "revision", title: "修改记录", description: "提供修改前后的对比说明", required: false, evidenceType: "text", completed: false },
      { id: "final", title: "终稿文件", description: "提交最终版简历或辅导反馈报告", required: true, evidenceType: "file", completed: false },
      { id: "confirm", title: "用户确认", description: "用户验收并确认满意", required: true, evidenceType: "confirmation", completed: false },
    ];
  }

  if (category === "PPT美化/文档整理") {
    return [
      { id: "req", title: "需求确认", description: "确认风格、页数、用途和资料包", required: true, evidenceType: "confirmation", completed: false },
      { id: "style", title: "风格样例", description: "提供1-2页风格样例供确认", required: true, evidenceType: "file", completed: false },
      { id: "draft", title: "初版文件", description: "提交初版PPT或文档", required: true, evidenceType: "file", completed: false },
      { id: "revise", title: "修改版", description: "根据反馈修改后再次提交", required: false, evidenceType: "file", completed: false },
      { id: "confirm", title: "终稿确认", description: "用户确认终稿并交付", required: true, evidenceType: "confirmation", completed: false },
    ];
  }

  if (category === "门店巡检") {
    return [
      { id: "route", title: "巡检路线确认", description: "确认需巡检门店列表、地址和联系人", required: true, evidenceType: "confirmation", completed: false },
      { id: "checkin", title: "到店打卡", description: "每家门店提供定位或门头照片", required: true, evidenceType: "checkin", completed: false },
      { id: "photos", title: "陈列照片", description: "拍照记录陈列、物料和异常情况", required: true, evidenceType: "photo", completed: false },
      { id: "form", title: "巡检表格", description: "填写并提交巡检表格", required: true, evidenceType: "file", completed: false },
      { id: "confirm", title: "需求方确认", description: "需求方确认巡检记录完整", required: true, evidenceType: "confirmation", completed: false },
    ];
  }

  if (category === "跑腿帮办") {
    return [
      { id: "checkin", title: "取件确认", description: "取件时拍照留痕", required: true, evidenceType: "photo", completed: false },
      { id: "delivery", title: "送达确认", description: "送达时拍照并获取回执", required: true, evidenceType: "photo", completed: false },
      { id: "receipt", title: "票据/回执", description: "上传相关票据或签字回执", required: false, evidenceType: "file", completed: false },
      { id: "confirm", title: "需求方确认", description: "需求方确认物品完好无损", required: true, evidenceType: "confirmation", completed: false },
    ];
  }

  return [
    { id: "start", title: "开始确认", description: "接单方确认接受任务并沟通细节", required: true, evidenceType: "confirmation", completed: false },
    { id: "process", title: "过程记录", description: "关键节点留痕", required: false, evidenceType: "text", completed: false },
    { id: "deliver", title: "交付物提交", description: "按要求提交全部交付物", required: true, evidenceType: "file", completed: false },
    { id: "confirm", title: "需求方确认", description: "需求方验收并确认完成", required: true, evidenceType: "confirmation", completed: false },
  ];
}

export function generateAcceptanceReport(task, evidenceOrWorker, checklistArg, legacyEvidence) {
  const items = Array.isArray(checklistArg)
    ? checklistArg
    : task.checklist?.length
    ? task.checklist
    : generateChecklist(task);
  const evidenceItems = Array.isArray(evidenceOrWorker)
    ? evidenceOrWorker
    : Array.isArray(legacyEvidence)
    ? legacyEvidence
    : [];
  const submittedEvidence = evidenceItems.filter((item) => ["submitted", "accepted"].includes(item.status));

  const typeNames = {
    checkin: "到场/签到证据",
    photo: "照片证据",
    video: "视频素材证据",
    file: "文件交付物",
    text: "文字说明或总结",
    confirmation: "需求方确认",
  };

  const evidenceForItem = (item) =>
    submittedEvidence.filter((e) => {
      if (e.checklistItemId && e.checklistItemId === item.id) return true;
      if (e.id === `${task.id}_${item.id}`) return true;
      if (e.title && item.title && e.title === item.title) return true;
      return false;
    });

  const submittedByItem = (item) => evidenceForItem(item).length > 0;
  const hasRichEvidence = (item) =>
    evidenceForItem(item).some((e) => {
      const hasContent = String(e.content || "").trim().length >= 8;
      const hasFiles = (e.mockFiles || []).length > 0;
      if (["photo", "video", "file"].includes(item.evidenceType)) return hasContent && hasFiles;
      return hasContent;
    });

  const requiredItems = items.filter((item) => item.required);
  const requiredSubmitted = requiredItems.filter(submittedByItem);
  const optionalSubmitted = items.filter((item) => !item.required && submittedByItem(item));
  const requiredRatio = requiredItems.length ? requiredSubmitted.length / requiredItems.length : 1;
  const missingRequired = requiredItems.filter((item) => !submittedByItem(item));
  const criticalMissing = missingRequired.filter((item) =>
    ["checkin", "photo", "video", "file"].includes(item.evidenceType)
  );
  const richRequiredCount = requiredSubmitted.filter(hasRichEvidence).length;
  const richRatio = requiredSubmitted.length ? richRequiredCount / requiredSubmitted.length : 0;

  let completionScore = 0;
  if (requiredItems.length === 0) {
    completionScore = Math.min(90, 75 + optionalSubmitted.length * 5);
  } else if (missingRequired.length === 0) {
    completionScore = 85 + Math.round(richRatio * 8) + Math.min(optionalSubmitted.length * 2, 5);
    if (richRatio === 1) completionScore = Math.max(completionScore, 90);
    completionScore = Math.min(completionScore, 98);
  } else if (criticalMissing.length > 0) {
    completionScore = Math.round(35 + requiredRatio * 35 + richRatio * 10 + Math.min(optionalSubmitted.length * 3, 6));
    completionScore = Math.min(completionScore, 69);
  } else {
    completionScore = Math.round(50 + requiredRatio * 28 + richRatio * 8 + Math.min(optionalSubmitted.length * 3, 6));
    completionScore = Math.min(completionScore, 80);
  }
  if (missingRequired.length >= 2) completionScore = Math.min(completionScore, 49);
  completionScore = Math.max(0, Math.min(100, completionScore));

  let result = "不建议通过";
  if (completionScore >= 90) result = "建议通过";
  else if (completionScore >= 70) result = "建议补充材料";
  else if (completionScore >= 50) result = "建议人工复核";

  const satisfiedEvidence = items
    .filter(submittedByItem)
    .map((item) => `${item.title || typeNames[item.evidenceType] || "履约证据"}已提交`);
  const missingEvidence = missingRequired.map((item) => {
    const typeName = typeNames[item.evidenceType] || "履约证据";
    if (item.evidenceType === "checkin") return "缺少到场/签到证据";
    if (item.evidenceType === "photo") return "缺少照片证据";
    if (item.evidenceType === "video") return "缺少视频素材证据";
    if (item.evidenceType === "file") return "缺少文件交付物";
    if (item.evidenceType === "text") return "缺少文字说明或总结";
    if (item.evidenceType === "confirmation") return "缺少需求方确认";
    return `缺少${typeName}`;
  });

  let disputeRisk = "low";
  if (criticalMissing.length > 0) disputeRisk = "high";
  else if (missingRequired.length > 0) disputeRisk = "medium";

  const acceptanceSummary =
    completionScore >= 90
      ? "核心履约证据已完整提交，建议发布方结合任务会话和现场情况进行通过验收。"
      : completionScore >= 70
      ? "主要证据已提交，但仍有部分材料缺失，建议发布方确认是否需要补充。"
      : "关键证据不足，建议要求接单方补充材料后再验收。";

  const creditUpdate = [
    `${task.category || "任务"}履约记录 +1`,
    ...(submittedEvidence.some((item) => item.type === "checkin") ? ["到场确认记录 +1"] : []),
    ...(completionScore >= 90 ? ["高质量交付 +1"] : ["证据完整度待提升"]),
  ];

  const nextRecommendations = [
    missingEvidence.length > 0 ? "补齐缺失证据后再申请验收" : "可由发布方结合现场情况进行最终验收",
    `后续可继续推荐${task.category || "同类"}任务`,
    "保留沟通记录和证据记录，降低后续争议风险",
  ];

  return {
    completionScore,
    result,
    satisfiedEvidence,
    missingEvidence,
    disputeRisk,
    acceptanceSummary,
    creditUpdate,
    nextRecommendations,
  };
}

export function updateWorkerProfile(worker, task, acceptanceReport) {
  const updatedSkills = new Set(worker.skills || []);
  (task.requiredSkills || []).forEach((s) => updatedSkills.add(s));

  const newTaskHistoryItem = {
    title: task.title || "未命名任务",
    category: task.category || "通用",
    date: new Date().toISOString().slice(0, 10),
    rating: acceptanceReport.completionScore >= 90 ? 5 : acceptanceReport.completionScore >= 70 ? 4 : 3,
    tag: acceptanceReport.result === "建议通过" ? "好评" : "待改进",
  };

  const creditTags = [...(worker.profileTags || [])];
  if (acceptanceReport.completionScore >= 90 && !creditTags.includes("履约优秀")) creditTags.push("履约优秀");
  if (acceptanceReport.completionScore >= 80 && !creditTags.includes("值得信赖")) creditTags.push("值得信赖");

  const category = task.category || "通用短期任务";
  const recommendedTaskTypes = [...(worker.preferredTaskTypes || [])];
  if (!recommendedTaskTypes.includes(category)) recommendedTaskTypes.push(category);

  return {
    updatedSkills: [...updatedSkills],
    newTaskHistoryItem,
    creditTags,
    recommendedTaskTypes,
    profileSummary: `完成「${task.title}」，AI认为其在${category}领域能力得到${acceptanceReport.completionScore >= 80 ? "进一步验证" : "锻炼"}。`,
  };
}

export function generateSupplementaryQuestions(task) {
  const questions = [];
  const text = (task.rawInput || task.description || "").toLowerCase();

  if (task.category === "门店活动协助") {
    questions.push("是否需要统一服装或工牌？");
    questions.push("是否需要统计扫码人数或发放数量？");
    questions.push("是否需要拍摄顾客正脸照片？");
    questions.push("是否需要接单者自带拍摄设备？");
    questions.push("超时是否另算费用？");
  } else if (task.category === "探店拍摄") {
    questions.push("是否允许拍摄顾客正脸？");
    questions.push("是否需要提供原始素材（RAW/未剪辑）？");
    questions.push("是否有指定拍摄脚本或必拍清单？");
    questions.push("是否需要剪辑成片（而非仅素材）？");
  } else if (task.category === "简历修改/面试辅导") {
    questions.push("目标岗位或行业是什么？");
    questions.push("是否需要中英文双语版本？");
    questions.push("是否需要附带面试模拟或建议？");
    questions.push("期望的交付截止时间是什么？");
  } else if (task.category === "PPT美化/文档整理") {
    questions.push("PPT用途是什么（汇报/融资/教学）？");
    questions.push("是否有企业VI或配色要求？");
    questions.push("是否需要演讲备注或动画？");
  } else if (task.category === "门店巡检") {
    questions.push("需要巡检几家门店？");
    questions.push("是否有固定巡检表模板？");
    questions.push("每家门店需要拍摄哪些点位？");
    questions.push("是否需要现场联系人签字确认？");
  } else if (task.category === "跑腿帮办") {
    questions.push("物品价值是否超过500元？");
    questions.push("是否需要当面签收或拍照确认？");
    questions.push("是否有时间窗口限制（如法院下班前）？");
  } else {
    questions.push("请明确任务交付物的具体形式");
    questions.push("是否有验收标准或参考案例？");
    questions.push("任务过程中是否涉及人身安全或隐私风险？");
  }

  if (task.taskMode === "offline") {
    if (/夜间|晚上|凌晨/.test(text)) {
      questions.push("夜间任务是否可调整至白天进行？");
    }
    if (/上门|到家|家里|住宅/.test(text)) {
      questions.push("是否可以改为公开场所完成？");
    }
  }

  return [...new Set(questions)].slice(0, 5);
}

export function generateSafetyTips(task) {
  const tips = [];
  const reasons = [];
  const text = (task.rawInput || task.description || "").toLowerCase();
  const llmTips = Array.isArray(task.safetyTips)
    ? task.safetyTips.map((item) => String(item || "").trim()).filter(Boolean)
    : [];

  if (/夜间|晚上.*单独|凌晨|独自.*上门|深夜/.test(text)) {
    reasons.push("该任务涉及夜间或独自上门，存在人身安全风险");
    tips.push("建议改为白天或公开场所执行");
    tips.push("建议明确任务开始和结束时间");
  }
  if (/上门|到家|家里|住宅|私人住宅|家中/.test(text)) {
    reasons.push("任务涉及私人住宅，存在安全风险");
    tips.push("建议改为公开场所（如咖啡厅、门店）");
    tips.push("建议保留任务沟通记录");
  }
  if (/儿童|小孩|未成年人|托管|陪读|接送/.test(text)) {
    reasons.push("任务涉及儿童，需特别注意安全与合规");
    tips.push("建议明确监护人是否在场");
    tips.push("建议避免单人长时间陪同");
  }
  if (/拍摄|摄影|录像|监控/.test(text) && /室内|店内|顾客|人脸|正脸/.test(text)) {
    reasons.push("任务涉及室内拍摄顾客或人脸，存在隐私风险");
    tips.push("建议获得被拍摄者明确同意");
    tips.push("建议避免拍摄儿童正脸");
  }
  if (/偏僻|偏远|郊区|独栋|地下室/.test(text)) {
    reasons.push("任务地点较为偏僻");
    tips.push("建议提供详细地址和现场联系人");
  }
  if (/长时间|全天|陪同|随行/.test(text)) {
    reasons.push("任务需要长时间陪同");
    tips.push("建议约定明确的时间边界和休息安排");
  }
  if (/隐私|身份证|银行卡|密码|账号|手机验证码/.test(text)) {
    reasons.push("任务涉及接触隐私信息");
    tips.push("强烈建议不要提供任何账户密码或验证码");
  }
  if (/拍摄顾客正脸|拍摄人脸|拍照留档/.test(text)) {
    reasons.push("任务需要拍摄顾客正脸");
    tips.push("建议确认是否获得顾客授权");
  }

  if (reasons.length === 0 && llmTips.length === 0) return null;

  return {
    level: task.riskLevel === "high" ? "high" : "medium",
    title: reasons[0] || "任务安全提示",
    reasons,
    suggestions: [...new Set([...tips, ...llmTips])],
  };
}
