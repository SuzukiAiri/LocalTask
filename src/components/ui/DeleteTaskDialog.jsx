import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { AlertTriangle } from "lucide-react";

const DeleteTaskDialog = ({
  open,
  taskTitle,
  error,
  loading = false,
  onCancel,
  onConfirm,
}) => (
  <AlertDialog open={open} onOpenChange={(nextOpen) => !nextOpen && onCancel?.()}>
    <AlertDialogContent className="max-w-md rounded-lg">
      <AlertDialogHeader>
        <div className="mx-auto mb-2 flex h-10 w-10 items-center justify-center rounded-full bg-red-50 text-red-600 sm:mx-0">
          <AlertTriangle className="h-5 w-5" />
        </div>
        <AlertDialogTitle>删除任务？</AlertDialogTitle>
        <AlertDialogDescription className="leading-6">
          删除后将清除该任务及相关申请、接单、履约证据、任务确认单和会话记录。此操作不会影响已完成任务记录。是否继续？
        </AlertDialogDescription>
      </AlertDialogHeader>

      {taskTitle && (
        <div className="rounded-md border bg-muted/40 px-3 py-2 text-sm">
          <span className="text-muted-foreground">你正在删除：</span>
          <span className="font-semibold">{taskTitle}</span>
        </div>
      )}

      {error && (
        <p className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      )}

      <AlertDialogFooter>
        <Button type="button" variant="outline" disabled={loading} onClick={onCancel}>
          取消
        </Button>
        <Button type="button" variant="destructive" disabled={loading} onClick={onConfirm}>
          {loading ? "删除中..." : "确认删除"}
        </Button>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>
);

export default DeleteTaskDialog;
