export type BookingStatus =
  | "pending"
  | "confirmed"
  | "declined"
  | "cancelled"
  | "completed";

export type VerificationStatus = "pending" | "approved" | "rejected";

export interface Profile {
  id: string;
  display_name: string;
  avatar_url: string | null;
  bio: string | null;
  home_city: string | null;
  languages: string[];
  is_verified: boolean;
  verified_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface LocalProfile {
  user_id: string;
  city: string;
  city_slug: string;
  country: string;
  headline: string;
  description: string | null;
  hourly_rate_cents: number;
  currency: string;
  specialties: string[];
  is_active: boolean;
  rating_avg: number;
  review_count: number;
  created_at: string;
  updated_at: string;
}

export interface LocalWithProfile extends LocalProfile {
  profile: Profile;
}

export interface VerificationRequest {
  id: string;
  user_id: string;
  note: string | null;
  proof_path: string | null;
  status: VerificationStatus;
  reviewed_by: string | null;
  review_note: string | null;
  created_at: string;
  reviewed_at: string | null;
}

export interface Booking {
  id: string;
  traveller_id: string;
  local_id: string;
  start_at: string;
  end_at: string;
  party_size: number;
  notes: string | null;
  total_price_cents: number;
  currency: string;
  status: BookingStatus;
  created_at: string;
  updated_at: string;
}

export interface Conversation {
  id: string;
  traveller_id: string;
  local_id: string;
  booking_id: string | null;
  last_message_at: string;
  created_at: string;
}

export interface Message {
  id: string;
  conversation_id: string;
  sender_id: string;
  body: string;
  read_at: string | null;
  created_at: string;
}

export interface Review {
  id: string;
  booking_id: string;
  reviewer_id: string;
  reviewee_id: string;
  rating: number;
  comment: string | null;
  created_at: string;
  updated_at: string;
}
