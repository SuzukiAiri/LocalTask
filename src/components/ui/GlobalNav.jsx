import { useEffect } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useTask } from "@/context/TaskContext";

const navClass = ({ isActive }) =>
  `text-sm transition-colors ${isActive ? "font-semibold text-blue-700" : "text-muted-foreground hover:text-foreground"}`;

const GlobalNav = () => {
  const navigate = useNavigate();
  const {
    currentRole,
    currentUser,
    resetDemo,
    logoutIdentity,
    resetMessage,
    clearResetMessage,
  } = useTask();

  useEffect(() => {
    if (!resetMessage) return;
    const timer = window.setTimeout(() => clearResetMessage(), 2500);
    return () => window.clearTimeout(timer);
  }, [resetMessage, clearResetMessage]);

  const handleReset = () => {
    resetDemo();
    navigate("/", { replace: true });
  };

  const handleLogout = () => {
    logoutIdentity();
    navigate("/", { replace: true });
  };

  const roleLabel = currentRole === "worker" ? "接单方" : "发布方";

  return (
    <div className="border-b bg-white/90 backdrop-blur">
      <div className="max-w-6xl mx-auto px-4 py-3 flex flex-col md:flex-row md:items-center md:justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            className="font-bold text-lg text-blue-700"
            onClick={() => navigate("/")}
          >
            LocalTask AI
          </button>
          {currentUser ? (
            <div className="flex items-center gap-2">
              <Badge variant="outline">{roleLabel}</Badge>
              <span className="text-sm text-muted-foreground">{currentUser.name}</span>
            </div>
          ) : (
            <Badge variant="secondary">请选择身份</Badge>
          )}
          {resetMessage && (
            <span className="text-xs text-green-600">{resetMessage}</span>
          )}
        </div>

        <div className="flex items-center gap-4 flex-wrap">
          <NavLink to="/" className={navClass}>首页</NavLink>
          {currentUser && currentRole === "publisher" && (
            <>
              <NavLink to="/publish" className={navClass}>发布任务</NavLink>
              <NavLink to="/my-tasks" className={navClass}>我的发布任务</NavLink>
            </>
          )}
          {currentUser && currentRole === "worker" && (
            <>
              <NavLink to="/worker-tasks" className={navClass}>推荐任务 / 我的接单</NavLink>
              <NavLink to="/profile" className={navClass}>技能画像</NavLink>
            </>
          )}
          {currentUser && (
            <>
              <NavLink to="/messages" className={navClass}>消息</NavLink>
              <Button type="button" size="sm" variant="outline" onClick={handleLogout}>
                退出身份
              </Button>
              <Button type="button" size="sm" variant="outline" onClick={handleReset}>
                重置 Demo
              </Button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default GlobalNav;
