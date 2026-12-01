import React, { useState } from 'react';
import { Lock, ShieldCheck, Wrench } from 'lucide-react';
import { api, setAuthSession } from '../api';
import type { AuthSession, Property, User } from '../types';

interface RoleLoginGateProps {
  property: Property;
  role: 'admin' | 'technician';
  onAuthenticated: (session: AuthSession) => void;
}

export const RoleLoginGate: React.FC<RoleLoginGateProps> = ({ property, role, onAuthenticated }) => {
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await api<{ ok: boolean; token: string; user: User }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          property_id: property.id,
          role,
          identifier,
          password,
        }),
      });
      const session: AuthSession = {
        token: res.token,
        user: res.user,
        propertyId: property.id,
        role,
      };
      setAuthSession(session);
      onAuthenticated(session);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'เข้าสู่ระบบไม่สำเร็จ');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-md mx-auto px-4 py-12">
      <div className="rounded-3xl border p-6 sm:p-8 shadow-xl card-surface space-y-5">
        <div
          className="w-14 h-14 rounded-2xl text-white flex items-center justify-center mx-auto shadow"
          style={{ backgroundColor: 'var(--brand-primary)' }}
        >
          {role === 'admin' ? <ShieldCheck className="w-7 h-7" /> : <Wrench className="w-7 h-7" />}
        </div>

        <div className="text-center space-y-1">
          <p className="text-xs font-bold brand-text">{property.name}</p>
          <h1 className="text-xl font-extrabold">
            {role === 'admin' ? 'เข้าสู่ระบบเจ้าของโครงการ / นิติฯ' : 'เข้าสู่ระบบช่างซ่อมบำรุง'}
          </h1>
          <p className="text-xs opacity-70">
            กรุณาเข้าสู่ระบบด้วยบัญชี {role === 'admin' ? 'Admin' : 'Technician'} ของโครงการนี้เท่านั้น
          </p>
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-center gap-2">
            <Lock className="w-4 h-4 shrink-0" /> {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <label className="block text-xs font-semibold mb-1">อีเมล หรือ เบอร์โทรศัพท์ *</label>
            <input
              required
              type="text"
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              placeholder={role === 'admin' ? 'admin@yourproperty.com' : 'tech@yourproperty.com'}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-transparent text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">รหัสผ่าน *</label>
            <input
              required
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-transparent text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 rounded-xl text-white font-extrabold text-sm shadow cursor-pointer disabled:opacity-50"
            style={{ backgroundColor: 'var(--brand-primary)' }}
          >
            {loading ? 'กำลังตรวจสอบสิทธิ์...' : 'เข้าสู่ระบบ'}
          </button>
        </form>
      </div>
    </div>
  );
};
