export type Role = 'DONOR' | 'REQUESTER' | 'HOSPITAL' | 'ADMIN';

export interface User {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  role: Role;
  verifiedAt: string | null;
  createdAt: string;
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

/** The requester's view: how many donors were alerted and who is coming (by distance only). */
export interface OwnBloodRequest extends BloodRequest {
  matchedDonors: number;
  searchRadiusKm: number | null;
  pledges: { distanceKm: number; pledgedAt: string }[];
}

/** An alerted donor's view. */
export interface DonorBloodRequest extends BloodRequest {
  distanceKm: number;
  myPledge: 'GOING' | 'CANCELLED' | null;
}

export const isOwnRequest = (r: BloodRequest): r is OwnBloodRequest => 'pledges' in r;
