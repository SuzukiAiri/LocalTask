import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { HashRouter, Navigate, Route, Routes } from "react-router-dom";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import GlobalNav from "@/components/ui/GlobalNav";
import { TaskProvider } from "@/context/TaskContext";
import { navItems } from "./nav-items.jsx";
import MyTasks from "./pages/MyTasks.jsx";
import WorkerTasks from "./pages/WorkerTasks.jsx";
import Messages from "./pages/Messages.jsx";
import TaskDetail from "./pages/TaskDetail.jsx";
import AgentEvaluation from "./pages/AgentEvaluation.jsx";
import TaskAgreement from "./pages/TaskAgreement.jsx";

const queryClient = new QueryClient();

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <TaskProvider>
          <Toaster />
          <HashRouter>
            <GlobalNav />
            <Routes>
              {navItems.map(({ to, page }) => (
                <Route key={to} path={to} element={page} />
              ))}
              <Route path="/my-tasks" element={<MyTasks />} />
              <Route path="/worker-tasks" element={<WorkerTasks />} />
              <Route path="/messages" element={<Messages />} />
              <Route path="/task-detail" element={<TaskDetail />} />
              <Route path="/evaluation" element={<AgentEvaluation />} />
              <Route path="/agreement/:taskId" element={<TaskAgreement />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </HashRouter>
        </TaskProvider>
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
