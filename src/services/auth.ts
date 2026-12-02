import { api } from "@/services/api-client";

export type User = { id: string; name: string; email: string; phone?: string | null; country?: string | null; status: string; planLabel?: string | null; credits?: number; emailVerified?: boolean };
type Envelope<T> = { success: boolean; message?: string; data: T };
const TOKEN_KEY = "twai_user_access_token";

export async function registerUser(input: { name: string; email: string; password: string }) {
  const r = await api.post<Envelope<{ user: User }>>("/user/auth/register", input);
  return r.data.data.user;
}

export async function loginUser(input: { email: string; password: string }) {
  const r = await api.post<Envelope<{ accessToken: string; user: User }>>("/user/auth/login", input);
  const { accessToken, user } = r.data.data;
  if (typeof window !== "undefined" && accessToken) {
    window.sessionStorage.setItem(TOKEN_KEY, accessToken);
    console.info("[TWAI auth] Login token saved for this browser tab", { tokenPresent: true, userId: user.id });
  } else {
    console.error("[TWAI auth] Login response did not contain an access token");
  }
  return { accessToken, user };
}

export async function getCurrentUser() {
  const r = await api.get<Envelope<{ user: User }>>("/user/auth/me");
  return r.data.data.user;
}

export async function logoutUser() {
  try {
    await api.post("/user/auth/logout");
  } finally {
    if (typeof window !== "undefined") {
      window.sessionStorage.removeItem(TOKEN_KEY);
      console.info("[TWAI auth] Local session token cleared");
    }
  }
}
