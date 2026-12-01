import { db } from './db.js';
import { hashPassword } from './auth.js';

export async function seedDatabase() {
  const existingProps = await db.queryOne('SELECT COUNT(*) as count FROM properties');
  if (Number(existingProps?.count || 0) > 0) return;

  const now = new Date().toISOString();

  // 1. Properties
  const sukhumvitTheme = {
    logoUrl: '/images/logo-sukhumvit.svg',
    primaryColor: '#0F766E',
    secondaryColor: '#D97706',
    mode: 'light',
    enabledFeatures: {
      repairs: true,
      parcels: true,
      bills: true,
      commonBooking: true,
      announcements: true,
    },
    menuOrder: ['repairs', 'parcels', 'bills', 'commonBooking'],
  };

  const ratchadaTheme = {
    logoUrl: '/images/logo-ratchada.svg',
    primaryColor: '#4F46E5',
    secondaryColor: '#0EA5E9',
    mode: 'light',
    enabledFeatures: {
      repairs: true,
      parcels: true,
      bills: true,
      commonBooking: false,
      announcements: true,
    },
    menuOrder: ['bills', 'parcels', 'repairs', 'commonBooking'],
  };

  const propSql = `
    INSERT INTO properties (id, slug, name, tagline, location, address, lat, lng, property_type, promptpay_id, water_rate, electric_rate, common_fee_default, pinned_announcement, custom_domain, theme_config, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `;

  await db.execute(propSql, [
    'prop_sukhumvit',
    'baba-sukhumvit',
    'BABA Residence สุขุมวิท 39',
    'คอนโดมิเนียมสไตล์ Modern Resort ใจกลางพร้อมพงษ์',
    'สุขุมวิท / พร้อมพงษ์',
    '88 ซอยสุขุมวิท 39 แขวงคลองตันเหนือ เขตวัฒนา กรุงเทพฯ 10110',
    13.7367,
    100.5715,
    'condo',
    '0812345678',
    18,
    7,
    1200,
    '📌 ประกาศนิติบุคคล: งดใช้ลิฟต์ขนของอาคาร A วันที่ 5 ธ.ค. เวลา 09:00–12:00 น. เพื่อบำรุงรักษาประจำปี และเปิดจอง Co-Working Space ชั้น 24 แล้ววันนี้',
    '',
    JSON.stringify(sukhumvitTheme),
    now,
  ]);

  await db.execute(propSql, [
    'prop_ratchada',
    'baba-ratchada',
    'BABA Dorm รัชดาภิเษก',
    'หอพักโมเดิร์น ใกล้ MRT ห้วยขวาง เดินเพียง 3 นาที',
    'รัชดา / ห้วยขวาง',
    '245 ซอยประชาราษฎร์บำเพ็ญ 5 เขตห้วยขวาง กรุงเทพฯ 10310',
    13.7785,
    100.5742,
    'dorm',
    '0898765432',
    17,
    7.5,
    350,
    '📣 แจ้งเตือนลูกบ้าน: ชำระบิลประจำเดือนธันวาคมได้ถึงวันที่ 5 ของเดือน ผ่าน QR พร้อมเพย์ในระบบ และรับพัสดุได้ที่เคาน์เตอร์ล็อบบี้ 08:00–21:00 น.',
    '',
    JSON.stringify(ratchadaTheme),
    now,
  ]);

  // 2. Users
  const defaultPassHash = hashPassword('123456');
  const userSql = `
    INSERT INTO users (id, property_id, role, name, phone, email, password_hash, avatar_url, otp_verified, status, line_user_id, push_enabled, email_enabled, line_enabled, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `;

  const users = [
    ['usr_admin_s1', 'prop_sukhumvit', 'admin', 'คุณนภาวรรณ (นิติฯ สุขุมวิท)', '0811111111', 'admin.sukhumvit@babahouse.th', defaultPassHash, '', 1, 'active', 'U_ADMIN_S1', 1, 1, 1, now],
    ['usr_res_s1', 'prop_sukhumvit', 'resident', 'คุณพิชญะ วัฒนา', '0891112233', 'pitchaya@example.com', '', '', 1, 'active', 'U_RES_S1', 1, 1, 1, now],
    ['usr_res_s2', 'prop_sukhumvit', 'resident', 'คุณกนกวรรณ ศรีสุข', '0892223344', 'kanokwan@example.com', '', '', 0, 'active', '', 1, 1, 0, now],
    ['usr_tech_s1', 'prop_sukhumvit', 'technician', 'ช่างสมชาย (แอร์ & ไฟฟ้า)', '0865551101', 'somchai.tech@babahouse.th', defaultPassHash, '', 1, 'active', 'U_TECH_S1', 1, 0, 1, now],
    ['usr_tech_s2', 'prop_sukhumvit', 'technician', 'ช่างวิชัย (ประปา & เฟอร์ฯ)', '0865551102', 'wichai.tech@babahouse.th', defaultPassHash, '', 1, 'active', 'U_TECH_S2', 1, 0, 1, now],
    ['usr_admin_r1', 'prop_ratchada', 'admin', 'คุณธนกร (ผู้ดูแล BABA รัชดา)', '0822222222', 'admin.ratchada@babahouse.th', defaultPassHash, '', 1, 'active', 'U_ADMIN_R1', 1, 1, 1, now],
    ['usr_res_r1', 'prop_ratchada', 'resident', 'คุณณัฐวุฒิ ใจดี', '0843334455', 'nattawut@example.com', '', '', 1, 'active', 'U_RES_R1', 1, 1, 1, now],
    ['usr_tech_r1', 'prop_ratchada', 'technician', 'ช่างเอกพล (ประจำตึกรัชดา)', '0867778899', 'ekapol.tech@babahouse.th', defaultPassHash, '', 1, 'active', 'U_TECH_R1', 1, 0, 1, now],
  ];
  for (const u of users) await db.execute(userSql, u);

  // 3. Rooms
  const roomSql = `
    INSERT INTO rooms (id, property_id, room_number, building, floor, resident_id, tenant_name, tenant_phone, tenant_email, whitelist_status, monthly_rent, common_fee, contract_start, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `;
  const rooms = [
    ['room_s_1204', 'prop_sukhumvit', '1204', 'A', 12, 'usr_res_s1', 'คุณพิชญะ วัฒนา', '0891112233', 'pitchaya@example.com', 'approved', 24000, 1200, '2026-01-15', now],
    ['room_s_0809', 'prop_sukhumvit', '0809', 'A', 8, 'usr_res_s2', 'คุณกนกวรรณ ศรีสุข', '0892223344', 'kanokwan@example.com', 'approved', 19500, 1200, '2026-11-01', now],
    ['room_s_1502', 'prop_sukhumvit', '1502', 'B', 15, null, '', '', '', 'vacant', 32000, 1500, '', now],
    ['room_r_405', 'prop_ratchada', '405', '1', 4, 'usr_res_r1', 'คุณณัฐวุฒิ ใจดี', '0843334455', 'nattawut@example.com', 'approved', 7500, 350, '2026-06-01', now],
    ['room_r_302', 'prop_ratchada', '302', '1', 3, null, 'คุณปิยะพร แสงทอง', '0854445566', 'piyaporn@example.com', 'pending', 6800, 350, '2026-12-01', now],
  ];
  for (const r of rooms) await db.execute(roomSql, r);

  // 4. Listings
  const listingSql = `
    INSERT INTO listings (id, property_id, title, type, deal_type, price, deposit_months, size_sqm, bedrooms, bathrooms, floor, location, address, lat, lng, promo_badge, description, amenities, images, is_published, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `;
  const listings = [
    ['lst_1', 'prop_sukhumvit', 'BABA Residence สุขุมวิท 39 — ห้อง Studio วิวเมืองชั้น 12', 'condo', 'rent', 24000, 2, 34, 1, 1, 12, 'สุขุมวิท / พร้อมพงษ์', '88 ซอยสุขุมวิท 39 ใกล้ BTS พร้อมพงษ์ 450 ม.', 13.7367, 100.5715, 'ฟรีค่าส่วนกลาง 3 เดือน', 'ห้อง Studio ตกแต่งครบสไตล์ Modern Oak พร้อมเครื่องใช้ไฟฟ้าครบชุด สมาร์ททีวี 55 นิ้ว เครื่องซักผ้าฝาหน้า และระเบียงรับลมวิวเมืองสุขุมวิท', JSON.stringify(['Wi-Fi ความเร็วสูง', 'สระว่ายน้ำ Infinity', 'ฟิตเนส 24 ชม.', 'Co-Working Space', 'ที่จอดรถ EV', 'คีย์การ์ด + รปภ. 24 ชม.']), JSON.stringify(['/images/room-condo-1.jpg', '/images/room-condo-2.jpg']), 1, now],
    ['lst_2', 'prop_sukhumvit', 'BABA Residence สุขุมวิท 39 — 1 ห้องนอน Japanese Minimal', 'condo', 'rent', 29500, 2, 45, 1, 1, 18, 'สุขุมวิท / พร้อมพงษ์', '88 ซอยสุขุมวิท 39 ใกล้ EmQuartier', 13.7374, 100.5728, 'ลด 2,000 บ./เดือน', '1 ห้องนอนใหญ่ แบ่งสัดส่วนห้องนั่งเล่นและครัวปิด ตกแต่งสไตล์ญี่ปุ่นมินิมอล แสงธรรมชาติเข้าเต็มบาน เหมาะสำหรับคนทำงานหรือคู่รัก', JSON.stringify(['ครัวปิดดูดควัน', 'อ่างอาบน้ำ', 'สระว่ายน้ำ Infinity', 'Shuttle รับส่ง BTS', 'ฟิตเนส 24 ชม.', 'Smart Lock']), JSON.stringify(['/images/room-condo-2.jpg', '/images/room-condo-4.jpg']), 1, now],
    ['lst_3', 'prop_sukhumvit', 'BABA Residence สุขุมวิท 39 — Penthouse 2 ห้องนอน (ขายขาด)', 'condo', 'sale', 6850000, 0, 78, 2, 2, 24, 'สุขุมวิท / พร้อมพงษ์', '88 ซอยสุขุมวิท 39 ชั้นสูงวิวพาโนรามา', 13.7361, 100.5709, 'ผ่อนเริ่มต้น 28,xxx/ด.', 'ห้องมุมชั้น 24 วิวสวยไม่มีตึกบัง 2 ห้องนอน 2 ห้องน้ำ เคาน์เตอร์หินอ่อน พร้อมเฟอร์นิเจอร์ Built-in ทั้งห้อง กรรมสิทธิ์โอนได้ทันที', JSON.stringify(['Private Lift', 'ที่จอดรถประจำ 2 คัน', 'สระว่ายน้ำ Sky Pool', 'ซาวน่า', 'Co-Working Space', 'Smart Home']), JSON.stringify(['/images/room-condo-4.jpg', '/images/room-condo-1.jpg']), 1, now],
    ['lst_4', 'prop_ratchada', 'BABA Dorm รัชดาภิเษก — ห้อง Loft Studio พร้อมโต๊ะทำงาน', 'dorm', 'rent', 7500, 1, 26, 1, 1, 4, 'รัชดา / ห้วยขวาง', '245 ซอยประชาราษฎร์บำเพ็ญ 5 ใกล้ MRT ห้วยขวาง', 13.7785, 100.5742, 'มัดจำเพียง 1 เดือน', 'หอพักสไตล์ Loft Cozy เฟอร์นิเจอร์ครบ โต๊ะทำงานใหญ่พร้อมไฟ LED อุ่นตา อินเทอร์เน็ตไฟเบอร์ส่วนตัวทุกห้อง เดินไป MRT ห้วยขวางเพียง 3 นาที', JSON.stringify(['Wi-Fi 1Gbps ฟรี', 'เครื่องทำน้ำอุ่น', 'ตู้เย็น & ไมโครเวฟ', 'เครื่องซักผ้าหยอดเหรียญ', 'รับพัสดุ 24 ชม.', 'CCTV + สแกนหน้า']), JSON.stringify(['/images/room-dorm-1.jpg', '/images/room-condo-2.jpg']), 1, now],
    ['lst_5', 'prop_ratchada', 'BABA Dorm รัชดาภิเษก — ห้อง Twin Corner วิวสวน', 'dorm', 'rent', 8900, 1, 30, 1, 1, 6, 'รัชดา / ห้วยขวาง', '245 ซอยประชาราษฎร์บำเพ็ญ 5', 13.7791, 100.5750, 'ฟรีค่าจอดมอเตอร์ไซค์', 'ห้องมุมหน้าต่าง 2 ด้าน โปร่งสบาย เตียงควีนไซส์ พร้อมโซนแต่งตัวและระเบียงซักล้าง เหมาะสำหรับนักศึกษาและคนทำงานย่านรัชดา-พระราม 9', JSON.stringify(['Wi-Fi 1Gbps ฟรี', 'คีย์การ์ด', 'ที่จอดรถจักรยานยนต์', 'ตู้น้ำดื่มสะอาด', 'ระบบแจ้งซ่อมออนไลน์']), JSON.stringify(['/images/room-dorm-1.jpg', '/images/room-condo-1.jpg']), 1, now],
    ['lst_6', 'prop_ratchada', 'BABA Dorm รัชดาภิเษก — ห้อง Standard Studio (ขายสิทธิ์ลงทุน)', 'dorm', 'sale', 2190000, 0, 28, 1, 1, 5, 'รัชดา / ห้วยขวาง', '245 ซอยประชาราษฎร์บำเพ็ญ 5', 13.7782, 100.5735, 'Yield เฉลี่ย 6.2%/ปี', 'ยูนิตลงทุนพร้อมผู้เช่าต่อเนื่องในโครงการหอพักบริหารจัดการครบวงจร ระบบเก็บค่าเช่าและแจ้งซ่อมอัตโนมัติ', JSON.stringify(['ผู้เช่าพร้อมสัญญา', 'ระบบบริหารนิติฯ ครบ', 'ใกล้ MRT ห้วยขวาง', 'CCTV + สแกนหน้า']), JSON.stringify(['/images/room-condo-2.jpg', '/images/room-dorm-1.jpg']), 1, now],
  ];
  for (const l of listings) await db.execute(listingSql, l);

  // 5. Technician Shifts
  const shiftSql = `
    INSERT INTO technician_shifts (id, property_id, technician_id, specialty, is_on_duty, availability, current_repair_id, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `;
  await db.execute(shiftSql, ['shift_s1', 'prop_sukhumvit', 'usr_tech_s1', 'ระบบแอร์ & ไฟฟ้า', 1, 'busy', 'rep_s_2', now]);
  await db.execute(shiftSql, ['shift_s2', 'prop_sukhumvit', 'usr_tech_s2', 'ประปา & เฟอร์นิเจอร์', 1, 'available', '', now]);
  await db.execute(shiftSql, ['shift_r1', 'prop_ratchada', 'usr_tech_r1', 'งานช่างทั่วไป & แอร์', 1, 'available', '', now]);

  // 6. Repairs
  const repairSql = `
    INSERT INTO repairs (id, property_id, room_id, resident_id, technician_id, category, title, description, preferred_time, before_media, after_image, technician_note, status, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `;
  const repairs = [
    ['rep_s_1', 'prop_sukhumvit', 'room_s_1204', 'usr_res_s1', null, 'plumbing', 'ก๊อกน้ำอ่างล้างหน้ามีน้ำหยดซึม', 'เวลาปิดวาล์วสนิทแล้วยังมีน้ำหยดตลอดคืน อยากให้เข้ามาเปลี่ยนซีลยางครับ', 'พรุ่งนี้ 10:00 - 12:00 น.', JSON.stringify([{ url: '/images/repair-pipe.svg', type: 'image' }]), '', '', 'pending', new Date(Date.now() - 3600 * 1000 * 4).toISOString(), now],
    ['rep_s_2', 'prop_sukhumvit', 'room_s_0809', 'usr_res_s2', 'usr_tech_s1', 'aircon', 'แอร์ห้องนอนไม่เย็นและมีเสียงดัง', 'เปิด 23 องศาแล้วลมไม่ค่อยเย็น มีเสียงครางเบาๆ ที่คอยล์เย็น', 'วันนี้ 14:00 - 17:00 น.', JSON.stringify([{ url: '/images/repair-ac.svg', type: 'image' }]), '', 'กำลังตรวจสอบน้ำยาแอร์และล้างฟิลเตอร์', 'in_progress', new Date(Date.now() - 3600 * 1000 * 6).toISOString(), now],
    ['rep_s_3', 'prop_sukhumvit', 'room_s_1204', 'usr_res_s1', 'usr_tech_s1', 'electrical', 'ไฟดาวน์ไลท์ห้องนั่งเล่นกระพริบ', 'หลอดไฟโซนโต๊ะทำงานกระพริบเป็นระยะ', 'วันเสาร์ 13:00 - 15:00 น.', JSON.stringify([{ url: '/images/repair-light.svg', type: 'image' }]), '/images/repair-done.svg', 'เปลี่ยนหลอด LED และตรวจเช็กขั้วต่อเรียบร้อยแล้วครับ', 'completed', new Date(Date.now() - 86400 * 1000 * 3).toISOString(), new Date(Date.now() - 86400 * 1000 * 2).toISOString()],
    ['rep_r_1', 'prop_ratchada', 'room_r_405', 'usr_res_r1', null, 'furniture', 'บานพับตู้เสื้อผ้าหลวม', 'ประตูตู้เสื้อผ้าฝั่งขวาปิดไม่สนิท น็อตหลวม', 'วันศุกร์ 16:00 - 18:00 น.', JSON.stringify([{ url: '/images/repair-furniture.svg', type: 'image' }]), '', '', 'pending', new Date(Date.now() - 3600 * 1000 * 2).toISOString(), now],
  ];
  for (const rp of repairs) await db.execute(repairSql, rp);

  // 7. Parcels
  const parcelSql = `
    INSERT INTO parcels (id, property_id, room_id, carrier, tracking_no, recipient_name, photo_url, status, arrived_at, picked_up_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `;
  await db.execute(parcelSql, ['pcl_1', 'prop_sukhumvit', 'room_s_1204', 'Kerry Express', 'KEX99482710TH', 'คุณพิชญะ วัฒนา', '/images/parcel-box.svg', 'waiting', new Date(Date.now() - 3600 * 1000 * 3).toISOString(), '']);
  await db.execute(parcelSql, ['pcl_2', 'prop_sukhumvit', 'room_s_1204', 'Flash Express', 'TH0145892341A', 'คุณพิชญะ วัฒนา', '/images/parcel-box-2.svg', 'picked_up', new Date(Date.now() - 86400 * 1000 * 4).toISOString(), new Date(Date.now() - 86400 * 1000 * 3).toISOString()]);
  await db.execute(parcelSql, ['pcl_3', 'prop_ratchada', 'room_r_405', 'Shopee Express', 'SPX88219044TH', 'คุณณัฐวุฒิ ใจดี', '/images/parcel-box.svg', 'waiting', new Date(Date.now() - 3600 * 1000 * 5).toISOString(), '']);

  // 8. Bills
  const billSql = `
    INSERT INTO bills (id, property_id, room_id, billing_month, rent_amount, common_fee, water_prev, water_curr, water_amount, electric_prev, electric_curr, electric_amount, total_amount, status, slip_url, reject_reason, due_date, paid_at, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `;
  await db.execute(billSql, ['bill_s_dec', 'prop_sukhumvit', 'room_s_1204', '2026-12', 24000, 1200, 110, 122, 216, 1450, 1615, 1155, 26571, 'unpaid', '', '', '2026-12-05', '', now]);
  await db.execute(billSql, ['bill_s_nov', 'prop_sukhumvit', 'room_s_1204', '2026-11', 24000, 1200, 98, 110, 216, 1300, 1450, 1050, 26466, 'paid', '/images/slip-sample.svg', '', '2026-11-05', '2026-11-03T10:15:00.000Z', now]);
  await db.execute(billSql, ['bill_s_0809', 'prop_sukhumvit', 'room_s_0809', '2026-12', 19500, 1200, 45, 53, 144, 620, 740, 840, 21684, 'pending_review', '/images/slip-sample.svg', '', '2026-12-05', '', now]);
  await db.execute(billSql, ['bill_r_dec', 'prop_ratchada', 'room_r_405', '2026-12', 7500, 350, 82, 90, 136, 910, 1020, 825, 8811, 'unpaid', '', '', '2026-12-05', '', now]);

  // 9. Bookings, Common Bookings, Notifications
  await db.execute(
    `INSERT INTO bookings (id, property_id, listing_id, guest_name, guest_phone, guest_email, visit_date, visit_time, type, message, status, admin_reply, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ['bkg_1', 'prop_sukhumvit', 'lst_1', 'คุณศิริพร ทองดี', '0839991122', 'siriporn@mail.com', '2026-12-03', '14:00', 'viewing', 'ขอดูห้อง Studio ชั้น 12 ช่วงบ่ายสองค่ะ มีที่จอดรถไหมคะ', 'new', '', now]
  );

  await db.execute(
    `INSERT INTO common_bookings (id, property_id, room_id, resident_id, facility_name, booking_date, time_slot, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ['cb_1', 'prop_sukhumvit', 'room_s_1204', 'usr_res_s1', 'ห้องประชุม Co-Working ชั้น 24', '2026-12-04', '13:00 - 15:00', 'confirmed', now]
  );

  const notifSql = `
    INSERT INTO notifications (id, property_id, user_id, channel, title, body, is_read, delivery_status, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `;
  await db.execute(notifSql, ['ntf_1', 'prop_sukhumvit', 'usr_res_s1', 'line', '📦 พัสดุใหม่มาถึงแล้ว (ห้อง 1204)', 'Kerry Express เลขพัสดุ KEX99482710TH รอรับที่ล็อบบี้', 0, 'sent', now]);
  await db.execute(notifSql, ['ntf_2', 'prop_sukhumvit', 'usr_res_s1', 'web_push', '💳 บิลประจำเดือน 2026-12 ออกแล้ว', 'ยอดรวม 26,571 บาท กรุณาชำระภายในวันที่ 5 ธ.ค. 2026', 0, 'sent', now]);
  await db.execute(notifSql, ['ntf_3', 'prop_sukhumvit', 'usr_res_s1', 'email', '🔧 งานซ่อมไฟดาวน์ไลท์เสร็จสิ้น', 'ช่างสมชายได้อัปโหลดรูปหลังซ่อมและปิดงานเรียบร้อยแล้ว', 1, 'sent', now]);
}
