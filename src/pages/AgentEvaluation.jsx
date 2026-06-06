import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { evaluationSamples } from "@/data/evaluationSamples";
import { runAgentEvaluation } from "@/lib/evaluation";
import { BarChart3, CheckCircle, Filter, Home, Sparkles, XCircle } from "lucide-react";
import { useTask } from "@/context/TaskContext";

const formatPercent = (value) => `${value}%`;

const filters = [
  { key: "all", label: "全部" },
  { key: "category", label: "分类错误" },
  { key: "risk", label: "风险错误" },
  { key: "block", label: "拦截错误" },
  { key: "evidence", label: "证据覆盖不足" },
];

const metricCards = [
  { key: "totalSamples", label: "样本数", suffix: "" },
  { key: "categoryAccuracy", label: "任务类型识别准确率", suffix: "%" },
  { key: "riskLevelAccuracy", label: "风险等级一致率", suffix: "%" },
  { key: "blockRecall", label: "高风险拦截召回率", suffix: "%" },
  { key: "blockPrecision", label: "高风险拦截精确率", suffix: "%" },
  { key: "skillCoverage", label: "技能覆盖率", suffix: "%" },
  { key: "evidenceCoverage", label: "证据项覆盖率", suffix: "%" },
  { key: "overallScore", label: "综合得分", suffix: "%" },
];

const passBadge = (passed) => (
  <Badge variant={passed ? "secondary" : "destructive"} className="gap-1">
    {passed ? <CheckCircle className="h-3 w-3" /> : <XCircle className="h-3 w-3" />}
    {passed ? "通过" : "需优化"}
  </Badge>
);

const AgentEvaluation = () => {
  const navigate = useNavigate();
  const { resetDemo } = useTask();
  const [filter, setFilter] = useState("all");
  const evaluation = useMemo(() => runAgentEvaluation(evaluationSamples), []);

  const handleReset = () => {
    resetDemo();
    navigate("/", { replace: true });
  };

  const filteredResults = evaluation.results.filter((item) => {
    if (filter === "category") return !item.categoryPassed;
    if (filter === "risk") return !item.riskPassed;
    if (filter === "block") return !item.blockPassed;
    if (filter === "evidence") return item.evidenceCoverage < 0.8;
    return true;
  });

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 via-white to-purple-50">
      <div className="max-w-6xl mx-auto px-4 py-8 space-y-6">
        <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-4">
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <BarChart3 className="h-7 w-7 text-blue-600" />
              <h1 className="text-3xl font-bold">Agent 评估结果</h1>
            </div>
            <p className="text-muted-foreground">
              本页面使用本地构建的典型任务样本集，对 LocalTask AI 的任务解析、风险审核和履约证据生成能力进行离线评估。当前评估不使用真实用户隐私数据，不依赖外部 LLM API。
            </p>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => navigate("/", { replace: true })}>
              <Home className="mr-2 h-4 w-4" />
              返回首页
            </Button>
            <Button variant="outline" onClick={handleReset}>
              重置 Demo
            </Button>
          </div>
        </div>

        <Alert>
          <Sparkles className="h-4 w-4" />
          <AlertTitle>评估说明</AlertTitle>
          <AlertDescription>
            指标由当前本地规则 Agent 实际运行结果计算得出，未手写固定分数。低分样本用于暴露规则覆盖不足，便于后续优化。
          </AlertDescription>
        </Alert>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {metricCards.map((metric) => (
            <Card key={metric.key}>
              <CardContent className="p-5 space-y-2">
                <p className="text-sm text-muted-foreground">{metric.label}</p>
                <p className="text-3xl font-bold">
                  {evaluation[metric.key]}
                  {metric.suffix}
                </p>
              </CardContent>
            </Card>
          ))}
        </div>

        <Card>
          <CardHeader>
            <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
              <CardTitle>样本明细</CardTitle>
              <div className="flex gap-2 flex-wrap">
                {filters.map((item) => (
                  <Button
                    key={item.key}
                    size="sm"
                    variant={filter === item.key ? "default" : "outline"}
                    onClick={() => setFilter(item.key)}
                  >
                    <Filter className="mr-1 h-3 w-3" />
                    {item.label}
                  </Button>
                ))}
              </div>
            </div>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-muted-foreground">
                    <th className="py-3 pr-3 font-medium">样本</th>
                    <th className="py-3 pr-3 font-medium min-w-[240px]">输入摘要</th>
                    <th className="py-3 pr-3 font-medium">类型</th>
                    <th className="py-3 pr-3 font-medium">风险</th>
                    <th className="py-3 pr-3 font-medium">拦截</th>
                    <th className="py-3 pr-3 font-medium">技能覆盖</th>
                    <th className="py-3 pr-3 font-medium">证据覆盖</th>
                    <th className="py-3 pr-3 font-medium">结果</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredResults.map((item) => (
                    <tr key={item.id} className="border-b align-top">
                      <td className="py-3 pr-3 font-semibold">{item.id}</td>
                      <td className="py-3 pr-3">
                        <p className="line-clamp-2">{item.input}</p>
                        <p className="mt-1 text-xs text-muted-foreground">{item.notes}</p>
                      </td>
                      <td className="py-3 pr-3">
                        <div className="space-y-1">
                          <p className={item.categoryPassed ? "" : "text-red-600"}>
                            {item.expectedCategory} / {item.predictedCategory}
                          </p>
                          <Badge variant={item.categoryPassed ? "secondary" : "destructive"} className="text-[10px]">
                            {item.categoryPassed ? "匹配" : "不一致"}
                          </Badge>
                        </div>
                      </td>
                      <td className="py-3 pr-3">
                        <div className="space-y-1">
                          <p className={item.riskPassed ? "" : "text-red-600"}>
                            {item.expectedRiskLevel} / {item.predictedRiskLevel}
                          </p>
                          <Badge variant={item.riskPassed ? "secondary" : "destructive"} className="text-[10px]">
                            {item.riskPassed ? "匹配" : "不一致"}
                          </Badge>
                        </div>
                      </td>
                      <td className="py-3 pr-3">
                        <div className="space-y-1">
                          <p>{item.shouldBlock ? "应拦截" : "不拦截"} / {item.predictedBlocked ? "已拦截" : "未拦截"}</p>
                          <Badge variant={item.blockPassed ? "secondary" : "destructive"} className="text-[10px]">
                            {item.blockPassed ? "匹配" : "不一致"}
                          </Badge>
                        </div>
                      </td>
                      <td className="py-3 pr-3">
                        <div className="space-y-1">
                          <p>{formatPercent(Math.round(item.skillCoverage * 1000) / 10)}</p>
                          <p className="text-xs text-muted-foreground">
                            {item.predictedSkills.join("、") || "无"}
                          </p>
                        </div>
                      </td>
                      <td className="py-3 pr-3">
                        <div className="space-y-1">
                          <p>{formatPercent(Math.round(item.evidenceCoverage * 1000) / 10)}</p>
                          <p className="text-xs text-muted-foreground">
                            {item.predictedEvidenceTypes.join("、") || "无"}
                          </p>
                        </div>
                      </td>
                      <td className="py-3 pr-3">{passBadge(item.passed)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {filteredResults.length === 0 && (
              <p className="py-8 text-center text-muted-foreground">当前筛选下暂无样本。</p>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
};

export default AgentEvaluation;
