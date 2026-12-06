import React, { useState } from 'react';

interface PlayerAvatarProps {
  userId?: number;
  username: string;
  avatarUrl: string;
  size: number;
  className?: string;
}

export function PlayerAvatar({
  username,
  avatarUrl,
  size,
  className = '',
}: PlayerAvatarProps) {
  const [failed, setFailed] = useState(false);

  return (
    <div
      className="relative shrink-0 overflow-visible"
      style={{
        width: size,
        height: size,
      }}
    >
      {/* POSITION — AVATAR IMAGE: fills the 156px avatar box; its position is controlled by the parent box. */}
      <div className="absolute inset-0 overflow-hidden rounded-full">
        {avatarUrl && !failed ? (
          <img
            src={avatarUrl}
            alt={username}
            onError={() => setFailed(true)}
            referrerPolicy="no-referrer"
            className={`h-full w-full object-cover ${className}`}
          />
        ) : (
          <div
            className={`flex h-full w-full items-center justify-center bg-slate-950 ${className}`}
          >
            <span className="text-xl font-black text-slate-500">
              {username.slice(0, 2).toUpperCase()}
            </span>
          </div>
        )}
      </div>

    </div>
  );
}
