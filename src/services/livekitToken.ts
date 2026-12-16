import { AccessToken, LiveKitAPI, TrackSource } from 'livekit-server-sdk';
import type { LiveInteractionMediaType } from '../types/liveStreaming.ts';

const EMPTY_ROOM_TIMEOUT_SECONDS = 24 * 60 * 60;

export interface LiveKitTokenRequest {
  identity: string;
  room: string;
  canPublish: boolean;
  publishSources?: TrackSource[];
  canSubscribe?: boolean;
  canPublishData?: boolean;
  name?: string;
  metadata?: Record<string, unknown>;
  ttlSeconds?: number;
}

export interface LiveKitTokenResult {
  token: string;
}

export interface LiveKitApiConfig {
  url: string;
  apiKey: string;
  apiSecret: string;
}

export function getLiveKitApiConfig(): LiveKitApiConfig {
  const url = process.env.LIVEKIT_URL;
  const apiKey = process.env.LIVEKIT_API_KEY;
  const apiSecret = process.env.LIVEKIT_API_SECRET;
  if (!apiKey || !apiSecret) {
    throw new Error('LIVEKIT_API_KEY and LIVEKIT_API_SECRET must be configured on the server.');
  }
  if (!url) {
    throw new Error('LIVEKIT_URL must be configured on the server.');
  }
  return { url, apiKey, apiSecret };
}

export function getLiveKitTokenTtlSeconds(): number {
  return 300;
}

export function getLiveInteractionPublishSources(mediaType: LiveInteractionMediaType): TrackSource[] {
  return mediaType === 'video'
    ? [TrackSource.CAMERA, TrackSource.MICROPHONE]
    : [TrackSource.MICROPHONE];
}

export function mintLiveKitToken(request: LiveKitTokenRequest): Promise<string> {
  const { identity, room, canPublish, name, metadata, ttlSeconds } = request;
  if (!identity) throw new Error('LiveKit token identity is required.');
  if (!room) throw new Error('LiveKit room name is required.');
  if (typeof identity !== 'string' || identity.trim().length === 0) {
    throw new Error('LiveKit token identity must be a non-empty string.');
  }
  if (typeof canPublish !== 'boolean') {
    throw new Error('LiveKit token canPublish must be a boolean.');
  }
  const apiKey = process.env.LIVEKIT_API_KEY;
  const apiSecret = process.env.LIVEKIT_API_SECRET;
  if (!apiKey || !apiSecret) {
    throw new Error('LIVEKIT_API_KEY and LIVEKIT_API_SECRET must be configured on the server.');
  }
  const accessToken = new AccessToken(apiKey, apiSecret, {
    identity,
    ...(name ? { name } : {}),
    ...(metadata ? { metadata: JSON.stringify(metadata) } : {}),
    ttl: ttlSeconds && ttlSeconds > 0 ? ttlSeconds : getLiveKitTokenTtlSeconds(),
  });
  const canSubscribe = request.canSubscribe === undefined ? true : request.canSubscribe;
  const canPublishData = request.canPublishData === undefined ? canPublish : request.canPublishData;
  accessToken.addGrant({
    room,
    roomJoin: true,
    canSubscribe,
    canPublish,
    canPublishData,
    ...(canPublish
      ? {
          canPublishSources:
            request.publishSources ?? [TrackSource.CAMERA, TrackSource.MICROPHONE],
        }
      : {}),
  });
  return accessToken.toJwt();
}

export async function createLiveKitRoom(name: string): Promise<void> {
  if (!name || name.trim().length === 0) {
    throw new Error('LiveKit room name is required.');
  }
  const { url, apiKey, apiSecret } = getLiveKitApiConfig();
  const api = new LiveKitAPI({ host: url, apiKey, secret: apiSecret });
  try {
    await api.room.createRoom({
      name,
      emptyTimeout: EMPTY_ROOM_TIMEOUT_SECONDS,
      departureTimeout: 20,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (!/already exists/i.test(message)) {
      throw new Error(`Unable to create LiveKit room: ${message}`);
    }
  }
}

export async function deleteLiveKitRoom(name: string): Promise<void> {
  if (!name || name.trim().length === 0) {
    return;
  }
  const { url, apiKey, apiSecret } = getLiveKitApiConfig();
  const api = new LiveKitAPI({ host: url, apiKey, secret: apiSecret });
  await api.room.deleteRoom(name);
}

export async function revokeLiveKitParticipantPublishing(room: string, identity: string): Promise<void> {
  const { url, apiKey, apiSecret } = getLiveKitApiConfig();
  const api = new LiveKitAPI({ host: url, apiKey, secret: apiSecret });
  const participants = await api.room.listParticipants(room);
  if (!participants.some((participant) => participant.identity === identity)) return;
  await api.room.updateParticipant(room, identity, {
    permission: {
      canPublish: false,
      canPublishData: false,
      canSubscribe: true,
      canPublishSources: [],
    },
  });
}

export function buildLiveKitTokenResult(token: string): LiveKitTokenResult {
  return { token };
}
