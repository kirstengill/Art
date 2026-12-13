import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ArrowRight, ArrowUpRight, Menu, X } from 'lucide-react';
import louvreSingaLogo from '../images/Louvre Singa Art Gallery Logo.png';
import { BackgroundSlider } from '../components/layout/BackgroundSlider';
import {
  DRAWER_EASE,
  drawerBackdropVariants,
  drawerDividerVariants,
  drawerFooterVariants,
  drawerGoldEdgeVariants,
  drawerHeaderVariants,
  drawerItemVariants,
  drawerListVariants,
  drawerPanelVariants,
} from '../components/layout/drawerMotion';

const NAV_LINKS = [
  { to: '/', label: 'Home' },
  { to: '/gallery', label: 'Explore' },
  { to: '/about', label: 'About' },
  { to: '/exhibitions', label: 'Exhibitions' },
];

const HERO_WORDS = ['Every Masterpiece Tells a Story', 'Every Masterpiece Inspires Souls', 'Every Masterpiece Creates Magic'];

export const LandingPage: React.FC = () => {
  const shouldReduceMotion = useReducedMotion();
  const [menuOpen, setMenuOpen] = useState(false);
  const [wordIndex, setWordIndex] = useState(0);
  const [typedWord, setTypedWord] = useState('');
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    if (!menuOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenuOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [menuOpen]);

  useEffect(() => {
    if (shouldReduceMotion) {
      setTypedWord(HERO_WORDS[0]);
      return;
    }

    const word = HERO_WORDS[wordIndex];
    const wordIsComplete = typedWord === word;
    const wordIsEmpty = typedWord.length === 0;
    const delay = wordIsComplete ? 1400 : isDeleting ? 45 : 95;

    const timer = window.setTimeout(() => {
      if (!isDeleting) {
        if (wordIsComplete) {
          setIsDeleting(true);
        } else {
          setTypedWord(word.slice(0, typedWord.length + 1));
        }
      } else if (wordIsEmpty) {
        setIsDeleting(false);
        setWordIndex((current) => (current + 1) % HERO_WORDS.length);
      } else {
        setTypedWord(word.slice(0, -1));
      }
    }, delay);

    return () => window.clearTimeout(timer);
  }, [isDeleting, shouldReduceMotion, typedWord, wordIndex]);

  return (
    <section className="art-universe-landing relative isolate min-h-dvh w-full overflow-hidden text-white">
      <BackgroundSlider />
      <div
        aria-hidden="true"
        className="absolute inset-0 z-[1] bg-[linear-gradient(90deg,rgba(12,11,10,0.78)_0%,rgba(12,11,10,0.48)_48%,rgba(12,11,10,0.12)_100%)]"
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 z-[1] bg-[linear-gradient(0deg,rgba(12,11,10,0.35)_0%,transparent_40%)]"
      />

      <header className="relative z-20 mx-auto flex w-full max-w-[1440px] items-center justify-between px-5 py-5 sm:px-8 sm:py-7 lg:px-12">
        <Link
          to="/"
          className="flex items-center justify-center gap-2"
        >
          <img 
            src={louvreSingaLogo} 
            alt="Louvre Singa Logo" 
            className="block h-14 w-auto object-contain sm:h-16"
            style={{ 
              background: 'transparent',
              mixBlendMode: 'normal'
            }} 
          />
        </Link>

        <nav aria-label="Main navigation" className="hidden items-center gap-8 md:flex">
          {NAV_LINKS.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              className="text-sm text-white/85 transition-colors hover:text-white focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white"
            >
              {item.label}
            </Link>
          ))}
          <Link
            to="/login"
            className="text-sm text-white/85 transition-colors hover:text-white focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white"
          >
            Sign In
          </Link>
          <Link
            to="/signup"
            className="rounded-full border border-white/45 bg-white/10 px-5 py-2.5 text-sm text-white backdrop-blur-md transition-colors hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white"
          >
            Sign Up <ArrowUpRight aria-hidden="true" className="ml-1 inline h-4 w-4" />
          </Link>
        </nav>

        <button
          type="button"
          aria-expanded={menuOpen}
          aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
          onClick={() => setMenuOpen((open) => !open)}
          className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-white/35 bg-black/20 text-white backdrop-blur-md focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white md:hidden"
        >
          <AnimatePresence mode="wait" initial={false}>
            <motion.span
              key={menuOpen ? 'close' : 'open'}
              initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, rotate: -90, scale: 0.8 }}
              animate={{ opacity: 1, rotate: 0, scale: 1 }}
              exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, rotate: 90, scale: 0.8 }}
              transition={{ duration: shouldReduceMotion ? 0 : 0.16, ease: DRAWER_EASE }}
              className="inline-flex"
            >
              {menuOpen ? <X aria-hidden="true" /> : <Menu aria-hidden="true" />}
            </motion.span>
          </AnimatePresence>
        </button>
      </header>

      <AnimatePresence>
        {menuOpen && (
          <motion.div
            key="landing-mobile-drawer"
            initial={shouldReduceMotion ? false : 'hidden'}
            animate="visible"
            exit={shouldReduceMotion ? undefined : 'exit'}
            className="fixed inset-0 z-50 md:hidden"
          >
            <motion.div
              aria-hidden="true"
              variants={shouldReduceMotion ? undefined : drawerBackdropVariants}
              onClick={() => setMenuOpen(false)}
              className="absolute inset-0 bg-black/70 backdrop-blur-md"
            />
            <motion.aside
              aria-label="Mobile navigation drawer"
              variants={shouldReduceMotion ? undefined : drawerPanelVariants}
              className="absolute inset-y-0 right-0 flex w-full max-w-[22rem] flex-col overflow-hidden shadow-[0_0_80px_rgba(0,0,0,0.75)]"
              style={{
                background:
                  'radial-gradient(circle at 100% 0%, rgba(211, 181, 120, 0.16) 0%, transparent 48%), linear-gradient(180deg, rgba(24, 23, 22, 0.98) 0%, rgba(15, 14, 13, 0.99) 100%)',
                backdropFilter: 'blur(24px) saturate(180%)',
                WebkitBackdropFilter: 'blur(24px) saturate(180%)',
              }}
            >
              {/* Luminous vertical gold edge */}
              <motion.span
                aria-hidden="true"
                variants={shouldReduceMotion ? undefined : drawerGoldEdgeVariants}
                className="pointer-events-none absolute inset-y-0 left-0 w-[1.5px] origin-top bg-gradient-to-b from-[#d3b578] via-[#B38B40]/60 to-transparent"
                style={{ boxShadow: '0 0 18px rgba(211, 181, 120, 0.45)' }}
              />

              <motion.div
                variants={shouldReduceMotion ? undefined : drawerHeaderVariants}
                className="relative flex items-center justify-between px-6 py-5"
              >
                <div>
                  <p className="text-[10px] font-medium uppercase tracking-[0.28em] text-[#d3b578]">
                    Louvre Singa
                  </p>
                  <p className="mt-1 text-xs text-white/65">Curated Fine Art Salon</p>
                </div>
                <motion.button
                  type="button"
                  whileHover={shouldReduceMotion ? undefined : { rotate: 90, scale: 1.05 }}
                  whileTap={shouldReduceMotion ? undefined : { scale: 0.92 }}
                  transition={{ duration: 0.2, ease: DRAWER_EASE }}
                  onClick={() => setMenuOpen(false)}
                  aria-label="Close navigation menu"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/20 bg-white/5 text-white transition-colors hover:border-[#d3b578]/60 hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-white"
                >
                  <X aria-hidden="true" className="h-4 w-4" />
                </motion.button>
                <motion.span
                  aria-hidden="true"
                  variants={shouldReduceMotion ? undefined : drawerDividerVariants}
                  className="pointer-events-none absolute inset-x-6 bottom-0 h-px origin-left bg-gradient-to-r from-[#d3b578]/60 via-white/15 to-transparent"
                />
              </motion.div>

              <motion.nav
                aria-label="Mobile navigation"
                variants={shouldReduceMotion ? undefined : drawerListVariants}
                className="flex-1 overflow-y-auto px-5 py-5 space-y-2 text-sm text-white"
              >
                {[...NAV_LINKS, { to: '/login', label: 'Sign In' }, { to: '/signup', label: 'Sign Up' }].map(
                  (item, idx) => {
                    const isSignup = item.to === '/signup';
                    const isSignIn = item.to === '/login';
                    return (
                      <motion.div
                        key={item.to}
                        variants={shouldReduceMotion ? undefined : drawerItemVariants}
                        whileHover={shouldReduceMotion ? undefined : isSignup ? { scale: 1.02 } : { x: 6 }}
                        whileTap={shouldReduceMotion ? undefined : { scale: 0.97 }}
                        className={isSignIn ? 'pt-3 mt-3 border-t border-white/10' : ''}
                      >
                        <Link
                          to={item.to}
                          onClick={() => setMenuOpen(false)}
                          className={`group flex items-center justify-between rounded-xl px-4 py-3 font-medium transition-colors ${
                            isSignup
                              ? 'justify-center gap-1.5 py-3.5 text-center font-semibold text-[#211c13]'
                              : isSignIn
                                ? 'border border-white/10 text-white/85 hover:bg-white/[0.06] hover:text-white'
                                : 'text-white/85 hover:bg-white/[0.06] hover:text-white'
                          }`}
                          style={
                            isSignup
                              ? {
                                  background:
                                    'linear-gradient(135deg, #e4cb99 0%, #d3b578 55%, #b38b40 100%)',
                                  boxShadow: '0 8px 24px rgba(211, 181, 120, 0.35)',
                                }
                              : undefined
                          }
                        >
                          {isSignup ? (
                            <>
                              <span>{item.label}</span>
                              <ArrowUpRight className="h-4 w-4" />
                            </>
                          ) : (
                            <>
                              <span className="flex items-center gap-3">
                                {!isSignIn && (
                                  <span className="font-mono text-[10px] tracking-widest text-[#d3b578]/75">
                                    {String(idx + 1).padStart(2, '0')}
                                  </span>
                                )}
                                <span>{item.label}</span>
                              </span>
                              <ArrowUpRight className="h-3.5 w-3.5 text-[#d3b578]/80 opacity-0 -translate-x-1 transition-all duration-200 group-hover:opacity-100 group-hover:translate-x-0" />
                            </>
                          )}
                        </Link>
                      </motion.div>
                    );
                  }
                )}
              </motion.nav>

              <motion.div
                variants={shouldReduceMotion ? undefined : drawerFooterVariants}
                className="border-t border-white/10 px-6 py-4 text-[10px] uppercase tracking-[0.22em] text-white/45"
              >
                Louvre Singa · Beyond the Ordinary
              </motion.div>
            </motion.aside>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="relative z-10 mx-auto flex min-h-[calc(100dvh-6rem)] w-full max-w-[1440px] items-center px-5 pb-20 pt-12 sm:px-8 lg:px-12">
        <motion.div
          initial={shouldReduceMotion ? false : { opacity: 0, y: 22 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
          className="max-w-3xl"
        >
          <p className="mb-5 text-xs font-medium uppercase tracking-[0.32em] text-[#ead8b2] sm:text-sm">
            Welcome to the Universe.
          </p>
          <h1
            aria-label="Every Masterpiece Tells a Story"
            className="max-w-3xl font-serif text-4xl sm:text-5xl lg:text-6xl font-medium uppercase leading-[0.98] tracking-[0.035em] text-white"
          >
            <motion.span
              aria-hidden="true"
              className="inline-block"
              style={{
                background: 'linear-gradient(135deg, #FFD700 0%, #FFA500 25%, #FF6B6B 50%, #C084FC 75%, #86EFAC 100%)',
                backgroundSize: '400% 400%',
                WebkitBackgroundClip: 'text',
                WebkitTextFillColor: 'transparent',
                backgroundClip: 'text',
              }}
              animate={{
                backgroundPosition: ['0% 0%', '100% 100%', '0% 0%'],
              }}
              transition={{
                duration: 8,
                repeat: Infinity,
                ease: 'linear',
              }}
            >
              {shouldReduceMotion ? HERO_WORDS[0] : typedWord}
              {!shouldReduceMotion && (
                <motion.span
                  className="inline-block h-[0.8em] w-[2px] translate-y-[0.08em] ml-1"
                  animate={{
                    opacity: [1, 1, 1, 0.35, 1, 1, 0.35, 1],
                  }}
                  transition={{
                    duration: 1.1,
                    repeat: Infinity,
                    ease: 'linear',
                  }}
                  style={{
                    background: '#c4faff',
                    boxShadow: '0 0 8px #62eaff, 0 0 18px rgba(98, 234, 255, 0.85)',
                  }}
                />
              )}
            </motion.span>
            <span className="sr-only">Every Masterpiece Tells a Story</span>
          </h1>
          <p className="mt-7 max-w-xl text-base leading-relaxed text-white/85 sm:text-lg">
            Louvre Singa is a digital fine-art gallery and collector community in Uganda. Explore original artwork, discover artists, and connect with art as an artist, collector, or art lover.
          </p>
          <div className="mt-9 max-w-2xl">
            <Link
              to="/gallery"
              className="inline-flex min-h-13 items-center justify-center gap-2.5 rounded-full bg-[#d3b578] px-7 text-[#211c13] font-serif font-bold italic text-[17px] sm:text-[18px] tracking-[0.16em] uppercase shadow-[0_10px_35px_rgba(0,0,0,0.24)] transition-colors hover:bg-[#e4cb99] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white"
              style={{
                animation: 'button-glow-cycle 4s ease-in-out infinite, button-heartbeat 5s ease-in-out infinite',
              }}
            >
              Explore <ArrowRight aria-hidden="true" className="h-4 w-4" />
            </Link>
          </div>
        </motion.div>
      </div>

      <p className="absolute bottom-6 right-6 z-10 hidden text-[10px] uppercase tracking-[0.22em] text-white/70 sm:block">
        Louvre Singa, beyond the ordinary
      </p>
    </section>
  );
};
