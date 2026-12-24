export type Role = 'SUPER_ADMIN' | 'RESTAURANT_ADMIN' | 'WAITER' | 'KITCHEN';

export interface User {
  id: string;
  name: string;
  role: Role;
  restaurant: { id: string; name: string; slug: string } | null;
}

export const ROLES: Record<Role, { label: string; home: string }> = {
  SUPER_ADMIN: { label: 'Super admin', home: '/platform' },
  RESTAURANT_ADMIN: { label: 'Restaurant admin', home: '/admin' },
  WAITER: { label: 'Waiter', home: '/waiter' },
  KITCHEN: { label: 'Kitchen', home: '/kitchen' },
};
