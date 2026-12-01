import React, { useEffect, useState } from 'react';
import {
  Building2,
  Users,
  Receipt,
  Package,
  Palette,
  Plus,
  Check,
  XCircle,
  ArrowUp,
  ArrowDown,
  Upload,
  Eye,
  Trash2,
  Calendar,
  Sparkles,
  Sun,
  Moon,
  Link2,
  X,
} from 'lucide-react';
import { api, uploadFile } from '../api';
import { RoleLoginGate } from './RoleLoginGate';
import { PortalLinksPanel } from './PortalLinksPanel';
import type { AuthSession, Bill, Booking, Listing, Parcel, Property, Room, ThemeConfig } from '../types';

interface AdminPortalProps {
  activeProperty: Property;
  session: AuthSession | null;
  onAuthenticated: (session: AuthSession) => void;
  onPropertyUpdated: (prop: Property) => void;
  sseVersion: number;
}

interface AdminOverview {
  property: Property;
  listings: Listing[];
  rooms: Room[];
  bills: Bill[];
  parcels: Parcel[];
  bookings: Booking[];
}

type AdminTab = 'listings' | 'whitelist' | 'billing_parcels' | 'customizer' | 'bookings';

const MENU_LABELS: Record<'repairs' | 'parcels' | 'bills' | 'commonBooking', string> = {
  repairs: '🔧 แจ้งซ่อม & เวรช่าง',
  parcels: '📦 เช็กพัสดุรายห้อง',
  bills: '💳 บิลค่าเช่า & พร้อมเพย์',
  commonBooking: '📅 จองพื้นที่ส่วนกลาง',
};

