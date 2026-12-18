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
