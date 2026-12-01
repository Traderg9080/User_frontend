import { api } from "@/services/api-client";

export type UserProfile = {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  whatsappNumber: string | null;
  career: string | null;
  country: string | null;
  status: string;
  planLabel: string;
  credits: number;
  aiRequests: number;
  emailVerified: boolean;
  joinedAt: string;
  lastLoginAt: string | null;
  avatarUrl: string | null;
};

type ProfileEnvelope = { success: boolean; message?: string; data: { user: UserProfile } };
export type UpdateProfileInput = Partial<Pick<UserProfile, "name" | "phone" | "whatsappNumber" | "career" | "country">>;

export async function getUserProfile(): Promise<UserProfile> {
  const response = await api.get<ProfileEnvelope>("/user/profile");
  return response.data.data.user;
}
export async function updateUserProfile(input: UpdateProfileInput): Promise<UserProfile> {
  const response = await api.patch<ProfileEnvelope>("/user/profile", input);
  return response.data.data.user;
}
export async function uploadUserAvatar(file: File): Promise<UserProfile> {
  const form = new FormData();
  form.append("file", file);
  const response = await api.post<ProfileEnvelope>("/user/profile/avatar", form, {
    // The shared Axios client defaults to JSON. Remove that header so the browser
    // generates multipart/form-data with the required boundary for Multer.
    headers: { "Content-Type": undefined },
    transformRequest: [(data, headers) => {
      headers.delete("Content-Type");
      return data;
    }],
  });
  return response.data.data.user;
}
