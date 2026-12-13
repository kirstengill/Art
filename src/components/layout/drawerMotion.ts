import type { Variants } from 'motion/react';

export const DRAWER_EASE = [0.16, 1, 0.3, 1] as const;

export const drawerBackdropVariants: Variants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { duration: 0.32, ease: DRAWER_EASE },
  },
  exit: {
    opacity: 0,
    transition: { duration: 0.24, ease: DRAWER_EASE },
  },
};

export const drawerPanelVariants: Variants = {
  hidden: { x: '100%', scale: 0.96, opacity: 0.4 },
  visible: {
    x: 0,
    scale: 1,
    opacity: 1,
    transition: {
      type: 'spring',
      stiffness: 260,
      damping: 28,
      mass: 0.85,
    },
  },
  exit: {
    x: '100%',
    scale: 0.97,
    opacity: 0.4,
    transition: {
      duration: 0.28,
      ease: [0.4, 0, 0.2, 1],
    },
  },
};

export const drawerGoldEdgeVariants: Variants = {
  hidden: { scaleY: 0, opacity: 0 },
  visible: {
    scaleY: 1,
    opacity: 1,
    transition: {
      delay: 0.08,
      duration: 0.55,
      ease: DRAWER_EASE,
    },
  },
  exit: {
    scaleY: 0,
    opacity: 0,
    transition: { duration: 0.18, ease: DRAWER_EASE },
  },
};

export const drawerHeaderVariants: Variants = {
  hidden: { opacity: 0, y: -12 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { delay: 0.06, duration: 0.32, ease: DRAWER_EASE },
  },
  exit: {
    opacity: 0,
    y: -8,
    transition: { duration: 0.15, ease: DRAWER_EASE },
  },
};

export const drawerDividerVariants: Variants = {
  hidden: { scaleX: 0, opacity: 0 },
  visible: {
    scaleX: 1,
    opacity: 1,
    transition: { delay: 0.14, duration: 0.48, ease: DRAWER_EASE },
  },
  exit: {
    scaleX: 0,
    opacity: 0,
    transition: { duration: 0.15, ease: DRAWER_EASE },
  },
};

export const drawerListVariants: Variants = {
  hidden: {},
  visible: {
    transition: {
      delayChildren: 0.14,
      staggerChildren: 0.2,
    },
  },
  exit: {
    transition: {
      staggerChildren: 0.035,
      staggerDirection: -1,
    },
  },
};

export const drawerItemVariants: Variants = {
  hidden: { opacity: 0, x: 36, y: 10, scale: 0.94 },
  visible: {
    opacity: 1,
    x: 0,
    y: 0,
    scale: 1,
    transition: {
      type: 'spring',
      stiffness: 320,
      damping: 26,
      mass: 0.8,
    },
  },
  exit: {
    opacity: 0,
    x: 24,
    scale: 0.96,
    transition: { duration: 0.14, ease: DRAWER_EASE },
  },
};

export const drawerFooterVariants: Variants = {
  hidden: { opacity: 0, y: 12 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { delay: 0.35, duration: 0.35, ease: DRAWER_EASE },
  },
  exit: {
    opacity: 0,
    y: 8,
    transition: { duration: 0.12, ease: DRAWER_EASE },
  },
};
