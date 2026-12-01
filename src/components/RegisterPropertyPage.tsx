import React, { useState } from 'react';
import { Building2, Upload, Sparkles, CheckCircle2, ArrowRight, Globe, Lock } from 'lucide-react';
import { api, setAuthSession, uploadFile } from '../api';
import { PortalLinksPanel } from './PortalLinksPanel';
import type { Property, User } from '../types';

interface RegisterPropertyPageProps {
  onRegistered: (property: Property) => void;
  onNavigate: (path: string) => void;
}

export const RegisterPropertyPage: React.FC<RegisterPropertyPageProps> = ({ onRegistered, onNavigate }) => {
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [propertyType, setPropertyType] = useState<'condo' | 'dorm'>('dorm');
  const [location, setLocation] = useState('');
  const [address, setAddress] = useState('');
  const [customDomain, setCustomDomain] = useState('');
  const [logoUrl, setLogoUrl] = useState('/images/logo-sukhumvit.svg');
  const [primaryColor, setPrimaryColor] = useState('#0F766E');
  const [secondaryColor, setSecondaryColor] = useState('#D97706');
  const [mode, setMode] = useState<'light' | 'dark'>('light');

  // Super Admin Account
  const [adminName, setAdminName] = useState('');
  const [adminEmail, setAdminEmail] = useState('');
  const [adminPhone, setAdminPhone] = useState('');
  const [adminPassword, setAdminPassword] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdProp, setCreatedProp] = useState<Property | null>(null);

  const handleNameChange = (val: string) => {
    setName(val);
    if (!slug) {
      const auto = val
        .toLowerCase()
        .replace(/[^a-z0-9\s-]/g, '')
        .trim()
        .replace(/\s+/g, '-');
      if (auto) setSlug(auto);
    }
  };

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const uploaded = await uploadFile(file);
    setLogoUrl(uploaded.url);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const res = await api<{ property: Property; user: User; token: string }>('/api/properties/register', {
        method: 'POST',
        body: JSON.stringify({
          name,
          slug,
          property_type: propertyType,
          location,
          address,
          custom_domain: customDomain,
          logoUrl,
          primaryColor,
          secondaryColor,
          mode,
          admin_name: adminName,
          admin_email: adminEmail,
          admin_phone: adminPhone,
          admin_password: adminPassword,
        }),
      });
      setAuthSession({
        token: res.token,
        user: res.user,
        propertyId: res.property.id,
        role: 'admin',
      });
      setCreatedProp(res.property);
      onRegistered(res.property);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ไม่สามารถลงทะเบียนโครงการได้');
    } finally {
      setSubmitting(false);
    }
  };

  if (createdProp) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-10">
        <div className="bg-white rounded-3xl border border-slate-200 p-8 shadow-xl space-y-6 text-center">
          <div className="w-16 h-16 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-9 h-9" />
          </div>
          <div className="space-y-1">
            <h1 className="text-2xl font-extrabold text-slate-900">เปิดโครงการ {createdProp.name} สำเร็จ!</h1>
            <p className="text-sm text-slate-500">ระบบสร้างพื้นที่ Multi-Tenant และบัญชี Super Admin ให้คุณเรียบร้อยแล้ว</p>
          </div>

          <PortalLinksPanel property={createdProp} />

          <button
            onClick={() => onNavigate(`/p/${createdProp.slug}/admin`)}
            className="w-full py-3.5 rounded-2xl text-white font-extrabold text-sm shadow-lg flex items-center justify-center gap-2 cursor-pointer"
            style={{ backgroundColor: createdProp.theme_config.primaryColor }}
          >
            เข้าสู่หน้าจัดการโครงการ (Admin Portal) <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto px-4 py-8">
      <div className="bg-white rounded-3xl border border-slate-200 shadow-lg overflow-hidden">
        <div className="p-6 sm:p-8 text-white" style={{ background: `linear-gradient(135deg, ${primaryColor} 0%, #0f172a 100%)` }}>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 text-xs font-bold mb-2">
            <Sparkles className="w-3.5 h-3.5 text-amber-300" /> B2B Property Onboarding
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold">ลงทะเบียนเปิดโครงการ / หอพักใหม่</h1>
          <p className="text-sm text-white/80 mt-1">
            สร้างเว็บและระบบบริหารลูกบ้านแบบ White-Label ภายใต้ชื่อและโลโก้ของโครงการคุณเองใน 1 นาที
          </p>
        </div>

        <form onSubmit={handleSubmit} className="p-6 sm:p-8 space-y-6">
          {error && (
            <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm font-semibold">
              {error}
            </div>
          )}

          {/* Section 1: Property Info & Slug */}
          <div className="space-y-4">
            <h2 className="font-extrabold text-slate-900 flex items-center gap-2">
              <Building2 className="w-5 h-5 text-teal-700" /> 1. ข้อมูลโครงการ & URL ประจำหอพัก
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">ชื่อโครงการ / หอพัก *</label>
                <input
                  required
                  type="text"
                  value={name}
                  onChange={(e) => handleNameChange(e.target.value)}
                  placeholder="เช่น Happy Residence อารีย์"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">URL Slug (ภาษาอังกฤษ/ตัวเลข/ขีดกลาง) *</label>
                <div className="flex items-center rounded-xl border border-slate-300 overflow-hidden">
                  <span className="px-3 py-2.5 bg-slate-100 text-xs text-slate-500 font-mono">/p/</span>
                  <input
                    required
                    type="text"
                    value={slug}
                    onChange={(e) => setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-'))}
                    placeholder="happy-ari"
                    className="flex-1 px-3 py-2.5 text-sm font-mono focus:outline-none"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">ประเภทที่พัก</label>
                <select
                  value={propertyType}
                  onChange={(e) => setPropertyType(e.target.value as 'condo' | 'dorm')}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
                >
                  <option value="dorm">หอพัก / อพาร์ตเมนต์</option>
                  <option value="condo">คอนโดมิเนียม</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">ทำเล / ย่าน *</label>
                <input
                  required
                  type="text"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="เช่น อารีย์ / พหลโยธิน"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-bold text-slate-600 mb-1">ที่อยู่โครงการ</label>
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="บ้านเลขที่ ซอย ถนน..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
                />
              </div>
            </div>
          </div>

          {/* Section 2: White-Label Branding */}
          <div className="space-y-4 pt-4 border-t border-slate-200">
            <h2 className="font-extrabold text-slate-900 flex items-center gap-2">
              <Globe className="w-5 h-5 text-teal-700" /> 2. ตั้งค่าแบรนด์ (White-Label & Theme)
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="p-3.5 rounded-2xl border border-slate-200 flex items-center gap-3">
                <img src={logoUrl} alt="Logo" className="w-12 h-12 rounded-xl object-cover border" />
                <label className="px-3 py-1.5 rounded-xl border border-slate-300 text-xs font-bold cursor-pointer hover:bg-slate-50">
                  <Upload className="w-3.5 h-3.5 inline mr-1" /> โลโก้
                  <input type="file" accept="image/*" onChange={handleLogoUpload} className="hidden" />
                </label>
              </div>
              <div className="p-3.5 rounded-2xl border border-slate-200 flex items-center gap-3">
                <input type="color" value={primaryColor} onChange={(e) => setPrimaryColor(e.target.value)} className="w-10 h-10 rounded cursor-pointer" />
                <div>
                  <p className="text-xs font-bold">สีหลัก (Primary)</p>
                  <p className="text-[11px] font-mono text-slate-500">{primaryColor}</p>
                </div>
              </div>
              <div className="p-3.5 rounded-2xl border border-slate-200 flex items-center gap-3">
                <input type="color" value={secondaryColor} onChange={(e) => setSecondaryColor(e.target.value)} className="w-10 h-10 rounded cursor-pointer" />
                <div>
                  <p className="text-xs font-bold">สีรอง (Secondary)</p>
                  <p className="text-[11px] font-mono text-slate-500">{secondaryColor}</p>
                </div>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">โหมดเริ่มต้น</label>
                <select
                  value={mode}
                  onChange={(e) => setMode(e.target.value as 'light' | 'dark')}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
                >
                  <option value="light">Light Mode</option>
                  <option value="dark">Dark Mode</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">Custom Domain (แพ็กเกจพรีเมียม — ไม่บังคับ)</label>
                <input
                  type="text"
                  value={customDomain}
                  onChange={(e) => setCustomDomain(e.target.value)}
                  placeholder="เช่น www.happydorm.com"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
                />
              </div>
            </div>
          </div>

          {/* Section 3: Super Admin Account */}
          <div className="space-y-4 pt-4 border-t border-slate-200">
            <h2 className="font-extrabold text-slate-900 flex items-center gap-2">
              <Lock className="w-5 h-5 text-teal-700" /> 3. สร้างบัญชี Super Admin ของโครงการ
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">ชื่อผู้ดูแล / เจ้าของโครงการ *</label>
                <input
                  required
                  type="text"
                  value={adminName}
                  onChange={(e) => setAdminName(e.target.value)}
                  placeholder="เช่น คุณสมศักดิ์ ใจดี"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">อีเมลสำหรับเข้าสู่ระบบ Admin *</label>
                <input
                  required
                  type="email"
                  value={adminEmail}
                  onChange={(e) => setAdminEmail(e.target.value)}
                  placeholder="owner@happydorm.com"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">เบอร์โทรติดต่อ</label>
                <input
                  type="tel"
                  value={adminPhone}
                  onChange={(e) => setAdminPhone(e.target.value)}
                  placeholder="081-234-5678"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">รหัสผ่าน *</label>
                <input
                  required
                  minLength={6}
                  type="password"
                  value={adminPassword}
                  onChange={(e) => setAdminPassword(e.target.value)}
                  placeholder="อย่างน้อย 6 ตัวอักษร"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
                />
              </div>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-3.5 rounded-2xl text-white font-extrabold text-base shadow-lg cursor-pointer disabled:opacity-50"
            style={{ backgroundColor: primaryColor }}
          >
            {submitting ? 'กำลังสร้างโครงการ...' : 'สร้างโครงการและเข้าสู่ระบบ Admin ทันที'}
          </button>
        </form>
      </div>
    </div>
  );
};
