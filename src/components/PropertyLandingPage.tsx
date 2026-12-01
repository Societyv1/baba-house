import React, { useEffect, useState } from 'react';
import { User, Wrench, ShieldCheck, MapPin, Pin, ArrowRight, Maximize2, Building } from 'lucide-react';
import { api } from '../api';
import type { Listing, Property } from '../types';

interface PropertyLandingPageProps {
  property: Property;
  onNavigate: (path: string) => void;
}

export const PropertyLandingPage: React.FC<PropertyLandingPageProps> = ({ property, onNavigate }) => {
  const [listings, setListings] = useState<Listing[]>([]);
  const theme = property.theme_config;
  const isDark = theme.mode === 'dark';

  useEffect(() => {
    api<Listing[]>(`/api/listings?property_id=${property.id}`).then(setListings).catch(() => setListings([]));
  }, [property.id]);

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 space-y-8">
      {/* White-Label Hero */}
      <section
        className="rounded-3xl p-6 sm:p-10 text-white shadow-xl flex flex-col md:flex-row items-start md:items-center justify-between gap-6"
        style={{ background: `linear-gradient(135deg, ${theme.primaryColor} 0%, #0f172a 100%)` }}
      >
        <div className="flex items-start gap-4">
          <img
            src={theme.logoUrl}
            alt={property.name}
            className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl object-cover bg-white p-1 shadow-md shrink-0"
          />
          <div className="space-y-1.5">
            <span className="inline-block px-2.5 py-0.5 rounded-full bg-white/15 text-[11px] font-bold">
              {property.property_type === 'condo' ? 'คอนโดมิเนียม' : 'หอพัก / อพาร์ตเมนต์'}
            </span>
            <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight">{property.name}</h1>
            <p className="text-sm sm:text-base text-white/85">{property.tagline}</p>
            <p className="text-xs text-white/75 flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5" /> {property.address || property.location}
            </p>
          </div>
        </div>

        {property.custom_domain && (
          <div className="px-3.5 py-2 rounded-xl bg-white/10 border border-white/20 text-xs font-mono">
            🌐 {property.custom_domain}
          </div>
        )}
      </section>

      {/* Pinned Announcement */}
      {theme.enabledFeatures?.announcements !== false && property.pinned_announcement && (
        <div
          className={`rounded-2xl border p-4 flex items-start gap-3 ${
            isDark ? 'bg-amber-950/30 border-amber-700/50 text-amber-200' : 'bg-amber-50 border-amber-200 text-amber-950'
          }`}
        >
          <Pin className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
          <div className="text-sm leading-relaxed">
            <span className="font-bold mr-1">ประกาศจากโครงการ:</span>
            {property.pinned_announcement}
          </div>
        </div>
      )}

      {/* 3 Role Entry Portals */}
      <section className="space-y-3">
        <h2 className="text-lg font-extrabold">เลือกประตูเข้าใช้งานระบบของ {property.name}</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <button
            onClick={() => onNavigate(`/p/${property.slug}/resident`)}
            className="text-left rounded-2xl border p-5 card-surface hover:shadow-md transition group cursor-pointer space-y-3"
          >
            <div className="w-11 h-11 rounded-2xl text-white flex items-center justify-center" style={{ backgroundColor: theme.primaryColor }}>
              <User className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-extrabold text-base flex items-center justify-between">
                สำหรับลูกบ้าน (Resident)
                <ArrowRight className="w-4 h-4 opacity-50 group-hover:translate-x-1 transition" />
              </h3>
              <p className="text-xs opacity-75 mt-1">
                เข้าสู่ระบบด้วยเลขห้อง + อีเมล/เบอร์โทรที่อยู่ใน Whitelist และยืนยัน OTP
              </p>
            </div>
          </button>

          <button
            onClick={() => onNavigate(`/p/${property.slug}/tech`)}
            className="text-left rounded-2xl border p-5 card-surface hover:shadow-md transition group cursor-pointer space-y-3"
          >
            <div className="w-11 h-11 rounded-2xl text-white flex items-center justify-center" style={{ backgroundColor: theme.secondaryColor }}>
              <Wrench className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-extrabold text-base flex items-center justify-between">
                สำหรับช่างซ่อมบำรุง (Technician)
                <ArrowRight className="w-4 h-4 opacity-50 group-hover:translate-x-1 transition" />
              </h3>
              <p className="text-xs opacity-75 mt-1">
                ล็อกอินบัญชีช่างเพื่อกดเข้า-ออกเวร รับงานซ่อม และอัปโหลดรูปปิดงาน
              </p>
            </div>
          </button>

          <button
            onClick={() => onNavigate(`/p/${property.slug}/admin`)}
            className="text-left rounded-2xl border p-5 card-surface hover:shadow-md transition group cursor-pointer space-y-3"
          >
            <div className="w-11 h-11 rounded-2xl bg-slate-900 text-white flex items-center justify-center">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-extrabold text-base flex items-center justify-between">
                สำหรับนิติบุคคล / เจ้าของ (Admin)
                <ArrowRight className="w-4 h-4 opacity-50 group-hover:translate-x-1 transition" />
              </h3>
              <p className="text-xs opacity-75 mt-1">
                จัดการประกาศห้องว่าง อนุมัติสิทธิ์ลูกบ้าน ออกบิล พัสดุ และแต่ง UI แบบ No-Code
              </p>
            </div>
          </button>
        </div>
      </section>

      {/* Listings strictly scoped to this property */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-extrabold">ห้องว่างใน {property.name} ({listings.length})</h2>
          <button onClick={() => onNavigate('/')} className="text-xs font-bold brand-text hover:underline cursor-pointer">
            ดูห้องพักทั้งหมดใน Marketplace →
          </button>
        </div>

        {listings.length === 0 ? (
          <div className="rounded-2xl border p-8 text-center card-surface opacity-70 text-sm">
            <Building className="w-8 h-8 mx-auto mb-2 opacity-40" />
            ยังไม่มีประกาศห้องว่างในโครงการนี้
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {listings.map((l) => (
              <div key={l.id} className="rounded-2xl border overflow-hidden card-surface shadow-xs">
                <img src={l.images[0] || '/images/room-condo-1.jpg'} alt={l.title} className="w-full h-44 object-cover" />
                <div className="p-4 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold brand-text">{l.deal_type === 'rent' ? 'เช่ารายเดือน' : 'ขายขาด'}</span>
                    {l.promo_badge && <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-bold">{l.promo_badge}</span>}
                  </div>
                  <h3 className="font-bold text-sm line-clamp-2">{l.title}</h3>
                  <div className="flex items-center justify-between pt-2 border-t border-slate-200/50">
                    <span className="font-extrabold text-base brand-text">฿{l.price.toLocaleString()}</span>
                    <span className="text-xs opacity-70 flex items-center gap-1">
                      <Maximize2 className="w-3.5 h-3.5" /> {l.size_sqm} ตร.ม.
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
