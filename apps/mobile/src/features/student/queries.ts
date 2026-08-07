import {
  keepPreviousData,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import type {
  CalendarQuery,
  StudentTaskStatus,
  TaskListParams,
  TaskListResult,
  TaskPayload,
  TaskStatusResult,
} from '@tasknest/shared';

import {
  fetchCalendar,
  fetchDashboard,
  fetchTask,
  fetchTaskAttachments,
  fetchTasks,
  studentTaskPageSize,
  updateTaskStatus,
} from '@/services/student';

export const studentKeys = {
  dashboard: ['student', 'dashboard'] as const,
  calendar: (query: CalendarQuery) => ['student', 'calendar', query.year, query.month] as const,
  tasks: (params: TaskListParams) => ['student', 'tasks', params] as const,
  taskDetail: (id: string) => ['student', 'task', id] as const,
  taskAttachments: (id: string) => ['student', 'task-attachments', id] as const,
};

export function useDashboard() {
  return useQuery({
    queryKey: studentKeys.dashboard,
    queryFn: fetchDashboard,
  });
}

export function useCalendar(query: CalendarQuery) {
  return useQuery({
    queryKey: studentKeys.calendar(query),
    queryFn: () => fetchCalendar(query),
    placeholderData: keepPreviousData,
  });
}

export function useTasks(params: TaskListParams) {
  return useInfiniteQuery({
    queryKey: studentKeys.tasks(params),
    queryFn: ({ pageParam }) =>
      fetchTasks({ ...params, page: pageParam, limit: studentTaskPageSize }),
    initialPageParam: 1,
    placeholderData: keepPreviousData,
    getNextPageParam: (lastPage: TaskListResult) => {
      const { page, limit, total } = lastPage.meta;
      const maxPage = Math.max(1, Math.ceil(total / Math.max(1, limit)));
      return page < maxPage ? page + 1 : undefined;
    },
  });
}

export function useTaskDetail(id: string) {
  return useQuery({
    queryKey: studentKeys.taskDetail(id),
    queryFn: () => fetchTask(id),
  });
}

export function useTaskAttachments(id: string) {
  return useQuery({
    queryKey: studentKeys.taskAttachments(id),
    queryFn: () => fetchTaskAttachments(id),
    enabled: false,
  });
}

function applyStatusToTask<T extends { myStatus?: StudentTaskStatus | null }>(
  task: T,
  result: TaskStatusResult,
): T {
  return { ...task, myStatus: result.status };
}

export function useUpdateTaskStatus(taskId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (status: StudentTaskStatus) => updateTaskStatus(taskId, status),
    onMutate: async (status) => {
      await queryClient.cancelQueries({ queryKey: studentKeys.taskDetail(taskId) });
      const previousDetail = queryClient.getQueryData<TaskPayload>(studentKeys.taskDetail(taskId));
      queryClient.setQueryData<TaskPayload>(studentKeys.taskDetail(taskId), (old) => {
        if (!old) return old;
        const optimistic = { ...old, taskState: { status, updatedAt: new Date().toISOString() } };
        return applyStatusToTask(optimistic, { status, updatedAt: optimistic.taskState.updatedAt });
      });

      queryClient.setQueriesData<TaskListResult>({ queryKey: ['student', 'tasks'] }, (old) => {
        if (!old) return old;
        return {
          ...old,
          items: old.items.map((item) =>
            item.id === taskId ? { ...item, myStatus: status } : item,
          ),
        };
      });

      return { previousDetail };
    },
    onError: (_error, _status, context) => {
      if (context?.previousDetail) {
        queryClient.setQueryData<TaskPayload>(
          studentKeys.taskDetail(taskId),
          context.previousDetail,
        );
      }
    },
    onSuccess: (result) => {
      queryClient.setQueryData<TaskPayload>(studentKeys.taskDetail(taskId), (old) => {
        if (!old) return old;
        return { ...old, taskState: { status: result.status, updatedAt: result.updatedAt } };
      });
      queryClient.setQueriesData<TaskListResult>({ queryKey: ['student', 'tasks'] }, (old) => {
        if (!old) return old;
        return { ...old, items: old.items.map((item) => applyStatusToTask(item, result)) };
      });
      void queryClient.invalidateQueries({ queryKey: studentKeys.dashboard });
    },
  });
}
