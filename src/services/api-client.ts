import axios, { AxiosError, type AxiosRequestConfig } from "axios";
import type { ApiErrorPayload } from "@/types/api.types";

const baseURL = (process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:9291/api").replace(/\/$/, "");
const TOKEN_KEY = "twai_user_access_token";

export const api = axios.create({ baseURL, withCredentials: true, timeout: 30000, headers: { "Content-Type": "application/json" } });

// Attach the login access token on every API call. Never print the token itself.
api.interceptors.request.use((config) => {
  if (typeof window !== "undefined") {
    let token: string | null = null;
    try {
      token = window.sessionStorage.getItem(TOKEN_KEY) || window.localStorage.getItem(TOKEN_KEY);
      // Keep the established sessionStorage behavior while supporting an existing
      // persistent token created by an earlier sign-in implementation.
      if (token && !window.sessionStorage.getItem(TOKEN_KEY)) {
        window.sessionStorage.setItem(TOKEN_KEY, token);
      }
    } catch {
      // Continue without a bearer token when browser storage is unavailable.
    }
    if (token) {
      config.headers.set("Authorization", `Bearer ${token}`);
      console.info("[TWAI auth] Authorization token attached", {
        method: config.method?.toUpperCase(),
        url: config.url,
        tokenPresent: true
      });
    } else {
      console.info("[TWAI auth] No saved access token", {
        method: config.method?.toUpperCase(),
        url: config.url
      });
    }
  }
  if (typeof FormData !== "undefined" && config.data instanceof FormData) config.headers.delete("Content-Type");
  return config;
});

export class ApiError extends Error {
  status: number; code?: string; details?: unknown;
  constructor(message: string, status: number, payload?: ApiErrorPayload) {
    super(message); this.name = "ApiError"; this.status = status; this.code = payload?.code; this.details = payload?.details;
  }
}

api.interceptors.response.use(
  response => {
    console.info("[TWAI API] Response", {
      status: response.status,
      method: response.config.method?.toUpperCase(),
      url: response.config.url
    });
    return response;
  },
  (error: AxiosError<ApiErrorPayload>) => {
    const payload = error.response?.data;
    console.error("[TWAI API] Request failed", {
      status: error.response?.status ?? 0,
      method: error.config?.method?.toUpperCase(),
      url: error.config?.url,
      message: payload?.message || error.message
    });
    return Promise.reject(new ApiError(payload?.message || error.message || "Unable to connect to the server.", error.response?.status ?? 0, payload));
  }
);

export async function apiRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const config: AxiosRequestConfig = { url: path, method: options.method ?? "GET", headers: options.headers as AxiosRequestConfig["headers"], withCredentials: true };
  if (options.body != null) config.data = options.body;
  const response = await api.request<T>(config); return response.data;
}
