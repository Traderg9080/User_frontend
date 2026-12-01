import { api } from "@/services/api-client";

export type PassportField = {
  id: string;
  label: string;
  key: string;
  type: "text" | "textarea" | "email" | "number" | "date" | "select" | "radio" | "checkbox" | "file";
  required: boolean;
  placeholder: string | null;
  options: string[];
  order: number;
  active: boolean;
  imageUrl: string | null;
};
export type PassportAnswers = Record<string, string | string[] | number | boolean | null>;
export type PassportRecord = {
  id?: string;
  status?: string;
  name?: string;
  email?: string;
  experience?: string | null;
  markets?: string[] | null;
  style?: string | null;
  riskProfile?: string | null;
  createdAt?: string;
  updatedAt?: string;
};
export type PassportSubmission = { id: string; answers: PassportAnswers; submittedAt: string };
type FieldsResponse = { success: boolean; data: { fields: PassportField[] } };
type MeResponse = { success: boolean; data: { passport: PassportRecord | null; submission: PassportSubmission | null } };
export async function getPassportFields() {
  const response = await api.get<FieldsResponse>("/user/trader-passport/fields");
  return response.data.data.fields;
}
export async function getMyPassport() {
  const response = await api.get<MeResponse>("/user/trader-passport/me");
  return response.data.data;
}
export async function uploadPassportFile(file: File) {
  const form = new FormData();
  form.append("file", file);
  // Do not set Content-Type: Axios/browser must add the multipart boundary.
  const response = await api.post<{ success: boolean; data: { url: string; key: string; originalName: string; size: number } }>("/user/trader-passport/uploads", form, {
    headers: { "Content-Type": undefined },
  });
  return response.data.data;
}
export async function submitPassport(answers: PassportAnswers) {
  const response = await api.post<{ success: boolean; message: string; data: { submission: PassportSubmission; passport: PassportRecord } }>("/user/trader-passport/submissions", { answers });
  return response.data.data;
}
