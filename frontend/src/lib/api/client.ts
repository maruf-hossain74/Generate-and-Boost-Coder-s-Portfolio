import axios, { AxiosError } from "axios";
import type { AxiosResponse } from "axios";
import type { Envelope } from "@/lib/api/types";

let getTokenFn: (() => Promise<string | null>) | null = null;

export function setGetTokenFn(fn: () => Promise<string | null>): void {
  getTokenFn = fn;
}

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || "/api",
});

api.interceptors.request.use(async (config) => {
  if (getTokenFn) {
    const token = await getTokenFn();
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
  }
  return config;
});

api.interceptors.response.use(
  (response: AxiosResponse) => {
    const body = response.data as Envelope<unknown> | unknown;
    if (
      body &&
      typeof body === "object" &&
      "success" in (body as Record<string, unknown>) &&
      "data" in (body as Record<string, unknown>)
    ) {
      const env = body as Envelope<unknown>;
      if (env.success) {
        response.data = env.data;
      }
    }
    return response;
  },
  (error: AxiosError) => {
    if (error.response?.status === 401 && !window.location.pathname.startsWith("/login")) {
      window.location.href = "/login";
    }
    return Promise.reject(error);
  }
);

export default api;
