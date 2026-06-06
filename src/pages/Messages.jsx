import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Home, MessageCircle, Send } from "lucide-react";
import { useTask } from "@/context/TaskContext";
import { getConfirmedWorkerIds, getSelectedWorkerIds } from "@/lib/stateMachine";

const Messages = () => {
  const navigate = useNavigate();
  const {
    currentRole,
    currentUser,
    conversations,
    allTasks,
    currentTaskId,
    currentConversationId,
    setCurrentTask,
    setCurrentConversationId,
    sendMessage,
    markConversationRead,
  } = useTask();
  const [activeId, setActiveId] = useState("");
  const [text, setText] = useState("");

  const visibleConversations = useMemo(() => {
    if (!currentUser) return [];
    return (conversations || [])
      .filter((item) => (item.participantIds || []).includes(currentUser.id))
      .filter((item) => {
        const task = allTasks.find((taskItem) => taskItem.id === item.taskId);
        return task && !["blocked", "deleted", "cancelled"].includes(task.status);
      })
      .sort((a, b) => new Date(b.updatedAt || 0) - new Date(a.updatedAt || 0));
  }, [conversations, allTasks, currentUser]);

  useEffect(() => {
    if (visibleConversations.length === 0) return;
    const exact = visibleConversations.find((item) => item.id === currentConversationId);
    if (exact && activeId !== exact.id) {
      setActiveId(exact.id);
      return;
    }
    if (activeId) return;
    const preferred = visibleConversations.find((item) => item.taskId === currentTaskId) || visibleConversations[0];
    setActiveId(preferred.id);
  }, [activeId, visibleConversations, currentTaskId, currentConversationId]);

  useEffect(() => {
    if (!activeId || !currentUser?.id) return;
    markConversationRead(activeId, currentUser.id);
  }, [activeId, currentUser?.id]);

  if (!currentUser) {
    return (
      <div className="text-center py-20 space-y-4">
        <p className="text-muted-foreground">请先选择身份后查看消息</p>
        <Button onClick={() => navigate("/")}>去选择身份</Button>
      </div>
    );
  }

  const activeConversation = visibleConversations.find((item) => item.id === activeId) || null;
  const activeTask = activeConversation
    ? allTasks.find((taskItem) => taskItem.id === activeConversation.taskId)
    : null;

  const getOtherName = (conversation) => {
    const otherId = (conversation.participantIds || []).find((id) => id !== currentUser.id);
    return conversation.participantNames?.[otherId] || "对方";
  };

  const getConversationStatus = (conversation, task) => {
    if (!task) return "任务";
    const posterId = task.posterId || task.publisherId;
    const workerId = (conversation.participantIds || []).find((id) => id !== posterId);
    if (task.status === "completed") return "已完成";
    if (task.status === "pending_acceptance") return "待验收";
    if (task.status === "revision_required") return "需补充材料";
    if (getConfirmedWorkerIds(task).includes(workerId) || task.status === "in_progress") return "进行中";
    if (getSelectedWorkerIds(task).includes(workerId)) return "待确认";
    if ((task.applications || []).includes(workerId)) return "已申请";
    return "咨询中";
  };

  const handlePickConversation = (conversation) => {
    setActiveId(conversation.id);
    setCurrentTask(conversation.taskId);
    setCurrentConversationId(conversation.id);
    markConversationRead(conversation.id, currentUser.id);
  };

  const handleSend = (event) => {
    event.preventDefault();
    if (!activeConversation || !text.trim()) return;
    sendMessage(activeConversation.id, text);
    setText("");
  };

  return (
    <div className="max-w-5xl mx-auto px-4 py-8 space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div className="space-y-2">
          <h1 className="text-3xl font-bold">消息</h1>
          <p className="text-muted-foreground">围绕任务进行澄清、确认和履约沟通</p>
        </div>
        <Button variant="outline" onClick={() => navigate(currentRole === "worker" ? "/worker-tasks" : "/my-tasks")}>
          <Home className="mr-2 h-4 w-4" />
          返回任务列表
        </Button>
      </div>

      {visibleConversations.length === 0 ? (
        <Card>
          <CardContent className="p-12 text-center space-y-3">
            <MessageCircle className="h-8 w-8 mx-auto text-muted-foreground" />
            <p className="text-muted-foreground">暂无会话。你可以从任务详情中咨询对方，或在选择接单者后自动创建会话。</p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid md:grid-cols-[280px_1fr] gap-4">
          <div className="space-y-3">
            {visibleConversations.map((conversation) => {
              const task = allTasks.find((item) => item.id === conversation.taskId);
              const unread = (conversation.unreadBy || []).includes(currentUser.id);
              const conversationStatus = getConversationStatus(conversation, task);
              return (
                <Card
                  key={conversation.id}
                  className={`cursor-pointer transition-all ${activeId === conversation.id ? "border-blue-500 shadow-md" : "hover:shadow-sm"}`}
                  onClick={() => handlePickConversation(conversation)}
                >
                  <CardContent className="p-4 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-sm line-clamp-1">{conversation.title}</span>
                      {unread && <Badge className="text-[10px]">未读</Badge>}
                    </div>
                    <p className="text-xs text-muted-foreground">对方：{getOtherName(conversation)}</p>
                    <div className="flex items-center justify-between gap-2">
                      <Badge variant="outline" className="text-[10px]">
                        {conversationStatus}
                      </Badge>
                      <span className="text-xs text-muted-foreground line-clamp-1">{conversation.lastMessage}</span>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>

          <Card className="min-h-[520px] flex flex-col">
            <CardHeader>
              <CardTitle className="flex items-center justify-between gap-3">
                <span>{activeConversation?.title}</span>
                <Badge variant="outline">
                  {activeConversation && activeTask ? getConversationStatus(activeConversation, activeTask) : "任务沟通"}
                </Badge>
              </CardTitle>
            </CardHeader>
            <CardContent className="flex-1 flex flex-col gap-4">
              <div className="flex-1 space-y-3 overflow-y-auto pr-1">
                {(activeConversation?.messages || []).map((message) => {
                  const isMine = message.senderId === currentUser.id;
                  if (message.type === "system") {
                    return (
                      <div key={message.id} className="text-center">
                        <span className="inline-block rounded-full bg-muted px-3 py-1 text-xs text-muted-foreground">
                          {message.content}
                        </span>
                      </div>
                    );
                  }
                  return (
                    <div key={message.id} className={`flex ${isMine ? "justify-end" : "justify-start"}`}>
                      <div className={`max-w-[75%] rounded-lg px-3 py-2 text-sm ${isMine ? "bg-blue-600 text-white" : "bg-muted"}`}>
                        <p className="text-xs opacity-80 mb-1">{message.senderName}</p>
                        <p>{message.content}</p>
                      </div>
                    </div>
                  );
                })}
              </div>
              <form className="flex gap-2" onSubmit={handleSend}>
                <Input
                  value={text}
                  onChange={(event) => setText(event.target.value)}
                  placeholder="输入消息..."
                />
                <Button type="submit">
                  <Send className="mr-2 h-4 w-4" />
                  发送
                </Button>
              </form>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
};

export default Messages;
