import { useCallback, useState } from "react";
import { useFocusEffect } from "expo-router";
import { api } from "@/src/api";

export function useFetch<T = any>(path: string | null) {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const reload = useCallback(async () => {
    if (!path) return;
    try {
      setError(null);
      setData(await api<T>(path));
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [path]);
  useFocusEffect(
    useCallback(() => {
      reload();
    }, [reload]),
  );
  return { data, loading, error, reload, setData };
}

const pad = (n: number) => String(n).padStart(2, "0");
export const fmtDate = (iso: string) => {
  const d = new Date(iso);
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
};
export const fmtTime = (iso: string) => {
  const d = new Date(iso);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
export const fmtRange = (s: string, e: string) => `${fmtDate(s)} ${fmtTime(s)} → ${fmtDate(e) === fmtDate(s) ? "" : fmtDate(e) + " "}${fmtTime(e)}`;
export const dayKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export function parseLocal(date: string, time: string): Date | null {
  const m = date.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  const t = time.match(/^(\d{1,2}):(\d{2})$/);
  if (!m || !t) return null;
  const d = new Date(+m[3], +m[2] - 1, +m[1], +t[1], +t[2]);
  return isNaN(d.getTime()) ? null : d;
}
export const ROLE_LABEL: Record<string, string> = { admin: "Administrador", manager: "Gerente", collaborator: "Colaborador" };
