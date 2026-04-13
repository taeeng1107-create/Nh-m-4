export interface Location {
  id: string;
  name: string;
  address: string;
  coordinates: {
    lat: number;
    lng: number;
  };
  description: string;
  rating: number;
  reviewCount: number;
  isFamous: boolean;
  status: 'pending' | 'approved' | 'rejected';
  submittedBy?: string;
  imageUrl?: string;
  category?: string;
  type: 'food' | 'checkin';
}

export interface Review {
  id: string;
  locationId: string;
  userId: string;
  userName: string;
  rating: number;
  comment: string;
  createdAt: any;
}

export interface TrafficReport {
  id: string;
  userId: string;
  coordinates: {
    lat: number;
    lng: number;
  };
  type: 'heavy' | 'police' | 'accident' | 'clear';
  description?: string;
  createdAt: any;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  photoURL?: string;
  email: string;
  friends?: string[];
  role?: 'admin' | 'user';
}
