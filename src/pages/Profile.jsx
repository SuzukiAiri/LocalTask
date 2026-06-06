import { useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Star, Clock, CheckCircle, ThumbsUp, Briefcase, Sparkles, ArrowLeft } from "lucide-react";
import { useTask } from "@/context/TaskContext";
import { mockWorkers, demoWorkerUsers } from "@/data/mockData";
import { updateWorkerProfile } from "@/lib/agents";

const Profile = () => {
  const navigate = useNavigate();
  const { currentRole, currentUser, task, selectedWorker, acceptanceReport } = useTask();

  let worker = selectedWorker;
  if (currentRole === "worker" && currentUser) {
    const demoUser = demoWorkerUsers.find((u) => u.id === currentUser.id);
    const matchedWorker = mockWorkers.find((w) => w.id === (demoUser?.workerId || 1));
    if (matchedWorker) {
      worker = { ...matchedWorker, name: currentUser.name };
    }
  }
  if (!worker) worker = mockWorkers[0];

  const history = worker.taskHistory || [];

  const update = useMemo(() => {
    if (!selectedWorker || !task || !acceptanceReport) return null;
    return updateWorkerProfile(selectedWorker, task, acceptanceReport);
  }, [selectedWorker, task, acceptanceReport]);

  const handleBack = () => {
    if (typeof window !== "undefined" && window.history.state?.idx > 0) {
      navigate(-1);
      return;
    }

    if (currentRole === "worker") {
      navigate("/worker-tasks");
      return;
    }

    if (currentRole === "publisher" || currentRole === "poster") {
      navigate("/my-tasks");
      return;
    }

    navigate("/");
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div className="space-y-2">
          <h1 className="text-3xl font-bold">技能画像</h1>
          <p className="text-muted-foreground">AI 动态更新的接单方能力档案</p>
        </div>
        <Button variant="outline" onClick={handleBack}>
          <ArrowLeft className="mr-2 h-4 w-4" />
          返回上一页
        </Button>
      </div>

      <Card>
        <CardContent className="p-6 flex items-start gap-6">
          <Avatar className="h-24 w-24">
            <AvatarImage src={worker.avatar} alt={worker.name} />
            <AvatarFallback>{worker.name[0]}</AvatarFallback>
          </Avatar>
          <div className="flex-1 space-y-3">
            <div>
              <h2 className="text-2xl font-bold">{worker.name}</h2>
              <p className="text-sm text-muted-foreground">{worker.type}｜{worker.availableTime}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              {(worker.profileTags || []).map((tag, idx) => (
                <Badge key={idx} variant="secondary">
                  {tag}
                </Badge>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-4 text-sm">
              <div className="flex items-center gap-2">
                <Clock className="h-4 w-4 text-muted-foreground" />
                <span>准时率 {worker.onTimeRate}%</span>
              </div>
              <div className="flex items-center gap-2">
                <CheckCircle className="h-4 w-4 text-green-600" />
                <span>完成率 {worker.completionRate}%</span>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Briefcase className="h-5 w-5" />
            技能标签
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex flex-wrap gap-2">
            {(update?.updatedSkills || worker.skills || []).map((skill, idx) => (
              <Badge key={idx} variant="outline">
                {skill}
              </Badge>
            ))}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Star className="h-5 w-5 text-yellow-500" />
            任务历史
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {update?.newTaskHistoryItem && (
            <div className="p-3 border-2 border-blue-200 rounded-lg bg-blue-50/30">
              <div className="flex items-center justify-between mb-2">
                <span className="font-semibold">{update.newTaskHistoryItem.title}</span>
                <Badge variant="default">最新</Badge>
              </div>
              <div className="flex items-center justify-between text-sm text-muted-foreground">
                <span>{update.newTaskHistoryItem.category}</span>
                <span>{update.newTaskHistoryItem.date}</span>
              </div>
              <div className="flex items-center gap-2 mt-2">
                <div className="flex">
                  {Array.from({ length: update.newTaskHistoryItem.rating }).map((_, i) => (
                    <Star key={i} className="h-3 w-3 fill-yellow-400 text-yellow-400" />
                  ))}
                </div>
                <Badge variant="outline" className="text-xs">
                  {update.newTaskHistoryItem.tag}
                </Badge>
              </div>
            </div>
          )}
          {history.map((item, idx) => (
            <div key={idx} className="p-3 border rounded-lg">
              <div className="flex items-center justify-between mb-2">
                <span className="font-semibold">{item.title}</span>
              </div>
              <div className="flex items-center justify-between text-sm text-muted-foreground">
                <span>{item.category}</span>
                <span>{item.date}</span>
              </div>
              <div className="flex items-center gap-2 mt-2">
                <div className="flex">
                  {Array.from({ length: item.rating }).map((_, i) => (
                    <Star key={i} className="h-3 w-3 fill-yellow-400 text-yellow-400" />
                  ))}
                </div>
                <Badge variant="outline" className="text-xs">
                  {item.tag}
                </Badge>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      {update && (
        <>
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <ThumbsUp className="h-5 w-5 text-blue-600" />
                信用标签更新
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex flex-wrap gap-2">
                {update.creditTags.map((tag, idx) => (
                  <Badge key={idx} variant="secondary">
                    {tag}
                  </Badge>
                ))}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Sparkles className="h-5 w-5 text-purple-600" />
                AI 推荐任务类型
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex flex-wrap gap-2 mb-4">
                {update.recommendedTaskTypes.map((type, idx) => (
                  <Badge key={idx} variant="outline">
                    {type}
                  </Badge>
                ))}
              </div>
              <p className="text-sm text-muted-foreground">{update.profileSummary}</p>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
};

export default Profile;
