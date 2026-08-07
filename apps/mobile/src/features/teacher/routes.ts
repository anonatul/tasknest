export const CREATE_TASK_ROUTE = '/create-task';
export const TASK_PROGRESS_ROUTE = '/task-progress/[id]';

export function createTaskHref(): { pathname: typeof CREATE_TASK_ROUTE } {
  return { pathname: CREATE_TASK_ROUTE };
}

export function taskProgressHref(id: string): {
  pathname: typeof TASK_PROGRESS_ROUTE;
  params: { id: string };
} {
  return { pathname: TASK_PROGRESS_ROUTE, params: { id } };
}
