import { AnimatePresence, motion, useMotionValue, useMotionValueEvent, useReducedMotion, animate } from 'framer-motion';
import type { HTMLMotionProps } from 'framer-motion';
import { ReactNode, useEffect, useState } from 'react';
import { Check, LoaderCircle, Sparkles } from 'lucide-react';

type ButtonProps = Omit<HTMLMotionProps<'button'>, 'whileTap' | 'className' | 'children'> & {
  children?: ReactNode;
  className?: string;
  loading?: boolean;
  variant?: 'primary' | 'secondary' | 'danger' | 'quiet';
  icon?: ReactNode;
};

export function Button({ loading = false, variant = 'secondary', icon, children, className = '', disabled, ...props }: ButtonProps) {
  return (
    <motion.button
      whileTap={{ scale: 0.97 }}
      className={`ui-button ${variant} ${className}`}
      disabled={disabled || loading}
      {...props}
    >
      {loading ? <LoaderCircle className="spin" size={16} aria-hidden="true" /> : icon}
      {children}
    </motion.button>
  );
}

export function Card({ children, className = '', ...props }: { children: ReactNode; className?: string } & React.HTMLAttributes<HTMLDivElement>) {
  return <div className={`ui-card ${className}`} {...props}>{children}</div>;
}

export function Badge({ children, tone = 'neutral', className = '' }: { children: ReactNode; tone?: string; className?: string }) {
  return <span className={`ui-badge ${tone} ${className}`}>{children}</span>;
}

export function Skeleton({ className = '' }: { className?: string }) {
  return <div className={`skeleton ${className}`} aria-hidden="true" />;
}

export function EmptyState({ title, description, action }: { title: string; description: string; action?: ReactNode }) {
  return (
    <motion.div className="empty-state" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
      <motion.div className="empty-illustration" animate={{ y: [0, -6, 0], rotate: [0, 1, 0] }} transition={{ duration: 3.2, repeat: Infinity, ease: 'easeInOut' }}>
        <svg viewBox="0 0 96 96" role="img" aria-label="Notebook illustration">
          <path d="M25 19h45a6 6 0 0 1 6 6v54H30a7 7 0 0 1-7-7V25a6 6 0 0 1 2-6Z" />
          <path d="M23 27h11v51H30a7 7 0 0 1-7-7V27Zm23 8h19M46 47h19M46 58h14" />
          <path className="sparkle-path" d="m75 16 2.4 5.6L83 24l-5.6 2.4L75 32l-2.4-5.6L67 24l5.6-2.4L75 16Z" />
        </svg>
      </motion.div>
      <div className="empty-copy">
        <span className="eyebrow"><Sparkles size={13} /> Clear your next step</span>
        <h2>{title}</h2>
        <p>{description}</p>
        {action}
      </div>
    </motion.div>
  );
}

export function AnimatedNumber({ value }: { value: number }) {
  const motionValue = useMotionValue(0);
  const [display, setDisplay] = useState(0);
  const reduceMotion = useReducedMotion();
  useMotionValueEvent(motionValue, 'change', latest => setDisplay(Math.round(latest)));
  useEffect(() => {
    if (reduceMotion) {
      motionValue.set(value);
      setDisplay(value);
      return;
    }
    const controls = animate(motionValue, value, { duration: 0.7, ease: 'easeOut' });
    return controls.stop;
  }, [motionValue, value, reduceMotion]);
  return <span>{display}</span>;
}

export function ProgressRing({ value }: { value: number }) {
  const radius = 37;
  const circumference = 2 * Math.PI * radius;
  const reduceMotion = useReducedMotion();
  return (
    <div className="progress-ring" aria-label={`${value}% of action items completed`}>
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <circle className="ring-track" cx="50" cy="50" r={radius} />
        <motion.circle
          className="ring-value"
          cx="50"
          cy="50"
          r={radius}
          initial={{ strokeDashoffset: circumference }}
          animate={{ strokeDashoffset: circumference * (1 - value / 100) }}
          transition={{ duration: reduceMotion ? 0.01 : 0.9, ease: 'easeOut' }}
          style={{ strokeDasharray: circumference }}
        />
      </svg>
      <span>{value}%</span>
    </div>
  );
}

export function Toast({ message, onClose, tone = 'success' }: { message: string; onClose: () => void; tone?: 'success' | 'error' }) {
  useEffect(() => {
    const timer = window.setTimeout(onClose, 4500);
    return () => window.clearTimeout(timer);
  }, [message, onClose]);
  return (
    <AnimatePresence>
      {message && (
        <motion.div className={`toast ${tone}`} role={tone === 'error' ? 'alert' : 'status'} initial={{ opacity: 0, x: 30, y: -8 }} animate={{ opacity: 1, x: 0, y: 0 }} exit={{ opacity: 0, x: 24 }} transition={{ duration: 0.22 }}>
          <span className="toast-icon">{tone === 'success' ? <Check size={15} /> : '!'}</span>
          <span>{message}</span>
          <button type="button" aria-label="Dismiss notification" onClick={onClose}>×</button>
          <motion.i className="toast-progress" initial={{ scaleX: 1 }} animate={{ scaleX: 0 }} transition={{ duration: 4.5, ease: 'linear' }} />
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function Modal({ open, title, description, onClose, children }: { open: boolean; title: string; description: string; onClose: () => void; children: ReactNode }) {
  return (
    <AnimatePresence>
      {open && <motion.div className="modal-backdrop" role="presentation" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
        <motion.div className="dialog" role="dialog" aria-modal="true" aria-labelledby="dialog-title" initial={{ opacity: 0, scale: 0.94, y: 14 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.96, y: 8 }} transition={{ type: 'spring', stiffness: 360, damping: 28 }}>
          <span className="dialog-mark"><Sparkles size={18} /></span>
          <h2 id="dialog-title">{title}</h2>
          <p>{description}</p>
          {children}
        </motion.div>
      </motion.div>}
    </AnimatePresence>
  );
}
