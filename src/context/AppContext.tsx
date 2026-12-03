import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  getCurrentMember,
  getStoreSnapshot,
  subscribeStore,
  type StoreState,
} from '../store/hackaddaStore';
import type { MemberProfile } from '../types/hackadda';

interface AppContextValue {
  store: StoreState;
  currentUser: MemberProfile | null;
  offlineMode: boolean;
  setOfflineMode: (val: boolean) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [store, setStore] = useState<StoreState>(() => ({ ...getStoreSnapshot() }));
  const [offlineMode, setOfflineMode] = useState(false);

  useEffect(() => {
    const unsubscribe = subscribeStore(() => {
      setStore({ ...getStoreSnapshot() });
    });
    return unsubscribe;
  }, []);

  return (
    <AppContext.Provider
      value={{
        store,
        currentUser: getCurrentMember(),
        offlineMode,
        setOfflineMode,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export function useAppStore(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useAppStore must be used inside AppProvider');
  return ctx;
}
