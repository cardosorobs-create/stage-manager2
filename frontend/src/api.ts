import { storage } from "@/src/utils/storage";
import { uploadForm, LocalFile } from "@/src/utils/upload";

export const BASE = process.env.EXPO_PUBLIC_BACKEND_URL;
export const TOKEN_KEY = "auth_token";

let token: string | null = null;
let onUnauthorized: () => void = () => {};

export function setToken(t: string | null) {
  token = t;
}
export function getToken() {
  return token;
}
export function setUnauthorizedHandler(fn: () => void) {
  onUnauthorized = fn;
}

export async function api<T = any>(path: string, method = "GET", body?: unknown): Promise<T> {
  const res = await fetch(`${BASE}/api${path}`, {
    method,
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (res.status === 401 && token) {
    await storage.secureRemove(TOKEN_KEY);
    token = null;
    onUnauthorized();
  }
  if (!res.ok) {
    let msg = `Erro ${res.status}`;
    try {
      const j = await res.json();
      msg = typeof j.detail === "string" ? j.detail : msg;
    } catch {}
    throw new Error(msg);
  }
  return res.json();
}

export async function uploadFile(file: LocalFile): Promise<{ path: string; name: string; mime: string }> {
  const res = await uploadForm(`${BASE}/api/upload`, {
    headers: { Authorization: `Bearer ${token}` },
    files: { file },
  });
  if (!res.ok) throw new Error(res.status === 402 ? "Sem créditos de armazenamento" : "Falha no upload");
  return res.json();
}

export function fileUrl(path: string) {
  return `${BASE}/api/files/${path}?token=${token}`;
}
