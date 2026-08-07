import {
  keepPreviousData,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import type {
  MeSubjectSummary,
  TaskCloseResult,
  TaskListParams,
  TaskListResult,
  TaskPayload,
} from '@tasknest/shared';

import {
  closeTeacherTask,
  createTeacherTask,
  deleteTeacherTask,
  fetchMeSubjects,
  fetchTaskProgress,
  fetchTeacherTask,
  fetchTeacherTasks,
  teacherTaskPageSize,
  uploadTaskAttachment,
  type UploadableFile,
} from '@/services/teacher';

export const teacherKeys = {
  subjects: ['teacher', 'subjects'] as const,
  tasks: (params: TaskListParams) => ['teacher', 'tasks', params] as const,
  taskDetail: (id: string) => ['teacher', 'task', id] as const,
  progress: (id: string) => ['teacher', 'task-progress', id] as const,
  attachments: (id: string) => ['teacher', 'task-attachments', id] as const,
};

export function useMeSubjects() {
  return useQuery({
    queryKey: teacherKeys.subjects,
    queryFn: fetchMeSubjects,
    staleTime: Infinity,
  });
}

export function useTeacherTasks(params: TaskListParams) {
  return useInfiniteQuery({
    queryKey: teacherKeys.tasks(params),
    queryFn: ({ pageParam }) =>
      fetchTeacherTasks({ ...params, page: pageParam, limit: teacherTaskPageSize }),
    initialPageParam: 1,
    placeholderData: keepPreviousData,
    getNextPageParam: (lastPage: TaskListResult) => {
      const { page, limit, total } = lastPage.meta;
      const maxPage = Math.max(1, Math.ceil(total / Math.max(1, limit)));
      return page < maxPage ? page + 1 : undefined;
    },
  });
}

export function useTeacherTaskDetail(id: string) {
  return useQuery({
    queryKey: teacherKeys.taskDetail(id),
    queryFn: () => fetchTeacherTask(id),
    enabled: id.length > 0,
  });
}

export function useTaskProgress(id: string) {
  return useQuery({
    queryKey: teacherKeys.progress(id),
    queryFn: () => fetchTaskProgress(id),
    enabled: id.length > 0,
  });
}

export function useCreateTask() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: createTeacherTask,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['teacher', 'tasks'] });
    },
  });
}

export function useCloseTask(taskId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => closeTeacherTask(taskId),
    onMutate: async () => {
      await queryClient.cancelQueries({ queryKey: teacherKeys.taskDetail(taskId) });
      const previous = queryClient.getQueryData<TaskPayload>(teacherKeys.taskDetail(taskId));
      queryClient.setQueryData<TaskPayload>(teacherKeys.taskDetail(taskId), (old) =>
        old ? { ...old, status: 'CLOSED' } : old,
      );
      queryClient.setQueriesData<TaskListResult>({ queryKey: ['teacher', 'tasks'] }, (old) => {
        if (!old) return old;
        return {
          ...old,
          items: old.items.map((item) =>
            item.id === taskId ? { ...item, status: 'CLOSED' } : item,
          ),
        };
      });
      return { previous };
    },
    onError: (_error, _vars, context) => {
      if (context?.previous) {
        const previous = context.previous;
        queryClient.setQueryData<TaskPayload>(teacherKeys.taskDetail(taskId), previous);
        queryClient.setQueriesData<TaskListResult>({ queryKey: ['teacher', 'tasks'] }, (old) => {
          if (!old) return old;
          return {
            ...old,
            items: old.items.map((item) => (item.id === taskId ? previous : item)),
          };
        });
      }
    },
    onSuccess: (result: TaskCloseResult) => {
      queryClient.setQueryData<TaskPayload>(teacherKeys.taskDetail(taskId), (old) =>
        old ? { ...old, status: result.status, updatedAt: new Date().toISOString() } : old,
      );
      queryClient.setQueriesData<TaskListResult>({ queryKey: ['teacher', 'tasks'] }, (old) => {
        if (!old) return old;
        return {
          ...old,
          items: old.items.map((item) =>
            item.id === taskId ? { ...item, status: result.status } : item,
          ),
        };
      });
    },
  });
}

export function useDeleteTask(taskId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => deleteTeacherTask(taskId),
    onSuccess: () => {
      void queryClient.removeQueries({ queryKey: teacherKeys.taskDetail(taskId) });
      void queryClient.removeQueries({ queryKey: teacherKeys.progress(taskId) });
      void queryClient.invalidateQueries({ queryKey: ['teacher', 'tasks'] });
    },
  });
}

export function useUploadAttachments(taskId: string | null) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (files: UploadableFile[]) => {
      const counts: { file: UploadableFile; ok: boolean; error?: string }[] = [];
      if (!taskId) return Promise.reject(new Error('No task to attach to'));
      for (const file of files) {
        try {
          await uploadTaskAttachment(taskId, file);
          counts.push({ file, ok: true });
        } catch (error) {
          const message = error instanceof Error ? error.message : 'Upload failed.';
          counts.push({ file, ok: false, error: message });
        }
      }
      return counts;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['teacher', 'tasks'] });
    },
  });
}

export function useSubjectsPrefill(): MeSubjectSummary[] {
  const query = useMeSubjects();
  return query.data ?? [];
}
