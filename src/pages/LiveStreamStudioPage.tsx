import { useEffect, useRef, useState } from 'react';
import { useArtVerse } from '../context/ArtVerseContext';
import { artverseApi } from '../services/artverseApi';
import { LiveKitRoom, useTracks, VideoTrack, TrackToggle } from '@livekit/components-react';
import { Track } from 'livekit-client';
import type { LiveStreamClass, LiveStreamInput } from '../types/liveStreaming';

interface JoinResult {
  join: { class: LiveStreamClass; token: string; url: string; mode: 'viewer' | 'artist' };
}

function StudioStage() {
  const tracks = useTracks([Track.Source.Camera, Track.Source.Microphone], {
    onlySubscribed: true,
  });
  return (
    <>
      {tracks
        .filter((track) => track.source === Track.Source.Camera)
        .map((track) => (
          <VideoTrack key={track.publication.trackSid} trackRef={track} />
        ))}
    </>
  );
}

export default function LiveStreamStudioPage() {
  const { currentUser } = useArtVerse();
  const [form, setForm] = useState<{
    title: string;
    description: string;
    category: LiveStreamInput['category'];
    isPublic: boolean;
    coverImageUrl: string | null;
  }>({ title: '', description: '', category: 'painting', isPublic: true, coverImageUrl: null });
  const [classes, setClasses] = useState<Array<LiveStreamClass>>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [liveClass, setLiveClass] = useState<LiveStreamClass | null>(null);
  const [join, setJoin] = useState<{ token: string; url: string; mode: 'viewer' | 'artist' } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [viewers, setViewers] = useState<Array<{ participantId: string; role: string }>>([]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const result = await artverseApi.fetchMyLiveStreams();
        if (!cancelled) setClasses(result.classes);
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Failed to load classes.');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!selectedId || !join) return;
    const interval = window.setInterval(() => {
      const start = liveClass?.actualStartAt;
      if (start) {
        setElapsed(Math.max(0, Math.floor((Date.now() - new Date(start).getTime()) / 1000)));
      }
    }, 1000);
    return () => window.clearInterval(interval);
  }, [selectedId, join, liveClass?.actualStartAt]);

  const createClass = async () => {
    try {
      const result = await artverseApi.createLiveStream(form);
      setClasses((prev) => [result.class, ...prev]);
      setMessage('Live class created. Use "Start broadcast" to go live.');
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create live class.');
    }
  };

  const startBroadcast = async (id: string) => {
    try {
      await artverseApi.startLiveStream(id);
      setMessage('Broadcast starting.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to start broadcast.');
    }
  };

  const joinAsArtist = async (id: string) => {
    try {
      const result = await artverseApi.joinLiveStream(id, 'artist');
      setJoin(result.join);
      setLiveClass(result.join.class);
      setMessage('Connected to the broadcast.');
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to join broadcast.');
    }
  };

  const endBroadcast = async (id: string) => {
    try {
      await artverseApi.endLiveStream(id);
      setJoin(null);
      setMessage('Broadcast ended.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to end broadcast.');
    }
  };

  const stopWatching = async (id: string) => {
    const result = await artverseApi.getLiveStream(id);
    const participantId = currentUser?.id ?? null;
    if (participantId) {
      await artverseApi.leaveLiveStream(id, participantId);
    }
    void result;
  };

  if (!currentUser || currentUser.role !== 'artist') {
    return <div className="p-8">Only artists can create live classes.</div>;
  }

  return (
    <div className="min-h-screen bg-[#FAF8F3] text-[#141312] p-4">
      <div className="mx-auto max-w-2xl space-y-6">
        <h1 className="font-serif text-3xl">Live Classes</h1>

        <section className="rounded-2xl border border-[#e7dece] bg-white p-4">
          <h2 className="font-serif text-xl">Create Live Class</h2>
          <div className="mt-3 space-y-2">
            <input
              placeholder="Class title"
              value={form.title}
              onChange={(event) => setForm({ ...form, title: event.target.value })}
              className="w-full rounded-lg border border-[#e0d8c8] px-3 py-2 text-sm"
            />
            <textarea
              placeholder="Description"
              rows={3}
              value={form.description}
              onChange={(event) => setForm({ ...form, description: event.target.value })}
              className="w-full rounded-lg border border-[#e0d8c8] px-3 py-2 text-sm"
            />
            <select
              value={form.category}
              onChange={(event) => setForm({ ...form, category: event.target.value as LiveStreamInput['category'] })}
              className="w-full rounded-lg border border-[#e0d8c8] px-3 py-2 text-sm"
            >
              <option value="painting">Painting</option>
              <option value="sculpture">Sculpture</option>
              <option value="music">Music</option>
              <option value="dance">Dance</option>
              <option value="performance">Performance</option>
              <option value="other">Other</option>
            </select>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={form.isPublic}
                onChange={(event) => setForm({ ...form, isPublic: event.target.checked })}
              />
              Public class
            </label>
            <input
              placeholder="Cover image URL (optional)"
              value={form.coverImageUrl ?? ''}
              onChange={(event) => setForm({ ...form, coverImageUrl: event.target.value || null })}
              className="w-full rounded-lg border border-[#e0d8c8] px-3 py-2 text-sm"
            />
            <button
              onClick={() => void createClass()}
              className="rounded-lg bg-[#B38B40] px-5 py-2 text-xs font-semibold text-white"
            >
              Create class
            </button>
          </div>
        </section>

        {(classes.length > 0 || selectedId) && (
          <section className="rounded-2xl border border-[#e7dece] bg-white p-4">
            <h2 className="font-serif text-xl">My live classes</h2>
            <ul className="mt-2 space-y-2">
              {classes.map((item) => (
                <li key={item.id} className="flex items-center justify-between gap-2 rounded-lg border border-[#e0d8c8] px-3 py-2 text-sm">
                  <span>{item.title}</span>
                  <span className="flex gap-2">
                    {['draft', 'scheduled', 'ready'].includes(item.status) && (
                      <button
                        onClick={() => void startBroadcast(item.id)}
                        className="rounded-lg bg-emerald-700 px-3 py-1 text-xs text-white"
                      >
                        Go live
                      </button>
                    )}
                    {['live', 'ready', 'ending'].includes(item.status) && (
                      <button
                        onClick={() => void joinAsArtist(item.id)}
                        className="rounded-lg bg-[#B38B40] px-3 py-1 text-xs text-white"
                      >
                        Connect
                      </button>
                    )}
                    {item.status === 'live' && (
                      <button
                        onClick={() => void endBroadcast(item.id)}
                        className="rounded-lg border border-red-300 px-3 py-1 text-xs text-red-700"
                      >
                        End broadcast
                      </button>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {selectedId && join ? (
          <section className="rounded-2xl border border-[#e7dece] bg-white p-4">
            <h2 className="font-serif text-xl">Broadcast controls</h2>
            <div className="mt-2 flex flex-wrap gap-2 text-sm">
              <span>Live duration: {elapsed}s</span>
              <span>Viewers: {viewers.length || liveClass?.viewerCount || 0}</span>
            </div>
            <LiveKitRoom token={join.token} serverUrl={join.url} connect={true}>
              <StudioStage />
            </LiveKitRoom>
            <div className="mt-2 flex gap-2">
              <TrackToggle source={Track.Source.Camera} />
              <TrackToggle source={Track.Source.Microphone} />
            </div>
          </section>
        ) : null}

        {message ? <p className="text-sm">{message}</p> : null}
        {error ? <p className="text-sm text-red-700">{error}</p> : null}
      </div>
    </div>
  );
}
