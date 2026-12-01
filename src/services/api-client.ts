import axios, { AxiosError, type AxiosRequestConfig } from "axios";
import type { ApiErrorPayload } from "@/types/api.types";

const baseURL = (process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:9291/api").replace(/\/$/, "");
export const api = axios.create({ baseURL, withCredentials: true, timeout: 30000, headers: { "Content-Type": "application/json" } });

export class ApiError extends Error {
  status: number; code?: string; details?: unknown;
  constructor(message: string, status: number, payload?: ApiErrorPayload) {
    super(message); this.name = "ApiError"; this.status = status; this.code = payload?.code; this.details = payload?.details;
  }
}
// Uploads must go out as multipart. The JSON default header would make axios turn a FormData (and its file) into JSON.
api.interceptors.request.use((config) => {
  if (typeof FormData !== "undefined" && config.data instanceof FormData) config.headers.delete("Content-Type");
  return config;
});
api.interceptors.response.use(r => r, (error: AxiosError<ApiErrorPayload>) => {
  const payload = error.response?.data;
  return Promise.reject(new ApiError(payload?.message || error.message || "Unable to connect to the server.", error.response?.status ?? 0, payload));
});
export async function apiRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const config: AxiosRequestConfig = { url: path, method: options.method ?? "GET", headers: options.headers as AxiosRequestConfig["headers"], withCredentials: true };
  if (options.body != null) config.data = options.body;
  const response = await api.request<T>(config); return response.data;
}
