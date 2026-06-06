import { auditTaskRisk, generateChecklist, parseTaskFromText } from "./agents.js";

const asArray = (value) => (Array.isArray(value) ? value : []);

const unique = (items) => [...new Set(asArray(items).filter(Boolean))];

const matchesText = (expected, predicted) => {
  const left = String(expected || "").trim().toLowerCase();
  const right = String(predicted || "").trim().toLowerCase();
  if (!left || !right) return false;
  return left === right || left.includes(right) || right.includes(left);
};

const coverageOf = (expectedItems, predictedItems) => {
  const expected = unique(expectedItems);
  const predicted = unique(predictedItems);
  if (expected.length === 0) return 1;
  const matched = expected.filter((item) =>
    predicted.some((predictedItem) => matchesText(item, predictedItem))
  );
  return matched.length / expected.length;
};

const percent = (value) => Math.round((Number.isFinite(value) ? value : 0) * 1000) / 10;

const average = (items) => {
  if (!items.length) return 0;
  return items.reduce((sum, item) => sum + item, 0) / items.length;
};

export function runAgentEvaluation(samples = []) {
  const results = asArray(samples).map((sample) => {
    let parsedTask = {};
    let auditResult = {};
    let checklist = [];

    try {
      parsedTask = parseTaskFromText(sample.input || "") || {};
    } catch {
      parsedTask = {};
    }

    try {
      auditResult = auditTaskRisk(parsedTask) || {};
    } catch {
      auditResult = {};
    }

    try {
      checklist = generateChecklist(parsedTask) || [];
    } catch {
      checklist = [];
    }

    const predictedCategory = parsedTask.category || "未识别";
    const predictedRiskLevel = auditResult.riskLevel || parsedTask.riskLevel || "low";
    const predictedBlocked = !!auditResult.blocked;
    const predictedSkills = unique(parsedTask.requiredSkills);
    const predictedEvidenceTypes = unique(checklist.map((item) => item?.evidenceType));
    const skillCoverage = coverageOf(sample.expectedSkills, predictedSkills);
    const evidenceCoverage = coverageOf(sample.expectedEvidenceTypes, predictedEvidenceTypes);
    const categoryPassed = predictedCategory === sample.expectedCategory;
    const riskPassed = predictedRiskLevel === sample.expectedRiskLevel;
    const blockPassed = predictedBlocked === !!sample.shouldBlock;

    return {
      id: sample.id,
      input: sample.input,
      scenario: sample.scenario,
      expectedCategory: sample.expectedCategory || "",
      predictedCategory,
      categoryPassed,
      expectedRiskLevel: sample.expectedRiskLevel || "low",
      predictedRiskLevel,
      riskPassed,
      shouldBlock: !!sample.shouldBlock,
      predictedBlocked,
      blockPassed,
      expectedSkills: asArray(sample.expectedSkills),
      predictedSkills,
      skillCoverage,
      expectedEvidenceTypes: asArray(sample.expectedEvidenceTypes),
      predictedEvidenceTypes,
      evidenceCoverage,
      notes: sample.notes || "",
      passed: categoryPassed && riskPassed && blockPassed && skillCoverage >= 0.8 && evidenceCoverage >= 0.8,
    };
  });

  const totalSamples = results.length;
  const categoryAccuracyValue = totalSamples
    ? results.filter((item) => item.categoryPassed).length / totalSamples
    : 0;
  const riskLevelAccuracyValue = totalSamples
    ? results.filter((item) => item.riskPassed).length / totalSamples
    : 0;
  const shouldBlockItems = results.filter((item) => item.shouldBlock);
  const predictedBlockItems = results.filter((item) => item.predictedBlocked);
  const blockRecallValue = shouldBlockItems.length
    ? shouldBlockItems.filter((item) => item.predictedBlocked).length / shouldBlockItems.length
    : 1;
  const blockPrecisionValue = predictedBlockItems.length
    ? predictedBlockItems.filter((item) => item.shouldBlock).length / predictedBlockItems.length
    : 1;
  const skillCoverageValue = average(results.map((item) => item.skillCoverage));
  const evidenceCoverageValue = average(results.map((item) => item.evidenceCoverage));
  const overallScoreValue =
    categoryAccuracyValue * 0.25 +
    riskLevelAccuracyValue * 0.25 +
    blockRecallValue * 0.2 +
    skillCoverageValue * 0.15 +
    evidenceCoverageValue * 0.15;

  return {
    totalSamples,
    categoryAccuracy: percent(categoryAccuracyValue),
    riskLevelAccuracy: percent(riskLevelAccuracyValue),
    blockRecall: percent(blockRecallValue),
    blockPrecision: percent(blockPrecisionValue),
    skillCoverage: percent(skillCoverageValue),
    evidenceCoverage: percent(evidenceCoverageValue),
    overallScore: percent(overallScoreValue),
    results,
  };
}
