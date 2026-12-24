import type { Transition, Variants } from 'framer-motion';

export const SPRING_ZOOM: Transition = {
  type: 'spring',
  stiffness: 265,
  damping: 26,
  mass: 0.92,
};

export const SPRING_TACTILE: Transition = {
  type: 'spring',
  stiffness: 380,
  damping: 28,
};

export const EASE_CINEMATIC: [number, number, number, number] = [0.22, 1, 0.36, 1];

/** Full-screen zoom transition when moving between Home, Solo, Lobby & Duel */
export const stageZoomVariants: Variants = {
  initial: {
    opacity: 0,
    scale: 0.93,
    filter: 'blur(6px)',
  },
  animate: {
    opacity: 1,
    scale: 1,
    filter: 'blur(0px)',
    transition: {
      duration: 0.42,
      ease: EASE_CINEMATIC,
    },
  },
  exit: {
    opacity: 0,
    scale: 1.05,
    filter: 'blur(4px)',
    transition: {
      duration: 0.24,
      ease: [0.4, 0, 1, 1],
    },
  },
};

/** Question depth-zoom: each new question approaches cleanly from the background */
export const questionZoomVariants: Variants = {
  initial: {
    opacity: 0,
    scale: 0.89,
    y: 16,
  },
  animate: {
    opacity: 1,
    scale: 1,
    y: 0,
    transition: SPRING_ZOOM,
  },
  exit: {
    opacity: 0,
    scale: 1.06,
    y: -10,
    transition: { duration: 0.2, ease: 'easeIn' },
  },
};

/** Modal & joker overlay focus-zoom */
export const modalZoomVariants: Variants = {
  initial: {
    opacity: 0,
    scale: 0.86,
    y: 18,
  },
  animate: {
    opacity: 1,
    scale: 1,
    y: 0,
    transition: SPRING_ZOOM,
  },
  exit: {
    opacity: 0,
    scale: 0.92,
    y: 10,
    transition: { duration: 0.18, ease: 'easeIn' },
  },
};

/** Sculptural reveal zoom for major Euro winnings & podium moments */
export const prizeZoomVariants: Variants = {
  initial: { opacity: 0, scale: 0.78, y: 12 },
  animate: {
    opacity: 1,
    scale: 1,
    y: 0,
    transition: {
      type: 'spring',
      stiffness: 230,
      damping: 20,
    },
  },
};
