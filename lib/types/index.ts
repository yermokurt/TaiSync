// ============================================================
// TaiSync TypeScript Types
// ============================================================

// ============================================================
// DATABASE ENUMS
// ============================================================
export type MemberRole = 'owner' | 'admin' | 'member'
export type PlaceCategory =
  | 'food'
  | 'attraction'
  | 'shopping'
  | 'night_market'
  | 'cafe'
  | 'hotel'
  | 'convenience_store'
  | 'other'
export type PlacePriority = 'low' | 'medium' | 'high' | 'must_visit'
export type NoteType = 'general' | 'day' | 'place'
export type ExpenseCategory =
  | 'food'
  | 'transportation'
  | 'hotel'
  | 'shopping'
  | 'tickets'
  | 'miscellaneous'
export type SplitType = 'equal' | 'custom'
export type PackingCategory =
  | 'documents'
  | 'electronics'
  | 'clothing'
  | 'medication'
  | 'toiletries'
  | 'miscellaneous'
export type NotificationType =
  | 'expense_added'
  | 'expense_edited'
  | 'place_added'
  | 'itinerary_changed'
  | 'notes_updated'
  | 'member_joined'
  | 'member_removed'
  | 'packing_updated'
  | 'meetup_created'
  | 'general'

// ============================================================
// DATABASE TABLES
// ============================================================

export type ProfileStatus = 'pending' | 'active' | 'deactivated'

export interface Profile {
  id: string
  email: string
  full_name: string | null
  avatar_url: string | null
  last_active_at: string
  is_online: boolean
  status: ProfileStatus
  approved_at: string | null
  approved_by: string | null
  last_login_at: string | null
  created_at: string
  updated_at: string
}

export interface UserManagementAudit {
  id: string
  target_user_id: string
  performed_by: string
  action: 'approve_user' | 'activate_user' | 'deactivate_user' | 'promote_admin' | 'demote_admin'
  previous_status: ProfileStatus | null
  new_status: ProfileStatus | null
  previous_role: MemberRole | null
  new_role: MemberRole | null
  reason: string | null
  created_at: string
  target_profile?: Profile
  performer_profile?: Profile
}

export interface Trip {
  id: string
  name: string
  destination: string
  start_date: string
  end_date: string
  created_at: string
  updated_at: string
}

export interface TripMember {
  id: string
  trip_id: string
  user_id: string
  role: MemberRole
  invited_by: string | null
  joined_at: string
  // Joined fields
  profile?: Profile
}

export interface Place {
  id: string
  trip_id: string
  name: string
  address: string | null
  latitude: number | null
  longitude: number | null
  category: PlaceCategory
  priority: PlacePriority
  notes: string | null
  assigned_day: number | null
  google_maps_url: string | null
  google_place_id: string | null
  imported: boolean
  added_by: string | null
  created_at: string
  updated_at: string
  // Joined fields
  added_by_profile?: Profile
}

export interface ItineraryDay {
  id: string
  trip_id: string
  day_number: number
  date: string
  title: string | null
  notes: string | null
  created_at: string
  // Joined fields
  activities?: ItineraryActivity[]
}

export interface ItineraryActivity {
  id: string
  day_id: string
  trip_id: string
  place_id: string | null
  title: string
  description: string | null
  start_time: string | null
  duration_minutes: number | null
  sort_order: number
  added_by: string | null
  created_at: string
  updated_at: string
  // Joined fields
  place?: Place
  added_by_profile?: Profile
}

export interface Note {
  id: string
  trip_id: string
  type: NoteType
  title: string
  content: string | null
  day_number: number | null
  place_id: string | null
  pinned: boolean
  added_by: string | null
  last_edited_by: string | null
  created_at: string
  updated_at: string
  // Joined fields
  added_by_profile?: Profile
  place?: Place
}

export interface Expense {
  id: string
  trip_id: string
  title: string
  amount_ntd: number
  amount_php: number | null
  exchange_rate: number | null
  category: ExpenseCategory
  split_type: SplitType
  paid_by: string
  notes: string | null
  expense_date: string
  added_by: string | null
  created_at: string
  updated_at: string
  // Joined fields
  paid_by_profile?: Profile
  participants?: ExpenseParticipant[]
}

export interface ExpenseParticipant {
  id: string
  expense_id: string
  user_id: string
  amount_ntd: number
  amount_php: number | null
  paid: boolean
  // Joined fields
  profile?: Profile
}

