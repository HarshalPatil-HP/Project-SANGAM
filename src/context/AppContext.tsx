import React, { createContext, useContext, useEffect, useState } from "react";
import {
  getCurrentMember,
  getStoreSnapshot,
  subscribeStore,
  refreshBackendState,
  type StoreState,
} from "../store/hackaddaStore";
import type { MemberProfile } from "../types/hackadda";

interface AppContextValue {
  store: StoreState;
  currentUser: MemberProfile | null;
  offlineMode: boolean;
  setOfflineMode: (val: boolean) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [loadError, setLoadError] = useState("");
  const [store, setStore] = useState<StoreState>(() => ({
    ...getStoreSnapshot(),
  }));
  const [offlineMode, setOfflineMode] = useState(false);

  useEffect(() => {
    const unsubscribe = subscribeStore(() => {
      setStore({ ...getStoreSnapshot() });
    });
    void refreshBackendState().catch(() =>
      setLoadError("Could not connect to the server. Refresh to retry."),
    );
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
      {loadError && (
        <p
          role="alert"
          className="border-b border-light-outline-variant px-5 py-3"
        >
          {loadError}
        </p>
      )}
      {children}
    </AppContext.Provider>
  );
};

export function useAppStore(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useAppStore must be used inside AppProvider");
  return ctx;
}
