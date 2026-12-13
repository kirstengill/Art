import React, { useState } from 'react';
import { Frame } from 'lucide-react';
import heroGildedHorizon from '../assets/images/hero_gilded_horizon_1792993235968.webp';
import { ARTWORK_IMAGE_BUCKET } from '../lib/supabase';

const STUDIO_IMAGE_MAP: Record<string, string> = {
  hero_gilded_horizon: heroGildedHorizon,
};

export function resolveArtworkImageUrl(imageKey?: string | null): string | null {
  if (!imageKey) return null;
  if (STUDIO_IMAGE_MAP[imageKey]) {
    return STUDIO_IMAGE_MAP[imageKey];
  }
  if (
    imageKey.startsWith('data:image/') ||
    imageKey.startsWith('http://') ||
    imageKey.startsWith('https://') ||
    imageKey.startsWith('/')
  ) {
    return imageKey;
  }
  // Storage path (e.g. "user-id/uuid.jpg"): resolve to public Supabase URL
  const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
  if (supabaseUrl) {
    return `${supabaseUrl}/storage/v1/object/public/${ARTWORK_IMAGE_BUCKET}/${imageKey}`;
  }
  return null;
}

interface ArtworkImageProps {
  imageKey?: string | null;
  alt: string;
  className?: string;
}

export const ArtworkImage: React.FC<ArtworkImageProps> = ({
  imageKey,
  alt,
  className = 'w-full h-full object-cover',
}) => {
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const resolved = resolveArtworkImageUrl(imageKey);

  if (!resolved || failed) {
    return (
      <div className="w-full h-full min-h-[160px] bg-gradient-to-br from-[#F4F0E8] via-[#EBE5D8] to-[#DFD7C5] flex flex-col items-center justify-center p-6 text-center text-[#5C554C]">
        <Frame className="w-7 h-7 text-[#9E7B3B] mb-2 stroke-[1.25]" />
        <span className="font-serif italic text-sm line-clamp-2 max-w-[200px]">
          {alt}
        </span>
      </div>
    );
  }

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#F2EDE4]">
      {!loaded && (
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-[#EDE7DC] animate-pulse"
        />
      )}
      <img
        src={resolved}
        alt={alt}
        referrerPolicy="no-referrer"
        onLoad={() => setLoaded(true)}
        onError={() => setFailed(true)}
        className={`${className} transition-opacity duration-300 ${
          loaded ? 'opacity-100' : 'opacity-0'
        }`}
      />
    </div>
  );
};

interface ProfileAvatarProps {
  name: string;
  avatarKey?: string | null;
  sizeClass?: string;
}

export const ProfileAvatar: React.FC<ProfileAvatarProps> = ({
  name,
  avatarKey,
  sizeClass = 'w-10 h-10 text-sm',
}) => {
  const [failed, setFailed] = useState(false);
  const resolved = resolveArtworkImageUrl(avatarKey);
  const initials = name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('');

  if (resolved && !failed) {
    return (
      <img
        src={resolved}
        alt={name}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={`${sizeClass} rounded-full object-cover border border-[#E5DFD5] shrink-0`}
      />
    );
  }

  return (
    <div
      aria-label={name}
      className={`${sizeClass} rounded-full bg-[#24211E] text-[#FBF9F5] font-serif font-medium flex items-center justify-center shrink-0 border border-[#3B352F]`}
    >
      {initials || 'AV'}
    </div>
  );
};
