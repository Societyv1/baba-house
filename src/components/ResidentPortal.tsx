import React, { useEffect, useState } from 'react';
import {
  Lock,
  KeyRound,
  Pin,
  Wrench,
  Package,
  Receipt,
  CalendarCheck,
  Bell,
  Upload,
  CheckCircle2,
  Clock,
  AlertCircle,
  QrCode,
  Sparkles,
  Smartphone,
  Mail,
  MessageCircle,
  ArrowRight,
} from 'lucide-react';
import { api, setAuthSession, uploadFile } from '../api';
import type {
  AuthSession,
  Bill,
  CommonBooking,
  NotificationItem,
  Parcel,
  Property,
  Repair,
  Room,
  TechnicianShift,
  User,
} from '../types';

interface ResidentPortalProps {
  activeProperty: Property;
  session: AuthSession | null;
  onAuthenticated: (session: AuthSession) => void;
  sseVersion: number;
}

interface DashboardData {
  locked: boolean;
  requiresOtp?: boolean;
  property: Property;
  user: User;
  room: Room;
  shifts: TechnicianShift[];
  repairs: Repair[];
  parcels: Parcel[];
  bills: Bill[];
  commonBookings: CommonBooking[];
  notifications: NotificationItem[];
}

type ResidentTab = 'overview' | 'repairs' | 'parcels' | 'bills' | 'commonBooking' | 'notifications';

const CATEGORY_LABELS: Record<Repair['category'], string> = {
  aircon: '❄️ แอร์ / เครื่องปรับอากาศ',
  plumbing: '🚿 น้ำประปา / ท่อ',
  electrical: '⚡ ไฟฟ้า / หลอดไฟ',
  furniture: '🪑 เฟอร์นิเจอร์ / ประตู',
  other: '🔧 อื่นๆ',
};

