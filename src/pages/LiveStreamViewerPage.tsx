import { useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import {
  AudioTrack,
  LiveKitRoom,
  useLocalParticipant,
  useTracks,
  VideoTrack,
} from '@livekit/components-react';
import { Track } from 'livekit-client';
import { useArtVerse } from '../context/ArtVerseContext';
import LiveCameraFacingToggle from '../components/LiveCameraFacingToggle';
import { artverseApi } from '../services/artverseApi';
import type {
  LiveChatMessage,
  LiveInteractionMediaType,
  LiveInteractionRequest,
  LiveReaction,
  LiveStreamClass,
  LiveStreamJoinResult,
} from '../types/liveStreaming';
import {
  fetchLiveStreamMessages,
  fetchLiveStreamReactions,
  mergeLiveRows,
  subscribeToLiveStreamMessages,
  subscribeToLiveStreamReactions,
} from '../lib/liveStreamRealtime';
import { supabase } from '../lib/supabase';

type LiveChatEntry = Partial<LiveChatMessage> & { sender_name?: string | null };

const REACTION_OPTIONS: Array<{ type: LiveReaction['type']; emoji: string; label: string }> = [
  { type: 'like', emoji: '👍', label: 'Like' },
  { type: 'heart', emoji: '❤️', label: 'Love' },
  { type: 'clap', emoji: '👏', label: 'Applause' },
  { type: 'fire', emoji: '🔥', label: 'Amazing' },
];

function ViewerStage({
  fullscreen,
  showCameraSwitch,
  onCameraError,
}: {
  fullscreen: boolean;
  showCameraSwitch: boolean;
  onCameraError: (message: string) => void;
}) {
  const tracks = useTracks([Track.Source.Camera, Track.Source.Microphone], {
    onlySubscribed: true,
  });
  const cameraTracks = tracks.filter((track) => track.source === Track.Source.Camera);
  return (
    <div className={`relative overflow-hidden bg-black/90 ${fullscreen ? 'h-full w-full' : 'aspect-video rounded-2xl'}`}>
      {cameraTracks.length > 0 ? (
        cameraTracks.map((track) => (
          <VideoTrack
            key={track.publication.trackSid}
            trackRef={track}
            className="h-full w-full object-contain"
          />
        ))
      ) : (
        <div className="absolute inset-0 flex items-center justify-center px-6 text-center text-sm text-white/60">
          Connected to the class. Waiting for the artist&apos;s video…
        </div>
      )}
      {tracks
        .filter((track) => track.source === Track.Source.Microphone)
        .map((track) => (
          <AudioTrack key={track.publication.trackSid} trackRef={track} />
        ))}
      {showCameraSwitch ? (
        <div className="absolute bottom-3 right-3 z-10">
          <LiveCameraFacingToggle onError={onCameraError} />
        </div>
      ) : null}
    </div>
  );
}

function InteractionConnectionWatcher({
  mediaType,
  onMediaReady,
}: {
  mediaType: LiveInteractionMediaType;
  onMediaReady: (ready: boolean) => void;
}) {
  const {
    cameraTrack,
    isCameraEnabled,
    isMicrophoneEnabled,
    microphoneTrack,
  } = useLocalParticipant();

  useEffect(() => {
    const audioReady = isMicrophoneEnabled && Boolean(microphoneTrack?.track);
    const videoReady = mediaType !== 'video' || (
      isCameraEnabled && Boolean(cameraTrack?.track)
    );
    onMediaReady(audioReady && videoReady);
  }, [
    cameraTrack,
    isCameraEnabled,
    isMicrophoneEnabled,
    mediaType,
    microphoneTrack,
    onMediaReady,
  ]);

  return null;
}

export default function LiveStreamViewerPage() {
  const { id } = useParams<{ id: string }>();
  const { currentUser } = useArtVerse();
  const [liveClass, setLiveClass] = useState<LiveStreamClass | null>(null);
  const [join, setJoin] = useState<LiveStreamJoinResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [interactionError, setInteractionError] = useState<string | null>(null);
  const [interactionNotice, setInteractionNotice] = useState<string | null>(null);
  const [messages, setMessages] = useState<LiveChatEntry[]>([]);
  const [reactions, setReactions] = useState<Array<Partial<LiveReaction>>>([]);
  const [viewers, setViewers] = useState<Array<{ participantId: string; role: string }>>([]);
  const [hasLoadedViewers, setHasLoadedViewers] = useState(false);
  const [draft, setDraft] = useState('');
  const [interactionRequest, setInteractionRequest] = useState<LiveInteractionRequest | null>(null);
  const [interactionMediaType, setInteractionMediaType] = useState<LiveInteractionMediaType | null>(null);
  const [interactionRoomConnected, setInteractionRoomConnected] = useState(false);
  const [interactionMediaReady, setInteractionMediaReady] = useState(false);
  const [isSubmittingInteraction, setIsSubmittingInteraction] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const stageRef = useRef<HTMLDivElement>(null);
  const joiningClass = useRef<string | null>(null);
  const viewerJoinRef = useRef<LiveStreamJoinResult | null>(null);
  const interactionTokenRequestRef = useRef<string | null>(null);
  const interactionSubmissionInFlight = useRef(false);

  useEffect(() => {
    if (!id) return undefined;
    let cancelled = false;
    joiningClass.current = null;
    viewerJoinRef.current = null;
    interactionTokenRequestRef.current = null;
    setLiveClass(null);
    setJoin(null);
    setInteractionRequest(null);
    setInteractionMediaType(null);
    setInteractionRoomConnected(false);
    setInteractionMediaReady(false);
    setError(null);
    setInteractionError(null);
    setInteractionNotice(null);

    const loadClass = async () => {
      try {
        const result = await artverseApi.getLiveStream(id);
        if (cancelled) return;
        setLiveClass(result.class);
        try {
          const viewerResult = await artverseApi.fetchLiveStreamViewers(id);
          if (cancelled) return;
          setViewers(viewerResult.viewers);
          setHasLoadedViewers(true);
        } catch (viewerError) {
          if (!cancelled) {
            setInteractionError(
              viewerError instanceof Error ? viewerError.message : 'Unable to load live viewers.'
            );
          }
        }
        if (['live', 'ready', 'ending'].includes(result.class.status)) {
          if (joiningClass.current === id) return;
          joiningClass.current = id;
          try {
            const joinResult = await artverseApi.joinLiveStream(id);
            if (cancelled) {
              void artverseApi.leaveLiveStream(id, joinResult.participantId).catch((leaveError: unknown) => {
                console.error('Unable to leave live class:', leaveError);
              });
              return;
            }
            viewerJoinRef.current = joinResult;
            setJoin(joinResult);
            setLiveClass(joinResult.class);
            setInteractionError(null);
          } catch (joinError) {
            joiningClass.current = null;
            if (!cancelled) {
              setInteractionError(
                joinError instanceof Error ? joinError.message : 'Unable to join live class.'
              );
            }
          }
        } else {
          joiningClass.current = null;
          setJoin(null);
        }
      } catch (loadError) {
        if (!cancelled) {
          setError(loadError instanceof Error ? loadError.message : 'Failed to load live class.');
        }
      }
    };

    void loadClass();
    const interval = window.setInterval(() => void loadClass(), 5000);
    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, [id]);

  useEffect(() => {
    if (!id || !currentUser || !join?.participantId) {
      setInteractionRequest(null);
      setInteractionMediaType(null);
      return undefined;
    }
    let active = true;
    let loadingToken = false;
    const loadInteractionRequest = async () => {
      try {
        const result = await artverseApi.fetchMyLiveInteractionRequest(id);
        if (!active) return;
        const request = result.request;
        setInteractionRequest(request);
        if (request?.status !== 'pending') setInteractionNotice(null);
        if (
          request?.status === 'approved' &&
          interactionTokenRequestRef.current !== request.id &&
          !loadingToken
        ) {
          loadingToken = true;
          try {
            const tokenResult = await artverseApi.getLiveInteractionToken(id, request.id);
            if (!active) return;
            interactionTokenRequestRef.current = request.id;
            setInteractionMediaType(tokenResult.mediaType);
            setInteractionRoomConnected(false);
            setInteractionMediaReady(false);
            setJoin({
              ...(viewerJoinRef.current ?? join),
              token: tokenResult.token,
              url: tokenResult.url,
            });
            setInteractionError(null);
          } catch (tokenError) {
            if (active) {
              setInteractionError(
                tokenError instanceof Error
                  ? tokenError.message
                  : 'Unable to connect your live interaction.'
              );
            }
          } finally {
            loadingToken = false;
          }
        } else if (
          request?.status === 'rejected' ||
          request?.status === 'cancelled' ||
          request?.status === 'completed'
        ) {
          interactionTokenRequestRef.current = null;
          setInteractionMediaType(null);
          setInteractionRoomConnected(false);
          setInteractionMediaReady(false);
          setJoin(viewerJoinRef.current);
        }
      } catch (requestError) {
        if (active) {
          setInteractionError(
            requestError instanceof Error
              ? requestError.message
              : 'Unable to check your live interaction request.'
          );
        }
      }
    };
    void loadInteractionRequest();
    const interval = window.setInterval(() => void loadInteractionRequest(), 3000);
    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, [id, currentUser, join?.participantId]);

  useEffect(() => {
    const syncFullscreen = () => setIsFullscreen(document.fullscreenElement === stageRef.current);
    document.addEventListener('fullscreenchange', syncFullscreen);
    return () => document.removeEventListener('fullscreenchange', syncFullscreen);
  }, []);

  useEffect(() => {
    if (!id || !join?.participantId) return undefined;
    return () => {
      void artverseApi.leaveLiveStream(id, join.participantId).catch((leaveError: unknown) => {
        console.error('Unable to leave live class:', leaveError);
      });
    };
  }, [id, join?.participantId]);

  useEffect(() => {
    if (!liveClass?.id) return undefined;
    const classId = liveClass.id;
    let active = true;
    setMessages([]);
    setReactions([]);
    const messageChannel = subscribeToLiveStreamMessages(classId, (row) => {
      if (!active) return;
      setMessages((previous) => mergeLiveRows(previous, [row as LiveChatEntry]));
    });
    const reactionChannel = subscribeToLiveStreamReactions(classId, (row) => {
      if (!active) return;
      setReactions((previous) => mergeLiveRows(previous, [row as Partial<LiveReaction>]));
    });
    void Promise.all([
      fetchLiveStreamMessages(classId),
      fetchLiveStreamReactions(classId),
    ]).then(([messageRows, reactionRows]) => {
      if (!active) return;
      setMessages((previous) => mergeLiveRows(
        previous,
        messageRows as LiveChatEntry[]
      ));
      setReactions((previous) => mergeLiveRows(
        previous,
        reactionRows as Array<Partial<LiveReaction>>
      ));
    }).catch((loadError: unknown) => {
      if (active) {
        setInteractionError(
          loadError instanceof Error ? loadError.message : 'Unable to load live activity.'
        );
      }
    });
    return () => {
      active = false;
      if (messageChannel) void supabase?.removeChannel(messageChannel);
      if (reactionChannel) void supabase?.removeChannel(reactionChannel);
    };
  }, [liveClass?.id]);

  if (error) return <div className="p-8">{error}</div>;
  if (!liveClass) return <div className="p-8">Loading live class…</div>;

  const isLive = ['live', 'ready', 'ending'].includes(liveClass.status);
  const viewerCount = hasLoadedViewers
    ? viewers.filter((viewer) => viewer.role === 'viewer').length
    : liveClass.viewerCount;

  const sendMessage = async () => {
    if (!draft.trim()) return;
    if (!currentUser) {
      setInteractionError('Sign in to join the conversation.');
      return;
    }
    try {
      const result = await artverseApi.sendLiveMessage(liveClass.id, draft.trim());
      const message = result.message as LiveChatEntry;
      setMessages((previous) => previous.some((item) => item.id === message.id)
        ? previous
        : [...previous, message]);
      setDraft('');
      setInteractionError(null);
    } catch (sendError) {
      setInteractionError(
        sendError instanceof Error ? sendError.message : 'Unable to send your message.'
      );
    }
  };

  const sendReaction = async (type: LiveReaction['type']) => {
    if (!currentUser) {
      setInteractionError('Sign in to react to this live class.');
      return;
    }
    try {
      const result = await artverseApi.sendLiveReaction(liveClass.id, type);
      const reaction = { ...result.reaction as Partial<LiveReaction>, type };
      setReactions((previous) => previous.some((item) => item.id === reaction.id)
        ? previous
        : [...previous, reaction]);
      setInteractionError(null);
    } catch (reactionError) {
      setInteractionError(
        reactionError instanceof Error ? reactionError.message : 'Unable to send your reaction.'
      );
    }
  };

  const share = async () => {
    const url = window.location.href;
    try {
      if (navigator.share) await navigator.share({ title: liveClass.title, url });
      else void navigator.clipboard?.writeText(url);
    } catch {
      void url;
    }
  };

  const toggleFullscreen = async () => {
    try {
      if (document.fullscreenElement === stageRef.current) {
        await document.exitFullscreen();
      } else {
        const stage = stageRef.current;
        if (!stage?.requestFullscreen) {
          throw new Error('Full-screen mode is not supported by this browser.');
        }
        await stage.requestFullscreen();
      }
    } catch (fullscreenError) {
      setInteractionError(
        fullscreenError instanceof Error
          ? fullscreenError.message
          : 'Unable to enter full-screen mode.'
      );
    }
  };

  const requestInteraction = async (mediaType: LiveInteractionMediaType) => {
    if (interactionSubmissionInFlight.current) return;
    if (!currentUser) {
      setInteractionError('Sign in to request a live conversation with the artist.');
      return;
    }
    interactionSubmissionInFlight.current = true;
    setIsSubmittingInteraction(true);
    setInteractionError(null);
    setInteractionNotice(null);
    try {
      const result = await artverseApi.requestLiveInteraction(liveClass.id, mediaType);
      setInteractionRequest(result.request);
      setInteractionNotice(
        result.request.status === 'pending' && result.created
          ? 'Request sent. The artist must approve before your camera or microphone turns on.'
          : result.request.status === 'pending'
            ? 'You already have a pending request. The artist must approve before your camera or microphone turns on.'
          : null
      );
    } catch (requestError) {
      setInteractionNotice(null);
      setInteractionError(
        requestError instanceof Error
          ? requestError.message
          : 'Unable to request a live conversation.'
      );
    } finally {
      interactionSubmissionInFlight.current = false;
      setIsSubmittingInteraction(false);
    }
  };

  const endInteraction = async () => {
    if (!interactionRequest) return;
    try {
      const result = await artverseApi.endLiveInteraction(liveClass.id, interactionRequest.id);
      setInteractionRequest(result.request);
      interactionTokenRequestRef.current = null;
      setInteractionMediaType(null);
      setInteractionRoomConnected(false);
      setInteractionMediaReady(false);
      setJoin(viewerJoinRef.current);
      setInteractionNotice(null);
      setInteractionError(null);
    } catch (requestError) {
      setInteractionError(
        requestError instanceof Error ? requestError.message : 'Unable to end your interaction.'
      );
    }
  };

  const retryInteractionConnection = () => {
    interactionTokenRequestRef.current = null;
    setInteractionRoomConnected(false);
    setInteractionMediaReady(false);
    setInteractionError(null);
  };

  return (
    <div className="min-h-screen bg-[#FAF8F3] text-[#141312] p-4">
      <div className="max-w-4xl mx-auto">
        <header className="mb-4 flex items-center justify-between gap-2">
          <div>
            <h1 className="font-serif text-2xl">{liveClass.title}</h1>
            <p className="text-sm text-[#6B655E]">
              {liveClass.status === 'live' ? 'LIVE' : liveClass.status} · {viewerCount} viewer(s)
            </p>
            <p className="mt-1 text-sm text-[#6B655E]">
              Hosted by {liveClass.createdByName || 'Artist'}
            </p>
          </div>
          <button onClick={share} className="rounded-lg border border-[#e0d8c8] px-4 py-2 text-xs">Share</button>
        </header>

        <div
          ref={stageRef}
          className={`relative overflow-hidden bg-black ${isFullscreen ? 'fixed inset-0 z-[100] flex flex-col' : 'rounded-2xl'}`}
        >
          {isLive && join ? (
            <LiveKitRoom
              key={join.token}
              token={join.token}
              serverUrl={join.url}
              connect={true}
              audio={interactionMediaType === 'audio' || interactionMediaType === 'video'}
              video={interactionMediaType === 'video'}
              onConnected={() => {
                if (interactionMediaType) setInteractionRoomConnected(true);
              }}
              onDisconnected={() => {
                if (interactionMediaType) setInteractionRoomConnected(false);
              }}
              onError={(roomError) => {
                if (interactionMediaType) setInteractionRoomConnected(false);
                setInteractionError(roomError.message);
              }}
              onMediaDeviceFailure={(failure, kind) => {
                if (interactionMediaType) setInteractionMediaReady(false);
                setInteractionError(
                  `Unable to access the ${kind ?? 'camera or microphone'}${failure ? ` (${failure})` : ''}.`
                );
              }}
            >
              {interactionMediaType ? (
                <InteractionConnectionWatcher
                  mediaType={interactionMediaType}
                  onMediaReady={setInteractionMediaReady}
                />
              ) : null}
              <ViewerStage
                fullscreen={isFullscreen}
                showCameraSwitch={interactionMediaType === 'video'}
                onCameraError={setInteractionError}
              />
            </LiveKitRoom>
          ) : (
            <div className={`flex items-center justify-center border border-[#e0d8c8] bg-black/20 text-center text-white/70 ${isFullscreen ? 'h-full w-full' : 'aspect-video rounded-2xl'}`}>
              {liveClass.status === 'completed'
                ? 'This live class has ended.'
                : 'Waiting for the broadcast to start…'}
            </div>
          )}
          <button
            type="button"
            onClick={() => void toggleFullscreen()}
            aria-label={isFullscreen ? 'Exit full screen' : 'View live in full screen'}
            className="absolute right-3 top-3 z-10 rounded-lg bg-black/60 px-3 py-2 text-xs text-white backdrop-blur transition hover:bg-black/80"
          >
            {isFullscreen ? 'Exit full screen' : 'Full screen'}
          </button>
        </div>

        {['live', 'ending'].includes(liveClass.status) && join ? (
          <section className="mt-4 rounded-2xl border border-[#e7dece] bg-white p-4">
            <h2 className="font-serif text-lg">Join the conversation</h2>
            <p className="mt-1 text-sm text-[#6B655E]">
              Ask the artist to bring you on stage. Your microphone or camera only turns on after approval.
            </p>
            {interactionRequest?.status === 'pending' ? (
              <div className="mt-3 flex flex-wrap items-center gap-3 text-sm">
                <span>Your {interactionRequest.mediaType} request is waiting for the artist.</span>
                <button
                  type="button"
                  onClick={() => void endInteraction()}
                  className="rounded-lg border border-[#e0d8c8] px-3 py-2 text-xs"
                >
                  Cancel request
                </button>
              </div>
            ) : interactionRequest?.status === 'approved' ? (
              <div className="mt-3 flex flex-wrap items-center gap-3 text-sm">
                <span>
                  {interactionRoomConnected && interactionMediaReady && interactionMediaType
                    ? `You are live with the artist by ${interactionMediaType}.`
                    : 'The artist approved your request. Connecting…'}
                </span>
                {!(interactionRoomConnected && interactionMediaReady) && interactionError ? (
                  <button
                    type="button"
                    onClick={retryInteractionConnection}
                    className="rounded-lg border border-[#e0d8c8] px-3 py-2 text-xs"
                  >
                    Retry connection
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={() => void endInteraction()}
                  className="rounded-lg border border-[#e0d8c8] px-3 py-2 text-xs"
                >
                  Leave conversation
                </button>
              </div>
            ) : (
              <>
                {interactionRequest?.status === 'rejected' ? (
                  <p className="mt-3 text-sm text-[#6B655E]">The artist rejected this request. You can request again.</p>
                ) : interactionRequest?.status === 'cancelled' ? (
                  <p className="mt-3 text-sm text-[#6B655E]">Your previous request was cancelled.</p>
                ) : interactionRequest?.status === 'completed' ? (
                  <p className="mt-3 text-sm text-[#6B655E]">Your previous interaction has ended.</p>
                ) : null}
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={isSubmittingInteraction || !currentUser}
                    onClick={() => void requestInteraction('audio')}
                    className="rounded-lg border border-[#e0d8c8] px-4 py-2 text-xs transition hover:border-[#B38B40] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {isSubmittingInteraction ? 'Submitting…' : 'Request live audio'}
                  </button>
                  <button
                    type="button"
                    disabled={isSubmittingInteraction || !currentUser}
                    onClick={() => void requestInteraction('video')}
                    className="rounded-lg bg-[#B38B40] px-4 py-2 text-xs text-white transition hover:bg-[#9d7835] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {isSubmittingInteraction ? 'Submitting…' : 'Request live video'}
                  </button>
                </div>
              </>
            )}
            {!currentUser ? (
              <p className="mt-2 text-xs text-[#6B655E]">Sign in to request to join the artist on stage.</p>
            ) : null}
          </section>
        ) : null}
        {interactionNotice ? (
          <p role="status" className="mt-3 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
            {interactionNotice}
          </p>
        ) : null}
        {interactionError ? (
          <p role="alert" className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
            {interactionError}
          </p>
        ) : null}

        <section className="mt-6 rounded-2xl border border-[#e7dece] bg-white p-4">
          <h2 className="font-serif text-lg">Live chat</h2>
          <div className="mt-2 max-h-72 overflow-y-auto space-y-1">
            {messages.map((message, index) => (
              <div key={message.id ?? index} className="rounded-lg bg-[#FAF8F3] px-3 py-1 text-sm">
                <span className="font-semibold">
                  {message.senderName ?? message.sender_name ?? 'Anonymous'}
                </span>
                :{' '}
                {message.body}
              </div>
            ))}
          </div>
          <div className="mt-2 flex gap-2">
            <input
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={(event) => event.key === 'Enter' && void sendMessage()}
              placeholder="Send a message"
              className="flex-1 rounded-lg border border-[#e0d8c8] px-3 py-2 text-sm"
            />
            <button
              onClick={() => void sendMessage()}
              className="rounded-lg bg-[#B38B40] px-4 py-2 text-xs text-white"
            >
              Send
            </button>
          </div>
          {!currentUser && (
            <p className="mt-2 text-xs text-[#6B655E]">Sign in to join the conversation.</p>
          )}
        </section>

        <section className="mt-6 rounded-2xl border border-[#e7dece] bg-white p-4">
          <h2 className="font-serif text-lg">Reactions</h2>
          <div className="mt-2 flex flex-wrap gap-2">
            {REACTION_OPTIONS.map(({ type, emoji, label }) => {
              const count = reactions.filter((reaction) => reaction.type === type).length;
              return (
                <button
                  key={type}
                  onClick={() => void sendReaction(type)}
                  aria-label={`${label}, ${count} reactions`}
                  title={label}
                  className="inline-flex items-center gap-2 rounded-lg border border-[#e0d8c8] px-3 py-2 text-sm transition hover:border-[#B38B40] hover:bg-[#FAF8F3]"
                >
                  <span aria-hidden="true" className="text-lg">{emoji}</span>
                  <span>{label}</span>
                  <span className="text-xs text-[#6B655E]">{count}</span>
                </button>
              );
            })}
          </div>
        </section>

        <section className="mt-6 rounded-2xl border border-[#e7dece] bg-white p-4">
          <h2 className="font-serif text-lg">Viewer presence</h2>
          <ul className="mt-2 text-sm">
            {viewers.map((viewer, index) => (
              <li key={viewer.participantId}>{viewer.role === 'artist' ? 'Artist' : `Viewer ${index + 1}`}</li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
