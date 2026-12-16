import React, { createContext, useContext, useEffect, useState } from 'react';
import { APIProvider } from '@vis.gl/react-google-maps';

interface MapsStatusContextValue {
  isMapsConfigured: boolean;
  quotaExceeded: boolean;
  dismissQuotaBanner: () => void;
}

const MapsStatusContext = createContext<MapsStatusContextValue>({
  isMapsConfigured: false,
  quotaExceeded: false,
  dismissQuotaBanner: () => undefined,
});

const MAPS_API_KEY = (
  import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined
)?.trim() || '';

const LIBRARIES: string[] = ['places', 'routes', 'marker'];

export const MapsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [quotaExceeded, setQuotaExceeded] = useState(false);

  useEffect(() => {
    const handler = () => setQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', handler);
    return () => window.removeEventListener('gmp-quota-exceeded', handler);
  }, []);

  const isMapsConfigured = Boolean(MAPS_API_KEY);

  const content = (
    <MapsStatusContext.Provider
      value={{
        isMapsConfigured,
        quotaExceeded,
        dismissQuotaBanner: () => setQuotaExceeded(false),
      }}
    >
      {children}
    </MapsStatusContext.Provider>
  );

  if (!isMapsConfigured) {
    return content;
  }

  return (
    <APIProvider apiKey={MAPS_API_KEY} libraries={LIBRARIES}>
      {content}
    </APIProvider>
  );
};

export function useMapsStatus() {
  return useContext(MapsStatusContext);
}
