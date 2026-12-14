import { supabase } from './supabase';
import type { SupabaseDataClient } from './supabase-server';
import type { RealtimeChannel } from '@supabase/supabase-js';

export function mergeLiveRows<T extends { id?: string }>(current: T[], incoming: T[]): T[] {
  const rows = [...current];
  const indexes = new Map<string, number>();
  rows.forEach((row, index) => {
    if (row.id) indexes.set(row.id, index);
  });
  incoming.forEach((row) => {
    if (!row.id) {
      rows.push(row);
      return;
    }
    const existingIndex = indexes.get(row.id);
    if (existingIndex === undefined) {
      indexes.set(row.id, rows.length);
      rows.push(row);
    } else {
      rows[existingIndex] = row;
    }
  });
  return rows;
}

export function subscribeToLiveStreamMessages(
  classId: string,
  onMessage: (message: Record<string, unknown>) => void
): RealtimeChannel | null {
  if (!supabase) return null;

  return supabase
    .channel(`live-messages:${classId}`)
    .on(
      'postgres_changes',
      {
        event: 'INSERT',
        schema: 'public',
        table: 'live_chat_messages',
        filter: `class_id=eq.${classId}`,
      },
      (payload) => {
        const row = payload?.new as Record<string, unknown> | undefined;
        if (row) onMessage(row);
      }
    )
    .subscribe();
}

export async function fetchLiveStreamMessages(
  classId: string
): Promise<Array<Record<string, unknown>>> {
  if (!supabase) throw new Error('Supabase is not configured for live chat.');
  const db = supabase as SupabaseDataClient;
  const { data, error } = await db
    .from('live_chat_messages')
    .select('*')
    .eq('class_id', classId)
    .eq('is_hidden', false)
    .order('created_at', { ascending: true });
  if (error) throw new Error(error.message);
  return (data ?? []) as Array<Record<string, unknown>>;
}

export function subscribeToLiveStreamReactions(
  classId: string,
  onReaction: (reaction: Record<string, unknown>) => void
): RealtimeChannel | null {
  if (!supabase) return null;

  return supabase
    .channel(`live-reactions:${classId}`)
    .on(
      'postgres_changes',
      {
        event: 'INSERT',
        schema: 'public',
        table: 'live_reactions',
        filter: `class_id=eq.${classId}`,
      },
      (payload) => {
        const row = payload?.new as Record<string, unknown> | undefined;
        if (row) onReaction(row);
      }
    )
    .subscribe();
}

export async function fetchLiveStreamReactions(
  classId: string
): Promise<Array<Record<string, unknown>>> {
  if (!supabase) throw new Error('Supabase is not configured for live reactions.');
  const db = supabase as SupabaseDataClient;
  const { data, error } = await db
    .from('live_reactions')
    .select('*')
    .eq('class_id', classId)
    .order('created_at', { ascending: true });
  if (error) throw new Error(error.message);
  return (data ?? []) as Array<Record<string, unknown>>;
}

export function subscribeToLiveStreamParticipants(
  classId: string,
  onParticipants: (rows: Array<Record<string, unknown>>) => void
): RealtimeChannel | null {
  if (!supabase) return null;

  return supabase
    .channel(`live-participants:${classId}`)
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'live_session_participants',
        filter: `class_id=eq.${classId}`,
      },
      (payload) => {
        const row = payload?.new as Record<string, unknown> | undefined;
        if (row) {
          // Refetch participants so counts and identities stay consistent.
          void fetchLiveStreamParticipants(classId, onParticipants).catch((error: unknown) => {
            console.error('Unable to refresh live class participants:', error);
          });
        }
      }
    )
    .subscribe();
}

export async function fetchLiveStreamParticipants(
  classId: string,
  onParticipants: (rows: Array<Record<string, unknown>>) => void
): Promise<void> {
  if (!supabase) return;
  const db = supabase as SupabaseDataClient;
  const { data, error } = await db
    .from('live_session_participants')
    .select('participant_id, role, left_at')
    .eq('class_id', classId)
    .is('left_at', null);
  if (error) throw new Error(error.message);
  onParticipants((data ?? []) as Array<Record<string, unknown>>);
}
