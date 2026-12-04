import React, { useState } from 'react';
import { TeamProfile } from '../types/football';

interface TeamCrestProps {
  team: TeamProfile;
  size?: 'sm' | 'md' | 'lg';
}

export const TeamCrest: React.FC<TeamCrestProps> = ({ team, size = 'md' }) => {
  const [imgError, setImgError] = useState(false);

  const dims =
    size === 'sm'
      ? 'w-7 h-7 text-[10px]'
      : size === 'lg'
      ? 'w-12 h-12 text-xs'
      : 'w-9 h-9 text-[11px]';

  if (team.logoUrl && !imgError) {
    return (
      <div
        className={`${dims} relative inline-flex items-center justify-center shrink-0 rounded-md border border-slate-800 bg-[#0B111A] p-1 overflow-hidden`}
      >
        <img
          src={team.logoUrl}
          alt={team.name}
          referrerPolicy="no-referrer"
          onError={() => setImgError(true)}
          className="w-full h-full object-contain"
        />
      </div>
    );
  }

  return (
    <div
      className={`${dims} relative inline-flex items-center justify-center shrink-0 rounded-md border border-slate-700/80 bg-slate-900 font-mono font-semibold tracking-tight select-none overflow-hidden`}
      aria-hidden="true"
    >
      <div
        className="absolute inset-x-0 top-0 h-1"
        style={{ backgroundColor: team.primaryColor }}
      />
      <div
        className="absolute inset-x-0 bottom-0 h-0.5 opacity-80"
        style={{ backgroundColor: team.secondaryColor }}
      />
      <span className="text-slate-100">{team.shortName}</span>
    </div>
  );
};