export const AdminPortal: React.FC<AdminPortalProps> = ({ activeProperty, session, onAuthenticated, onPropertyUpdated, sseVersion }) => {
  const [tab, setTab] = useState<AdminTab>('customizer');
  const [showUrlsModal, setShowUrlsModal] = useState(false);
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const isAuthorized = Boolean(session?.token && session.propertyId === activeProperty.id && session.role === 'admin');

  // Listing Form
  const [lstTitle, setLstTitle] = useState('');
  const [lstType, setLstType] = useState<'condo' | 'dorm'>(activeProperty.property_type);
  const [lstDeal, setLstDeal] = useState<'rent' | 'sale'>('rent');
  const [lstPrice, setLstPrice] = useState('15000');
  const [lstSize, setLstSize] = useState('32');
  const [lstFloor, setLstFloor] = useState('8');
  const [lstPromo, setLstPromo] = useState('ฟรี Wi-Fi 6 เดือน');
  const [lstDesc, setLstDesc] = useState('');
  const [lstImage, setLstImage] = useState('/images/room-condo-1.jpg');

  // Whitelist Form
  const [wlRoom, setWlRoom] = useState('');
  const [wlName, setWlName] = useState('');
  const [wlEmail, setWlEmail] = useState('');
  const [wlPhone, setWlPhone] = useState('');
  const [wlRent, setWlRent] = useState('18000');
  const [wlCommon, setWlCommon] = useState(String(activeProperty.common_fee_default));

  // Meter -> Bill Form
  const [billRoomId, setBillRoomId] = useState('');
  const [billMonth, setBillMonth] = useState('2026-12');
  const [waterPrev, setWaterPrev] = useState('100');
  const [waterCurr, setWaterCurr] = useState('112');
  const [elecPrev, setElecPrev] = useState('500');
  const [elecCurr, setElecCurr] = useState('650');

  // Parcel Intake Form
  const [pclRoomId, setPclRoomId] = useState('');
  const [pclCarrier, setPclCarrier] = useState('Kerry Express');
  const [pclTracking, setPclTracking] = useState('');
  const [pclPhoto, setPclPhoto] = useState('/images/parcel-box.svg');

  // No-Code Customizer State
  const [nameDraft, setNameDraft] = useState(activeProperty.name);
  const [customDomainDraft, setCustomDomainDraft] = useState(activeProperty.custom_domain || '');
  const [themeDraft, setThemeDraft] = useState<ThemeConfig>(activeProperty.theme_config);
  const [pinnedDraft, setPinnedDraft] = useState(activeProperty.pinned_announcement);
  const [promptpayDraft, setPromptpayDraft] = useState(activeProperty.promptpay_id);
  const [waterRateDraft, setWaterRateDraft] = useState(String(activeProperty.water_rate));
  const [elecRateDraft, setElecRateDraft] = useState(String(activeProperty.electric_rate));

  // New Technician Form
  const [techName, setTechName] = useState('');
  const [techEmail, setTechEmail] = useState('');
  const [techPass, setTechPass] = useState('');
  const [techSpecialty, setTechSpecialty] = useState('งานช่างทั่วไป & แอร์');

  const loadOverview = async () => {
    if (!isAuthorized || !session) return;
    const data = await api<AdminOverview>(`/api/admin/overview?property_id=${activeProperty.id}`, {
      token: session.token,
    });
    setOverview(data);
    if (!billRoomId && data.rooms.length > 0) setBillRoomId(data.rooms[0].id);
    if (!pclRoomId && data.rooms.length > 0) setPclRoomId(data.rooms[0].id);
  };

  useEffect(() => {
    setNameDraft(activeProperty.name);
    setCustomDomainDraft(activeProperty.custom_domain || '');
    setThemeDraft(activeProperty.theme_config);
    setPinnedDraft(activeProperty.pinned_announcement);
    setPromptpayDraft(activeProperty.promptpay_id);
    setWaterRateDraft(String(activeProperty.water_rate));
    setElecRateDraft(String(activeProperty.electric_rate));
    setLstType(activeProperty.property_type);
    setWlCommon(String(activeProperty.common_fee_default));
    loadOverview();
  }, [activeProperty.id, session?.token, sseVersion]);

  if (!isAuthorized || !session) {
    return <RoleLoginGate property={activeProperty} role="admin" onAuthenticated={onAuthenticated} />;
  }

  const handleCreateListing = async (e: React.FormEvent) => {
    e.preventDefault();
    await api('/api/listings', {
      method: 'POST',
      token: session.token,
      body: JSON.stringify({
        property_id: activeProperty.id,
        title: lstTitle,
        type: lstType,
        deal_type: lstDeal,
        price: Number(lstPrice),
        size_sqm: Number(lstSize),
        floor: Number(lstFloor),
        promo_badge: lstPromo,
        description: lstDesc,
        amenities: ['Wi-Fi ความเร็วสูง', 'คีย์การ์ด + รปภ. 24 ชม.', 'เครื่องปรับอากาศ'],
        images: [lstImage],
      }),
    });
    setLstTitle('');
    setLstDesc('');
    setFeedback('เพิ่มประกาศห้องว่างเข้าสู่ Public Marketplace เรียบร้อยแล้ว');
    loadOverview();
  };

  const toggleListingPublish = async (l: Listing) => {
    await api(`/api/listings/${l.id}`, {
      method: 'PATCH',
      token: session.token,
      body: JSON.stringify({ is_published: l.is_published ? 0 : 1 }),
    });
    loadOverview();
  };

  const deleteListing = async (id: string) => {
    await api(`/api/listings/${id}`, { method: 'DELETE', token: session.token });
    loadOverview();
  };

  const handleAddWhitelist = async (e: React.FormEvent) => {
    e.preventDefault();
    await api('/api/admin/rooms/whitelist', {
      method: 'POST',
      token: session.token,
      body: JSON.stringify({
        property_id: activeProperty.id,
        room_number: wlRoom,
        tenant_name: wlName,
        tenant_email: wlEmail,
        tenant_phone: wlPhone,
        monthly_rent: Number(wlRent),
        common_fee: Number(wlCommon),
        auto_approve: true,
      }),
    });
    setWlRoom('');
    setWlName('');
    setWlEmail('');
    setWlPhone('');
    setFeedback('เพิ่มรายชื่อผู้เช่าและอนุมัติสิทธิ์เข้าห้องพักเรียบร้อยแล้ว');
    loadOverview();
  };

  const handleCreateTechnician = async (e: React.FormEvent) => {
    e.preventDefault();
    await api('/api/admin/technicians', {
      method: 'POST',
      token: session.token,
      body: JSON.stringify({
        name: techName,
        email: techEmail,
        password: techPass,
        specialty: techSpecialty,
      }),
    });
    setTechName('');
    setTechEmail('');
    setTechPass('');
    setFeedback('สร้างบัญชีช่างซ่อมบำรุงประจำโครงการเรียบร้อยแล้ว');
    loadOverview();
  };

  const updateWhitelistStatus = async (roomId: string, status: 'approved' | 'revoked') => {
    await api(`/api/admin/rooms/${roomId}/whitelist`, {
      method: 'PATCH',
      token: session.token,
      body: JSON.stringify({ whitelist_status: status }),
    });
    setFeedback(status === 'revoked' ? 'ตัดสิทธิ์การเข้าใช้งานของลูกบ้านทันทีแล้ว' : 'อนุมัติสิทธิ์ Whitelist ลูกบ้านแล้ว');
    loadOverview();
  };

  const handleCreateBill = async (e: React.FormEvent) => {
    e.preventDefault();
    await api('/api/admin/bills', {
      method: 'POST',
      token: session.token,
      body: JSON.stringify({
        property_id: activeProperty.id,
        room_id: billRoomId,
        billing_month: billMonth,
        water_prev: Number(waterPrev),
        water_curr: Number(waterCurr),
        electric_prev: Number(elecPrev),
        electric_curr: Number(elecCurr),
      }),
    });
    setFeedback('คำนวณมิเตอร์และออกบิลรายเดือนสำเร็จ พร้อมส่งแจ้งเตือนลูกบ้าน');
    loadOverview();
  };

  const reviewBill = async (billId: string, action: 'approve' | 'reject') => {
    await api(`/api/admin/bills/${billId}/review`, {
      method: 'PATCH',
      token: session.token,
      body: JSON.stringify({
        action,
        reject_reason: action === 'reject' ? 'ยอดโอนไม่ตรงหรือสลิปไม่ชัด กรุณาส่งใหม่' : '',
      }),
    });
    setFeedback(action === 'approve' ? 'อนุมัติสลิปชำระเงินแล้ว' : 'ปฏิเสธสลิปและแจ้งลูกบ้านแล้ว');
    loadOverview();
  };

  const handleCreateParcel = async (e: React.FormEvent) => {
    e.preventDefault();
    await api('/api/admin/parcels', {
      method: 'POST',
      token: session.token,
      body: JSON.stringify({
        property_id: activeProperty.id,
        room_id: pclRoomId,
        carrier: pclCarrier,
        tracking_no: pclTracking,
        photo_url: pclPhoto,
      }),
    });
    setPclTracking('');
    setFeedback('บันทึกพัสดุรายห้องพร้อมรูปถ่าย และแจ้งเตือนลูกบ้านแล้ว');
    loadOverview();
  };

  const markParcelPickedUp = async (id: string) => {
    await api(`/api/admin/parcels/${id}/pickup`, { method: 'PATCH', token: session.token });
    loadOverview();
  };

  const saveThemeCustomizer = async () => {
    const updated = await api<Property>(`/api/properties/${activeProperty.id}/theme`, {
      method: 'PATCH',
      token: session.token,
      body: JSON.stringify({
        name: nameDraft,
        custom_domain: customDomainDraft,
        theme_config: themeDraft,
        pinned_announcement: pinnedDraft,
        promptpay_id: promptpayDraft,
        water_rate: Number(waterRateDraft),
        electric_rate: Number(elecRateDraft),
      }),
    });
    onPropertyUpdated(updated);
    setFeedback('บันทึกการตั้งค่า White-Label & No-Code UI Customizer และอัปเดตทันทีแล้ว!');
  };

  const moveMenuOrder = (index: number, direction: -1 | 1) => {
    const nextOrder = [...themeDraft.menuOrder];
    const target = index + direction;
    if (target < 0 || target >= nextOrder.length) return;
    [nextOrder[index], nextOrder[target]] = [nextOrder[target], nextOrder[index]];
    setThemeDraft({ ...themeDraft, menuOrder: nextOrder });
  };

  const handleUploadImage = async (e: React.ChangeEvent<HTMLInputElement>, setter: (url: string) => void) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const uploaded = await uploadFile(file);
    setter(uploaded.url);
  };

  const selectedBillRoom = overview?.rooms.find((r) => r.id === billRoomId);
  const previewWaterCost = Math.max(0, Number(waterCurr) - Number(waterPrev)) * activeProperty.water_rate;
  const previewElecCost = Math.max(0, Number(elecCurr) - Number(elecPrev)) * activeProperty.electric_rate;
  const previewTotal =
    (selectedBillRoom?.monthly_rent || 0) +
    (selectedBillRoom?.common_fee || activeProperty.common_fee_default) +
    previewWaterCost +
    previewElecCost;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
      {/* Header */}
      <div className="rounded-3xl border p-6 card-surface shadow-sm flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs font-bold brand-text">
            <Sparkles className="w-4 h-4" /> B2B Owner / Admin Portal • Multi-Tenant ({activeProperty.id})
          </div>
          <div className="flex flex-wrap items-center gap-3 mt-0.5">
            <h1 className="text-2xl font-extrabold">{activeProperty.name}</h1>
            <button
              type="button"
              onClick={() => setShowUrlsModal(true)}
              className="px-3 py-1.5 rounded-xl border border-teal-600/40 bg-teal-50/70 hover:bg-teal-100 text-teal-800 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Link2 className="w-3.5 h-3.5" /> ดูลิงก์ & QR โครงการ
            </button>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {[
            { id: 'customizer', label: 'No-Code UI Customizer', icon: <Palette className="w-4 h-4" /> },
            { id: 'listings', label: 'ประกาศห้องว่าง', icon: <Building2 className="w-4 h-4" /> },
            { id: 'whitelist', label: 'สิทธิ์ลูกบ้าน (Whitelist)', icon: <Users className="w-4 h-4" /> },
            { id: 'billing_parcels', label: 'บิลมิเตอร์ & พัสดุ', icon: <Receipt className="w-4 h-4" /> },
            { id: 'bookings', label: 'นัดดูห้อง / แชต', icon: <Calendar className="w-4 h-4" /> },
          ].map((item) => (
            <button
              key={item.id}
              onClick={() => setTab(item.id as AdminTab)}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer transition ${
                tab === item.id ? 'text-white shadow' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
              style={tab === item.id ? { backgroundColor: 'var(--brand-primary)' } : undefined}
            >
              {item.icon} {item.label}
            </button>
          ))}
        </div>
      </div>

      {feedback && (
        <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm font-semibold flex items-center justify-between">
          <span>{feedback}</span>
          <button onClick={() => setFeedback(null)} className="text-xs underline cursor-pointer">
            ปิด
          </button>
        </div>
      )}

      {/* TAB 1: NO-CODE UI CUSTOMIZER */}
      {tab === 'customizer' && (
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
          <div className="lg:col-span-3 rounded-3xl border p-6 card-surface space-y-6">
            <div>
              <h2 className="text-lg font-extrabold">ปรับแต่งหน้าตาโครงการแบบ White-Label & No-Code</h2>
              <p className="text-xs opacity-70">แก้ไขชื่อโครงการ Custom Domain โลโก้ สี และเปิด-ปิดโมดูล บันทึกเข้า theme_config ทันที</p>
            </div>

            {/* Project Name & Custom Domain */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold mb-1">ชื่อโครงการ / หอพัก (แสดงบน Header)</label>
                <input
                  type="text"
                  value={nameDraft}
                  onChange={(e) => setNameDraft(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-transparent text-sm font-semibold"
                />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">Custom Domain (แพ็กเกจพรีเมียม)</label>
                <input
                  type="text"
                  value={customDomainDraft}
                  onChange={(e) => setCustomDomainDraft(e.target.value)}
                  placeholder="เช่น www.happydorm.com"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-transparent text-sm font-mono"
                />
              </div>
            </div>

            {/* Logo & Mode */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="p-4 rounded-2xl border border-slate-200/70 space-y-3">
                <p className="text-xs font-bold">โลโก้โครงการ (Logo)</p>
                <div className="flex items-center gap-3">
                  <img src={themeDraft.logoUrl} alt="Logo" className="w-14 h-14 rounded-2xl object-cover border" />
                  <label className="px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold cursor-pointer hover:opacity-80">
                    <Upload className="w-3.5 h-3.5 inline mr-1" /> อัปโหลดโลโก้
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => handleUploadImage(e, (url) => setThemeDraft({ ...themeDraft, logoUrl: url }))}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>

              <div className="p-4 rounded-2xl border border-slate-200/70 space-y-3">
                <p className="text-xs font-bold">โหมดหน้าจอ (Light / Dark Mode)</p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setThemeDraft({ ...themeDraft, mode: 'light' })}
                    className={`flex-1 py-2.5 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
                      themeDraft.mode === 'light' ? 'bg-amber-50 border-amber-400 text-amber-900' : 'opacity-60'
                    }`}
                  >
                    <Sun className="w-4 h-4" /> Light Mode
                  </button>
                  <button
                    type="button"
                    onClick={() => setThemeDraft({ ...themeDraft, mode: 'dark' })}
                    className={`flex-1 py-2.5 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
                      themeDraft.mode === 'dark' ? 'bg-slate-900 border-slate-700 text-white' : 'opacity-60'
                    }`}
                  >
                    <Moon className="w-4 h-4" /> Dark Mode
                  </button>
                </div>
              </div>
            </div>

            {/* CSS Variables Colors */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="p-4 rounded-2xl border border-slate-200/70 space-y-2">
                <label className="block text-xs font-bold">สีหลัก (Primary CSS Variable)</label>
                <div className="flex items-center gap-3">
                  <input
                    type="color"
                    value={themeDraft.primaryColor}
                    onChange={(e) => setThemeDraft({ ...themeDraft, primaryColor: e.target.value })}
                    className="w-12 h-10 rounded-lg cursor-pointer"
                  />
                  <input
                    type="text"
                    value={themeDraft.primaryColor}
                    onChange={(e) => setThemeDraft({ ...themeDraft, primaryColor: e.target.value })}
                    className="flex-1 px-3 py-2 rounded-xl border border-slate-300 bg-transparent text-xs font-mono"
                  />
                </div>
              </div>
              <div className="p-4 rounded-2xl border border-slate-200/70 space-y-2">
                <label className="block text-xs font-bold">สีรอง (Secondary CSS Variable)</label>
                <div className="flex items-center gap-3">
                  <input
                    type="color"
                    value={themeDraft.secondaryColor}
                    onChange={(e) => setThemeDraft({ ...themeDraft, secondaryColor: e.target.value })}
                    className="w-12 h-10 rounded-lg cursor-pointer"
                  />
                  <input
                    type="text"
                    value={themeDraft.secondaryColor}
                    onChange={(e) => setThemeDraft({ ...themeDraft, secondaryColor: e.target.value })}
                    className="flex-1 px-3 py-2 rounded-xl border border-slate-300 bg-transparent text-xs font-mono"
                  />
                </div>
              </div>
            </div>

            {/* Feature Toggles & Menu Reordering */}
            <div className="space-y-3">
              <p className="text-xs font-bold">เปิด-ปิดเมนูฟีเจอร์ & จัดลำดับเมนูหน้าแรกของลูกบ้าน</p>
              <div className="space-y-2">
                {themeDraft.menuOrder.map((menuKey, idx) => (
                  <div key={menuKey} className="p-3 rounded-xl border border-slate-200/70 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <span className="w-6 h-6 rounded-full bg-slate-200 text-slate-700 text-xs font-bold flex items-center justify-center">
                        {idx + 1}
                      </span>
                      <span className="text-sm font-bold">{MENU_LABELS[menuKey]}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => moveMenuOrder(idx, -1)}
                        disabled={idx === 0}
                        className="p-1.5 rounded-lg border border-slate-300 disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveMenuOrder(idx, 1)}
                        disabled={idx === themeDraft.menuOrder.length - 1}
                        className="p-1.5 rounded-lg border border-slate-300 disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <label className="flex items-center gap-1.5 text-xs font-semibold ml-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={themeDraft.enabledFeatures[menuKey]}
                          onChange={() =>
                            setThemeDraft({
                              ...themeDraft,
                              enabledFeatures: {
                                ...themeDraft.enabledFeatures,
                                [menuKey]: !themeDraft.enabledFeatures[menuKey],
                              },
                            })
                          }
                          className="w-4 h-4 accent-teal-600"
                        />
                        เปิดใช้
                      </label>
                    </div>
                  </div>
                ))}

                <label className="p-3 rounded-xl border border-slate-200/70 flex items-center justify-between cursor-pointer">
                  <span className="text-sm font-bold">📌 แสดงแถบประกาศสำคัญปักหมุดหน้าลูกบ้าน</span>
                  <input
                    type="checkbox"
                    checked={themeDraft.enabledFeatures.announcements}
                    onChange={() =>
                      setThemeDraft({
                        ...themeDraft,
                        enabledFeatures: {
                          ...themeDraft.enabledFeatures,
                          announcements: !themeDraft.enabledFeatures.announcements,
                        },
                      })
                    }
                    className="w-4 h-4 accent-teal-600"
                  />
                </label>
              </div>
            </div>

            {/* Announcement & Rates */}
            <div className="space-y-3">
              <label className="block text-xs font-bold">ข้อความประกาศสำคัญปักหมุด</label>
              <textarea
                rows={2}
                value={pinnedDraft}
                onChange={(e) => setPinnedDraft(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-transparent text-sm"
              />
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold mb-1">พร้อมเพย์โครงการ</label>
                  <input
                    type="text"
                    value={promptpayDraft}
                    onChange={(e) => setPromptpayDraft(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-transparent text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">ค่าน้ำ (บาท/หน่วย)</label>
                  <input
                    type="number"
                    value={waterRateDraft}
                    onChange={(e) => setWaterRateDraft(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-transparent text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">ค่าไฟ (บาท/หน่วย)</label>
                  <input
                    type="number"
                    value={elecRateDraft}
                    onChange={(e) => setElecRateDraft(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-transparent text-xs"
                  />
                </div>
              </div>
            </div>

            <button
              onClick={saveThemeCustomizer}
              className="w-full py-3 rounded-2xl text-white font-extrabold text-sm shadow-lg cursor-pointer"
              style={{ backgroundColor: themeDraft.primaryColor }}
            >
              บันทึกการปรับแต่ง No-Code UI และอัปเดตทันที
            </button>
          </div>

          {/* Live Mobile Preview */}
          <div className="lg:col-span-2">
            <div className="sticky top-24 rounded-3xl border-4 border-slate-800 overflow-hidden shadow-2xl">
              <div className={`p-5 space-y-4 min-h-[480px] ${themeDraft.mode === 'dark' ? 'bg-slate-950 text-white' : 'bg-slate-50 text-slate-900'}`}>
                <div className="flex items-center gap-3 pb-3 border-b border-slate-500/20">
                  <img src={themeDraft.logoUrl} alt="Logo preview" className="w-10 h-10 rounded-xl object-cover" />
                  <div>
                    <p className="font-extrabold text-sm">{nameDraft}</p>
                    <p className="text-[11px] opacity-70">ตัวอย่างหน้าจอลูกบ้าน (Live Preview)</p>
                  </div>
                </div>

                <div className="rounded-2xl p-4 text-white" style={{ backgroundColor: themeDraft.primaryColor }}>
                  <p className="text-[11px] opacity-80">ห้อง 1204</p>
                  <p className="font-extrabold text-lg">ยินดีต้อนรับกลับบ้าน</p>
                </div>

                {themeDraft.enabledFeatures.announcements && (
                  <div className="p-3 rounded-xl bg-amber-500/15 border border-amber-500/30 text-xs">
                    📌 {pinnedDraft || 'ไม่มีประกาศ'}
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2.5">
                  {themeDraft.menuOrder
                    .filter((k) => themeDraft.enabledFeatures[k])
                    .map((k) => (
                      <div
                        key={k}
                        className={`p-3 rounded-xl border text-xs font-bold ${
                          themeDraft.mode === 'dark' ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
                        }`}
                      >
                        <div className="w-2 h-2 rounded-full mb-2" style={{ backgroundColor: themeDraft.secondaryColor }} />
                        {MENU_LABELS[k]}
                      </div>
                    ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: LISTINGS MANAGEMENT */}
      {tab === 'listings' && overview && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form onSubmit={handleCreateListing} className="rounded-3xl border p-5 card-surface space-y-3">
            <h2 className="font-extrabold text-lg flex items-center gap-2">
              <Plus className="w-5 h-5 brand-text" /> ลงประกาศห้องว่างใหม่
            </h2>
            <input
              required
              type="text"
              value={lstTitle}
              onChange={(e) => setLstTitle(e.target.value)}
              placeholder="ชื่อประกาศ เช่น ห้อง Studio ชั้น 8 วิวสระ"
              className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-transparent text-sm"
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                value={lstType}
                onChange={(e) => setLstType(e.target.value as 'condo' | 'dorm')}
                className="px-3 py-2 rounded-xl border border-slate-300 bg-transparent text-xs"
              >
                <option value="condo" className="text-slate-900">คอนโด</option>
                <option value="dorm" className="text-slate-900">หอพัก</option>
              </select>
              <select
                value={lstDeal}
                onChange={(e) => setLstDeal(e.target.value as 'rent' | 'sale')}
                className="px-3 py-2 rounded-xl border border-slate-300 bg-transparent text-xs"
              >
                <option value="rent" className="text-slate-900">ให้เช่า</option>
                <option value="sale" className="text-slate-900">ขาย</option>
              </select>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <input
                type="number"
                value={lstPrice}
                onChange={(e) => setLstPrice(e.target.value)}
                placeholder="ราคา"
                className="px-3 py-2 rounded-xl border border-slate-300 bg-transparent text-xs"
              />
              <input
                type="number"
                value={lstSize}
                onChange={(e) => setLstSize(e.target.value)}
                placeholder="ตร.ม."
                className="px-3 py-2 rounded-xl border border-slate-300 bg-transparent text-xs"
              />
              <input
                type="number"
                value={lstFloor}
                onChange={(e) => setLstFloor(e.target.value)}
                placeholder="ชั้น"
                className="px-3 py-2 rounded-xl border border-slate-300 bg-transparent text-xs"
              />
            </div>
            <input
              type="text"
              value={lstPromo}
              onChange={(e) => setLstPromo(e.target.value)}
              placeholder="ป้ายโปรโมชัน"
              className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-transparent text-xs"
            />
            <textarea
              rows={2}
              value={lstDesc}
              onChange={(e) => setLstDesc(e.target.value)}
              placeholder="รายละเอียดห้อง..."
              className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-transparent text-xs"
            />
            <label className="block px-3 py-2 rounded-xl border border-dashed border-slate-400 text-xs text-center cursor-pointer">
              <Upload className="w-3.5 h-3.5 inline mr-1" /> อัปโหลดรูปห้องพัก (หรือใช้รูปตัวอย่าง)
              <input type="file" accept="image/*" onChange={(e) => handleUploadImage(e, setLstImage)} className="hidden" />
            </label>
            <button
              type="submit"
              className="w-full py-2.5 rounded-xl text-white font-bold text-sm cursor-pointer"
              style={{ backgroundColor: 'var(--brand-primary)' }}
            >
              เผยแพร่ประกาศ
            </button>
          </form>

          <div className="lg:col-span-2 space-y-3">
            {overview.listings.map((l) => (
              <div key={l.id} className="rounded-2xl border p-4 card-surface flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <img src={l.images[0]} alt="" className="w-20 h-16 rounded-xl object-cover" />
                  <div>
                    <p className="font-bold text-sm">{l.title}</p>
                    <p className="text-xs opacity-70">
                      ฿{l.price.toLocaleString()} • {l.size_sqm} ตร.ม. • ชั้น {l.floor}
                    </p>
                    {l.promo_badge && <span className="text-[11px] font-bold text-amber-600">{l.promo_badge}</span>}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => toggleListingPublish(l)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
                      l.is_published ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'
                    }`}
                  >
                    <Eye className="w-3.5 h-3.5 inline mr-1" />
                    {l.is_published ? 'แสดงหน้าเว็บ' : 'ซ่อนอยู่'}
                  </button>
                  <button onClick={() => deleteListing(l.id)} className="p-2 rounded-xl text-rose-600 hover:bg-rose-50 cursor-pointer">
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: TENANT WHITELIST */}
      {tab === 'whitelist' && overview && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form onSubmit={handleAddWhitelist} className="rounded-3xl border p-5 card-surface space-y-3">
            <h2 className="font-extrabold text-lg">เพิ่มผู้เช่าเข้าเลขห้อง (Whitelist)</h2>
            <p className="text-xs opacity-70">ผู้เช่าที่มีรายชื่อและได้รับอนุมัติเท่านั้น จึงจะยืนยัน OTP เข้าโหมดลูกบ้านได้</p>
            <input
              required
              type="text"
              value={wlRoom}
              onChange={(e) => setWlRoom(e.target.value)}
              placeholder="เลขห้อง เช่น 1502"
              className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-transparent text-sm"
            />
            <input
              required
              type="text"
              value={wlName}
              onChange={(e) => setWlName(e.target.value)}
              placeholder="ชื่อ-นามสกุลผู้เช่า"
              className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-transparent text-sm"
            />
            <input
              required
              type="email"
              value={wlEmail}
              onChange={(e) => setWlEmail(e.target.value)}
              placeholder="อีเมลผู้เช่า (ใช้รับรหัส OTP ฟรี) *"
              className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-transparent text-sm"
            />
            <input
              type="tel"
              value={wlPhone}
              onChange={(e) => setWlPhone(e.target.value)}
              placeholder="เบอร์โทรติดต่อ (ไม่บังคับ)"
              className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-transparent text-sm"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                value={wlRent}
                onChange={(e) => setWlRent(e.target.value)}
                placeholder="ค่าเช่า/เดือน"
                className="px-3 py-2 rounded-xl border border-slate-300 bg-transparent text-xs"
              />
              <input
                type="number"
                value={wlCommon}
                onChange={(e) => setWlCommon(e.target.value)}
                placeholder="ค่าส่วนกลาง"
                className="px-3 py-2 rounded-xl border border-slate-300 bg-transparent text-xs"
              />
            </div>
            <button
              type="submit"
              className="w-full py-2.5 rounded-xl text-white font-bold text-sm cursor-pointer"
              style={{ backgroundColor: 'var(--brand-primary)' }}
            >
              บันทึก & อนุมัติเข้าอยู่ทันที
            </button>
          </form>

          <div className="lg:col-span-2 space-y-6">
            {overview.rooms.map((rm) => (
              <div key={rm.id} className="rounded-2xl border p-4 card-surface flex flex-wrap items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-extrabold text-base">ห้อง {rm.room_number}</span>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${
                        rm.whitelist_status === 'approved'
                          ? 'bg-emerald-100 text-emerald-800'
                          : rm.whitelist_status === 'pending'
                            ? 'bg-amber-100 text-amber-800'
                            : rm.whitelist_status === 'revoked'
                              ? 'bg-rose-100 text-rose-800'
                              : 'bg-slate-200 text-slate-600'
                      }`}
                    >
                      {rm.whitelist_status === 'approved'
                        ? 'อนุมัติแล้ว'
                        : rm.whitelist_status === 'pending'
                          ? 'รออนุมัติ'
                          : rm.whitelist_status === 'revoked'
                            ? 'ตัดสิทธิ์แล้ว (ย้ายออก)'
                            : 'ห้องว่าง'}
                    </span>
                  </div>
                  <p className="text-xs opacity-75 mt-1">
                    ผู้เช่า: {rm.tenant_name || '-'} • อีเมล OTP: {rm.tenant_email || '-'} {rm.tenant_phone ? `• โทร: ${rm.tenant_phone}` : ''} • ค่าเช่า ฿{rm.monthly_rent.toLocaleString()}
                  </p>
                </div>

                <div className="flex gap-2">
                  {rm.whitelist_status !== 'approved' && rm.tenant_name && (
                    <button
                      onClick={() => updateWhitelistStatus(rm.id, 'approved')}
                      className="px-3 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-bold cursor-pointer"
                    >
                      อนุมัติสิทธิ์
                    </button>
                  )}
                  {rm.whitelist_status === 'approved' && (
                    <button
                      onClick={() => updateWhitelistStatus(rm.id, 'revoked')}
                      className="px-3 py-1.5 rounded-xl bg-rose-600 text-white text-xs font-bold cursor-pointer"
                    >
                      ตัดสิทธิ์ทันที (ย้ายออก)
                    </button>
                  )}
                </div>
              </div>
            ))}

            {/* Create Technician Form */}
            <form onSubmit={handleCreateTechnician} className="rounded-3xl border p-5 card-surface space-y-3 mt-4">
              <h3 className="font-extrabold text-base">เพิ่มบัญชีช่างซ่อมบำรุงประจำโครงการ (/p/{activeProperty.slug}/tech)</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input required type="text" value={techName} onChange={(e) => setTechName(e.target.value)} placeholder="ชื่อช่าง" className="px-3 py-2 rounded-xl border border-slate-300 bg-transparent text-xs" />
                <input required type="email" value={techEmail} onChange={(e) => setTechEmail(e.target.value)} placeholder="อีเมลเข้าสู่ระบบช่าง" className="px-3 py-2 rounded-xl border border-slate-300 bg-transparent text-xs" />
                <input required type="password" value={techPass} onChange={(e) => setTechPass(e.target.value)} placeholder="รหัสผ่านช่าง" className="px-3 py-2 rounded-xl border border-slate-300 bg-transparent text-xs" />
                <input type="text" value={techSpecialty} onChange={(e) => setTechSpecialty(e.target.value)} placeholder="ความเชี่ยวชาญ" className="px-3 py-2 rounded-xl border border-slate-300 bg-transparent text-xs" />
              </div>
              <button type="submit" className="px-4 py-2 rounded-xl text-white font-bold text-xs cursor-pointer" style={{ backgroundColor: 'var(--brand-primary)' }}>
                สร้างบัญชีช่าง
              </button>
            </form>
          </div>
        </div>
      )}

      {/* TAB 4: BILLING (METER) + SLIP REVIEW + PARCELS */}
      {tab === 'billing_parcels' && overview && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Meter -> Auto Bill Calculator */}
            <form onSubmit={handleCreateBill} className="rounded-3xl border p-5 card-surface space-y-3">
              <h2 className="font-extrabold text-lg flex items-center gap-2">
                <Receipt className="w-5 h-5 brand-text" /> กรอกมิเตอร์น้ำ-ไฟ คำนวณบิลอัตโนมัติ
              </h2>
              <div className="grid grid-cols-2 gap-3">
                <select
                  value={billRoomId}
                  onChange={(e) => setBillRoomId(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-slate-300 bg-transparent text-sm"
                >
                  {overview.rooms.map((r) => (
                    <option key={r.id} value={r.id} className="text-slate-900">
                      ห้อง {r.room_number} ({r.tenant_name || 'ว่าง'})
                    </option>
                  ))}
                </select>
                <input
                  type="month"
                  value={billMonth}
                  onChange={(e) => setBillMonth(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-slate-300 bg-transparent text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="font-bold block mb-1">มิเตอร์น้ำ (ก่อน → หลัง) [{activeProperty.water_rate} บ./หน่วย]</label>
                  <div className="flex gap-2">
                    <input type="number" value={waterPrev} onChange={(e) => setWaterPrev(e.target.value)} className="w-full px-2.5 py-2 rounded-xl border border-slate-300 bg-transparent" />
                    <input type="number" value={waterCurr} onChange={(e) => setWaterCurr(e.target.value)} className="w-full px-2.5 py-2 rounded-xl border border-slate-300 bg-transparent" />
                  </div>
                </div>
                <div>
                  <label className="font-bold block mb-1">มิเตอร์ไฟ (ก่อน → หลัง) [{activeProperty.electric_rate} บ./หน่วย]</label>
                  <div className="flex gap-2">
                    <input type="number" value={elecPrev} onChange={(e) => setElecPrev(e.target.value)} className="w-full px-2.5 py-2 rounded-xl border border-slate-300 bg-transparent" />
                    <input type="number" value={elecCurr} onChange={(e) => setElecCurr(e.target.value)} className="w-full px-2.5 py-2 rounded-xl border border-slate-300 bg-transparent" />
                  </div>
                </div>
              </div>
              <div className="p-3 rounded-xl bg-slate-100/70 text-slate-900 text-xs space-y-1">
                <div className="flex justify-between">
                  <span>ค่าน้ำ: ฿{previewWaterCost.toLocaleString()} | ค่าไฟ: ฿{previewElecCost.toLocaleString()}</span>
                  <span className="font-extrabold text-teal-700">ยอดรวมสุทธิ: ฿{previewTotal.toLocaleString()}</span>
                </div>
              </div>
              <button
                type="submit"
                className="w-full py-2.5 rounded-xl text-white font-bold text-sm cursor-pointer"
                style={{ backgroundColor: 'var(--brand-primary)' }}
              >
                ออกบิลรายเดือน & แจ้งเตือนลูกบ้าน
              </button>
            </form>

            {/* Parcel Intake */}
            <form onSubmit={handleCreateParcel} className="rounded-3xl border p-5 card-surface space-y-3">
              <h2 className="font-extrabold text-lg flex items-center gap-2">
                <Package className="w-5 h-5 brand-text" /> บันทึกพัสดุลงระบบรายห้อง
              </h2>
              <div className="grid grid-cols-2 gap-3">
                <select
                  value={pclRoomId}
                  onChange={(e) => setPclRoomId(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-slate-300 bg-transparent text-sm"
                >
                  {overview.rooms.map((r) => (
                    <option key={r.id} value={r.id} className="text-slate-900">
                      ห้อง {r.room_number} ({r.tenant_name || 'ว่าง'})
                    </option>
                  ))}
                </select>
                <select
                  value={pclCarrier}
                  onChange={(e) => setPclCarrier(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-slate-300 bg-transparent text-sm"
                >
                  <option className="text-slate-900">Kerry Express</option>
                  <option className="text-slate-900">Flash Express</option>
                  <option className="text-slate-900">Shopee Express</option>
                  <option className="text-slate-900">J&T Express</option>
                  <option className="text-slate-900">ไปรษณีย์ไทย (EMS)</option>
                </select>
              </div>
              <input
                required
                type="text"
                value={pclTracking}
                onChange={(e) => setPclTracking(e.target.value)}
                placeholder="เลขพัสดุ / Tracking Number"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-transparent text-sm"
              />
              <label className="block px-3 py-2.5 rounded-xl border border-dashed border-slate-400 text-xs text-center cursor-pointer">
                <Upload className="w-3.5 h-3.5 inline mr-1" /> ถ่ายรูป / อัปโหลดรูปกล่องพัสดุ
                <input type="file" accept="image/*" onChange={(e) => handleUploadImage(e, setPclPhoto)} className="hidden" />
              </label>
              <button
                type="submit"
                className="w-full py-2.5 rounded-xl text-white font-bold text-sm cursor-pointer"
                style={{ backgroundColor: 'var(--brand-primary)' }}
              >
                บันทึกพัสดุ & ส่งแจ้งเตือนลูกบ้าน
              </button>
            </form>
          </div>

          {/* Slip Review & Bills Table */}
          <div className="rounded-3xl border p-5 card-surface space-y-3">
            <h3 className="font-extrabold text-base">ตรวจสลิปโอนเงิน & รายการบิล</h3>
            <div className="space-y-3">
              {overview.bills.map((b) => (
                <div key={b.id} className="p-3.5 rounded-2xl border border-slate-200/70 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="font-bold text-sm">
                      ห้อง {b.room_number} ({b.tenant_name}) • เดือน {b.billing_month}
                    </p>
                    <p className="text-xs opacity-75">ยอดรวม ฿{b.total_amount.toLocaleString()} • สถานะ: {b.status}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    {b.slip_url && (
                      <a href={b.slip_url} target="_blank" rel="noreferrer" className="px-3 py-1.5 rounded-xl border text-xs font-semibold">
                        ดูสลิปโอนเงิน
                      </a>
                    )}
                    {b.status === 'pending_review' && (
                      <>
                        <button
                          onClick={() => reviewBill(b.id, 'approve')}
                          className="px-3 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" /> อนุมัติ
                        </button>
                        <button
                          onClick={() => reviewBill(b.id, 'reject')}
                          className="px-3 py-1.5 rounded-xl bg-rose-600 text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <XCircle className="w-3.5 h-3.5" /> ปฏิเสธ
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Parcels Management List */}
          <div className="rounded-3xl border p-5 card-surface space-y-3">
            <h3 className="font-extrabold text-base">รายการพัสดุในโครงการ</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {overview.parcels.map((p) => (
                <div key={p.id} className="p-3 rounded-2xl border border-slate-200/70 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <img src={p.photo_url} alt="" className="w-14 h-14 rounded-xl object-cover" />
                    <div>
                      <p className="font-bold text-sm">ห้อง {p.room_number} • {p.carrier}</p>
                      <p className="text-xs font-mono opacity-75">{p.tracking_no}</p>
                    </div>
                  </div>
                  {p.status === 'waiting' ? (
                    <button
                      onClick={() => markParcelPickedUp(p.id)}
                      className="px-3 py-1.5 rounded-xl bg-teal-700 text-white text-xs font-bold cursor-pointer"
                    >
                      ลูกบ้านรับแล้ว
                    </button>
                  ) : (
                    <span className="text-xs font-bold text-emerald-700">✓ รับแล้ว</span>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: BOOKINGS & INQUIRIES */}
      {tab === 'bookings' && overview && (
        <div className="rounded-3xl border p-5 card-surface space-y-3">
          <h2 className="font-extrabold text-lg">รายการนัดดูห้อง & ข้อความติดต่อจากหน้า Marketplace</h2>
          {overview.bookings.map((bk) => (
            <div key={bk.id} className="p-4 rounded-2xl border border-slate-200/70 flex flex-wrap items-center justify-between gap-4">
              <div>
                <span className="text-xs font-bold brand-text">
                  {bk.type === 'viewing' ? '📅 นัดดูห้อง' : '💬 แชตสอบถาม'} • {bk.listing_title}
                </span>
                <p className="font-bold text-sm">
                  {bk.guest_name} ({bk.guest_phone})
                </p>
                {bk.visit_date && (
                  <p className="text-xs opacity-75">วันนัด: {bk.visit_date} เวลา {bk.visit_time}</p>
                )}
                {bk.message && <p className="text-xs mt-1">{bk.message}</p>}
              </div>
              <button
                onClick={async () => {
                  await api(`/api/bookings/${bk.id}`, {
                    method: 'PATCH',
                    token: session.token,
                    body: JSON.stringify({ status: 'confirmed' }),
                  });
                  loadOverview();
                }}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
                  bk.status === 'confirmed' ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-900 text-white'
                }`}
              >
                {bk.status === 'confirmed' ? '✓ ยืนยันนัดหมายแล้ว' : 'กดยืนยันนัดหมาย'}
              </button>
            </div>
          ))}
        </div>
      )}
      {/* Persistent Portal URLs & QR Modal */}
      {showUrlsModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white text-slate-900 rounded-3xl max-w-2xl w-full max-h-[90vh] overflow-y-auto shadow-2xl border border-slate-200 p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-lg font-extrabold">ลิงก์ทางเข้า & QR Code ของ {activeProperty.name}</h2>
                <p className="text-xs text-slate-500">เปิดดู คัดลอก หรือดาวน์โหลด QR Code ส่งให้ลูกบ้านและช่างได้ตลอดเวลา</p>
              </div>
              <button
                type="button"
                onClick={() => setShowUrlsModal(false)}
                className="p-2 rounded-full hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <PortalLinksPanel property={activeProperty} />
          </div>
        </div>
      )}
    </div>
  );
};
