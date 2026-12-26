import type { Amenity } from './rooms';

export interface RoomType {
  id: string;
  name: string;
  description: string;
  beds: string;
  sleeps: number;
  pricePaise: number;
  weekendPricePaise: number | null;
  amenities: Amenity[];
  rooms: { id: string; label: string }[];
}

export interface Stay {
  id: string;
  roomId: string | null;
  roomLabel: string;
  roomTypeName: string;
  guestName: string;
  phone: string;
  guests: number;
  checkIn: string;
  checkOut: string;
  totalPaise: number;
}
