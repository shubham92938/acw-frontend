import { motion, useReducedMotion } from 'motion/react';

/** Subtle fade-up on scroll; disabled for users who prefer reduced motion. */
export function Reveal({ children, delay = 0, className, as = 'div' }) {
  const reduce = useReducedMotion();
  const M = motion[as] || motion.div;
  if (reduce) { const T = as; return <T className={className}>{children}</T>; }
  return (
    <M className={className} initial={{ opacity: 0, y: 14 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: '-60px' }} transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1], delay }}>
      {children}
    </M>
  );
}
