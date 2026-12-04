import React from 'react';
import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/usePWAInstall';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div className="fixed bottom-20 lg:bottom-5 left-3.5 lg:left-5 z-50 flex items-center gap-2 rounded-md border border-amber-500/50 bg-[#111827] px-3.5 py-2 text-xs font-medium text-amber-300 shadow-lg">
      <WifiOff className="w-3.5 h-3.5 shrink-0" />
      <span>Sin conexión · Datos en caché</span>
    </div>
  );
};
