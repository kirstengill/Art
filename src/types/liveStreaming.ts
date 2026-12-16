export type LiveStreamStatus =
  | 'draft'
  | 'scheduled'
  | 'ready'
  | 'live'
  | 'ending'
  | 'completed'
  | 'cancelled'
  | 'failed';

export type LiveStreamCategory =
  | 'painting'
  | 'sculpture'
  | 'music'
  | 'dance'
  | 'performance'
  | 'other';

export type LiveStreamReactionType = 'like' | 'heart' | 'clap' | 'fire';

export type LiveStreamMessageKind = 'chat' | 'announcement' | 'system';

export type LiveStreamParticipantRole = 'artist' | 'viewer';
export type LiveInteractionMediaType = 'audio' | 'video';
export type LiveInteractionRequestStatus =
  | 'pending'
  | 'approved'
  | 'rejected'
  | 'cancelled'
  | 'completed';

export interface LiveInteractionRequest {
  id: string;
  classId: string;
  requesterId: string;
  requesterName: string | null;
  mediaType: LiveInteractionMediaType;
  status: LiveInteractionRequestStatus;
  createdAt: string;
}

export interface LiveStreamClass {
  id: string;
  title: string;
  description: string;
  coverImageUrl: string | null;
  category: LiveStreamCategory;
  isPublic: boolean;
  status: LiveStreamStatus;
  scheduledAt: string | null;
  actualStartAt: string | null;
  endedAt: string | null;
  livekitRoom: string | null;
  viewerCount: number;
  peakViewerCount: number;
  totalViewerMinutes: number;
  createdBy: string | null;
  createdByName: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface LiveStreamInput {
  title: string;
  description: string;
  category: LiveStreamCategory;
  isPublic: boolean;
  coverImageUrl?: string | null;
}

export interface LiveStreamJoinResult {
  class: LiveStreamClass;
  token: string;
  url: string;
  mode: 'viewer' | 'artist';
  participantId: string;
}

export interface LiveStreamTokenResult {
  classId: string;
  token: string;
  url: string;
  mode: 'viewer' | 'artist';
}

export interface LiveChatMessage {
  id: string;
  classId: string;
  senderId: string | null;
  senderName: string | null;
  senderRole: 'artist' | 'viewer' | 'admin';
  kind: LiveStreamMessageKind;
  body: string;
  createdAt: string;
  isHidden: boolean;
}

export interface LiveReaction {
  id: string;
  classId: string;
  senderId: string;
  type: LiveStreamReactionType;
  createdAt: string;
}

export interface LiveSessionReport {
  id: string;
  classId: string;
  reporterId: string;
  reason: string;
  status: 'open' | 'resolved' | 'dismissed';
  createdAt: string;
}

export interface LiveStreamAnalytics {
  totalClasses: number;
  activeClasses: number;
  completedClasses: number;
  cancelledClasses: number;
  failedClasses: number;
  totalBroadcastingHours: number;
  averageBroadcastDurationMinutes: number;
  totalViewers: number;
  peakConcurrentViewers: number;
  mostActiveArtistId: string | null;
  mostViewedClassId: string | null;
  failedBroadcasts: number;
}
