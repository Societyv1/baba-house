import React, { useEffect, useState } from 'react';
import { Power, Wrench, Camera, CheckCircle2, Clock, MapPin, AlertTriangle } from 'lucide-react';
import { api, uploadFile } from '../api';
import { RoleLoginGate } from './RoleLoginGate';
import type { AuthSession, Property, Repair, TechnicianShift } from '../types';

interface TechnicianPortalProps {
  activeProperty: Property;
  session: AuthSession | null;
  onAuthenticated: (session: AuthSession) => void;
  sseVersion: number;
}

export const TechnicianPortal: React.FC<TechnicianPortalProps> = ({
  activeProperty,
  session,
  onAuthenticated,
  sseVersion,
}) => {
  const [shifts, setShifts] = useState<TechnicianShift[]>([]);
  const [repairs, setRepairs] = useState<Repair[]>([]);
  const [loading, setLoading] = useState(true);
  const [afterPhotos, setAfterPhotos] = useState<Record<string, string>>({});
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [uploadingId, setUploadingId] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const isAuthorized = Boolean(session?.token && session.propertyId === activeProperty.id && session.role === 'technician');
  const techId = session?.user.id || '';

  const loadData = async () => {
    if (!isAuthorized || !session) return;
    setLoading(true);
    try {
      const [shiftRes, repairRes] = await Promise.all([
        api<{ shifts: TechnicianShift[] }>(`/api/technician-shifts?property_id=${activeProperty.id}`, { token: session.token }),
        api<Repair[]>(`/api/repairs?property_id=${activeProperty.id}`, { token: session.token }),
      ]);
      setShifts(shiftRes.shifts);
      setRepairs(repairRes);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [activeProperty.id, session?.token, sseVersion]);

  if (!isAuthorized || !session) {
    return <RoleLoginGate property={activeProperty} role="technician" onAuthenticated={onAuthenticated} />;
  }

  const myShift = shifts.find((s) => s.technician_id === techId);

  const toggleShift = async () => {
    if (!myShift) return;
    const nextOnDuty = !myShift.is_on_duty;
    await api(`/api/technicians/${techId}/shift`, {
      method: 'POST',
      token: session.token,
      body: JSON.stringify({
        property_id: activeProperty.id,
        is_on_duty: nextOnDuty,
      }),
    });
    setMessage(nextOnDuty ? 'บันทึกเข้าเวรเรียบร้อย — สถานะอัปเดตไปหน้าจอลูกบ้านทันที' : 'บันทึกออกเวรเรียบร้อยแล้ว');
    loadData();
  };

  const acceptRepair = async (repairId: string) => {
    await api(`/api/repairs/${repairId}/accept`, {
      method: 'POST',
      token: session.token,
      body: JSON.stringify({
        property_id: activeProperty.id,
        technician_id: techId,
      }),
    });
    setMessage('รับงานซ่อมแล้ว สถานะของคุณถูกปรับเป็น "กำลังติดซ่อม" บนหน้าจอลูกบ้าน');
    loadData();
  };

  const handleAfterPhotoUpload = async (repairId: string, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingId(repairId);
    try {
      const uploaded = await uploadFile(file);
      setAfterPhotos((prev) => ({ ...prev, [repairId]: uploaded.url }));
    } finally {
      setUploadingId(null);
    }
  };

  const completeRepair = async (repairId: string) => {
    const afterUrl = afterPhotos[repairId];
    if (!afterUrl) {
      setMessage('⚠️ บังคับต้องอัปโหลดรูปหลังซ่อมเสร็จก่อนปิดงาน');
      return;
    }
    await api(`/api/repairs/${repairId}/complete`, {
      method: 'POST',
      token: session.token,
      body: JSON.stringify({
        property_id: activeProperty.id,
        technician_id: techId,
        after_image: afterUrl,
        technician_note: notes[repairId] || 'ซ่อมแซมและทดสอบการใช้งานเรียบร้อย',
      }),
    });
    setMessage('✅ ปิดงานซ่อมเรียบร้อย! ระบบส่งรูปหลังซ่อมให้ลูกบ้านแล้ว');
    loadData();
  };

  const activeJobs = repairs.filter(
    (r) => r.status === 'pending' || (r.status === 'in_progress' && (r.technician_id === techId || !r.technician_id))
  );
  const completedJobs = repairs.filter((r) => r.status === 'completed' && r.technician_id === techId);

  return (
    <div className="max-w-xl mx-auto px-4 py-6 space-y-5">
      {/* Mobile-First Giant Shift Toggle Card */}
      <div className="rounded-3xl border p-6 card-surface shadow-md space-y-4 text-center">
        <div className="space-y-1">
          <p className="text-xs font-bold uppercase tracking-wider opacity-60">{activeProperty.name}</p>
          <h1 className="text-2xl font-extrabold">{session.user.name}</h1>
          <p className="text-sm opacity-75">{myShift?.specialty || 'ช่างซ่อมบำรุงประจำโครงการ'}</p>
        </div>

        <div className="flex justify-center">
          <span
            className={`px-4 py-1.5 rounded-full text-sm font-extrabold ${
              !myShift?.is_on_duty
                ? 'bg-slate-200 text-slate-700'
                : myShift.availability === 'available'
                  ? 'bg-emerald-100 text-emerald-800'
                  : 'bg-amber-100 text-amber-800'
            }`}
          >
            สถานะปัจจุบัน:{' '}
            {!myShift?.is_on_duty ? 'ออกเวร (Off Duty)' : myShift.availability === 'available' ? 'เข้าเวร • ว่างพร้อมรับงาน' : 'เข้าเวร • กำลังติดซ่อม'}
          </span>
        </div>

        <button
          onClick={toggleShift}
          className={`w-full py-5 rounded-2xl text-white font-extrabold text-lg shadow-lg flex items-center justify-center gap-3 active:scale-[0.98] transition cursor-pointer ${
            myShift?.is_on_duty ? 'bg-rose-600 hover:bg-rose-700' : 'bg-emerald-600 hover:bg-emerald-700'
          }`}
        >
          <Power className="w-6 h-6" />
          {myShift?.is_on_duty ? 'กดออกเวร (Go Off Duty)' : 'กดเข้าเวร (Go On Duty)'}
        </button>
      </div>

      {message && (
        <div className="p-3.5 rounded-2xl bg-sky-50 border border-sky-200 text-sky-900 text-sm font-semibold text-center">
          {message}
        </div>
      )}

      {/* Repair Queue */}
      <div className="space-y-4">
        <h2 className="font-extrabold text-lg flex items-center gap-2">
          <Wrench className="w-5 h-5 brand-text" /> งานซ่อมที่รอดำเนินการ ({activeJobs.length})
        </h2>

        {loading ? (
          <div className="h-44 rounded-2xl bg-slate-200 animate-pulse" />
        ) : activeJobs.length === 0 ? (
          <div className="rounded-2xl border p-8 text-center card-surface opacity-70 text-sm">
            ไม่มีงานซ่อมค้างในโครงการนี้
          </div>
        ) : (
          activeJobs.map((job) => {
            const hasAfterPhoto = Boolean(afterPhotos[job.id]);
            return (
              <div key={job.id} className="rounded-3xl border p-5 card-surface shadow-sm space-y-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2 text-xs font-bold brand-text">
                      <MapPin className="w-3.5 h-3.5" /> ห้อง {job.room_number}
                      <span>•</span>
                      <Clock className="w-3.5 h-3.5" /> {job.preferred_time || 'เข้าซ่อมได้'}
                    </div>
                    <h3 className="font-extrabold text-lg mt-1">{job.title}</h3>
                    <p className="text-sm opacity-75">{job.description}</p>
                  </div>
                  <span
                    className={`px-3 py-1 rounded-full text-xs font-bold shrink-0 ${
                      job.status === 'pending' ? 'bg-slate-200 text-slate-800' : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {job.status === 'pending' ? 'รอรับงาน' : 'กำลังซ่อม'}
                  </span>
                </div>

                {/* Before media */}
                <div>
                  <p className="text-xs font-bold mb-1.5 opacity-70">รูปอาการก่อนซ่อมจากลูกบ้าน:</p>
                  <img
                    src={job.before_media[0]?.url || '/images/repair-ac.svg'}
                    alt="Before repair"
                    className="w-full h-44 object-cover rounded-2xl border border-slate-200"
                  />
                </div>

                {job.status === 'pending' ? (
                  <button
                    onClick={() => acceptRepair(job.id)}
                    className="w-full py-4 rounded-2xl text-white font-extrabold text-base shadow cursor-pointer"
                    style={{ backgroundColor: 'var(--brand-primary)' }}
                  >
                    รับงานซ่อมนี้ทันที
                  </button>
                ) : (
                  <div className="space-y-3 pt-2 border-t border-slate-200/70">
                    <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 shrink-0" />
                      <span>บังคับอัปโหลดรูปหลังซ่อมเสร็จ จึงจะกดปิดงานได้</span>
                    </div>

                    <label className="w-full py-4 rounded-2xl border-2 border-dashed border-teal-500 bg-teal-50/40 text-teal-800 font-bold text-sm flex items-center justify-center gap-2 cursor-pointer">
                      <Camera className="w-5 h-5" />
                      {uploadingId === job.id
                        ? 'กำลังอัปโหลดรูป...'
                        : hasAfterPhoto
                          ? 'เปลี่ยนรูปหลังซ่อมเสร็จ ✓'
                          : 'ถ่ายรูป / อัปโหลดรูปหลังซ่อมเสร็จ *'}
                      <input type="file" accept="image/*" onChange={(e) => handleAfterPhotoUpload(job.id, e)} className="hidden" />
                    </label>

                    {hasAfterPhoto && (
                      <img src={afterPhotos[job.id]} alt="After preview" className="w-full h-40 object-cover rounded-2xl border-2 border-emerald-400" />
                    )}

                    <input
                      type="text"
                      value={notes[job.id] || ''}
                      onChange={(e) => setNotes((prev) => ({ ...prev, [job.id]: e.target.value }))}
                      placeholder="หมายเหตุการซ่อมถึงลูกบ้าน (เช่น เปลี่ยนอะไหล่เรียบร้อย)"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-transparent text-sm"
                    />

                    <button
                      onClick={() => completeRepair(job.id)}
                      disabled={!hasAfterPhoto}
                      className="w-full py-4 rounded-2xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 disabled:text-slate-500 text-white font-extrabold text-base shadow cursor-pointer transition"
                    >
                      <CheckCircle2 className="w-5 h-5 inline mr-2" />
                      อัปโหลดรูป & ปิดงานซ่อม
                    </button>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Completed Jobs History */}
      {completedJobs.length > 0 && (
        <div className="space-y-3 pt-4">
          <h3 className="font-bold text-sm opacity-75">งานที่ปิดเรียบร้อยแล้ว ({completedJobs.length})</h3>
          {completedJobs.map((job) => (
            <div key={job.id} className="rounded-2xl border p-4 card-surface flex items-center justify-between gap-3">
              <div>
                <p className="font-bold text-sm">ห้อง {job.room_number} • {job.title}</p>
                <p className="text-xs text-emerald-700">{job.technician_note}</p>
              </div>
              <span className="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 text-xs font-bold">เสร็จสิ้น</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
