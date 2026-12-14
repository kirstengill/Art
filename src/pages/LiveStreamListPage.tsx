import { useEffect, useState } from 'react';
import { ArrowUpRight, Radio, Users } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useArtVerse } from '../context/ArtVerseContext';
import { artverseApi } from '../services/artverseApi';
import type { LiveStreamClass } from '../types/liveStreaming';

export default function LiveStreamListPage() {
  const { currentUser } = useArtVerse();
  const [classes, setClasses] = useState<Array<LiveStreamClass>>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const result = await artverseApi.fetchLiveStreams();
        if (!cancelled) {
          setClasses(result.classes);
          setError(null);
        }
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Failed to load live classes.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const liveClasses = classes.filter((item) => ['live', 'ready', 'ending'].includes(item.status));
  const canBroadcast = currentUser?.role === 'artist';

  return (
    <div className="min-h-screen bg-[#111315] px-4 py-12 text-white sm:px-6">
      <main className="mx-auto max-w-5xl">
        <header className="mb-8 flex flex-wrap items-end justify-between gap-5">
          <div>
            <p className="mb-2 text-xs font-semibold uppercase tracking-[0.24em] text-[#D4AE62]">
              Artivora live
            </p>
            <h1 className="font-serif text-4xl sm:text-5xl">Live classes</h1>
            <p className="mt-3 max-w-xl text-sm leading-6 text-white/60">
              Join artists as they create, teach, and share their process in real time.
            </p>
          </div>
          {canBroadcast && liveClasses.length > 0 && (
            <Link
              to="/live-streams/new"
              className="inline-flex items-center gap-2 rounded-xl border border-[#D4AE62]/50 bg-[#B38B40] px-5 py-3 text-sm font-semibold text-white shadow-lg shadow-[#B38B40]/20 transition hover:bg-[#c49a4a]"
            >
              <Radio className="h-4 w-4" />
              Broadcast now
              <ArrowUpRight className="h-4 w-4" />
            </Link>
          )}
        </header>

        {error ? (
          <section
            role="alert"
            className="rounded-3xl border border-red-300/15 bg-[#20191A] p-6 text-sm text-red-100 backdrop-blur-xl"
          >
            {error}
          </section>
        ) : loading ? (
          <section
            role="status"
            aria-busy="true"
            className="rounded-3xl border border-white/10 bg-[#191C20] p-8 text-sm text-white/65 backdrop-blur-xl"
          >
            Looking for live classes…
          </section>
        ) : liveClasses.length === 0 ? (
          <section className="relative overflow-hidden rounded-3xl border border-white/10 bg-[#191C20] p-7 shadow-[0_24px_80px_rgba(0,0,0,0.28)] backdrop-blur-2xl sm:p-11">
            <div className="relative max-w-2xl">
              <span className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-black/20 px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.2em] text-white/70">
                <span className="h-2 w-2 rounded-full bg-white/35" />
                No live broadcasts
              </span>
              <h2 className="mt-6 font-serif text-3xl sm:text-4xl">Nothing live right now.</h2>
              <p className="mt-3 max-w-lg text-sm leading-6 text-white/60">
                {canBroadcast
                  ? 'Start a live class and your audience will be able to join from this page.'
                  : 'There are no artists broadcasting at the moment. Check back soon to join the next class.'}
              </p>
              {canBroadcast && (
                <Link
                  to="/live-streams/new"
                  className="mt-7 inline-flex items-center gap-2 rounded-xl bg-[#D4AE62] px-5 py-3 text-sm font-semibold text-[#17140F] shadow-lg shadow-[#D4AE62]/15 transition hover:bg-[#e2bf76]"
                >
                  <Radio className="h-4 w-4" />
                  Broadcast now
                  <ArrowUpRight className="h-4 w-4" />
                </Link>
              )}
            </div>
          </section>
        ) : (
          <section aria-label="Live broadcasts" className="grid gap-4 sm:grid-cols-2">
            {liveClasses.map((item) => (
              <Link
                key={item.id}
                to={`/live-streams/${item.id}`}
                className="group rounded-3xl border border-white/10 bg-[#191C20] p-6 shadow-[0_20px_60px_rgba(0,0,0,0.2)] backdrop-blur-2xl transition hover:-translate-y-0.5 hover:border-[#D4AE62]/40 hover:bg-[#202328]"
              >
                <div className="flex items-center justify-between gap-3">
                  <span className="inline-flex items-center gap-2 rounded-full border border-red-400/25 bg-red-500/10 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.18em] text-red-200">
                    <span className="h-2 w-2 animate-pulse rounded-full bg-red-400" />
                    Live now
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-xs text-white/55">
                    <Users className="h-3.5 w-3.5" />
                    {item.viewerCount} watching
                  </span>
                </div>
                <h2 className="mt-6 font-serif text-2xl text-white transition group-hover:text-[#E5C982]">
                  {item.title}
                </h2>
                <p className="mt-1 text-sm text-white/65">
                  Hosted by {item.createdByName || 'Artist'}
                </p>
                {item.description && (
                  <p className="mt-2 line-clamp-2 text-sm leading-6 text-white/55">
                    {item.description}
                  </p>
                )}
                <span className="mt-6 inline-flex items-center gap-2 text-xs font-semibold text-[#D4AE62]">
                  Join class <ArrowUpRight className="h-3.5 w-3.5" />
                </span>
              </Link>
            ))}
          </section>
        )}
      </main>
    </div>
  );
}
