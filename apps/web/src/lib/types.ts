export type Role = 'DONOR' | 'REQUESTER' | 'HOSPITAL' | 'ADMIN';

export interface User {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  role: Role;
  verifiedAt: string | null;
  createdAt: string;
  /** In a temporary demo, not a real account. */
  demo: boolean;
}

export interface Session {
  user: User;
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}

export interface DonorProfile {
  bloodGroup: string;
  dateOfBirth: string;
  lastDonationAt: string | null;
  available: boolean;
  city: string;
  location: { lat: number; lng: number };
  notifyRadiusKm: number;
  phone: string | null;
  updatedAt: string;
  eligibility: {
    eligible: boolean;
    reason?: 'unavailable' | 'too-young' | 'too-old' | 'donated-recently';
    eligibleFrom?: string;
  };
}

export type Urgency = 'NORMAL' | 'URGENT' | 'CRITICAL';
export type RequestStatus = 'OPEN' | 'COVERED' | 'FULFILLED' | 'EXPIRED' | 'CANCELLED';

export interface BloodRequest {
  id: string;
  patientName: string;
  bloodGroup: string;
  unitsNeeded: number;
  unitsPledged: number;
  hospitalName: string;
  city: string;
  location: { lat: number; lng: number };
  urgency: Urgency;
  status: RequestStatus;
  note: string | null;
  expiresAt: string;
  createdAt: string;
}

export interface Contact {
  name: string;
  phone: string | null;
}

export interface Pledge {
  id: string;
  status: 'GOING' | 'DONATED';
  donor: Contact;
  distanceKm: number;
  pledgedAt: string;
  donatedAt: string | null;
}

/** The requester's view: how many donors matched and were alerted, and the donors who pledged with their contact details. */
export interface OwnBloodRequest extends BloodRequest {
  matchedDonors: number;
  /** Matched donors who were really sent an alert. Null while alerts are being sent, or on older requests. */
  alertedDonors: number | null;
  farthestDonorKm: number | null;
  searchRadiusKm: number | null;
  contactPhone: string | null;
  pledges: Pledge[];
}

/** An alerted donor's view. `contact` is the requester's, shared once the donor pledges. */
export interface DonorBloodRequest extends BloodRequest {
  distanceKm: number;
  myPledge: 'GOING' | 'DONATED' | 'CANCELLED' | null;
  contact: Contact | null;
}

export const isOwnRequest = (r: BloodRequest): r is OwnBloodRequest => 'pledges' in r;