export const ResidentPortal: React.FC<ResidentPortalProps> = ({
  activeProperty,
  session,
  onAuthenticated,
  sseVersion,
}) => {
  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [lockState, setLockState] = useState<{ locked: boolean; requiresOtp?: boolean; error?: string } | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<ResidentTab>('overview');

  // OTP Verification Form (Room + Email/Phone Whitelist)
  const [otpRoom, setOtpRoom] = useState('');
  const [otpContact, setOtpContact] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [demoOtpHint, setDemoOtpHint] = useState<string | null>(null);
  const [otpMessage, setOtpMessage] = useState<string | null>(null);

  // Repair Form
  const [repCategory, setRepCategory] = useState<Repair['category']>('aircon');
  const [repTitle, setRepTitle] = useState('');
  const [repDesc, setRepDesc] = useState('');
  const [repTime, setRepTime] = useState('พรุ่งนี้ 10:00 - 12:00 น.');
  const [repMedia, setRepMedia] = useState<Array<{ url: string; type: 'image' | 'video' }>>([]);
  const [uploadingRep, setUploadingRep] = useState(false);

  // PromptPay QR & Slip Upload
  const [qrModalBill, setQrModalBill] = useState<Bill | null>(null);
  const [qrData, setQrData] = useState<{ qrDataUrl: string; payload: string; promptpay_id: string } | null>(null);
  const [slipUploading, setSlipUploading] = useState(false);

  // Common booking
  const [facilityName, setFacilityName] = useState('ห้องประชุม Co-Working ชั้น 24');
  const [bookingDate, setBookingDate] = useState('2026-12-06');
  const [timeSlot, setTimeSlot] = useState('10:00 - 12:00');

  const [feedback, setFeedback] = useState<string | null>(null);

  const loadDashboard = async () => {
    if (!session?.token || session.propertyId !== activeProperty.id || session.role !== 'resident') {
      setLockState({
        locked: true,
        requiresOtp: true,
        error: 'กรุณายืนยันตัวตนด้วยเลขห้องและอีเมล/เบอร์โทรที่ลงทะเบียนไว้กับนิติฯ',
      });
      setDashboard(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const data = await api<DashboardData>(`/api/resident/dashboard?property_id=${activeProperty.id}`, {
        token: session.token,
      });
      setLockState(null);
      setDashboard(data);
    } catch (err) {
      setDashboard(null);
      setLockState({
        locked: true,
        requiresOtp: true,
        error: err instanceof Error ? err.message : 'ไม่สามารถเข้าถึงข้อมูลลูกบ้านได้',
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboard();
  }, [activeProperty.id, session?.token, sseVersion]);

  const handleRequestOtp = async () => {
    setOtpMessage(null);
    try {
      const res = await api<{ ok: boolean; message: string; demoOtp?: string }>('/api/auth/request-otp', {
        method: 'POST',
        body: JSON.stringify({
          property_id: activeProperty.id,
          room_number: otpRoom,
          identifier: otpContact,
        }),
      });
      setDemoOtpHint(res.demoOtp || null);
      setOtpMessage(res.message);
    } catch (err) {
      setOtpMessage(err instanceof Error ? err.message : 'ขอรหัส OTP ไม่สำเร็จ');
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setOtpMessage(null);
    try {
      const res = await api<{ ok: boolean; token: string; user: User }>('/api/auth/verify-otp', {
        method: 'POST',
        body: JSON.stringify({
          property_id: activeProperty.id,
          room_number: otpRoom,
          identifier: otpContact,
          otp: otpCode,
        }),
      });
      setDemoOtpHint(null);
      setOtpCode('');
      const newSession: AuthSession = {
        token: res.token,
        user: res.user,
        propertyId: activeProperty.id,
        role: 'resident',
      };
      setAuthSession(newSession);
      onAuthenticated(newSession);
    } catch (err) {
      setOtpMessage(err instanceof Error ? err.message : 'ยืนยัน OTP ไม่สำเร็จ');
    }
  };

  const handleRepairMediaUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingRep(true);
    try {
      const uploaded = await uploadFile(file);
      const mediaType: 'image' | 'video' = uploaded.mimetype.startsWith('video/') ? 'video' : 'image';
      setRepMedia((prev) => [...prev, { url: uploaded.url, type: mediaType }]);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'อัปโหลดไฟล์ไม่สำเร็จ');
    } finally {
      setUploadingRep(false);
    }
  };

  const handleCreateRepair = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dashboard || !session) return;
    try {
      await api('/api/repairs', {
        method: 'POST',
        token: session.token,
        body: JSON.stringify({
          property_id: activeProperty.id,
          room_id: dashboard.room.id,
          resident_id: dashboard.user.id,
          category: repCategory,
          title: repTitle,
          description: repDesc,
          preferred_time: repTime,
          before_media: repMedia.length ? repMedia : [{ url: '/images/repair-ac.svg', type: 'image' }],
        }),
      });
      setRepTitle('');
      setRepDesc('');
      setRepMedia([]);
      setFeedback('ส่งใบแจ้งซ่อมเรียบร้อยแล้ว! ช่างประจำตึกได้รับแจ้งเตือนทันที');
      loadDashboard();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'แจ้งซ่อมไม่สำเร็จ');
    }
  };

  const openBillQr = async (bill: Bill) => {
    if (!session) return;
    setQrModalBill(bill);
    setQrData(null);
    const data = await api<{ qrDataUrl: string; payload: string; promptpay_id: string }>(`/api/bills/${bill.id}/qr`, {
      token: session.token,
    });
    setQrData(data);
  };

  const handleSlipUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !qrModalBill || !session) return;
    setSlipUploading(true);
    try {
      const uploaded = await uploadFile(file);
      await api(`/api/bills/${qrModalBill.id}/slip`, {
        method: 'POST',
        token: session.token,
        body: JSON.stringify({ slip_url: uploaded.url }),
      });
      setQrModalBill(null);
      setFeedback('อัปโหลดสลิปเรียบร้อย! สถานะเปลี่ยนเป็นรอแอดมินตรวจสอบ');
      loadDashboard();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'อัปโหลดสลิปไม่สำเร็จ');
    } finally {
      setSlipUploading(false);
    }
  };

  const handleCreateCommonBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dashboard || !session) return;
    await api('/api/common-bookings', {
      method: 'POST',
      token: session.token,
      body: JSON.stringify({
        property_id: activeProperty.id,
        room_id: dashboard.room.id,
        resident_id: dashboard.user.id,
        facility_name: facilityName,
        booking_date: bookingDate,
        time_slot: timeSlot,
      }),
    });
    setFeedback('จองพื้นที่ส่วนกลางสำเร็จแล้ว!');
    loadDashboard();
  };

  const toggleNotifChannel = async (field: 'push_enabled' | 'email_enabled' | 'line_enabled', current: number) => {
    if (!dashboard || !session) return;
    await api(`/api/users/${dashboard.user.id}/notification-prefs`, {
      method: 'PATCH',
      token: session.token,
      body: JSON.stringify({ [field]: current ? 0 : 1 }),
    });
    loadDashboard();
  };

  const sendTestNotification = async () => {
    if (!dashboard || !session) return;
    await api('/api/notifications/test', {
      method: 'POST',
      token: session.token,
      body: JSON.stringify({
        property_id: activeProperty.id,
        user_id: dashboard.user.id,
      }),
    });
    setFeedback('ส่งการแจ้งเตือนทดสอบไปยังช่องทางที่เปิดใช้งานแล้ว');
    loadDashboard();
  };

  const theme = activeProperty.theme_config;
  const isDark = theme.mode === 'dark';

  const featureMeta: Record<
    'repairs' | 'parcels' | 'bills' | 'commonBooking',
    { title: string; subtitle: string; icon: React.ReactNode; badge?: string }
  > = {
    repairs: {
      title: 'แจ้งซ่อม & เช็กเวรช่าง',
      subtitle: `${dashboard?.shifts.filter((s) => s.is_on_duty && s.availability === 'available').length || 0} ช่างว่างพร้อมเข้างาน`,
      icon: <Wrench className="w-5 h-5" />,
      badge: `${dashboard?.repairs.filter((r) => r.status !== 'completed').length || 0} งานค้าง`,
    },
    parcels: {
      title: 'เช็กพัสดุรายห้อง',
      subtitle: 'ดูรูปถ่ายกล่องพัสดุและสถานะรับของ',
      icon: <Package className="w-5 h-5" />,
      badge: `${dashboard?.parcels.filter((p) => p.status === 'waiting').length || 0} รอรับ`,
    },
    bills: {
      title: 'บิลค่าเช่า & พร้อมเพย์',
      subtitle: 'ดูยอดค่าน้ำ-ไฟ สร้าง QR และแนบสลิป',
      icon: <Receipt className="w-5 h-5" />,
      badge: `${dashboard?.bills.filter((b) => b.status === 'unpaid' || b.status === 'rejected').length || 0} ค้างชำระ`,
    },
    commonBooking: {
      title: 'จองพื้นที่ส่วนกลาง',
      subtitle: 'Co-Working, ห้องประชุม และฟิตเนส',
      icon: <CalendarCheck className="w-5 h-5" />,
      badge: `${dashboard?.commonBookings.length || 0} รายการ`,
    },
  };

  const orderedEnabledMenus = (theme.menuOrder || ['repairs', 'parcels', 'bills', 'commonBooking']).filter(
    (key) => theme.enabledFeatures?.[key] !== false
  );

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 space-y-6">
      {/* Locked / OTP Verification Screen */}
      {loading ? (
        <div className="h-64 rounded-3xl bg-slate-200/60 animate-pulse" />
      ) : lockState?.locked ? (
        <div className="max-w-lg mx-auto rounded-3xl border p-6 sm:p-8 shadow-lg card-surface space-y-5">
          <div className="w-14 h-14 rounded-2xl brand-bg text-white flex items-center justify-center mx-auto shadow">
            {lockState.requiresOtp ? <KeyRound className="w-7 h-7" /> : <Lock className="w-7 h-7" />}
          </div>
          <div className="text-center space-y-1.5">
            <p className="text-xs font-bold brand-text">{activeProperty.name}</p>
            <h2 className="text-xl font-extrabold">เข้าสู่ระบบลูกบ้าน (Resident Mode)</h2>
            <p className="text-sm text-rose-600 font-medium">{lockState.error}</p>
            <p className="text-xs opacity-75">
              กรอกเลขห้องและอีเมล (หรือเบอร์โทร) ที่ได้รับอนุมัติ Whitelist จากนิติฯ เพื่อรับรหัส OTP
            </p>
          </div>

          <form onSubmit={handleVerifyOtp} className="space-y-3 pt-2 border-t border-slate-200/60">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">เลขห้องพัก</label>
                <input
                  required
                  type="text"
                  value={otpRoom}
                  onChange={(e) => setOtpRoom(e.target.value)}
                  placeholder="เช่น 1204"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-transparent text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">อีเมล หรือ เบอร์โทรที่ลงทะเบียน</label>
                <input
                  required
                  type="text"
                  value={otpContact}
                  onChange={(e) => setOtpContact(e.target.value)}
                  placeholder="name@example.com / 08X..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-transparent text-sm"
                />
              </div>
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={handleRequestOtp}
                className="px-4 py-2 rounded-xl border font-semibold text-xs hover:opacity-80 cursor-pointer shrink-0"
                style={{ borderColor: 'var(--brand-primary)', color: 'var(--brand-primary)' }}
              >
                ส่ง OTP ทางอีเมล
              </button>
              <input
                type="text"
                value={otpCode}
                onChange={(e) => setOtpCode(e.target.value)}
                placeholder="กรอกรหัส OTP 6 หลัก"
                className="flex-1 px-3 py-2 rounded-xl border border-slate-300 bg-transparent text-sm"
              />
            </div>

            {demoOtpHint && (
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-center justify-between">
                <span>รหัส OTP ทดสอบของคุณคือ: <strong className="font-mono text-sm">{demoOtpHint}</strong></span>
                <button
                  type="button"
                  onClick={() => setOtpCode(demoOtpHint)}
                  className="underline font-bold cursor-pointer"
                >
                  กรอกอัตโนมัติ
                </button>
              </div>
            )}

            {otpMessage && <p className="text-xs font-medium text-teal-700">{otpMessage}</p>}

            <button
              type="submit"
              className="w-full py-2.5 rounded-xl text-white font-bold text-sm shadow cursor-pointer"
              style={{ backgroundColor: 'var(--brand-primary)' }}
            >
              ยืนยัน OTP เพื่อเข้าสู่ระบบลูกบ้าน
            </button>
          </form>
        </div>
      ) : dashboard ? (
        <>
          {feedback && (
            <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm flex items-center justify-between">
              <span className="flex items-center gap-2 font-medium">
                <CheckCircle2 className="w-4 h-4 shrink-0" /> {feedback}
              </span>
              <button onClick={() => setFeedback(null)} className="text-xs underline cursor-pointer">
                ปิด
              </button>
            </div>
          )}

          {/* Dashboard Header & Room Card */}
          <div className="rounded-3xl p-6 text-white shadow-lg flex flex-wrap items-center justify-between gap-4" style={{ background: `linear-gradient(135deg, var(--brand-primary) 0%, #0f172a 100%)` }}>
            <div className="space-y-1">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/15 text-xs font-semibold">
                <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                <span>ยืนยันสิทธิ์ Whitelist & OTP แล้ว</span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-extrabold">
                ห้อง {dashboard.room.room_number} • อาคาร {dashboard.room.building} ชั้น {dashboard.room.floor}
              </h1>
              <p className="text-sm text-white/80">
                สวัสดี {dashboard.user.name} — {activeProperty.name}
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                onClick={() => setActiveTab('overview')}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${activeTab === 'overview' ? 'bg-white text-slate-900' : 'bg-white/15 text-white hover:bg-white/25'}`}
              >
                หน้าหลัก
              </button>
              {orderedEnabledMenus.map((key) => (
                <button
                  key={key}
                  onClick={() => setActiveTab(key)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${activeTab === key ? 'bg-white text-slate-900' : 'bg-white/15 text-white hover:bg-white/25'}`}
                >
                  {featureMeta[key].title}
                </button>
              ))}
              <button
                onClick={() => setActiveTab('notifications')}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${activeTab === 'notifications' ? 'bg-white text-slate-900' : 'bg-white/15 text-white hover:bg-white/25'}`}
              >
                <Bell className="w-3.5 h-3.5" />
                แจ้งเตือน ({dashboard.notifications.filter((n) => !n.is_read).length})
              </button>
            </div>
          </div>

          {/* Pinned Announcement (Controlled by No-Code Customizer) */}
          {theme.enabledFeatures?.announcements !== false && activeProperty.pinned_announcement && (
            <div className={`rounded-2xl border p-4 flex items-start gap-3 ${isDark ? 'bg-amber-950/30 border-amber-700/50 text-amber-200' : 'bg-amber-50 border-amber-200 text-amber-950'}`}>
              <Pin className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
              <div className="text-sm leading-relaxed">
                <span className="font-bold mr-1">ประกาศสำคัญปักหมุดจากโครงการ:</span>
                {activeProperty.pinned_announcement}
              </div>
            </div>
          )}

          {/* OVERVIEW TAB: Ordered Dynamic Shortcut Menus + Live Shift Widget */}
          {activeTab === 'overview' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {orderedEnabledMenus.map((key) => {
                  const meta = featureMeta[key];
                  return (
                    <button
                      key={key}
                      onClick={() => setActiveTab(key)}
                      className="text-left rounded-2xl border p-5 card-surface hover:shadow-md transition group cursor-pointer flex flex-col justify-between gap-4"
                    >
                      <div className="flex items-start justify-between">
                        <div className="w-11 h-11 rounded-2xl flex items-center justify-center text-white shadow-xs" style={{ backgroundColor: 'var(--brand-primary)' }}>
                          {meta.icon}
                        </div>
                        {meta.badge && (
                          <span className="px-2.5 py-1 rounded-full text-[11px] font-bold text-white" style={{ backgroundColor: 'var(--brand-secondary)' }}>
                            {meta.badge}
                          </span>
                        )}
                      </div>
                      <div>
                        <h3 className="font-bold text-base flex items-center justify-between">
                          {meta.title}
                          <ArrowRight className="w-4 h-4 opacity-40 group-hover:translate-x-1 transition" />
                        </h3>
                        <p className="text-xs opacity-70 mt-1">{meta.subtitle}</p>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Real-time Technician Availability Snapshot */}
              <div className="rounded-2xl border p-5 card-surface space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="font-extrabold text-lg flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
                      สถานะช่างประจำตึกแบบเรียลไทม์ (Live)
                    </h2>
                    <p className="text-xs opacity-70">อัปเดตอัตโนมัติเมื่อช่างกดเข้า-ออกเวร หรือรับงานซ่อมห้องอื่น</p>
                  </div>
                  <div className="flex gap-2 text-xs font-bold">
                    <span className="px-3 py-1 rounded-full bg-emerald-100 text-emerald-800">
                      เข้าเวร {dashboard.shifts.filter((s) => s.is_on_duty).length} คน
                    </span>
                    <span className="px-3 py-1 rounded-full bg-teal-100 text-teal-800">
                      ว่าง {dashboard.shifts.filter((s) => s.is_on_duty && s.availability === 'available').length} คน
                    </span>
                    <span className="px-3 py-1 rounded-full bg-amber-100 text-amber-800">
                      ติดซ่อม {dashboard.shifts.filter((s) => s.is_on_duty && s.availability === 'busy').length} คน
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  {dashboard.shifts.map((shift) => (
                    <div key={shift.id} className="p-3.5 rounded-xl border border-slate-200/70 flex items-center justify-between gap-3">
                      <div>
                        <p className="font-bold text-sm">{shift.technician_name}</p>
                        <p className="text-xs opacity-70">{shift.specialty}</p>
                      </div>
                      <span
                        className={`px-2.5 py-1 rounded-full text-xs font-bold shrink-0 ${
                          !shift.is_on_duty
                            ? 'bg-slate-200 text-slate-600'
                            : shift.availability === 'available'
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {!shift.is_on_duty ? 'ออกเวร' : shift.availability === 'available' ? 'ว่างพร้อมรับงาน' : 'กำลังติดซ่อมห้องอื่น'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* REPAIRS TAB */}
          {activeTab === 'repairs' && (
            <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
              <div className="lg:col-span-2 rounded-2xl border p-5 card-surface space-y-4">
                <h2 className="font-extrabold text-lg">แจ้งซ่อมภายในห้อง {dashboard.room.room_number}</h2>
                <form onSubmit={handleCreateRepair} className="space-y-3">
                  <div>
                    <label className="block text-xs font-semibold mb-1">หมวดหมู่งานซ่อม</label>
                    <select
                      value={repCategory}
                      onChange={(e) => setRepCategory(e.target.value as Repair['category'])}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-transparent text-sm"
                    >
                      {Object.entries(CATEGORY_LABELS).map(([k, v]) => (
                        <option key={k} value={k} className="text-slate-900">
                          {v}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">อาการที่พบ *</label>
                    <input
                      required
                      type="text"
                      value={repTitle}
                      onChange={(e) => setRepTitle(e.target.value)}
                      placeholder="เช่น แอร์มีน้ำหยด, ไฟห้องน้ำไม่ติด"
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-transparent text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">รายละเอียดเพิ่มเติม</label>
                    <textarea
                      rows={3}
                      value={repDesc}
                      onChange={(e) => setRepDesc(e.target.value)}
                      placeholder="ระบุจุดที่เสียหรืออาการเบื้องต้น..."
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-transparent text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">ช่วงเวลาที่สะดวกให้เข้าห้อง</label>
                    <input
                      type="text"
                      value={repTime}
                      onChange={(e) => setRepTime(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-transparent text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">แนบรูป / คลิปจุดที่พัง</label>
                    <label className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-dashed border-slate-400 text-xs font-semibold cursor-pointer hover:opacity-80">
                      <Upload className="w-4 h-4" />
                      {uploadingRep ? 'กำลังอัปโหลด...' : 'เลือกรูปภาพหรือวิดีโอ'}
                      <input type="file" accept="image/*,video/*" onChange={handleRepairMediaUpload} className="hidden" />
                    </label>
                    {repMedia.length > 0 && (
                      <div className="flex gap-2 mt-2 flex-wrap">
                        {repMedia.map((m, idx) => (
                          <span key={idx} className="text-xs px-2 py-1 rounded bg-teal-50 text-teal-800 border border-teal-200">
                            แนบไฟล์ #{idx + 1} ({m.type})
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                  <button
                    type="submit"
                    className="w-full py-2.5 rounded-xl text-white font-bold text-sm shadow cursor-pointer"
                    style={{ backgroundColor: 'var(--brand-primary)' }}
                  >
                    ส่งเรื่องแจ้งซ่อม
                  </button>
                </form>
              </div>

              <div className="lg:col-span-3 space-y-4">
                {/* Real-time shift summary inside Repair tab */}
                <div className="rounded-2xl border p-4 card-surface flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-bold">เวรช่างวันนี้: เข้าเวร {dashboard.shifts.filter((s) => s.is_on_duty).length} คน</span>
                  <div className="flex flex-wrap gap-2">
                    {dashboard.shifts.map((s) => (
                      <span
                        key={s.id}
                        className={`px-2.5 py-1 rounded-full font-semibold ${
                          !s.is_on_duty
                            ? 'bg-slate-200 text-slate-600'
                            : s.availability === 'available'
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {s.technician_name.split(' ')[0]}: {!s.is_on_duty ? 'ออกเวร' : s.availability === 'available' ? 'ว่าง' : 'ติดซ่อม'}
                      </span>
                    ))}
                  </div>
                </div>

                {/* Repair Tracking List */}
                {dashboard.repairs.map((rep) => (
                  <div key={rep.id} className="rounded-2xl border p-5 card-surface space-y-4">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <span className="text-xs font-bold brand-text">{CATEGORY_LABELS[rep.category]}</span>
                        <h3 className="font-extrabold text-base">{rep.title}</h3>
                        <p className="text-xs opacity-75">{rep.description}</p>
                        <p className="text-xs opacity-60 mt-1">เวลาสะดวก: {rep.preferred_time || '-'}</p>
                      </div>
                      <span
                        className={`px-3 py-1 rounded-full text-xs font-bold ${
                          rep.status === 'completed'
                            ? 'bg-emerald-100 text-emerald-800'
                            : rep.status === 'in_progress'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-slate-200 text-slate-700'
                        }`}
                      >
                        {rep.status === 'pending' ? 'รอรับเรื่อง' : rep.status === 'in_progress' ? 'ช่างกำลังดำเนินการ' : 'เสร็จสิ้น'}
                      </span>
                    </div>

                    {/* Stepper */}
                    <div className="grid grid-cols-3 gap-2 text-center text-xs font-bold">
                      <div className={`p-2 rounded-xl ${rep.status === 'pending' || rep.status === 'in_progress' || rep.status === 'completed' ? 'bg-teal-600 text-white' : 'bg-slate-100 text-slate-400'}`}>
                        1. รอรับเรื่อง
                      </div>
                      <div className={`p-2 rounded-xl ${rep.status === 'in_progress' || rep.status === 'completed' ? 'bg-teal-600 text-white' : 'bg-slate-100 text-slate-400'}`}>
                        2. ช่างกำลังดำเนินการ
                      </div>
                      <div className={`p-2 rounded-xl ${rep.status === 'completed' ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-slate-400'}`}>
                        3. เสร็จสิ้น
                      </div>
                    </div>

                    {/* Before & After Photos */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-200/60">
                      <div>
                        <p className="text-xs font-bold mb-1.5 opacity-75">รูป/คลิปก่อนซ่อม</p>
                        {rep.before_media[0]?.type === 'video' ? (
                          <video src={rep.before_media[0].url} controls className="w-full h-36 rounded-xl object-cover bg-black" />
                        ) : (
                          <img src={rep.before_media[0]?.url || '/images/repair-ac.svg'} alt="Before" className="w-full h-36 rounded-xl object-cover border border-slate-200" />
                        )}
                      </div>
                      <div>
                        <p className="text-xs font-bold mb-1.5 opacity-75">
                          รูปหลังซ่อม {rep.technician_name ? `(${rep.technician_name})` : ''}
                        </p>
                        {rep.after_image ? (
                          <div className="space-y-1">
                            <img src={rep.after_image} alt="After" className="w-full h-36 rounded-xl object-cover border border-emerald-300" />
                            {rep.technician_note && <p className="text-xs text-emerald-700 font-medium">หมายเหตุช่าง: {rep.technician_note}</p>}
                          </div>
                        ) : (
                          <div className="w-full h-36 rounded-xl border border-dashed border-slate-300 flex items-center justify-center text-xs opacity-60">
                            รอช่างอัปโหลดรูปหลังซ่อมเสร็จ
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* PARCELS TAB */}
          {activeTab === 'parcels' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {dashboard.parcels.length === 0 ? (
                <div className="col-span-full rounded-2xl border p-10 text-center card-surface opacity-70">
                  ยังไม่มีรายการพัสดุสำหรับห้อง {dashboard.room.room_number}
                </div>
              ) : (
                dashboard.parcels.map((p) => (
                  <div key={p.id} className="rounded-2xl border overflow-hidden card-surface shadow-xs">
                    <img src={p.photo_url || '/images/parcel-box.svg'} alt={p.tracking_no} className="w-full h-44 object-cover bg-slate-100" />
                    <div className="p-4 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold brand-text">{p.carrier}</span>
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${
                            p.status === 'waiting' ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-800'
                          }`}
                        >
                          {p.status === 'waiting' ? '📦 รอรับที่นิติฯ' : '✓ รับแล้ว'}
                        </span>
                      </div>
                      <p className="font-mono font-bold text-sm">{p.tracking_no}</p>
                      <p className="text-xs opacity-70">ถึงเมื่อ: {new Date(p.arrived_at).toLocaleString('th-TH')}</p>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {/* BILLS & PROMPTPAY TAB */}
          {activeTab === 'bills' && (
            <div className="space-y-4">
              {dashboard.bills.map((bill) => (
                <div key={bill.id} className="rounded-2xl border p-5 card-surface flex flex-wrap items-center justify-between gap-4">
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2">
                      <span className="font-extrabold text-lg">บิลประจำเดือน {bill.billing_month}</span>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${
                          bill.status === 'paid'
                            ? 'bg-emerald-100 text-emerald-800'
                            : bill.status === 'pending_review'
                              ? 'bg-sky-100 text-sky-800'
                              : bill.status === 'rejected'
                                ? 'bg-rose-100 text-rose-800'
                                : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {bill.status === 'paid'
                          ? 'ชำระแล้ว'
                          : bill.status === 'pending_review'
                            ? 'รอแอดมินตรวจสลิป'
                            : bill.status === 'rejected'
                              ? 'สลิปไม่ผ่าน'
                              : 'รอชำระเงิน'}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs opacity-75">
                      <span>ค่าเช่า: ฿{bill.rent_amount.toLocaleString()}</span>
                      <span>ค่าส่วนกลาง: ฿{bill.common_fee.toLocaleString()}</span>
                      <span>
                        ค่าน้ำ ({bill.water_prev}→{bill.water_curr}): ฿{bill.water_amount.toLocaleString()}
                      </span>
                      <span>
                        ค่าไฟ ({bill.electric_prev}→{bill.electric_curr}): ฿{bill.electric_amount.toLocaleString()}
                      </span>
                    </div>
                    {bill.reject_reason && (
                      <p className="text-xs text-rose-600 font-semibold flex items-center gap-1">
                        <AlertCircle className="w-3.5 h-3.5" /> {bill.reject_reason}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-4">
                    <div className="text-right">
                      <p className="text-xs opacity-70">ยอดชำระรวม</p>
                      <p className="text-2xl font-extrabold brand-text">฿{bill.total_amount.toLocaleString()}</p>
                    </div>
                    {(bill.status === 'unpaid' || bill.status === 'rejected') && (
                      <button
                        onClick={() => openBillQr(bill)}
                        className="px-4 py-2.5 rounded-xl text-white font-bold text-xs flex items-center gap-2 shadow cursor-pointer"
                        style={{ backgroundColor: 'var(--brand-primary)' }}
                      >
                        <QrCode className="w-4 h-4" /> จ่ายผ่านพร้อมเพย์ & แนบสลิป
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* COMMON BOOKING TAB */}
          {activeTab === 'commonBooking' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <form onSubmit={handleCreateCommonBooking} className="rounded-2xl border p-5 card-surface space-y-3">
                <h3 className="font-extrabold text-lg">จองพื้นที่ส่วนกลางโครงการ</h3>
                <div>
                  <label className="block text-xs font-semibold mb-1">สถานที่</label>
                  <select
                    value={facilityName}
                    onChange={(e) => setFacilityName(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-transparent text-sm"
                  >
                    <option className="text-slate-900">ห้องประชุม Co-Working ชั้น 24</option>
                    <option className="text-slate-900">ฟิตเนสโซนส่วนตัว (Private Gym)</option>
                    <option className="text-slate-900">ห้องซาวน่า & สระว่ายน้ำ</option>
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold mb-1">วันที่</label>
                    <input
                      type="date"
                      value={bookingDate}
                      onChange={(e) => setBookingDate(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-transparent text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">ช่วงเวลา</label>
                    <select
                      value={timeSlot}
                      onChange={(e) => setTimeSlot(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-transparent text-sm"
                    >
                      <option className="text-slate-900">10:00 - 12:00</option>
                      <option className="text-slate-900">13:00 - 15:00</option>
                      <option className="text-slate-900">17:00 - 19:00</option>
                    </select>
                  </div>
                </div>
                <button
                  type="submit"
                  className="w-full py-2.5 rounded-xl text-white font-bold text-sm cursor-pointer"
                  style={{ backgroundColor: 'var(--brand-primary)' }}
                >
                  ยืนยันการจองส่วนกลาง
                </button>
              </form>

              <div className="rounded-2xl border p-5 card-surface space-y-3">
                <h3 className="font-extrabold text-lg">รายการจองของห้อง {dashboard.room.room_number}</h3>
                {dashboard.commonBookings.map((cb) => (
                  <div key={cb.id} className="p-3 rounded-xl border border-slate-200/60 flex items-center justify-between text-sm">
                    <div>
                      <p className="font-bold">{cb.facility_name}</p>
                      <p className="text-xs opacity-70">{cb.booking_date} • {cb.time_slot}</p>
                    </div>
                    <span className="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 text-xs font-bold">ยืนยันแล้ว</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* NOTIFICATIONS TAB */}
          {activeTab === 'notifications' && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <div className="rounded-2xl border p-5 card-surface space-y-4">
                <h3 className="font-extrabold text-lg">ช่องทางรับการแจ้งเตือน</h3>
                <p className="text-xs opacity-70">รองรับ Web Push, Email และ LINE Messaging API</p>
                <div className="space-y-3 text-sm">
                  <label className="flex items-center justify-between p-3 rounded-xl border border-slate-200/60 cursor-pointer">
                    <span className="flex items-center gap-2 font-semibold">
                      <Smartphone className="w-4 h-4 text-teal-600" /> Web Push Notification
                    </span>
                    <input
                      type="checkbox"
                      checked={Boolean(dashboard.user.push_enabled)}
                      onChange={() => toggleNotifChannel('push_enabled', dashboard.user.push_enabled)}
                      className="w-4 h-4 accent-teal-600"
                    />
                  </label>
                  <label className="flex items-center justify-between p-3 rounded-xl border border-slate-200/60 cursor-pointer">
                    <span className="flex items-center gap-2 font-semibold">
                      <Mail className="w-4 h-4 text-sky-600" /> Email Alert
                    </span>
                    <input
                      type="checkbox"
                      checked={Boolean(dashboard.user.email_enabled)}
                      onChange={() => toggleNotifChannel('email_enabled', dashboard.user.email_enabled)}
                      className="w-4 h-4 accent-teal-600"
                    />
                  </label>
                  <label className="flex items-center justify-between p-3 rounded-xl border border-slate-200/60 cursor-pointer">
                    <span className="flex items-center gap-2 font-semibold">
                      <MessageCircle className="w-4 h-4 text-emerald-600" /> LINE Messaging API
                    </span>
                    <input
                      type="checkbox"
                      checked={Boolean(dashboard.user.line_enabled)}
                      onChange={() => toggleNotifChannel('line_enabled', dashboard.user.line_enabled)}
                      className="w-4 h-4 accent-teal-600"
                    />
                  </label>
                </div>
                <button
                  onClick={sendTestNotification}
                  className="w-full py-2.5 rounded-xl text-white font-bold text-xs cursor-pointer"
                  style={{ backgroundColor: 'var(--brand-primary)' }}
                >
                  ทดสอบส่งแจ้งเตือนทุกช่องทางที่เปิด
                </button>
              </div>

              <div className="lg:col-span-2 rounded-2xl border p-5 card-surface space-y-3">
                <h3 className="font-extrabold text-lg">ประวัติการแจ้งเตือนล่าสุด</h3>
                {dashboard.notifications.map((n) => (
                  <div key={n.id} className="p-3.5 rounded-xl border border-slate-200/60 flex items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="px-2 py-0.5 rounded bg-slate-200 text-slate-800 text-[10px] font-bold uppercase">
                          {n.channel}
                        </span>
                        <span className="font-bold text-sm">{n.title}</span>
                      </div>
                      <p className="text-xs opacity-75">{n.body}</p>
                    </div>
                    <span className="text-[11px] opacity-60 shrink-0 flex items-center gap-1">
                      <Clock className="w-3 h-3" /> {new Date(n.created_at).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      ) : null}

      {/* PromptPay QR Modal */}
      {qrModalBill && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white text-slate-900 rounded-3xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-extrabold text-lg">ชำระบิลเดือน {qrModalBill.billing_month}</h3>
              <button onClick={() => setQrModalBill(null)} className="text-sm text-slate-500 hover:text-slate-900 cursor-pointer">
                ปิด
              </button>
            </div>
            <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 text-center space-y-2">
              <p className="text-xs font-bold text-sky-800">PromptPay Thai QR Payment</p>
              {qrData ? (
                <>
                  <img src={qrData.qrDataUrl} alt="PromptPay QR" className="w-56 h-56 mx-auto rounded-xl border border-slate-200 bg-white p-2" />
                  <p className="text-2xl font-extrabold text-teal-700">฿{qrModalBill.total_amount.toLocaleString()}</p>
                  <p className="text-xs text-slate-500">รหัสพร้อมเพย์โครงการ: {qrData.promptpay_id}</p>
                </>
              ) : (
                <div className="w-56 h-56 mx-auto bg-slate-200 animate-pulse rounded-xl" />
              )}
            </div>

            <label className="block w-full py-3 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-center font-bold text-sm cursor-pointer">
              <Upload className="w-4 h-4 inline mr-2" />
              {slipUploading ? 'กำลังอัปโหลดสลิป...' : 'อัปโหลดสลิปโอนเงินเพื่อยืนยัน'}
              <input type="file" accept="image/*" onChange={handleSlipUpload} className="hidden" />
            </label>
          </div>
        </div>
      )}
    </div>
  );
};
