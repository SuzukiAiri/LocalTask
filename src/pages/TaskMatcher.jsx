import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Progress } from "@/components/ui/progress";
import { Star, MapPin, CheckCircle, AlertTriangle, Sparkles, ArrowRight, Home, Eye, MessageCircle } from "lucide-react";
import { useTask } from "@/context/TaskContext";
import { mockWorkers } from "@/data/mockData";
import { formatTaskTime, matchWorkers } from "@/lib/agents";
import { getAllowedActions, getConfirmedWorkerIds, getSelectedWorkerIds, getTaskHeadcount } from "@/lib/stateMachine";

const TaskMatcher = () => {
  const navigate = useNavigate();
  const { currentRole, currentUser, actor, task, selectedWorker, setSelectedWorker, selectWorkerForTask, createOrGetConversation } = useTask();
  const [matches, setMatches] = useState([]);

  useEffect(() => {
    if (task) {
      const result = matchWorkers(task, mockWorkers);
      setMatches(result);
    }
  }, [task]);

  if (!currentUser) {
    return (
      <div className="text-center py-20 space-y-4">
        <p className="text-muted-foreground">请先选择发布方身份</p>
        <Button onClick={() => navigate("/")}>去选择身份</Button>
      </div>
    );
  }

  if (currentRole !== "publisher") {
    return (
      <div className="text-center py-20 space-y-4">
        <p className="text-muted-foreground">只有发布方可以选择接单者</p>
        <Button onClick={() => navigate("/")}>切换身份</Button>
      </div>
    );
  }

  if (!task) {
    return (
      <div className="text-center py-20 space-y-4">
        <p className="text-muted-foreground">请先发布任务</p>
        <Button onClick={() => navigate("/publish")}>去发布任务</Button>
      </div>
    );
  }

  if ((task.posterId || task.publisherId) !== currentUser.id) {
    return (
      <div className="text-center py-20 space-y-4">
        <p className="text-muted-foreground">只能为自己发布的任务选择接单者</p>
        <Button onClick={() => navigate("/my-tasks")}>返回我的发布任务</Button>
      </div>
    );
  }

  const actions = getAllowedActions(task, actor);
  const canSelect = actions.includes("select_worker");
  const canConsult = actions.includes("consult_worker");
  const selectedWorkerIds = getSelectedWorkerIds(task);
  const confirmedWorkerIds = getConfirmedWorkerIds(task);
  const headcount = getTaskHeadcount(task);
  const isFull = selectedWorkerIds.length >= headcount;

  if (!actions.includes("view_matches")) {
    return (
      <div className="text-center py-20 space-y-4">
        <p className="text-muted-foreground">当前任务状态不能进入接单者匹配流程</p>
        <Button onClick={() => navigate("/my-tasks")}>返回我的发布任务</Button>
      </div>
    );
  }

  const handleSelect = (worker) => {
    selectWorkerForTask(task.id, worker);
  };

  const handleViewDetail = () => {
    navigate("/task-detail");
  };

  const handleConsult = (worker) => {
    createOrGetConversation(task.id, worker.id, "系统：发布方正在咨询该接单者，尚未完成接单选择。");
    navigate("/messages");
  };

  const handleViewWorker = (worker) => {
    setSelectedWorker(worker);
    navigate("/profile");
  };

  const handleNext = () => {
    navigate("/my-tasks");
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div className="space-y-2">
          <h1 className="text-3xl font-bold">AI 智能匹配</h1>
          <p className="text-muted-foreground">当前发布方：{currentUser.name}，为「{task.title}」推荐最合适的接单方</p>
        </div>
        <Button variant="outline" onClick={() => navigate("/my-tasks")}>
          <Home className="mr-2 h-4 w-4" />
          返回我的发布任务
        </Button>
      </div>

      <Card className="border-blue-200 bg-blue-50/30">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-blue-600" />
            任务概览
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-2 gap-4 text-sm">
            <div>
              <span className="text-muted-foreground">类型：</span>
              <span className="font-semibold">{task.category}</span>
            </div>
            <div>
              <span className="text-muted-foreground">预算：</span>
              <span className="font-semibold">{task.budget}</span>
            </div>
            <div>
              <span className="text-muted-foreground">地点：</span>
              <span className="font-semibold">{task.location}</span>
            </div>
            <div>
              <span className="text-muted-foreground">时间：</span>
              <span className="font-semibold">{formatTaskTime(task)}</span>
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
          <Button size="sm" variant="outline" onClick={handleViewDetail}>
            <Eye className="mr-1 h-3 w-3" />
            查看任务详情
          </Button>
        </CardContent>
      </Card>

      <div className="space-y-4">
        {matches.map((worker) => {
          const workerSelected = selectedWorkerIds.includes(worker.id);
          const workerConfirmed = confirmedWorkerIds.includes(worker.id);
          const disableSelect = workerSelected || workerConfirmed || !canSelect || isFull;

          return (
          <Card
            key={worker.id}
            className={`transition-all ${
              workerSelected || workerConfirmed ? "border-2 border-blue-500 shadow-lg" : "hover:shadow-md"
            }`}
          >
            <CardContent className="p-6 space-y-4">
              <div className="flex items-start gap-4">
                <Avatar className="h-16 w-16">
                  <AvatarImage src={worker.avatar} alt={worker.name} />
                  <AvatarFallback>{worker.name[0]}</AvatarFallback>
                </Avatar>
                <div className="flex-1 space-y-2">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-xl font-bold">{worker.name}</h3>
                      <p className="text-xs text-muted-foreground">{worker.type}</p>
                    </div>
                    <Badge
                      variant={
                        worker.matchLevel === "强推荐"
                          ? "default"
                          : worker.matchLevel === "可考虑"
                          ? "secondary"
                          : "outline"
                      }
                    >
                      {worker.matchLevel}
                    </Badge>
                  </div>
                  <div className="flex items-center gap-4 text-sm text-muted-foreground">
                    <span className="flex items-center gap-1">
                      <Star className="h-3 w-3 fill-yellow-400 text-yellow-400" />
                      准时率 {worker.onTimeRate}%
                    </span>
                    <span className="flex items-center gap-1">
                      <CheckCircle className="h-3 w-3 text-green-600" />
                      完成率 {worker.completionRate}%
                    </span>
                    {task.taskMode === "offline" && (
                      <span className="flex items-center gap-1">
                        <MapPin className="h-3 w-3" />
                        距离 {worker.distanceKm}km
                      </span>
                    )}
                  </div>
                  <p className="text-sm text-muted-foreground">
                    完成任务 {worker.completedTaskCount || worker.taskHistory?.length || 0} 次｜{worker.experienceSummary || "有相关履约经验"}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    与当前任务关系：{workerConfirmed ? "已确认" : workerSelected ? "已被选择" : (task.applications || []).includes(worker.id) ? "已申请" : "未申请"}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {worker.skills.slice(0, 4).map((skill, idx) => (
                      <Badge key={idx} variant="outline" className="text-xs">
                        {skill}
                      </Badge>
                    ))}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {(worker.suitableTasks || []).slice(0, 3).map((item, idx) => (
                      <Badge key={idx} variant="secondary" className="text-xs">
                        {item}
                      </Badge>
                    ))}
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">匹配度</span>
                  <span className="font-semibold">{worker.matchScore}分</span>
                </div>
                <Progress value={worker.matchScore} className="h-2" />
              </div>

              <div className="grid grid-cols-2 gap-4 text-xs">
                {Object.entries(worker.scoreBreakdown).map(([key, value]) => (
                  <div key={key} className="flex justify-between">
                    <span className="text-muted-foreground">{key}</span>
                    <span className={value < 0 ? "text-red-600" : "font-semibold"}>
                      {value > 0 ? "+" : ""}
                      {value}
                    </span>
                  </div>
                ))}
              </div>

              <div className="space-y-2">
                <div className="flex items-start gap-2">
                  <CheckCircle className="h-4 w-4 text-green-600 mt-0.5 flex-shrink-0" />
                  <div className="text-sm space-y-1">
                    {worker.reasons.map((r, idx) => (
                      <p key={idx}>{r}</p>
                    ))}
                  </div>
                </div>
                {worker.risks.length > 0 && (
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="h-4 w-4 text-yellow-600 mt-0.5 flex-shrink-0" />
                    <div className="text-sm space-y-1 text-muted-foreground">
                      {worker.risks.map((r, idx) => (
                        <p key={idx}>{r}</p>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div className="grid sm:grid-cols-3 gap-2">
                <Button variant="outline" onClick={() => handleViewWorker(worker)}>
                  查看接单者信息
                </Button>
                <Button variant="outline" disabled={!canConsult} onClick={() => handleConsult(worker)}>
                  <MessageCircle className="mr-1 h-4 w-4" />
                  咨询接单者
                </Button>
                <Button
                  variant={workerSelected || workerConfirmed ? "default" : "outline"}
                  disabled={disableSelect}
                  onClick={() => handleSelect(worker)}
                >
                  {workerConfirmed ? "已确认" : workerSelected ? "已选择，等待确认" : isFull ? "人数已满" : "选择此接单者"}
                </Button>
              </div>
            </CardContent>
          </Card>
          );
        })}
      </div>

      {selectedWorkerIds.length > 0 && (
        <Button className="w-full" size="lg" onClick={handleNext}>
          返回我的发布任务 <ArrowRight className="ml-2 h-4 w-4" />
        </Button>
      )}
    </div>
  );
};

export default TaskMatcher;
