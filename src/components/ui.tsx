import { useEffect, useId, useRef, type ReactNode } from 'react';
import { AppLink as Link } from '../navigation/AppNavigation';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft,
  Award,
  Brain,
  Clock3,
  Crown,
  Flame,
  Image,
  Lightbulb,
  Palette,
  Puzzle,
  Shield,
  Target,
  Trophy,
  UserRound,
  X,
  Zap,
} from 'lucide-react';
import { useStore } from '../state/store';
export const icons = {
  award: Award,
  brain: Brain,
  clock: Clock3,
  crown: Crown,
  flame: Flame,
  image: Image,
  bulb: Lightbulb,
  palette: Palette,
  puzzle: Puzzle,
  shield: Shield,
  target: Target,
  trophy: Trophy,
  user: UserRound,
  zap: Zap,
};
export function SymbolIcon({ name, size = 19 }: { name: string; size?: number }) {
  const Icon = icons[name as keyof typeof icons] ?? Award;
  return <Icon size={size} />;
}
export function Brand({ small = false, linked = true }: { small?: boolean; linked?: boolean }) {
  const className = 'brand' + (small ? ' brand-small' : '');
  const content = (
    <>
      <img src="/mindloop.svg" alt="" width={small ? 32 : 39} height={small ? 32 : 39} />
      <span>
        Mind<span>Loop</span>
      </span>
    </>
  );
  return linked ? (
    <Link className={className} to="/home" aria-label="MindLoop home">
      {content}
    </Link>
  ) : (
    <span className={className}>{content}</span>
  );
}
export function Avatar({
  src,
  name,
  size = 42,
  theme,
}: {
  src: string;
  name: string;
  size?: number;
  theme?: string;
}) {
  return (
    <span
      className={'avatar ' + (theme ? 'avatar-' + theme : '')}
      style={{ width: size, height: size }}
      aria-label={name}
    >
      <span>{name.slice(0, 1).toUpperCase()}</span>
      {src && (
        <img
          src={src}
          alt=""
          onError={(event) => {
            event.currentTarget.style.display = 'none';
          }}
        />
      )}
    </span>
  );
}
export function Coin({ size = 16 }: { size?: number }) {
  return (
    <span
      style={{ width: size, height: size, fontSize: size * 0.62 }}
      className="coin"
      aria-hidden="true"
    >
      M
    </span>
  );
}
export function Bar({ value, label }: { value: number; label: string }) {
  return (
    <div
      className="progress-track"
      role="progressbar"
      aria-label={label}
      aria-valuenow={Math.round(value)}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <motion.span initial={false} animate={{ width: Math.min(100, Math.max(0, value)) + '%' }} />
    </div>
  );
}
export function Header({
  title,
  sub,
  back,
  actions,
}: {
  title: string;
  sub?: string;
  back?: string;
  actions?: ReactNode;
}) {
  return (
    <header className="page-heading">
      {back && (
        <Link to={back} className="icon-button back" aria-label="Go back">
          <ArrowLeft size={20} />
        </Link>
      )}
      <div>
        <h1>{title}</h1>
        {sub && <p>{sub}</p>}
      </div>
      {actions && <div className="heading-actions">{actions}</div>}
    </header>
  );
}
export function Empty({
  title,
  text,
  action,
}: {
  title: string;
  text?: string;
  action?: ReactNode;
}) {
  return (
    <div className="empty panel">
      <span className="icon-tile mint">
        <Puzzle size={22} />
      </span>
      <h3>{title}</h3>
      {text && <p>{text}</p>}
      {action}
    </div>
  );
}
export function Modal({
  title,
  children,
  onClose,
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
}) {
  const id = useId();
  const dialog = useRef<HTMLDivElement>(null);
  const exit = useRef(onClose);
  exit.current = onClose;
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const root = dialog.current;
    root?.focus();
    function key(event: KeyboardEvent) {
      if (event.key === 'Escape') exit.current();
      if (event.key !== 'Tab' || !root) return;
      const items = Array.from(
        root.querySelectorAll<HTMLElement>(
          'button:not([disabled]), a[href], input:not([disabled]), select, textarea, [tabindex="0"]',
        ),
      ).filter((el) => el.getClientRects().length);
      const first = items[0],
        last = items[items.length - 1];
      if (!first) {
        event.preventDefault();
        return;
      }
      if (event.shiftKey && (document.activeElement === first || document.activeElement === root)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
    document.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('keydown', key);
      previous?.focus();
    };
  }, []);
  return (
    <div
      className="modal-backdrop"
      onClick={(e) => {
        if (e.currentTarget === e.target) onClose();
      }}
    >
      <motion.div
        ref={dialog}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby={id}
        className="modal panel"
        initial={{ opacity: 0, y: 15, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
      >
        <div className="section-head">
          <h2 id={id}>{title}</h2>
          <button className="icon-button" aria-label="Close dialog" onClick={onClose}>
            <X size={21} />
          </button>
        </div>
        {children}
      </motion.div>
    </div>
  );
}
export function LevelDialog() {
  const { levelUp, dismissLevel } = useStore();
  return (
    <AnimatePresence>
      {levelUp !== null && (
        <Modal title="Level up!" onClose={dismissLevel}>
          <div className="celebration">
            <span className="icon-tile gold">
              <Zap size={36} />
            </span>
            <h2>Level {levelUp}</h2>
            <p>You earned 50 MindCoins and moved up on the progression map.</p>
            <Link className="button primary" to="/progress" onClick={dismissLevel}>
              View progression
            </Link>
          </div>
        </Modal>
      )}
    </AnimatePresence>
  );
}
export async function shareText(text: string, toast: (msg: string) => void, url?: string) {
  try {
    if (navigator.share) {
      await navigator.share({ title: 'MindLoop', text, url });
      return;
    }
    if (navigator.clipboard) {
      await navigator.clipboard.writeText(url ? text + ' ' + url : text);
      toast('Copied to clipboard');
      return;
    }
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') return;
  }
  window.prompt('Copy this to share', url ? text + ' ' + url : text);
}
export function Toggle({
  value,
  onChange,
  label,
  description,
}: {
  value: boolean;
  onChange: (v: boolean) => void;
  label: string;
  description?: string;
}) {
  return (
    <div className="toggle-row">
      <div>
        <strong>{label}</strong>
        {description && <small>{description}</small>}
      </div>
      <button
        type="button"
        onClick={() => onChange(!value)}
        role="switch"
        aria-label={label}
        aria-checked={value}
        className={'toggle ' + (value ? 'on' : '')}
      >
        <span />
      </button>
    </div>
  );
}
