import { createContext, useContext } from 'react';
import type { User } from './roles';

export interface Auth {
  user: User | null;
  /** True after a session ended on its own, so the login page can explain why. */
  sessionEnded: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  endSession: () => void;
}

export const AuthContext = createContext<Auth | null>(null);

export function useAuth() {
  const auth = useContext(AuthContext);
  if (!auth) throw new Error('useAuth needs an AuthProvider around it.');
  return auth;
}
