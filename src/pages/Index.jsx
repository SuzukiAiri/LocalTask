import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Sparkles,
  FileText,
  Users,
  ClipboardList,
  FileCheck,
  UserCircle,
  ArrowRight,
  Route,
  RotateCcw,
} from "lucide-react";
import { useTask } from "@/context/TaskContext";
import { demoPublisherUsers, demoWorkerUsers } from "@/data/mockData";

const reviewSteps = [
  "重置 Demo，清空历史演示状态",
  "选择需求方：五角场轻食店",
  "发布示例任务：本地餐饮门店活动",
  "切换接单方：小林",
  "查看任务、咨询发布方并确认接单",
  "双方确认任务确认单",
  "小林提交履约证据并申请验收",
  "发布方查看 AI 验收建议并通过验收",
  "查看技能画像更新",
];

const Index = () => {
  const navigate = useNavigate();
  const {
    currentRole,
    currentUser,
    selectedRole,
    setSelectedRole,
    selectedUser,
    setSelectedUser,
    setCurrentRole,
    setCurrentUser,
    allTasks,
    resetDemo,
  } = useTask();
  const [selectedUserId, setSelectedUserId] = useState(selectedUser?.id || null);

  const activeRole = selectedRole || currentRole || "publisher";
  const users = activeRole === "publisher" ? demoPublisherUsers : demoWorkerUsers;

  useEffect(() => {
    setSelectedUserId(selectedUser?.id || null);
  }, [selectedRole, selectedUser?.id]);

  const handleRoleSwitch = (role) => {
    setSelectedRole(role);
    setSelectedUserId(null);
    setSelectedUser(null);
  };

  const handleUserSelect = (user) => {
    setSelectedUserId(user.id);
    setSelectedUser(user);
  };

  const handleStart = () => {
    const nextRole = activeRole;
    const nextUser = selectedUser;

    if (!nextUser) return;

    setCurrentRole(nextRole);
    setCurrentUser(nextUser);

    if (nextRole === "publisher") {
      navigate("/my-tasks");
    } else {
      navigate("/worker-tasks");
    }
  };

  const handleReset = () => {
    resetDemo();
    setSelectedUserId(null);
    navigate("/", { replace: true });
  };

  const features = [
    { icon: FileText, title: "智能任务解析", desc: "AI 自动识别任务类型、技能要求和交付标准" },
    { icon: Users, title: "精准人才匹配", desc: "基于技能、经验、距离等多维度智能推荐" },
    { icon: ClipboardList, title: "动态履约清单", desc: "根据任务类型自动生成履约节点和证据要求" },
    { icon: FileCheck, title: "AI 验收报告", desc: "自动评估完成度、生成信用记录和改进建议" },
    { icon: UserCircle, title: "技能画像更新", desc: "任务完成后自动更新接单方技能标签和推荐方向" },
  ];

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 via-white to-purple-50">
      <div className="max-w-6xl mx-auto px-4 py-12 space-y-12">
        <div className="text-center space-y-4">
          <div className="flex items-center justify-center gap-2">
            <Sparkles className="h-8 w-8 text-blue-600" />
            <h1 className="text-5xl font-bold bg-gradient-to-r from-blue-600 to-purple-600 bg-clip-text text-transparent">
              LocalTask AI
            </h1>
          </div>
          <p className="text-xl text-muted-foreground max-w-2xl mx-auto">
            基于 AI Agent 的本地短期任务智能匹配与履约管理平台
          </p>
          <div className="flex items-center justify-center gap-2 text-sm text-muted-foreground">
            <Badge variant="outline" className="gap-1">
              <Sparkles className="h-3 w-3" />
              实时智能推荐
            </Badge>
            {currentUser && (
              <Badge variant="default">当前身份：{currentUser.name}</Badge>
            )}
          </div>
        </div>

        <Card className="border-2 border-blue-100 shadow-lg">
          <CardHeader>
            <CardTitle className="text-center">选择角色开始体验</CardTitle>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="flex gap-4 justify-center">
              <Button
                variant={activeRole === "publisher" ? "default" : "outline"}
                size="lg"
                onClick={() => handleRoleSwitch("publisher")}
                className="w-40"
              >
                需求方
              </Button>
              <Button
                variant={activeRole === "worker" ? "default" : "outline"}
                size="lg"
                onClick={() => handleRoleSwitch("worker")}
                className="w-40"
              >
                接单方
              </Button>
            </div>

            <div className="space-y-3">
              <p className="text-sm text-center text-muted-foreground">
                选择一个 Demo 用户（{activeRole === "publisher" ? "需求方" : "接单方"}）
              </p>
              <p className="text-xs text-center text-muted-foreground max-w-2xl mx-auto">
                为便于评审快速体验双边流程，本 Demo 使用预置发布方与接单方身份；正式产品可接入手机号登录、商家账号和实名认证。
              </p>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {users.map((user) => (
                  <Card
                    key={user.id}
                    className={`cursor-pointer transition-all hover:shadow-md ${
                      selectedUserId === user.id ? "border-2 border-blue-500 bg-blue-50" : ""
                    }`}
                    onClick={() => handleUserSelect(user)}
                  >
                    <CardContent className="p-4 flex items-center gap-3">
                      <div className="h-10 w-10 rounded-full bg-gradient-to-br from-blue-400 to-purple-400 flex items-center justify-center text-white font-bold">
                        {user.name[0]}
                      </div>
                      <div className="flex-1">
                        <p className="font-semibold">{user.name}</p>
                        <p className="text-xs text-muted-foreground">{user.desc}</p>
                        {user.commonTasks && (
                          <div className="flex flex-wrap gap-1 mt-2">
                            {user.commonTasks.slice(0, 3).map((task) => (
                              <Badge key={task} variant="outline" className="text-[10px]">
                                {task}
                              </Badge>
                            ))}
                          </div>
                        )}
                      </div>
                      {selectedUserId === user.id && (
                        <Badge variant="default" className="text-xs">已选择</Badge>
                      )}
                    </CardContent>
                  </Card>
                ))}
              </div>
            </div>

            <Button
              className="w-full"
              size="lg"
              disabled={!selectedUserId}
              onClick={handleStart}
            >
              开始体验 <ArrowRight className="ml-2 h-4 w-4" />
            </Button>
            {(currentUser || allTasks.length > 0) && (
              <Button
                type="button"
                className="w-full"
                variant="outline"
                onClick={handleReset}
              >
                重置 Demo
              </Button>
            )}
          </CardContent>
        </Card>

        <Card className="overflow-hidden border-2 border-purple-100 bg-gradient-to-br from-white via-blue-50/50 to-purple-50/70 shadow-lg">
          <CardHeader className="space-y-3">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div className="flex items-start gap-3">
                <div className="rounded-xl bg-gradient-to-br from-blue-600 to-purple-600 p-2.5 text-white shadow-sm">
                  <Route className="h-5 w-5" />
                </div>
                <div className="space-y-1">
                  <CardTitle className="text-2xl">推荐评审路径</CardTitle>
                  <p className="text-sm leading-6 text-muted-foreground">
                    建议按以下路径体验 AI 本地生活服务履约闭环。
                  </p>
                </div>
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-6">
            <ol className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {reviewSteps.map((step, index) => (
                <li
                  key={step}
                  className="flex items-start gap-3 rounded-lg border border-blue-100 bg-white/80 p-3 shadow-sm"
                >
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-blue-600 text-sm font-semibold text-white">
                    {index + 1}
                  </span>
                  <span className="pt-0.5 text-sm leading-6">{step}</span>
                </li>
              ))}
            </ol>

            <div className="flex flex-col gap-4 rounded-lg border border-purple-100 bg-white/70 p-4 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-sm leading-6 text-muted-foreground">
                这条路径覆盖任务结构化、风险审核、智能匹配、任务沟通、确认单、履约证据、AI 验收和技能画像更新。
              </p>
              <Button
                type="button"
                variant="outline"
                className="shrink-0"
                onClick={handleReset}
              >
                <RotateCcw className="mr-2 h-4 w-4" />
                先重置 Demo
              </Button>
            </div>
          </CardContent>
        </Card>

        <div className="space-y-6">
          <h2 className="text-2xl font-bold text-center">核心功能</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {features.map((feature, idx) => (
              <Card key={idx} className="hover:shadow-lg transition-shadow">
                <CardContent className="p-6 space-y-3">
                  <feature.icon className="h-8 w-8 text-blue-600" />
                  <h3 className="font-semibold text-lg">{feature.title}</h3>
                  <p className="text-sm text-muted-foreground">{feature.desc}</p>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>

        <Card className="bg-gradient-to-r from-blue-50 to-purple-50 border-none">
          <CardContent className="p-8 text-center space-y-4">
            <Sparkles className="h-12 w-12 text-blue-600 mx-auto" />
            <h3 className="text-2xl font-bold">AI Agent 驱动的智能决策</h3>
            <p className="text-muted-foreground max-w-2xl mx-auto">
              基于规则引擎和启发式算法实现任务解析、风险审核、人才匹配、履约管理和验收评估。
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
};

export default Index;
