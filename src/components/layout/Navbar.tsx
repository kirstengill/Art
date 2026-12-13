import React, { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  AnimatePresence,
  motion,
  useReducedMotion,
  useScroll,
  useSpring,
} from 'motion/react';
import { ArrowUpRight, Menu, X, LogOut } from 'lucide-react';
import { useArtVerse } from '../../context/ArtVerseContext';
import { formatRoleLabel } from '../../utils/formatters';
import { dashboardPathForRole } from '../../utils/roleRoutes';
import louvreSingaLogo from '../../images/Louvre Singa Art Gallery Logo.png';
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
} from './drawerMotion';

const PUBLIC_LINKS = [
  { to: '/', label: 'Home' },
  { to: '/gallery', label: 'Explore' },
  { to: '/exhibitions', label: 'Exhibitions' },
  { to: '/about', label: 'About' },
  { to: '/online-classes', label: 'Online Classes' },
  { to: '/live-streams', label: 'Live Classes' },
  { to: '/artists', label: 'Artists' },
  { to: '/community', label: 'Community' },
];

export const Navbar: React.FC = () => {
  const location = useLocation();
  const shouldReduceMotion = useReducedMotion();
  const { currentUser, logout } = useArtVerse();
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMobileOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileOpen]);

  const { scrollYProgress } = useScroll();
  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 220,
    damping: 32,
    restDelta: 0.001,
  });

  const isActive = (path: string) => {
    if (path === '/') return location.pathname === '/';
    return location.pathname.startsWith(path);
  };

  const handleLogout = async () => {
    await logout();
    setMobileOpen(false);
  };

  // Signed-in members never see the home page or its button; the brand logo
  // takes them to their role dashboard instead.
  const navLinks = currentUser ? PUBLIC_LINKS.filter((item) => item.to !== '/') : PUBLIC_LINKS;
  const brandDestination = currentUser ? dashboardPathForRole(currentUser.role) : '/';

  return (
    <>
    <header 
      className="sticky top-0 z-50 border-b border-white/10"
      style={{
        background: 'rgba(20, 19, 18, 0.85)',
        backdropFilter: 'blur(16px) saturate(180%)',
        WebkitBackdropFilter: 'blur(16px) saturate(180%)',
      }}
    >
      <div className="max-w-[1400px] mx-auto flex items-center justify-between gap-4 sm:gap-8 px-4 sm:px-6 lg:px-8 h-16 sm:h-18">
        {/* Brand */}
        <Link
          to={brandDestination}
          className="whitespace-nowrap shrink-0 transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#C59B47]"
        >
          <img src={louvreSingaLogo} alt="Louvre Singa Logo" className="h-10 sm:h-12 w-auto mix-blend-mode-lighten" />
        </Link>

        {/* Desktop Navigation */}
        <nav
          aria-label="Primary navigation"
          className="hidden lg:flex items-center gap-1 text-sm font-medium"
        >
          {navLinks.map((item) => {
            const collectorOnly = item.to === '/gallery' || item.to === '/artists';
            if (collectorOnly && (!currentUser || currentUser.role !== 'collector')) return null;
            const active = isActive(item.to);
            return (
              <Link
                key={item.to}
                to={item.to}
                className={`relative px-4 py-2 rounded-lg whitespace-nowrap shrink-0 transition-all duration-200 ${
                  active
                    ? 'text-[#FAF8F3]'
                    : 'text-[#C8C1B6] hover:text-[#FAF8F3] hover:bg-white/5'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId={shouldReduceMotion ? undefined : 'nav-active'}
                    className="absolute inset-0 rounded-lg bg-white/10"
                    transition={{ type: 'spring', stiffness: 380, damping: 30 }}
                  />
                )}
                <span className="relative z-10">{item.label}</span>
              </Link>
            );
          })}
          {currentUser && (
            <>
              {currentUser.role === 'collector' && (
                <Link
                  to="/collection"
                  className={`relative px-4 py-2 rounded-lg whitespace-nowrap shrink-0 transition-all duration-200 ${
                    isActive('/collection')
                      ? 'text-[#FAF8F3]'
                      : 'text-[#C8C1B6] hover:text-[#FAF8F3] hover:bg-white/5'
                  }`}
                >
                  {isActive('/collection') && (
                    <motion.span
                      layoutId={shouldReduceMotion ? undefined : 'nav-active'}
                      className="absolute inset-0 rounded-lg bg-white/10"
                      transition={{ type: 'spring', stiffness: 380, damping: 30 }}
                    />
                  )}
                  <span className="relative z-10">My Collection</span>
                </Link>
              )}
              <Link
                to={dashboardPathForRole(currentUser.role)}
                className={`relative px-4 py-2 rounded-lg whitespace-nowrap shrink-0 transition-all duration-200 ${
                  isActive('/dashboard')
                    ? 'text-[#FAF8F3]'
                    : 'text-[#C8C1B6] hover:text-[#FAF8F3] hover:bg-white/5'
                }`}
              >
                {isActive('/dashboard') && (
                  <motion.span
                    layoutId={shouldReduceMotion ? undefined : 'nav-active'}
                    className="absolute inset-0 rounded-lg bg-white/10"
                    transition={{ type: 'spring', stiffness: 380, damping: 30 }}
                  />
                )}
                <span className="relative z-10">
                  {currentUser.role === 'artist'
                    ? 'My Studio'
                    : currentUser.role === 'admin'
                      ? 'Admin Dashboard'
                      : 'Dashboard'}
                </span>
              </Link>
              {currentUser.role !== 'artist' && (
                <Link
                  to="/donations"
                  className={`relative px-4 py-2 rounded-lg whitespace-nowrap shrink-0 transition-all duration-200 ${
                    isActive('/donations')
                      ? 'text-[#FAF8F3]'
                      : 'text-[#C8C1B6] hover:text-[#FAF8F3] hover:bg-white/5'
                  }`}
                >
                  {isActive('/donations') && (
                    <motion.span
                      layoutId={shouldReduceMotion ? undefined : 'nav-active'}
                      className="absolute inset-0 rounded-lg bg-white/10"
                      transition={{ type: 'spring', stiffness: 380, damping: 30 }}
                    />
                  )}
                  <span className="relative z-10">Donate</span>
                </Link>
              )}
            </>
          )}
        </nav>

        {/* Auth Actions */}
        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          {currentUser ? (
            <div className="hidden sm:flex items-center gap-3">
              <div className="text-right hidden md:block">
                <p className="text-xs text-[#FAF8F3] font-medium">{currentUser.fullName}</p>
                <p className="text-[10px] text-[#C8C1B6]">{formatRoleLabel(currentUser.role)}</p>
              </div>
              <motion.button
                whileHover={shouldReduceMotion ? undefined : { scale: 1.02 }}
                whileTap={shouldReduceMotion ? undefined : { scale: 0.98 }}
                onClick={handleLogout}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg transition-all duration-200"
                style={{
                  background: 'rgba(255, 255, 255, 0.1)',
                  backdropFilter: 'blur(8px)',
                  border: '1px solid rgba(255, 255, 255, 0.2)',
                  color: '#FAF8F3',
                }}
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Out</span>
              </motion.button>
            </div>
          ) : (
            <div className="hidden sm:flex items-center gap-2">
              <Link
                to="/login"
                className="px-4 py-2 text-xs font-medium text-[#C8C1B6] hover:text-[#FAF8F3] transition-colors rounded-lg hover:bg-white/5"
              >
                Sign In
              </Link>
              <motion.div
                whileHover={shouldReduceMotion ? undefined : { scale: 1.02 }}
                whileTap={shouldReduceMotion ? undefined : { scale: 0.98 }}
              >
                <Link
                  to="/signup"
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg transition-all duration-200"
                  style={{
                    background: 'linear-gradient(135deg, #B38B40 0%, #9E7B3B 100%)',
                    color: '#141312',
                    boxShadow: '0 4px 16px rgba(179, 139, 64, 0.3)',
                  }}
                >
                  <span>Sign Up</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </Link>
              </motion.div>
            </div>
          )}

          {/* Mobile Menu Button */}
          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-expanded={mobileOpen}
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className="lg:hidden inline-flex items-center justify-center w-10 h-10 rounded-lg text-[#FAF8F3] hover:bg-white/10 transition-colors focus-visible:outline-2 focus-visible:outline-[#C59B47]"
          >
            <AnimatePresence mode="wait" initial={false}>
              <motion.span
                key={mobileOpen ? 'close' : 'open'}
                initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, rotate: -90, scale: 0.8 }}
                animate={{ opacity: 1, rotate: 0, scale: 1 }}
                exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, rotate: 90, scale: 0.8 }}
                transition={{ duration: shouldReduceMotion ? 0 : 0.16, ease: DRAWER_EASE }}
                className="inline-flex"
              >
                {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
              </motion.span>
            </AnimatePresence>
          </button>
        </div>
      </div>

      {/* Progress Bar */}
      {!shouldReduceMotion && (
        <motion.div
          aria-hidden="true"
          style={{ scaleX: smoothProgress }}
          className="h-[2px] bg-gradient-to-r from-[#8E6C2E] via-[#D4AE62] to-[#B38B40] origin-left"
        />
      )}
    </header>

      {/* Mobile Slide-In Drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            key="navbar-mobile-drawer"
            initial={shouldReduceMotion ? false : 'hidden'}
            animate="visible"
            exit={shouldReduceMotion ? undefined : 'exit'}
            className="fixed inset-0 z-[60] lg:hidden"
          >
            <motion.div
              aria-hidden="true"
              variants={shouldReduceMotion ? undefined : drawerBackdropVariants}
              onClick={() => setMobileOpen(false)}
              className="absolute inset-0 bg-black/70 backdrop-blur-md"
            />
            <motion.aside
              aria-label="Mobile navigation drawer"
              variants={shouldReduceMotion ? undefined : drawerPanelVariants}
              className="absolute inset-y-0 right-0 flex w-full max-w-[22rem] flex-col overflow-hidden shadow-[0_0_80px_rgba(0,0,0,0.75)]"
                style={{
                background: 'rgba(22, 20, 18, 0.98)',
                backdropFilter: 'blur(24px) saturate(180%)',
                WebkitBackdropFilter: 'blur(24px) saturate(180%)',
              }}
            >
              {/* Luminous vertical gold edge */}
              <motion.span
                aria-hidden="true"
                variants={shouldReduceMotion ? undefined : drawerGoldEdgeVariants}
                className="pointer-events-none absolute inset-y-0 left-0 w-[1.5px] origin-top bg-[#B38B40]"
                style={{ boxShadow: '0 0 18px rgba(212, 174, 98, 0.45)' }}
              />

              <motion.div
                variants={shouldReduceMotion ? undefined : drawerHeaderVariants}
                className="relative flex items-center justify-between px-6 py-5"
              >
                <div className="min-w-0">
                  <p className="text-[10px] font-medium uppercase tracking-[0.28em] text-[#D4AE62]">
                    Louvre Singa
                  </p>
                  {currentUser ? (
                    <p className="mt-1 truncate text-xs text-[#C8C1B6]">
                      {currentUser.fullName} · {formatRoleLabel(currentUser.role)}
                    </p>
                  ) : (
                    <p className="mt-1 text-xs text-[#C8C1B6]">Curated Fine Art Salon</p>
                  )}
                </div>
                <motion.button
                  type="button"
                  whileHover={shouldReduceMotion ? undefined : { rotate: 90, scale: 1.05 }}
                  whileTap={shouldReduceMotion ? undefined : { scale: 0.92 }}
                  transition={{ duration: 0.2, ease: DRAWER_EASE }}
                  onClick={() => setMobileOpen(false)}
                  aria-label="Close navigation menu"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-white/5 text-[#FAF8F3] transition-colors hover:border-[#D4AE62]/60 hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-[#C59B47]"
                >
                  <X className="w-4 h-4" />
                </motion.button>
                <motion.span
                  aria-hidden="true"
                  variants={shouldReduceMotion ? undefined : drawerDividerVariants}
                  className="pointer-events-none absolute inset-x-6 bottom-0 h-px origin-left bg-[#D4AE62]/60"
                />
              </motion.div>

              <motion.nav
                aria-label="Mobile navigation"
                variants={shouldReduceMotion ? undefined : drawerListVariants}
                className="flex-1 overflow-y-auto px-5 py-5 space-y-1.5"
              >
                {navLinks
                  .filter((item) => {
                    const collectorOnly = item.to === '/gallery' || item.to === '/artists';
                    return !(collectorOnly && (!currentUser || currentUser.role !== 'collector'));
                  })
                  .map((item, idx) => {
                    const active = isActive(item.to);
                    return (
                      <motion.div
                        key={item.to}
                        variants={shouldReduceMotion ? undefined : drawerItemVariants}
                        whileHover={shouldReduceMotion ? undefined : { x: 6 }}
                        whileTap={shouldReduceMotion ? undefined : { scale: 0.97 }}
                      >
                        <Link
                          to={item.to}
                          onClick={() => setMobileOpen(false)}
                          className={`group relative flex items-center justify-between overflow-hidden px-4 py-3 rounded-xl text-sm font-medium transition-colors ${
                            active
                               ? 'bg-[#B38B40]/20 text-[#FAF8F3] border border-[#B38B40]/45 shadow-[0_6px_24px_rgba(179,139,64,0.12)]'
                              : 'text-[#C8C1B6] hover:bg-white/[0.06] hover:text-[#FAF8F3]'
                          }`}
                        >
                          <span>{item.label}</span>
                          {active ? (
                            <span
                              className="h-2 w-2 rounded-full bg-[#D4AE62]"
                              style={{ boxShadow: '0 0 10px rgba(212, 174, 98, 0.85)' }}
                            />
                          ) : (
                            <ArrowUpRight className="w-3.5 h-3.5 opacity-0 -translate-x-1 transition-all duration-200 group-hover:opacity-75 group-hover:translate-x-0 text-[#D4AE62]" />
                          )}
                        </Link>
                      </motion.div>
                    );
                  })}
                {currentUser ? (
                  <>
                    <div className="my-3 h-px bg-white/10" />
                    {currentUser.role === 'collector' && (
                      <motion.div
                        variants={shouldReduceMotion ? undefined : drawerItemVariants}
                        whileHover={shouldReduceMotion ? undefined : { x: 6 }}
                        whileTap={shouldReduceMotion ? undefined : { scale: 0.97 }}
                      >
                        <Link
                          to="/collection"
                          onClick={() => setMobileOpen(false)}
                          className={`group flex items-center justify-between px-4 py-3 rounded-xl text-sm font-medium transition-colors ${
                            isActive('/collection')
                              ? 'bg-[#B38B40]/20 text-[#FAF8F3] border border-[#B38B40]/45'
                              : 'text-[#C8C1B6] hover:bg-white/[0.06] hover:text-[#FAF8F3]'
                          }`}
                        >
                          <span>My Collection</span>
                          {isActive('/collection') ? (
                            <span
                              className="h-2 w-2 rounded-full bg-[#D4AE62]"
                              style={{ boxShadow: '0 0 10px rgba(212, 174, 98, 0.85)' }}
                            />
                          ) : (
                            <ArrowUpRight className="w-3.5 h-3.5 opacity-0 -translate-x-1 transition-all duration-200 group-hover:opacity-75 group-hover:translate-x-0 text-[#D4AE62]" />
                          )}
                        </Link>
                      </motion.div>
                    )}
                    <motion.div
                      variants={shouldReduceMotion ? undefined : drawerItemVariants}
                      whileHover={shouldReduceMotion ? undefined : { x: 6 }}
                      whileTap={shouldReduceMotion ? undefined : { scale: 0.97 }}
                    >
                      <Link
                        to={dashboardPathForRole(currentUser.role)}
                        onClick={() => setMobileOpen(false)}
                        className={`group flex items-center justify-between px-4 py-3 rounded-xl text-sm font-medium transition-colors ${
                          isActive('/dashboard')
                               ? 'bg-[#B38B40]/20 text-[#FAF8F3] border border-[#B38B40]/45'
                               : 'text-[#C8C1B6] hover:bg-white/[0.06] hover:text-[#FAF8F3]'
                        }`}
                      >
                        <span>
                          {currentUser.role === 'artist'
                            ? 'My Studio'
                            : currentUser.role === 'admin'
                              ? 'Admin Dashboard'
                              : 'Dashboard'}
                        </span>
                        {isActive('/dashboard') ? (
                          <span
                            className="h-2 w-2 rounded-full bg-[#D4AE62]"
                            style={{ boxShadow: '0 0 10px rgba(212, 174, 98, 0.85)' }}
                          />
                        ) : (
                          <ArrowUpRight className="w-3.5 h-3.5 opacity-0 -translate-x-1 transition-all duration-200 group-hover:opacity-75 group-hover:translate-x-0 text-[#D4AE62]" />
                        )}
                      </Link>
                    </motion.div>
                    {currentUser.role !== 'artist' && (
                      <motion.div
                        variants={shouldReduceMotion ? undefined : drawerItemVariants}
                        whileHover={shouldReduceMotion ? undefined : { x: 6 }}
                        whileTap={shouldReduceMotion ? undefined : { scale: 0.97 }}
                      >
                        <Link
                          to="/donations"
                          onClick={() => setMobileOpen(false)}
                          className={`group flex items-center justify-between px-4 py-3 rounded-xl text-sm font-medium transition-colors ${
                            isActive('/donations')
                              ? 'bg-[#B38B40]/20 text-[#FAF8F3] border border-[#B38B40]/45'
                              : 'text-[#C8C1B6] hover:bg-white/[0.06] hover:text-[#FAF8F3]'
                          }`}
                        >
                          <span>Donate</span>
                          {isActive('/donations') ? (
                            <span
                              className="h-2 w-2 rounded-full bg-[#D4AE62]"
                              style={{ boxShadow: '0 0 10px rgba(212, 174, 98, 0.85)' }}
                            />
                          ) : (
                            <ArrowUpRight className="w-3.5 h-3.5 opacity-0 -translate-x-1 transition-all duration-200 group-hover:opacity-75 group-hover:translate-x-0 text-[#D4AE62]" />
                          )}
                        </Link>
                      </motion.div>
                    )}
                    <motion.div
                      variants={shouldReduceMotion ? undefined : drawerItemVariants}
                      whileHover={shouldReduceMotion ? undefined : { x: 6 }}
                      whileTap={shouldReduceMotion ? undefined : { scale: 0.97 }}
                      className="pt-2"
                    >
                      <button
                        type="button"
                        onClick={handleLogout}
                        className="flex w-full items-center gap-2.5 text-left px-4 py-3 rounded-xl text-sm font-medium text-[#C8C1B6] hover:bg-white/[0.06] hover:text-[#FAF8F3] transition-colors"
                      >
                        <LogOut className="w-4 h-4 text-[#D4AE62]" />
                        <span>Sign Out</span>
                      </button>
                    </motion.div>
                  </>
                ) : (
                  <div className="pt-3 mt-3 border-t border-white/10 space-y-2.5">
                    <motion.div
                      variants={shouldReduceMotion ? undefined : drawerItemVariants}
                      whileHover={shouldReduceMotion ? undefined : { x: 6 }}
                      whileTap={shouldReduceMotion ? undefined : { scale: 0.97 }}
                    >
                      <Link
                        to="/login"
                        onClick={() => setMobileOpen(false)}
                        className="flex items-center justify-between px-4 py-3 rounded-xl text-sm font-medium text-[#C8C1B6] border border-white/10 hover:bg-white/[0.06] hover:text-[#FAF8F3] transition-colors"
                      >
                        <span>Sign In</span>
                        <ArrowUpRight className="w-3.5 h-3.5 text-[#D4AE62]/80" />
                      </Link>
                    </motion.div>
                    <motion.div
                      variants={shouldReduceMotion ? undefined : drawerItemVariants}
                      whileHover={shouldReduceMotion ? undefined : { scale: 1.02 }}
                      whileTap={shouldReduceMotion ? undefined : { scale: 0.97 }}
                    >
                      <Link
                        to="/signup"
                        onClick={() => setMobileOpen(false)}
                        className="flex items-center justify-center gap-1.5 px-4 py-3.5 rounded-xl text-sm font-semibold text-center"
                        style={{
                          background: '#D4AE62',
                          color: '#141312',
                          boxShadow: '0 8px 24px rgba(179, 139, 64, 0.35)',
                        }}
                      >
                        <span>Sign Up</span>
                        <ArrowUpRight className="w-4 h-4" />
                      </Link>
                    </motion.div>
                  </div>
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
    </>
  );
};
