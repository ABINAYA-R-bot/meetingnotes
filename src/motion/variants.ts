import type { Variants } from 'framer-motion';

export const pageVariants: Variants = {
  initial: { opacity: 0, y: 12, filter: 'blur(3px)' },
  animate: { opacity: 1, y: 0, filter: 'blur(0px)', transition: { duration: 0.28, ease: 'easeOut' } },
  exit: { opacity: 0, y: -8, filter: 'blur(2px)', transition: { duration: 0.16, ease: 'easeIn' } },
};

export const listVariants: Variants = {
  hidden: {},
  show: { transition: { staggerChildren: 0.055 } },
};

export const itemVariants: Variants = {
  hidden: { opacity: 0, y: 10 },
  show: { opacity: 1, y: 0, transition: { duration: 0.28, ease: 'easeOut' } },
};