export interface PackingItem {
  id: string
  trip_id: string
  title: string
  category: PackingCategory
  completed: boolean
  completed_by: string | null
  completed_at: string | null
  added_by: string | null
  sort_order: number
  created_at: string
  updated_at: string
  // Joined fields
  completed_by_profile?: Profile
  added_by_profile?: Profile
}

export interface MeetupPoint {
  id: string
  trip_id: string
  title: string
  description: string | null
  latitude: number
  longitude: number
  address: string | null
  is_active: boolean
  created_by: string | null
  created_at: string
  expires_at: string | null
  // Joined fields
  created_by_profile?: Profile
}

export interface MemberLocation {
  id: string
  trip_id: string
  user_id: string
  latitude: number
  longitude: number
  accuracy: number | null
  is_sharing: boolean
  updated_at: string
  // Joined fields
  profile?: Profile
}

export interface Notification {
  id: string
  trip_id: string
  user_id: string
  type: NotificationType
  title: string
  message: string | null
  read: boolean
  related_id: string | null
  created_by: string | null
  created_at: string
  // Joined fields
  created_by_profile?: Profile
}

export interface TravelInformation {
  id: string
  trip_id: string
  section: 'flights' | 'hotels' | 'emergency' | 'transport'
  data: FlightData | HotelData | EmergencyData | TransportData
  updated_by: string | null
  updated_at: string
}

// ============================================================
// TRAVEL INFORMATION DATA SHAPES
// ============================================================

export interface FlightInfo {
  airline: string
  flightNumber: string
  departureAirport: string
  arrivalAirport: string
  departureTime: string
  arrivalTime: string
  terminal: string
}

export interface FlightData {
  outbound: FlightInfo
  return: FlightInfo
}

export interface HotelInfo {
  name: string
  address: string
  checkIn: string
  checkOut: string
  contactNumber: string
  googleMapsUrl: string
}

export interface HotelData {
  hotels: HotelInfo[]
}

export interface EmergencyContact {
  name: string
  phone: string
  relationship: string
}

export interface EmergencyData {
  taiwan: {
    police: string
    fire: string
    ambulance: string
    tourist_hotline: string
  }
  embassy: {
    name: string
    address: string
    phone: string
    hours: string
  }
  personalContacts: EmergencyContact[]
}

export interface TransportData {
  easyCard: {
    notes: string
    tips: string
  }
  airportTransfer: {
    notes: string
    options: string[]
  }
  mrt: {
    notes: string
    usefulLines: string[]
  }
}

// ============================================================
// UI / FORM TYPES
// ============================================================

export interface PlaceFormData {
  name: string
  address?: string
  latitude?: number
  longitude?: number
  category: PlaceCategory
  priority: PlacePriority
  notes?: string
  assigned_day?: number
  google_maps_url?: string
}

export interface ActivityFormData {
  title: string
  description?: string
  start_time?: string
  duration_minutes?: number
  place_id?: string
  day_id: string
}

export interface ExpenseFormData {
  title: string
  amount_ntd: number
  amount_php?: number
  exchange_rate?: number
  category: ExpenseCategory
  split_type: SplitType
  paid_by: string
  notes?: string
  expense_date: string
  participants: {
    user_id: string
    amount_ntd: number
    amount_php?: number
  }[]
}

export interface NoteFormData {
  title: string
  content?: string
  type: NoteType
  day_number?: number
  place_id?: string
  pinned?: boolean
}

export interface PackingItemFormData {
  title: string
  category: PackingCategory
}

export interface MeetupFormData {
  title: string
  description?: string
  latitude: number
  longitude: number
  address?: string
  expires_at?: string
}

// ============================================================
// DEBT CALCULATION TYPES
// ============================================================

export interface MemberBalance {
  user_id: string
  profile: Profile
  total_paid: number
  total_owed: number
  net_balance: number // positive = is owed money, negative = owes money
}

export interface Debt {
  from_user_id: string
  to_user_id: string
  amount_ntd: number
  amount_php: number
  from_profile: Profile
  to_profile: Profile
}

// ============================================================
// CURRENCY TYPES
// ============================================================

export interface ExchangeRate {
  ntd_to_php: number
  php_to_ntd: number
  last_updated: string
}

// ============================================================
// TRANSIT TYPES
// ============================================================

export interface MRTStation {
  id: string
  name: string
  nameEn: string
  line: string
  lat: number
  lng: number
}

export interface TransitRoute {
  from: string
  to: string
  duration: number
  fare: number
  transfers: number
}
