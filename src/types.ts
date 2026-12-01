export type UserRole = 'guest' | 'resident' | 'technician' | 'admin';

export interface ThemeConfig {
  logoUrl: string;
  primaryColor: string;
  secondaryColor: string;
  mode: 'light' | 'dark';
  enabledFeatures: {
    repairs: boolean;
    parcels: boolean;
    bills: boolean;
    commonBooking: boolean;
    announcements: boolean;
  };
  menuOrder: Array<'repairs' | 'parcels' | 'bills' | 'commonBooking'>;
}

export interface Property {
  id: string;
  slug: string;
  name: string;
  tagline: string;
  location: string;
  address: string;
  lat: number;
  lng: number;
  property_type: 'condo' | 'dorm';
  promptpay_id: string;
  water_rate: number;
  electric_rate: number;
  common_fee_default: number;
  pinned_announcement: string;
  custom_domain: string;
  theme_config: ThemeConfig;
}

export interface AuthSession {
  token: string;
  user: User;
  propertyId: string;
  role: UserRole;
}

export interface User {
  id: string;
  property_id: string;
  role: UserRole;
  name: string;
  phone: string;
  email: string;
  avatar_url: string;
  otp_verified: number;
  status: 'active' | 'pending' | 'revoked';
  line_user_id: string;
  push_enabled: number;
  email_enabled: number;
  line_enabled: number;
}

export interface Listing {
  id: string;
  property_id: string;
  property_name?: string;
  title: string;
  type: 'condo' | 'dorm';
  deal_type: 'rent' | 'sale';
  price: number;
  deposit_months: number;
  size_sqm: number;
  bedrooms: number;
  bathrooms: number;
  floor: number;
  location: string;
  address: string;
  lat: number;
  lng: number;
  promo_badge: string;
  description: string;
  amenities: string[];
  images: string[];
  is_published: number;
}

export interface Room {
  id: string;
  property_id: string;
  room_number: string;
  building: string;
  floor: number;
  resident_id: string | null;
  tenant_name: string;
  tenant_phone: string;
  tenant_email: string;
  whitelist_status: 'vacant' | 'pending' | 'approved' | 'revoked';
  monthly_rent: number;
  common_fee: number;
  contract_start: string;
}

export interface Repair {
  id: string;
  property_id: string;
  room_id: string;
  room_number?: string;
  resident_id: string;
  resident_name?: string;
  technician_id: string | null;
  technician_name?: string;
  category: 'aircon' | 'plumbing' | 'electrical' | 'furniture' | 'other';
  title: string;
  description: string;
  preferred_time: string;
  before_media: Array<{ url: string; type: 'image' | 'video' }>;
  after_image: string;
  technician_note: string;
  status: 'pending' | 'in_progress' | 'completed';
  created_at: string;
  updated_at: string;
}

export interface TechnicianShift {
  id: string;
  property_id: string;
  technician_id: string;
  technician_name: string;
  technician_phone: string;
  specialty: string;
  is_on_duty: number;
  availability: 'available' | 'busy' | 'off_duty';
  current_repair_id: string;
  updated_at: string;
}

export interface Parcel {
  id: string;
  property_id: string;
  room_id: string;
  room_number?: string;
  carrier: string;
  tracking_no: string;
  recipient_name: string;
  photo_url: string;
  status: 'waiting' | 'picked_up';
  arrived_at: string;
  picked_up_at: string;
}

export interface Bill {
  id: string;
  property_id: string;
  room_id: string;
  room_number?: string;
  tenant_name?: string;
  billing_month: string;
  rent_amount: number;
  common_fee: number;
  water_prev: number;
  water_curr: number;
  water_amount: number;
  electric_prev: number;
  electric_curr: number;
  electric_amount: number;
  total_amount: number;
  status: 'unpaid' | 'pending_review' | 'paid' | 'rejected';
  slip_url: string;
  reject_reason: string;
  due_date: string;
  paid_at: string;
}

export interface Booking {
  id: string;
  property_id: string;
  listing_id: string;
  listing_title?: string;
  guest_name: string;
  guest_phone: string;
  guest_email: string;
  visit_date: string;
  visit_time: string;
  type: 'viewing' | 'chat';
  message: string;
  status: 'new' | 'confirmed' | 'replied';
  admin_reply: string;
  created_at: string;
}

export interface CommonBooking {
  id: string;
  property_id: string;
  room_id: string;
  resident_id: string;
  facility_name: string;
  booking_date: string;
  time_slot: string;
  status: string;
  created_at: string;
}

export interface NotificationItem {
  id: string;
  property_id: string;
  user_id: string;
  channel: 'web_push' | 'email' | 'line';
  title: string;
  body: string;
  is_read: number;
  delivery_status: string;
  created_at: string;
}
