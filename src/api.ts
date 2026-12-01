import type { AuthSession, UserRole } from './types';

export function getAuthSession(propertyId: string, role: UserRole): AuthSession | null {
  try {
    const raw = localStorage.getItem(`baba_auth_${propertyId}_${role}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AuthSession;
    if (!parsed?.token || parsed.propertyId !== propertyId || parsed.role !== role) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function setAuthSession(session: AuthSession) {
  localStorage.setItem(`baba_auth_${session.propertyId}_${session.role}`, JSON.stringify(session));
}

export function clearAuthSession(propertyId: string, role: UserRole) {
  localStorage.removeItem(`baba_auth_${propertyId}_${role}`);
}

export async function api<T>(
  path: string,
  options?: RequestInit & { token?: string }
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options?.headers as Record<string, string>) || {}),
  };
  if (options?.token) {
    headers['Authorization'] = `Bearer ${options.token}`;
  }
  const res = await fetch(path, {
    ...options,
    headers,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export async function uploadFile(file: File): Promise<{ url: string; mimetype: string; originalname: string }> {
  const formData = new FormData();
  formData.append('file', file);
  const res = await fetch('/api/upload', {
    method: 'POST',
    body: formData,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'อัปโหลดไฟล์ไม่สำเร็จ');
  }
  return data;
}
