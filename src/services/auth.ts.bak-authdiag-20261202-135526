import { api } from "@/services/api-client";
export type User = { id: string; name: string; email: string; phone?: string | null; country?: string | null; status: string; planLabel?: string | null; credits?: number; emailVerified?: boolean };
type Envelope<T> = { success: boolean; message?: string; data: T };
export async function registerUser(input: { name: string; email: string; password: string }) {
  const r = await api.post<Envelope<{ user: User }>>("/user/auth/register", input); return r.data.data.user;
}
export async function loginUser(input: { email: string; password: string }) {
  const r = await api.post<Envelope<{ accessToken: string; user: User }>>("/user/auth/login", input); return r.data.data;
}
export async function getCurrentUser() {
  const r = await api.get<Envelope<{ user: User }>>("/user/auth/me"); return r.data.data.user;
}
export async function logoutUser() { await api.post("/user/auth/logout"); }
