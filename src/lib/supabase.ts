import { createClient, type RealtimeChannel, type SupabaseClient } from '@supabase/supabase-js';
import type {
  AccountRole,
  ArtworkCategory,
  AvailabilityStatus,
  SaleMode,
} from '../types/artverse';
import type { OptimizedImage } from '../services/imageOptimization';

export const ARTWORK_IMAGE_BUCKET = 'artwork-images';
const PROFILE_IMAGE_BUCKET = 'profile-images';

export interface SupabaseDatabase {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          email: string;
          full_name: string;
          handle: string;
          role: AccountRole;
          avatar_url: string | null;
          cover_url: string | null;
          bio: string;
          location: string;
          discipline: string;
          verified: boolean;
          created_at: string;
          updated_at: string;
        };
      } & { Insert: Record<string, unknown>; Update: Record<string, unknown>; Relationships: [] };
      artworks: {
        Row: {
          id: string;
          artist_id: string;
          title: string;
          description: string;
          category: ArtworkCategory;
          medium: string;
          dimensions: string;
          year: number;
          price: number;
          currency: string;
          availability: AvailabilityStatus;
          sale_mode: SaleMode;
          image_key: string;
          provenance: string;
          accession_number: string;
          edition_info: string;
          featured: boolean;
          likes_count: number;
          created_at: string;
          updated_at: string;
        };
      } & { Insert: Record<string, unknown>; Update: Record<string, unknown>; Relationships: [] };
      online_classes: {
        Relationships: [];
        Row: {
          id: string;
          title: string;
          description: string;
          thumbnail_url: string | null;
          instructor_name: string;
          category: 'live_class' | 'demonstration' | 'recorded_tutorial' | 'art_tutorial';
          provider: 'youtube' | 'tiktok';
          video_url: string;
          video_id: string;
          scheduled_at: string | null;
          status: 'draft' | 'scheduled' | 'live' | 'completed' | 'cancelled';
          published: boolean;
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          title: string;
          description?: string;
          thumbnail_url?: string | null;
          instructor_name: string;
          category: 'live_class' | 'demonstration' | 'recorded_tutorial' | 'art_tutorial';
          provider: 'youtube' | 'tiktok';
          video_url: string;
          video_id: string;
          scheduled_at?: string | null;
          status?: 'draft' | 'scheduled' | 'live' | 'completed' | 'cancelled';
          published?: boolean;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          title?: string;
          description?: string;
          thumbnail_url?: string | null;
          instructor_name?: string;
          category?: 'live_class' | 'demonstration' | 'recorded_tutorial' | 'art_tutorial';
          provider?: 'youtube' | 'tiktok';
          video_url?: string;
          video_id?: string;
          scheduled_at?: string | null;
          status?: 'draft' | 'scheduled' | 'live' | 'completed' | 'cancelled';
          published?: boolean;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
      };
      class_enrollments: {
        Relationships: [];
        Row: {
          id: string;
          class_id: string;
          user_id: string;
          enrolled_at: string;
        };
        Insert: {
          id?: string;
          class_id: string;
          user_id: string;
          enrolled_at?: string;
        };
        Update: {
          id?: string;
          class_id?: string;
          user_id?: string;
          enrolled_at?: string;
        };
      };
    };
    Views: {};
    Functions: {};
  };
}

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const isSupabaseConfigured = Boolean(
  supabaseUrl &&
    supabaseAnonKey &&
    !supabaseUrl.includes('your-project-ref') &&
    !supabaseAnonKey.includes('placeholder')
);

export const supabase: SupabaseClient<SupabaseDatabase> | null = isSupabaseConfigured
  ? createClient<SupabaseDatabase>(supabaseUrl!, supabaseAnonKey!)
  : null;

export async function uploadArtworkImage(
  image: OptimizedImage,
  artistId: string
): Promise<string> {
  return uploadImageToStorage(
    ARTWORK_IMAGE_BUCKET,
    artistId,
    image,
    ['image/jpeg', 'image/png', 'image/webp', 'image/gif'],
    10 * 1024 * 1024,
    'Artwork'
  );
}

export async function uploadProfileImage(
  image: OptimizedImage,
  userId: string
): Promise<string> {
  return uploadImageToStorage(
    PROFILE_IMAGE_BUCKET,
    userId,
    image,
    ['image/jpeg', 'image/png', 'image/webp'],
    5 * 1024 * 1024,
    'Profile'
  );
}

export async function uploadImageToStorage(
  bucket: string,
  ownerId: string,
  image: OptimizedImage,
  allowedTypes: string[],
  maxBytes: number,
  imageLabel: 'Artwork' | 'Profile' | 'Thumbnail'
): Promise<string> {
  if (!supabase || !isSupabaseConfigured) {
    throw new Error('Supabase Storage is not configured.');
  }

  const { file } = image;
  if (image.optimized !== true) {
    throw new Error(`${imageLabel} images must be optimised in the browser before upload.`);
  }
  if (!(file instanceof Blob) || !allowedTypes.includes(file.type)) {
    const supportedTypes =
      imageLabel === 'Artwork' ? 'JPEG, PNG, WebP, or GIF' : 'JPEG, PNG, or WebP';
    throw new Error(`${imageLabel} images must be ${supportedTypes} files.`);
  }
  if (file.size > maxBytes) {
    throw new Error(
      `${imageLabel} images must be ${maxBytes / (1024 * 1024)} MB or smaller.`
    );
  }

  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) {
    throw new Error('Unable to get authenticated user for upload.');
  }
  if (ownerId !== user.id) {
    throw new Error(
      `${imageLabel} images can only be uploaded to the authenticated user's folder.`
    );
  }

  const extensionByType: Record<string, string> = {
    'image/jpeg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp',
    'image/gif': 'gif',
  };
  const extension = extensionByType[file.type];
  if (!extension) {
    throw new Error(`${imageLabel} image has an unsupported output format.`);
  }
  const imagePath = `${user.id}/${crypto.randomUUID()}.${extension}`;
  const { error } = await supabase.storage
    .from(bucket)
    .upload(imagePath, file, {
      cacheControl: '3600',
      contentType: file.type,
      upsert: false,
    });
  if (error) {
    throw new Error(
      `Unable to upload ${imageLabel.toLowerCase()} image to Supabase Storage: ${error.message}`
    );
  }

  return supabase.storage.from(bucket).getPublicUrl(imagePath).data.publicUrl;
}

export function subscribeToUserNotifications(
  userId: string,
  onInsert: () => void
): RealtimeChannel | null {
  if (!supabase) return null;

  return supabase
    .channel(`notifications:${userId}`)
    .on(
      'postgres_changes',
      {
        event: 'INSERT',
        schema: 'public',
        table: 'notifications',
        filter: `recipient_id=eq.${userId}`,
      },
      () => onInsert()
    )
    .subscribe();
}

export function subscribeToArtworkChanges(onChange: () => void): RealtimeChannel | null {
  if (!supabase) return null;

  return supabase
    .channel('public-artwork-changes')
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'artworks',
      },
      () => onChange()
    )
    .subscribe();
}

export function subscribeToCollectorPurchases(
  collectorId: string,
  onChange: () => void
): RealtimeChannel | null {
  if (!supabase) return null;

  return supabase
    .channel(`purchases:${collectorId}`)
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'purchases',
        filter: `collector_id=eq.${collectorId}`,
      },
      () => onChange()
    )
    .subscribe();
}
