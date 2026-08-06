import type { ApiErrorCode } from './errors';

export interface ApiSuccess<T = unknown> {
  success: true;
  message: string;
  data?: T;
}

export interface ApiFieldError {
  field: string;
  code: ApiErrorCode;
  message: string;
}

export interface ApiFailure {
  success: false;
  message: string;
  code?: ApiErrorCode;
  errors?: ApiFieldError[];
  requestId?: string;
}

export type ApiResponse<T = unknown> = ApiSuccess<T> | ApiFailure;

export function isApiSuccess<T>(response: ApiResponse<T>): response is ApiSuccess<T> {
  return response.success === true;
}

export function isApiFailure<T>(response: ApiResponse<T>): response is ApiFailure {
  return response.success === false;
}
