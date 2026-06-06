import { Home, FileText, Users, ClipboardList, FileCheck, UserCircle } from "lucide-react";
import Index from "./pages/Index.jsx";
import TaskPublish from "./pages/TaskPublish.jsx";
import TaskMatcher from "./pages/TaskMatcher.jsx";
import Checklist from "./pages/Checklist.jsx";
import Acceptance from "./pages/Acceptance.jsx";
import Profile from "./pages/Profile.jsx";

export const navItems = [
  { title: "首页", to: "/", icon: <Home className="h-4 w-4" />, page: <Index /> },
  { title: "发布任务", to: "/publish", icon: <FileText className="h-4 w-4" />, page: <TaskPublish /> },
  { title: "智能匹配", to: "/match", icon: <Users className="h-4 w-4" />, page: <TaskMatcher /> },
  { title: "履约清单", to: "/checklist", icon: <ClipboardList className="h-4 w-4" />, page: <Checklist /> },
  { title: "验收报告", to: "/acceptance", icon: <FileCheck className="h-4 w-4" />, page: <Acceptance /> },
  { title: "技能画像", to: "/profile", icon: <UserCircle className="h-4 w-4" />, page: <Profile /> },
];
