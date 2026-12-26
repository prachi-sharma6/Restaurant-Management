import { createContext, useContext } from 'react';

export interface Demo {
  nextResetAt: string;
  /** Where a guest orders. Empty if visitors have deleted every table. */
  guestPath: string | null;
  /** Room service in a sample guest's room, and the digits it asks for. */
  roomPath: string | null;
  roomDigits: string;
  bookingPath: string;
  restaurantPath: string;
}

/** Only set in the public demo. */
export const DemoContext = createContext<Demo | null>(null);
export const useDemo = () => useContext(DemoContext);
