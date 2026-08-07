export const TASK_DETAIL_ROUTE = '/task/[id]';

export function taskDetailHref(id: string): {
  pathname: typeof TASK_DETAIL_ROUTE;
  params: { id: string };
} {
  return { pathname: TASK_DETAIL_ROUTE, params: { id } };
}
