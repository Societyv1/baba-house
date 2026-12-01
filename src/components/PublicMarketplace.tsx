import React, { useEffect, useMemo, useState } from 'react';
import {
  Search,
  MapPin,
  Heart,
  Scale,
  Maximize2,
  Building,
  Sparkles,
  Calculator,
  Calendar,
  MessageSquare,
  X,
  CheckCircle2,
  Navigation,
  ExternalLink,
  SlidersHorizontal,
} from 'lucide-react';
import { api } from '../api';
import type { Listing, Property } from '../types';

interface PublicMarketplaceProps {
  properties: Property[];
  activeProperty: Property | null;
  savedIds: string[];
  compareIds: string[];
  onToggleSave: (id: string) => void;
  onToggleCompare: (id: string) => void;
  showCompareModal: boolean;
  onCloseCompareModal: () => void;
}

export const PublicMarketplace: React.FC<PublicMarketplaceProps> = ({
  properties,
  activeProperty,
  savedIds,
  compareIds,
  onToggleSave,
  onToggleCompare,
  showCompareModal,
  onCloseCompareModal,
}) => {
  const [listings, setListings] = useState<Listing[]>([]);
  const [loading, setLoading] = useState(true);

  // Filters
  const [tenantScope, setTenantScope] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [locationFilter, setLocationFilter] = useState('all');
  const [dealType, setDealType] = useState<'all' | 'rent' | 'sale'>('all');
  const [roomType, setRoomType] = useState<'all' | 'condo' | 'dorm'>('all');
  const [maxPrice, setMaxPrice] = useState<string>('');
  const [minSize, setMinSize] = useState<string>('');

  // Selected room for Detail modal
  const [selectedListing, setSelectedListing] = useState<Listing | null>(null);
  const [activeImageIdx, setActiveImageIdx] = useState(0);

  // Calculator state
  const [calcMode, setCalcMode] = useState<'rent' | 'loan'>('rent');
  const [downPaymentPct, setDownPaymentPct] = useState(15);
  const [loanYears, setLoanYears] = useState(25);
  const [interestRate, setInterestRate] = useState(3.5);
  const [leaseMonths, setLeaseMonths] = useState(12);

  // Booking / Chat form
  const [contactMode, setContactMode] = useState<'viewing' | 'chat'>('viewing');
  const [guestName, setGuestName] = useState('');
  const [guestPhone, setGuestPhone] = useState('');
  const [visitDate, setVisitDate] = useState('2026-12-05');
  const [visitTime, setVisitTime] = useState('14:00');
  const [contactMsg, setContactMsg] = useState('');
  const [bookingFeedback, setBookingFeedback] = useState<string | null>(null);
  const [submittingBooking, setSubmittingBooking] = useState(false);

  const loadListings = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (tenantScope !== 'all') params.set('property_id', tenantScope);
      if (locationFilter !== 'all') params.set('location', locationFilter);
      if (dealType !== 'all') params.set('deal_type', dealType);
      if (roomType !== 'all') params.set('type', roomType);
      if (maxPrice) params.set('maxPrice', maxPrice);
      if (minSize) params.set('minSize', minSize);
      if (searchQuery.trim()) params.set('q', searchQuery.trim());

      const data = await api<Listing[]>(`/api/listings?${params.toString()}`);
      setListings(data);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadListings();
  }, [tenantScope, locationFilter, dealType, roomType, maxPrice, minSize]);

  const openDetail = (item: Listing) => {
    setSelectedListing(item);
    setActiveImageIdx(0);
    setCalcMode(item.deal_type === 'sale' ? 'loan' : 'rent');
    setBookingFeedback(null);
  };

  // Expense & Loan Calculations
  const calcResult = useMemo(() => {
    if (!selectedListing) return null;
    if (calcMode === 'rent') {
      const monthly = selectedListing.deal_type === 'rent' ? selectedListing.price : Math.round(selectedListing.price * 0.0045);
      const deposit = monthly * (selectedListing.deposit_months || 2);
      const upfront = monthly + deposit;
      const totalContract = monthly * leaseMonths;
      return { kind: 'rent' as const, monthly, deposit, upfront, totalContract };
    } else {
      const propertyPrice = selectedListing.deal_type === 'sale' ? selectedListing.price : selectedListing.price * 220;
      const downPayment = (propertyPrice * downPaymentPct) / 100;
      const principal = propertyPrice - downPayment;
      const monthlyRate = interestRate / 100 / 12;
      const n = loanYears * 12;
      const monthlyPayment =
        monthlyRate === 0
          ? principal / n
          : (principal * monthlyRate * Math.pow(1 + monthlyRate, n)) / (Math.pow(1 + monthlyRate, n) - 1);
      const totalPaid = monthlyPayment * n;
      const totalInterest = totalPaid - principal;
      return { kind: 'loan' as const, propertyPrice, downPayment, principal, monthlyPayment, totalInterest };
    }
  }, [selectedListing, calcMode, downPaymentPct, loanYears, interestRate, leaseMonths]);

  const handleBookingSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedListing) return;
    setSubmittingBooking(true);
    setBookingFeedback(null);
    try {
      await api('/api/bookings', {
        method: 'POST',
        body: JSON.stringify({
          property_id: selectedListing.property_id,
          listing_id: selectedListing.id,
          guest_name: guestName,
          guest_phone: guestPhone,
          visit_date: contactMode === 'viewing' ? visitDate : '',
          visit_time: contactMode === 'viewing' ? visitTime : '',
          type: contactMode,
          message: contactMsg,
        }),
      });
      setBookingFeedback(
        contactMode === 'viewing'
          ? 'ส่งคำขอนัดดูห้องเรียบร้อยแล้ว! เจ้าของโครงการ/นิติฯ ได้รับการแจ้งเตือนทันที'
          : 'ส่งข้อความถึงนิติฯ เรียบร้อยแล้ว! ทีมงานจะติดต่อกลับทางเบอร์โทรของคุณ'
      );
      setContactMsg('');
    } catch (err) {
      setBookingFeedback(err instanceof Error ? err.message : 'เกิดข้อผิดพลาด');
    } finally {
      setSubmittingBooking(false);
    }
  };

  const savedListings = listings.filter((l) => savedIds.includes(l.id));
  const compareListings = listings.filter((l) => compareIds.includes(l.id));

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
      {/* Hero & Search Banner */}
      <section className="rounded-3xl p-6 sm:p-8 text-white shadow-lg relative overflow-hidden" style={{ background: 'linear-gradient(135deg, #0f766e 0%, #115e59 50%, #1e293b 100%)' }}>
        <div className="max-w-3xl space-y-3 relative z-10">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/15 text-xs font-semibold backdrop-blur-sm">
            <Sparkles className="w-3.5 h-3.5 text-amber-300" />
            <span>Public Marketplace — ค้นหาห้องว่าง เปรียบเทียบ คำนวณค่างวด นัดดูห้องจริง</span>
          </div>
          <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight leading-snug">
            ค้นหาคอนโด & หอพักคุณภาพ <br className="hidden sm:block" />
            พร้อมระบบบริหารลูกบ้านครบวงจรในแอปเดียว
          </h1>
          <p className="text-sm sm:text-base text-teal-100">
            คัดสรรห้องจริงจากโครงการพันธมิตร BABA HOUSE เช็กค่าใช้จ่ายล่วงหน้า เปรียบเทียบสเปก และนัดเข้าชมได้ทันที
          </p>
        </div>

        {/* Search & Filter Bar */}
        <div className="mt-6 bg-white text-slate-900 rounded-2xl p-4 shadow-xl grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 relative z-10">
          <div className="lg:col-span-2 flex items-center gap-2 px-3 py-2 rounded-xl bg-slate-50 border border-slate-200">
            <Search className="w-4 h-4 text-slate-400 shrink-0" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && loadListings()}
              placeholder="ค้นหาชื่อโครงการ ทำเล BTS/MRT..."
              className="w-full bg-transparent text-sm focus:outline-none"
            />
          </div>

          <select
            value={locationFilter}
            onChange={(e) => setLocationFilter(e.target.value)}
            className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-sm font-medium focus:outline-none"
          >
            <option value="all">ทุกทำเล</option>
            <option value="สุขุมวิท">สุขุมวิท / พร้อมพงษ์</option>
            <option value="รัชดา">รัชดา / ห้วยขวาง</option>
          </select>

          <select
            value={dealType}
            onChange={(e) => setDealType(e.target.value as 'all' | 'rent' | 'sale')}
            className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-sm font-medium focus:outline-none"
          >
            <option value="all">เช่า & ซื้อทั้งหมด</option>
            <option value="rent">เช่ารายเดือน</option>
            <option value="sale">ซื้อ / ขายขาด</option>
          </select>

          <select
            value={roomType}
            onChange={(e) => setRoomType(e.target.value as 'all' | 'condo' | 'dorm')}
            className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-sm font-medium focus:outline-none"
          >
            <option value="all">คอนโด & หอพัก</option>
            <option value="condo">คอนโดมิเนียม</option>
            <option value="dorm">หอพักโมเดิร์น</option>
          </select>

          <button
            onClick={loadListings}
            className="px-4 py-2 rounded-xl text-white font-semibold text-sm shadow-sm hover:opacity-95 transition cursor-pointer"
            style={{ backgroundColor: 'var(--brand-primary)' }}
          >
            ค้นหาห้อง ({listings.length})
          </button>

          {/* Second row extra filters */}
          <div className="sm:col-span-2 lg:col-span-6 flex flex-wrap items-center gap-3 pt-2 border-t border-slate-100 text-xs">
            <span className="flex items-center gap-1 text-slate-500 font-semibold">
              <SlidersHorizontal className="w-3.5 h-3.5" /> ตัวกรองเพิ่มเติม:
            </span>
            <select
              value={tenantScope}
              onChange={(e) => setTenantScope(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200 font-medium"
            >
              <option value="all">ทุกโครงการใน BABA HOUSE</option>
              {properties.map((p) => (
                <option key={p.id} value={p.id}>
                  เฉพาะ {p.name}
                </option>
              ))}
            </select>
            <div className="flex items-center gap-1.5">
              <span className="text-slate-500">งบไม่เกิน:</span>
              <input
                type="number"
                value={maxPrice}
                onChange={(e) => setMaxPrice(e.target.value)}
                placeholder="เช่น 30000"
                className="w-28 px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200"
              />
              <span className="text-slate-400">บาท</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="text-slate-500">ขนาดขั้นต่ำ:</span>
              <input
                type="number"
                value={minSize}
                onChange={(e) => setMinSize(e.target.value)}
                placeholder="เช่น 28"
                className="w-20 px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200"
              />
              <span className="text-slate-400">ตร.ม.</span>
            </div>
            {activeProperty && (
              <button
                onClick={() => setTenantScope(tenantScope === activeProperty.id ? 'all' : activeProperty.id)}
                className="ml-auto text-teal-700 font-semibold hover:underline cursor-pointer"
              >
                {tenantScope === activeProperty.id ? 'แสดงทุกโครงการ' : `กรองเฉพาะ ${activeProperty.name}`}
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Listings Grid */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-96 rounded-2xl bg-slate-200 animate-pulse" />
          ))}
        </div>
      ) : listings.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center space-y-2">
          <Building className="w-10 h-10 text-slate-300 mx-auto" />
          <p className="font-semibold text-slate-700">ไม่พบห้องพักที่ตรงกับเงื่อนไข</p>
          <p className="text-sm text-slate-500">ลองปรับช่วงราคา ทำเล หรือล้างตัวกรองเพื่อดูรายการทั้งหมด</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {listings.map((item) => {
            const isSaved = savedIds.includes(item.id);
            const isCompared = compareIds.includes(item.id);
            return (
              <article
                key={item.id}
                className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs hover:shadow-lg transition-all flex flex-col group"
              >
                <div className="relative h-52 overflow-hidden bg-slate-100 cursor-pointer" onClick={() => openDetail(item)}>
                  <img
                    src={item.images[0] || '/images/room-condo-1.jpg'}
                    alt={item.title}
                    className="w-full h-full object-cover group-hover:scale-105 transition duration-500"
                  />
                  <div className="absolute top-3 left-3 flex flex-wrap gap-1.5">
                    <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-slate-900/80 text-white backdrop-blur-xs">
                      {item.type === 'condo' ? 'คอนโด' : 'หอพัก'} • {item.deal_type === 'rent' ? 'เช่า' : 'ขาย'}
                    </span>
                    {item.promo_badge && (
                      <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-500 text-white shadow-xs">
                        {item.promo_badge}
                      </span>
                    )}
                  </div>

                  {/* Heart & Compare quick buttons */}
                  <div className="absolute top-3 right-3 flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                    <button
                      onClick={() => onToggleSave(item.id)}
                      title="บันทึกรายการโปรด"
                      className="w-8 h-8 rounded-full bg-white/90 hover:bg-white flex items-center justify-center shadow-sm cursor-pointer"
                    >
                      <Heart className={`w-4 h-4 ${isSaved ? 'fill-rose-500 text-rose-500' : 'text-slate-600'}`} />
                    </button>
                    <button
                      onClick={() => onToggleCompare(item.id)}
                      title="เลือกเปรียบเทียบ (สูงสุด 3 ห้อง)"
                      className={`w-8 h-8 rounded-full flex items-center justify-center shadow-sm cursor-pointer ${
                        isCompared ? 'bg-teal-600 text-white' : 'bg-white/90 hover:bg-white text-slate-600'
                      }`}
                    >
                      <Scale className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
                  <div className="space-y-1.5 cursor-pointer" onClick={() => openDetail(item)}>
                    <div className="flex items-center gap-1 text-xs text-slate-500">
                      <MapPin className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                      <span className="truncate">{item.location}</span>
                    </div>
                    <h3 className="font-bold text-slate-900 line-clamp-2 leading-snug group-hover:text-teal-700 transition">
                      {item.title}
                    </h3>
                    <div className="flex items-center gap-3 text-xs text-slate-500 pt-1">
                      <span className="flex items-center gap-1">
                        <Maximize2 className="w-3.5 h-3.5" /> {item.size_sqm} ตร.ม.
                      </span>
                      <span>ชั้น {item.floor}</span>
                      <span>{item.bedrooms} นอน • {item.bathrooms} น้ำ</span>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                    <div>
                      <p className="text-lg font-extrabold text-teal-700">
                        ฿{item.price.toLocaleString()}
                        <span className="text-xs font-medium text-slate-500">
                          {item.deal_type === 'rent' ? ' / เดือน' : ' (ราคาขาย)'}
                        </span>
                      </p>
                    </div>
                    <button
                      onClick={() => openDetail(item)}
                      className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-teal-700 text-white text-xs font-semibold transition cursor-pointer"
                    >
                      ดูรายละเอียด
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Property Detail Modal */}
      {selectedListing && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-5xl w-full max-h-[92vh] overflow-y-auto shadow-2xl border border-slate-200">
            {/* Header */}
            <div className="sticky top-0 z-20 bg-white/95 backdrop-blur-sm border-b border-slate-100 px-6 py-4 flex items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2 text-xs text-slate-500">
                  <span className="font-semibold text-teal-700">{selectedListing.property_name}</span>
                  <span>•</span>
                  <span>{selectedListing.location}</span>
                </div>
                <h2 className="text-lg sm:text-xl font-extrabold text-slate-900">{selectedListing.title}</h2>
              </div>
              <button
                onClick={() => setSelectedListing(null)}
                className="p-2 rounded-full hover:bg-slate-100 text-slate-500 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Left 2 cols: Gallery, Info, Map, Calculator */}
              <div className="lg:col-span-2 space-y-6">
                {/* Photo Gallery */}
                <div className="space-y-2">
                  <div className="h-64 sm:h-80 rounded-2xl overflow-hidden bg-slate-100 relative">
                    <img
                      src={selectedListing.images[activeImageIdx] || '/images/room-condo-1.jpg'}
                      alt={selectedListing.title}
                      className="w-full h-full object-cover"
                    />
                    {selectedListing.promo_badge && (
                      <span className="absolute top-3 left-3 px-3 py-1 rounded-full bg-amber-500 text-white text-xs font-bold shadow">
                        {selectedListing.promo_badge}
                      </span>
                    )}
                  </div>
                  {selectedListing.images.length > 1 && (
                    <div className="flex gap-2 overflow-x-auto">
                      {selectedListing.images.map((img, idx) => (
                        <button
                          key={idx}
                          onClick={() => setActiveImageIdx(idx)}
                          className={`w-20 h-14 rounded-xl overflow-hidden border-2 cursor-pointer ${
                            idx === activeImageIdx ? 'border-teal-600' : 'border-transparent opacity-70'
                          }`}
                        >
                          <img src={img} alt="" className="w-full h-full object-cover" />
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Specs & Description */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                    <p className="text-xs text-slate-500">ราคา</p>
                    <p className="font-extrabold text-teal-700">
                      ฿{selectedListing.price.toLocaleString()}
                      {selectedListing.deal_type === 'rent' ? '/ด.' : ''}
                    </p>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                    <p className="text-xs text-slate-500">ขนาดห้อง</p>
                    <p className="font-bold text-slate-900">{selectedListing.size_sqm} ตร.ม.</p>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                    <p className="text-xs text-slate-500">ชั้นที่</p>
                    <p className="font-bold text-slate-900">ชั้น {selectedListing.floor}</p>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                    <p className="text-xs text-slate-500">มัดจำ / ประเภท</p>
                    <p className="font-bold text-slate-900">
                      {selectedListing.deal_type === 'rent' ? `${selectedListing.deposit_months} เดือน` : 'ขายขาด'}
                    </p>
                  </div>
                </div>

                <div>
                  <h3 className="font-bold text-slate-900 mb-1.5">รายละเอียดห้องพัก</h3>
                  <p className="text-sm text-slate-600 leading-relaxed">{selectedListing.description}</p>
                </div>

                <div>
                  <h3 className="font-bold text-slate-900 mb-2">สิ่งอำนวยความสะดวก</h3>
                  <div className="flex flex-wrap gap-2">
                    {selectedListing.amenities.map((am) => (
                      <span
                        key={am}
                        className="px-3 py-1.5 rounded-xl bg-teal-50 text-teal-800 border border-teal-100 text-xs font-semibold"
                      >
                        ✓ {am}
                      </span>
                    ))}
                  </div>
                </div>

                {/* Location Map Preview */}
                <div className="rounded-2xl border border-slate-200 overflow-hidden bg-slate-50">
                  <div className="p-4 flex items-center justify-between gap-2 border-b border-slate-200 bg-white">
                    <div className="flex items-center gap-2">
                      <Navigation className="w-4 h-4 text-teal-600" />
                      <div>
                        <p className="text-sm font-bold text-slate-900">แผนที่ทำเลโครงการ</p>
                        <p className="text-xs text-slate-500">{selectedListing.address}</p>
                      </div>
                    </div>
                    <a
                      href={`https://www.google.com/maps?q=${selectedListing.lat},${selectedListing.lng}`}
                      target="_blank"
                      rel="noreferrer"
                      className="flex items-center gap-1 text-xs font-semibold text-teal-700 hover:underline"
                    >
                      เปิด Google Maps <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                  <div className="h-44 relative bg-gradient-to-br from-teal-50 via-slate-100 to-amber-50 flex items-center justify-center">
                    <svg className="absolute inset-0 w-full h-full opacity-35" viewBox="0 0 600 200">
                      <path d="M0 80 H600 M0 140 H600 M120 0 V200 M300 0 V200 M480 0 V200" stroke="#94a3b8" strokeWidth="2" strokeDasharray="6 6" />
                      <path d="M40 160 Q280 50 560 110" stroke="#0f766e" strokeWidth="4" fill="none" />
                    </svg>
                    <div className="relative z-10 flex flex-col items-center">
                      <div className="px-3 py-1.5 rounded-xl bg-slate-900 text-white text-xs font-bold shadow-lg flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-amber-400" />
                        <span>{selectedListing.property_name}</span>
                      </div>
                      <span className="mt-1 text-[11px] font-mono bg-white/90 px-2 py-0.5 rounded border border-slate-200 text-slate-600">
                        Lat {selectedListing.lat.toFixed(4)}, Lng {selectedListing.lng.toFixed(4)}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Expense & Loan Calculator */}
                <div className="rounded-2xl border border-slate-200 p-4 sm:p-5 bg-slate-50 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Calculator className="w-5 h-5 text-teal-700" />
                      <h3 className="font-bold text-slate-900">เครื่องมือคำนวณค่าใช้จ่ายเบื้องต้น</h3>
                    </div>
                    <div className="flex rounded-xl bg-white p-1 border border-slate-200 text-xs font-semibold">
                      <button
                        onClick={() => setCalcMode('rent')}
                        className={`px-3 py-1.5 rounded-lg cursor-pointer ${calcMode === 'rent' ? 'bg-teal-700 text-white' : 'text-slate-600'}`}
                      >
                        คำนวณค่าเช่า + มัดจำ
                      </button>
                      <button
                        onClick={() => setCalcMode('loan')}
                        className={`px-3 py-1.5 rounded-lg cursor-pointer ${calcMode === 'loan' ? 'bg-teal-700 text-white' : 'text-slate-600'}`}
                      >
                        คำนวณค่างวด & ดอกเบี้ย
                      </button>
                    </div>
                  </div>

                  {calcResult?.kind === 'rent' ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="space-y-3">
                        <label className="block text-xs font-semibold text-slate-600">
                          ระยะเวลาสัญญาเช่า: <span className="text-teal-700">{leaseMonths} เดือน</span>
                          <input
                            type="range"
                            min={3}
                            max={24}
                            step={3}
                            value={leaseMonths}
                            onChange={(e) => setLeaseMonths(Number(e.target.value))}
                            className="w-full mt-1 accent-teal-700"
                          />
                        </label>
                        <p className="text-xs text-slate-500">
                          คำนวณจากค่าเช่า ฿{calcResult.monthly.toLocaleString()}/ด. + เงินมัดจำ {selectedListing.deposit_months || 2} เดือน
                        </p>
                      </div>
                      <div className="bg-white rounded-xl p-4 border border-slate-200 space-y-1.5 text-sm">
                        <div className="flex justify-between">
                          <span className="text-slate-500">เงินมัดจำประกันห้อง:</span>
                          <span className="font-semibold">฿{calcResult.deposit.toLocaleString()}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-500">จ่ายวันทำสัญญา (มัดจำ + เดือนแรก):</span>
                          <span className="font-extrabold text-teal-700">฿{calcResult.upfront.toLocaleString()}</span>
                        </div>
                        <div className="flex justify-between text-xs pt-1 border-t border-slate-100">
                          <span className="text-slate-500">ค่าเช่ารวมตลอดสัญญา {leaseMonths} เดือน:</span>
                          <span className="font-semibold">฿{calcResult.totalContract.toLocaleString()}</span>
                        </div>
                      </div>
                    </div>
                  ) : calcResult?.kind === 'loan' ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="space-y-2.5 text-xs">
                        <label className="block font-semibold text-slate-600">
                          เงินดาวน์ ({downPaymentPct}%): ฿{Math.round(calcResult.downPayment).toLocaleString()}
                          <input
                            type="range"
                            min={5}
                            max={50}
                            step={5}
                            value={downPaymentPct}
                            onChange={(e) => setDownPaymentPct(Number(e.target.value))}
                            className="w-full accent-teal-700"
                          />
                        </label>
                        <label className="block font-semibold text-slate-600">
                          ระยะเวลาผ่อน ({loanYears} ปี)
                          <input
                            type="range"
                            min={5}
                            max={35}
                            step={5}
                            value={loanYears}
                            onChange={(e) => setLoanYears(Number(e.target.value))}
                            className="w-full accent-teal-700"
                          />
                        </label>
                        <label className="block font-semibold text-slate-600">
                          อัตราดอกเบี้ยต่อปี ({interestRate}%)
                          <input
                            type="range"
                            min={1.5}
                            max={7.5}
                            step={0.25}
                            value={interestRate}
                            onChange={(e) => setInterestRate(Number(e.target.value))}
                            className="w-full accent-teal-700"
                          />
                        </label>
                      </div>
                      <div className="bg-white rounded-xl p-4 border border-slate-200 space-y-2 text-sm">
                        <div className="flex justify-between">
                          <span className="text-slate-500">ยอดกู้สุทธิ:</span>
                          <span className="font-semibold">฿{Math.round(calcResult.principal).toLocaleString()}</span>
                        </div>
                        <div className="flex justify-between items-baseline">
                          <span className="text-slate-500">ผ่อนชำระต่อเดือน:</span>
                          <span className="text-xl font-extrabold text-teal-700">
                            ฿{Math.round(calcResult.monthlyPayment).toLocaleString()}
                          </span>
                        </div>
                        <div className="flex justify-between text-xs pt-2 border-t border-slate-100">
                          <span className="text-slate-500">ดอกเบี้ยรวมตลอดสัญญา:</span>
                          <span className="font-semibold text-amber-700">
                            ฿{Math.round(calcResult.totalInterest).toLocaleString()}
                          </span>
                        </div>
                      </div>
                    </div>
                  ) : null}
                </div>
              </div>

              {/* Right Col: Booking & Chat Contact */}
              <div className="space-y-4">
                <div className="rounded-2xl border border-slate-200 p-5 bg-white shadow-sm sticky top-24 space-y-4">
                  <div className="flex rounded-xl bg-slate-100 p-1 text-xs font-bold">
                    <button
                      onClick={() => setContactMode('viewing')}
                      className={`flex-1 py-2 rounded-lg flex items-center justify-center gap-1.5 cursor-pointer ${
                        contactMode === 'viewing' ? 'bg-white text-teal-700 shadow-xs' : 'text-slate-600'
                      }`}
                    >
                      <Calendar className="w-3.5 h-3.5" /> นัดดูห้องจริง
                    </button>
                    <button
                      onClick={() => setContactMode('chat')}
                      className={`flex-1 py-2 rounded-lg flex items-center justify-center gap-1.5 cursor-pointer ${
                        contactMode === 'chat' ? 'bg-white text-teal-700 shadow-xs' : 'text-slate-600'
                      }`}
                    >
                      <MessageSquare className="w-3.5 h-3.5" /> แชตถามนิติฯ
                    </button>
                  </div>

                  <form onSubmit={handleBookingSubmit} className="space-y-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">ชื่อ-นามสกุล *</label>
                      <input
                        required
                        type="text"
                        value={guestName}
                        onChange={(e) => setGuestName(e.target.value)}
                        placeholder="เช่น คุณสมหญิง ใจดี"
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-teal-600"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">เบอร์โทรศัพท์ *</label>
                      <input
                        required
                        type="tel"
                        value={guestPhone}
                        onChange={(e) => setGuestPhone(e.target.value)}
                        placeholder="08X-XXX-XXXX"
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-teal-600"
                      />
                    </div>

                    {contactMode === 'viewing' && (
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block text-xs font-semibold text-slate-600 mb-1">วันที่สะดวก</label>
                          <input
                            type="date"
                            value={visitDate}
                            onChange={(e) => setVisitDate(e.target.value)}
                            className="w-full px-2.5 py-2 rounded-xl border border-slate-200 text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-600 mb-1">เวลา</label>
                          <input
                            type="time"
                            value={visitTime}
                            onChange={(e) => setVisitTime(e.target.value)}
                            className="w-full px-2.5 py-2 rounded-xl border border-slate-200 text-xs"
                          />
                        </div>
                      </div>
                    )}

                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">
                        {contactMode === 'viewing' ? 'หมายเหตุเพิ่มเติม' : 'ข้อความถึงเจ้าของ/นิติฯ *'}
                      </label>
                      <textarea
                        rows={3}
                        required={contactMode === 'chat'}
                        value={contactMsg}
                        onChange={(e) => setContactMsg(e.target.value)}
                        placeholder={contactMode === 'viewing' ? 'เช่น ขอชมห้องตัวอย่างและโซนที่จอดรถ' : 'สอบถามเงื่อนไขสัญญา โปรโมชัน หรือการเลี้ยงสัตว์...'}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-teal-600"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={submittingBooking}
                      className="w-full py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-bold text-sm shadow transition cursor-pointer disabled:opacity-50"
                    >
                      {submittingBooking
                        ? 'กำลังส่งข้อมูล...'
                        : contactMode === 'viewing'
                          ? 'ยืนยันนัดหมายเข้าดูห้อง'
                          : 'ส่งข้อความติดต่อทันที'}
                    </button>
                  </form>

                  {bookingFeedback && (
                    <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-start gap-2">
                      <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{bookingFeedback}</span>
                    </div>
                  )}

                  <div className="pt-2 border-t border-slate-100 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onToggleSave(selectedListing.id)}
                      className="flex-1 py-2 rounded-xl border border-slate-200 text-xs font-semibold flex items-center justify-center gap-1.5 hover:bg-slate-50 cursor-pointer"
                    >
                      <Heart className={`w-3.5 h-3.5 ${savedIds.includes(selectedListing.id) ? 'fill-rose-500 text-rose-500' : ''}`} />
                      {savedIds.includes(selectedListing.id) ? 'บันทึกแล้ว' : 'บันทึกรายการโปรด'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onToggleCompare(selectedListing.id)}
                      className="flex-1 py-2 rounded-xl border border-slate-200 text-xs font-semibold flex items-center justify-center gap-1.5 hover:bg-slate-50 cursor-pointer"
                    >
                      <Scale className="w-3.5 h-3.5 text-teal-600" />
                      {compareIds.includes(selectedListing.id) ? 'อยู่ในตารางเทียบ' : 'เลือกเปรียบเทียบ'}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Saved & Compare Modal */}
      {showCompareModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-5xl w-full max-h-[90vh] overflow-y-auto shadow-2xl border border-slate-200 p-6 space-y-6">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div>
                <h2 className="text-xl font-extrabold text-slate-900">รายการโปรด & เปรียบเทียบห้องพัก (สูงสุด 3 ห้อง)</h2>
                <p className="text-xs text-slate-500">เลือกห้องที่สนใจเพื่อเปรียบเทียบราคา สเปก และโปรโมชันข้างกัน</p>
              </div>
              <button onClick={onCloseCompareModal} className="p-2 rounded-full hover:bg-slate-100 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Compare Side-by-Side Table */}
            <div>
              <h3 className="font-bold text-slate-900 mb-3 flex items-center gap-2">
                <Scale className="w-4 h-4 text-teal-600" /> ตารางเปรียบเทียบ ({compareListings.length}/3)
              </h3>
              {compareListings.length === 0 ? (
                <div className="p-6 rounded-2xl bg-slate-50 border border-dashed border-slate-300 text-center text-sm text-slate-500">
                  ยังไม่ได้เลือกห้องเพื่อเปรียบเทียบ กดไอคอนตราชั่ง <Scale className="w-4 h-4 inline" /> บนการ์ดห้องพักได้เลย
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200">
                        <th className="text-left py-3 px-3 text-slate-500 font-semibold w-40">หัวข้อเปรียบเทียบ</th>
                        {compareListings.map((item) => (
                          <th key={item.id} className="text-left py-3 px-3 min-w-[200px]">
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <img src={item.images[0]} alt="" className="w-full h-24 object-cover rounded-xl mb-2" />
                                <p className="font-bold text-slate-900 line-clamp-2">{item.title}</p>
                              </div>
                              <button
                                onClick={() => onToggleCompare(item.id)}
                                className="text-slate-400 hover:text-rose-500 cursor-pointer"
                              >
                                <X className="w-4 h-4" />
                              </button>
                            </div>
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      <tr>
                        <td className="py-2.5 px-3 text-slate-500 font-medium">โครงการ / ทำเล</td>
                        {compareListings.map((i) => (
                          <td key={i.id} className="py-2.5 px-3 font-medium">{i.location}</td>
                        ))}
                      </tr>
                      <tr>
                        <td className="py-2.5 px-3 text-slate-500 font-medium">ราคา</td>
                        {compareListings.map((i) => (
                          <td key={i.id} className="py-2.5 px-3 font-extrabold text-teal-700">
                            ฿{i.price.toLocaleString()} {i.deal_type === 'rent' ? '/ เดือน' : '(ขาย)'}
                          </td>
                        ))}
                      </tr>
                      <tr>
                        <td className="py-2.5 px-3 text-slate-500 font-medium">ขนาดห้อง / ราคาต่อ ตร.ม.</td>
                        {compareListings.map((i) => (
                          <td key={i.id} className="py-2.5 px-3">
                            {i.size_sqm} ตร.ม. (฿{Math.round(i.price / i.size_sqm).toLocaleString()}/ตร.ม.)
                          </td>
                        ))}
                      </tr>
                      <tr>
                        <td className="py-2.5 px-3 text-slate-500 font-medium">ชั้น / ประเภท</td>
                        {compareListings.map((i) => (
                          <td key={i.id} className="py-2.5 px-3">
                            ชั้น {i.floor} • {i.type === 'condo' ? 'คอนโด' : 'หอพัก'}
                          </td>
                        ))}
                      </tr>
                      <tr>
                        <td className="py-2.5 px-3 text-slate-500 font-medium">โปรโมชัน</td>
                        {compareListings.map((i) => (
                          <td key={i.id} className="py-2.5 px-3 text-amber-700 font-semibold">
                            {i.promo_badge || '-'}
                          </td>
                        ))}
                      </tr>
                      <tr>
                        <td className="py-2.5 px-3 text-slate-500 font-medium">สิ่งอำนวยความสะดวก</td>
                        {compareListings.map((i) => (
                          <td key={i.id} className="py-2.5 px-3 text-xs text-slate-600">
                            {i.amenities.join(', ')}
                          </td>
                        ))}
                      </tr>
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Saved List */}
            <div>
              <h3 className="font-bold text-slate-900 mb-3 flex items-center gap-2">
                <Heart className="w-4 h-4 fill-rose-500 text-rose-500" /> รายการโปรดที่บันทึกไว้ ({savedListings.length})
              </h3>
              {savedListings.length === 0 ? (
                <p className="text-sm text-slate-500">ยังไม่มีห้องที่กดหัวใจบันทึกไว้</p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {savedListings.map((item) => (
                    <div key={item.id} className="flex items-center gap-3 p-3 rounded-2xl border border-slate-200 bg-slate-50">
                      <img src={item.images[0]} alt="" className="w-20 h-16 rounded-xl object-cover shrink-0" />
                      <div className="flex-1 min-w-0">
                        <p className="font-bold text-sm truncate">{item.title}</p>
                        <p className="text-xs text-teal-700 font-bold">฿{item.price.toLocaleString()}</p>
                      </div>
                      <button
                        onClick={() => {
                          onCloseCompareModal();
                          openDetail(item);
                        }}
                        className="px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold cursor-pointer"
                      >
                        ดูห้อง
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
