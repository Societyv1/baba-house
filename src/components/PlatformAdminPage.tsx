import React, { useEffect, useState } from 'react';
import { ShieldAlert, Lock, Power, ExternalLink, Search, Building2, CheckCircle2, Ban, LogOut } from 'lucide-react';
import { api } from '../api';
import type { Property } from '../types';

interface PlatformProperty extends Property {
  subscription_status: 'active' | 'suspended';
  suspended_reason: string;
  admin_name: string;
  admin_email: string;
  admin_phone: string;
  room_count: number;
  listing_count: number;
  created_at: string;
}

const STORAGE_KEY = 'baba_platform_admin_token';

export const PlatformAdminPage: React.FC = () => {
  const [token, setToken] = useState<string>(() => localStorage.getItem(STORAGE_KEY) || '');
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState<string | null>(null);
  const [loggingIn, setLoggingIn] = useState(false);

  const [properties, setProperties] = useState<PlatformProperty[]>([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState('');
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState<string | null>(null);

  const loadProperties = async (authToken: string) => {
    setLoading(true);
    try {
      const data = await api<PlatformProperty[]>('/api/platform-admin/properties', { token: authToken });
      setProperties(data);
    } catch {
      localStorage.removeItem(STORAGE_KEY);
      setToken('');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (token) {
      loadProperties(token);
    }
  }, [token]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoggingIn(true);
    setLoginError(null);
    try {
      const res = await api<{ ok: boolean; token: string }>('/api/platform-admin/login', {
        method: 'POST',
        body: JSON.stringify({ password }),
      });
      localStorage.setItem(STORAGE_KEY, res.token);
      setToken(res.token);
      setPassword('');
    } catch (err) {
      setLoginError(err instanceof Error ? err.message : 'เข้าสู่ระบบไม่สำเร็จ');
    } finally {
      setLoggingIn(false);
    }
  };

  const toggleStatus = async (prop: PlatformProperty) => {
    const nextStatus = prop.subscription_status === 'active' ? 'suspended' : 'active';
    const reason = reasons[prop.id] || prop.suspended_reason || 'ค้างชำระค่าบริการแพลตฟอร์ม BABA HOUSE';
    await api(`/api/platform-admin/properties/${prop.id}/status`, {
      method: 'PATCH',
      token,
      body: JSON.stringify({
        subscription_status: nextStatus,
        suspended_reason: reason,
      }),
    });
    setFeedback(
      nextStatus === 'suspended'
        ? `ปิดการใช้งาน URL /p/${prop.slug} เรียบร้อยแล้ว`
        : `เปิดใช้งาน URL /p/${prop.slug} อีกครั้งแล้ว`
    );
    loadProperties(token);
  };

  const handleLogout = () => {
    localStorage.removeItem(STORAGE_KEY);
    setToken('');
    setProperties([]);
  };

  if (!token) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-4">
        <div className="max-w-md w-full rounded-3xl bg-slate-900 border border-slate-800 p-8 shadow-2xl space-y-5">
          <div className="w-14 h-14 rounded-2xl bg-amber-500/20 text-amber-400 flex items-center justify-center mx-auto">
            <ShieldAlert className="w-8 h-8" />
          </div>
          <div className="text-center space-y-1">
            <p className="text-xs font-mono text-amber-400 uppercase tracking-widest">BABA HOUSE Platform Control</p>
            <h1 className="text-2xl font-extrabold">Super Admin (/ADMINBABA)</h1>
            <p className="text-xs text-slate-400">เฉพาะเจ้าของแพลตฟอร์มสำหรับตรวจสอบและเปิด-ปิด URL ของลูกค้า</p>
          </div>

          {loginError && (
            <div className="p-3 rounded-xl bg-rose-950/60 border border-rose-700 text-rose-200 text-xs font-semibold flex items-center gap-2">
              <Lock className="w-4 h-4 shrink-0" /> {loginError}
            </div>
          )}

          <form onSubmit={handleLogin} className="space-y-3">
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">รหัสผ่าน Platform Super Admin</label>
              <input
                required
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="กรอกรหัสผ่าน Super Admin..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-800 border border-slate-700 text-white text-sm focus:outline-none focus:border-amber-400"
              />
            </div>
            <button
              type="submit"
              disabled={loggingIn}
              className="w-full py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold text-sm cursor-pointer disabled:opacity-50"
            >
              {loggingIn ? 'กำลังตรวจสอบ...' : 'เข้าสู่ระบบ Super Admin'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  const filtered = properties.filter(
    (p) =>
      p.name.toLowerCase().includes(search.toLowerCase()) ||
      p.slug.toLowerCase().includes(search.toLowerCase()) ||
      p.admin_email.toLowerCase().includes(search.toLowerCase())
  );

  const activeCount = properties.filter((p) => p.subscription_status === 'active').length;
  const suspendedCount = properties.filter((p) => p.subscription_status === 'suspended').length;

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 p-4 sm:p-8">
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Top Bar */}
        <div className="rounded-3xl bg-slate-900 border border-slate-800 p-6 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs font-mono text-amber-400 uppercase tracking-wider">BABA HOUSE • Platform Owner Console</p>
            <h1 className="text-2xl font-extrabold mt-0.5">จัดการผู้เช่าแพลตฟอร์ม & ระงับ URL (/ADMINBABA)</h1>
          </div>
          <div className="flex items-center gap-3">
            <span className="px-3 py-1.5 rounded-xl bg-emerald-500/15 text-emerald-300 text-xs font-bold">
              ใช้งานปกติ: {activeCount} เว็บ
            </span>
            <span className="px-3 py-1.5 rounded-xl bg-rose-500/15 text-rose-300 text-xs font-bold">
              ถูกปิดชั่วคราว: {suspendedCount} เว็บ
            </span>
            <button
              onClick={handleLogout}
              className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <LogOut className="w-4 h-4" /> ออกจากระบบ
            </button>
          </div>
        </div>

        {feedback && (
          <div className="p-3.5 rounded-2xl bg-amber-500/15 border border-amber-500/40 text-amber-200 text-sm font-semibold flex items-center justify-between">
            <span>{feedback}</span>
            <button onClick={() => setFeedback(null)} className="text-xs underline cursor-pointer">
              ปิด
            </button>
          </div>
        )}

        {/* Search */}
        <div className="flex items-center gap-2 px-4 py-3 rounded-2xl bg-slate-900 border border-slate-800">
          <Search className="w-4 h-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="ค้นหาชื่อโครงการ, slug, หรืออีเมลเจ้าของหอพัก..."
            className="w-full bg-transparent text-sm focus:outline-none"
          />
        </div>

        {/* Properties List */}
        {loading ? (
          <div className="h-48 rounded-3xl bg-slate-900 animate-pulse" />
        ) : (
          <div className="space-y-4">
            {filtered.map((p) => {
              const isSuspended = p.subscription_status === 'suspended';
              const baseUrl = `${window.location.origin}/p/${p.slug}`;
              return (
                <div
                  key={p.id}
                  className={`rounded-3xl border p-5 transition ${
                    isSuspended ? 'bg-rose-950/20 border-rose-800/60' : 'bg-slate-900 border-slate-800'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="flex items-start gap-4">
                      <img
                        src={p.theme_config?.logoUrl || '/images/logo-sukhumvit.svg'}
                        alt={p.name}
                        className="w-14 h-14 rounded-2xl object-cover bg-white p-1 shrink-0"
                      />
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className="text-lg font-extrabold">{p.name}</h2>
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold flex items-center gap-1 ${
                              isSuspended ? 'bg-rose-500/20 text-rose-300' : 'bg-emerald-500/20 text-emerald-300'
                            }`}
                          >
                            {isSuspended ? <Ban className="w-3 h-3" /> : <CheckCircle2 className="w-3 h-3" />}
                            {isSuspended ? 'ระงับ URL อยู่ (Suspended)' : 'เปิดใช้งานปกติ (Active)'}
                          </span>
                        </div>
                        <p className="text-xs text-slate-400">
                          <Building2 className="w-3.5 h-3.5 inline mr-1" />
                          Slug: <code className="text-amber-300 font-mono">/p/{p.slug}</code> • ห้อง: {p.room_count} • ประกาศ: {p.listing_count}
                          {p.custom_domain ? ` • Domain: ${p.custom_domain}` : ''}
                        </p>
                        <p className="text-xs text-slate-400">
                          เจ้าของ/แอดมิน: {p.admin_name} ({p.admin_email} {p.admin_phone ? `/ ${p.admin_phone}` : ''})
                        </p>
                        <div className="flex flex-wrap gap-2 pt-1 text-[11px]">
                          <a href={baseUrl} target="_blank" rel="noreferrer" className="text-teal-400 hover:underline flex items-center gap-1">
                            เปิดหน้าโครงการ <ExternalLink className="w-3 h-3" />
                          </a>
                          <a href={`${baseUrl}/admin`} target="_blank" rel="noreferrer" className="text-sky-400 hover:underline flex items-center gap-1">
                            เปิดหน้า Admin <ExternalLink className="w-3 h-3" />
                          </a>
                          <a href={`${baseUrl}/resident`} target="_blank" rel="noreferrer" className="text-slate-300 hover:underline flex items-center gap-1">
                            หน้าลูกบ้าน <ExternalLink className="w-3 h-3" />
                          </a>
                        </div>
                      </div>
                    </div>

                    {/* Suspend / Activate Controls */}
                    <div className="flex flex-col sm:items-end gap-2 w-full sm:w-auto">
                      <input
                        type="text"
                        value={reasons[p.id] ?? p.suspended_reason ?? ''}
                        onChange={(e) => setReasons((prev) => ({ ...prev, [p.id]: e.target.value }))}
                        placeholder="เหตุผลการระงับ (เช่น ค้างชำระค่าเช่าเดือน ธ.ค.)"
                        className="w-full sm:w-72 px-3 py-2 rounded-xl bg-slate-800 border border-slate-700 text-xs text-slate-200"
                      />
                      <button
                        onClick={() => toggleStatus(p)}
                        className={`px-4 py-2.5 rounded-xl text-xs font-extrabold flex items-center justify-center gap-2 cursor-pointer shadow ${
                          isSuspended
                            ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                            : 'bg-rose-600 hover:bg-rose-500 text-white'
                        }`}
                      >
                        <Power className="w-4 h-4" />
                        {isSuspended ? 'เปิดใช้งาน URL อีกครั้ง (Activate)' : 'ปิด URL ชั่วคราว (Suspend)'}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
