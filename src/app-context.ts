import { createContext, useContext } from 'react';
import type { User } from './api/shapes';
import type { BookMemory } from './lib/memory';
import type { ListCache } from './lib/listcache';

/** Shared by the screens. Holds nothing that outlives the browser tab (no storage). */
export type AppContextValue = {
  user: User;
  memory: BookMemory;
  /** The list as it was last shown; kept while another screen is open. */
  list: { current: ListCache | null };
  /** Goes up at every login. A read that the session end stopped runs again. */
  loginCount: number;
  /** The session has ended: shows the login screen and keeps the screens mounted. */
  expire: () => void;
  /** Changes the hash. Asks first when the open form has unsaved changes. */
  navigate: (hash: string) => void;
  /** Tells the app whether the open form has unsaved changes. */
  setDirty: (dirty: boolean) => void;
  /** Shows a short message above the screen (aria-live). null clears it. */
  notify: (text: string | null) => void;
};

export const AppContext = createContext<AppContextValue | null>(null);

export const useApp = (): AppContextValue => {
  const value = useContext(AppContext);
  if (value === null) {
    throw new Error('useApp must be used inside AppContext');
  }
  return value;
};

/** True when a failed call says the session is gone. */
export const isSessionEnded = (error: unknown): boolean =>
  typeof error === 'object' && error !== null && (error as { code?: unknown }).code === 'UNAUTHENTICATED';
