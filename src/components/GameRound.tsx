import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  Check,
  Lightbulb,
  RotateCw,
  Send,
  SkipForward,
  Sparkles,
  Timer,
  TriangleAlert,
  Zap,
} from 'lucide-react';
import { motion } from 'motion/react';
import { gameInfo } from '../games/catalog';
import {
  calculateScore,
  difficultyName,
  extraHintFor,
  hintFor,
  validate,
  type Answer,
  type Challenge,
  type Result,
} from '../games/engine';
import { recordCompletion, useItem } from '../state/economy';
import { levelFor } from '../state/mock';
import { native, playFeedbackSound } from '../services/native';
import { useStore } from '../state/store';
import { Coin, shareText } from './ui';
type Props = {
  challenge: Challenge;
  mode?: Result['mode'];
  active?: boolean;
  previous?: () => void;
  next?: () => void;
  replay?: () => void;
  onComplete?: (result: Result) => void;
  label?: string;
};
export function GameRound({
  challenge: c,
  mode = 'practice',
  active = true,
  previous,
  next,
  replay,
  onComplete,
  label,
}: Props) {
  const { state, update, toast, access, isRemoteMember } = useStore();
  const guest = access === 'guest';
  const practiceOnly = guest || isRemoteMember;
  const info = gameInfo(c.game);
  const [attempts, setAttempts] = useState(0);
  const [feedback, setFeedback] = useState('');
  const [hint, setHint] = useState(0);
  const [reveal, setReveal] = useState(Boolean(c.revealMs) && c.game !== 'reaction');
  const [reaction, setReaction] = useState<'idle' | 'wait' | 'go'>('idle');
  const [selected, setSelected] = useState<number[]>([]);
  const [open, setOpen] = useState<number[]>([]);
  const [pairs, setPairs] = useState<number[]>([]);
  const [digits, setDigits] = useState('');
  const [result, setResult] = useState<Pick<Result, 'score' | 'elapsed' | 'xp' | 'coins'>>();
  const [already, setAlready] = useState(false);
  const started = useRef(Date.now());
  const reacted = useRef(0);
  const lock = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const memory = c.game === 'visual' || c.game === 'recall';
  useEffect(() => {
    if (!active || !memory || !reveal) return;
    started.current = Date.now();
    const timeout = setTimeout(() => setReveal(false), c.revealMs);
    return () => clearTimeout(timeout);
  }, [active, memory, reveal, c.revealMs]);
  useEffect(() => {
    if (!active || c.game !== 'reaction' || reaction !== 'wait') return;
    const timeout = setTimeout(() => {
      reacted.current = performance.now();
      setReaction('go');
    }, c.revealMs);
    return () => clearTimeout(timeout);
  }, [active, c.game, c.revealMs, reaction]);
  useEffect(() => () => clearTimeout(timer.current), []);
  useEffect(() => {
    if (active) started.current = Date.now();
  }, [active]);
  const vibrate = (ok: boolean) => {
    if (state.preferences.haptics) native.feedback(ok ? 'success' : 'error');
    if (state.preferences.sound) playFeedbackSound(ok);
  };
  function wrong(message = 'Close. Give it another try.') {
    setAttempts((a) => a + 1);
    setFeedback(message);
    vibrate(false);
  }
  function submit(answer: Answer, extraAttempts = 0) {
    if (lock.current || !active || result) return;
    if (!validate(c, answer)) {
      wrong();
      return;
    }
    lock.current = true;
    const elapsed = Math.max(1, Date.now() - started.current);
    if (practiceOnly) {
      setResult({
        score: calculateScore(c.difficulty, attempts + extraAttempts + 1, elapsed),
        elapsed,
        xp: 0,
        coins: 0,
      });
      setFeedback('');
      vibrate(true);
      return;
    }
    const applied = update(
      (s) => recordCompletion(s, c, answer, attempts + extraAttempts + 1, elapsed, mode).state,
    );
    const win = applied.wins.find((w) => w.id === c.id);
    if (!win) {
      lock.current = false;
      setFeedback('This workout has rolled over. Open today’s challenge to continue.');
      return;
    }
    const duplicate = win.elapsed !== elapsed || state.wins.some((w) => w.id === c.id);
    const shown = duplicate
      ? {
          ...win,
          score: calculateScore(c.difficulty, attempts + 1, elapsed),
          tries: attempts + 1,
          elapsed,
          xp: 0,
          coins: 0,
        }
      : win;
    setAlready(duplicate);
    setResult(shown);
    setFeedback('');
    vibrate(true);
    onComplete?.(shown);
  }
  function turn(i: number) {
    if (!c.tiles || !active || pairs.includes(i) || open.includes(i) || open.length === 2 || result)
      return;
    if (open.length === 0) {
      setOpen([i]);
      return;
    }
    const first = open[0];
    if (c.tiles?.[first] === c.tiles?.[i]) {
      const nextPairs = [...pairs, first, i];
      setPairs(nextPairs);
      setOpen([]);
      if (nextPairs.length === c.tiles.length) submit(nextPairs.length / 2);
      return;
    }
    setOpen([first, i]);
    setAttempts((a) => a + 1);
    timer.current = setTimeout(() => setOpen([]), 650);
  }
  function tapReaction() {
    if (reaction === 'idle') {
      setReaction('wait');
      setFeedback('');
      return;
    }
    if (reaction === 'wait') {
      setReaction('idle');
      wrong('Too soon! Wait for green.');
      return;
    }
    const ms = Math.round(performance.now() - reacted.current);
    setReaction('idle');
    if (!validate(c, ms)) {
      wrong(ms < 70 ? 'Too soon! Wait for green.' : ms + ' ms · try once more.');
      return;
    }
    submit(ms);
  }
  const extraHintAvailable = !guest && mode === 'practice' && Boolean(state.inventory.hint);
  const saved = state.savedChallenges.some((g) => g.id === c.id);
  const choose = (i: number) =>
    setSelected((s) => (s.includes(i) ? s.filter((x) => x !== i) : [...s, i]));
  return (
    <section className={'game-round panel game-' + info.tone} aria-label={info.name}>
      <header className="game-top">
        <div className="game-label">
          <span className={'icon-tile ' + info.tone}>{info.glyph}</span>
          <span>
            <strong>{info.name}</strong>
            <small>
              {info.category} <i>·</i> {difficultyName(c.difficulty)}
            </small>
          </span>
        </div>
        <span className="game-level">
          {practiceOnly ? 'Practice' : (label ?? 'Level ' + levelFor(state.xp))}
        </span>
      </header>
      {result ? (
        <motion.div
          className="game-result"
          initial={{ opacity: 0, scale: 0.94 }}
          animate={{ opacity: 1, scale: 1 }}
          role="status"
        >
          <motion.span
            className="result-icon"
            initial={{ scale: 0.55, rotate: -22 }}
            animate={{ scale: 1, rotate: 0 }}
            transition={{ type: 'spring', damping: 12, stiffness: 240 }}
          >
            <Check size={41} strokeWidth={3} />
          </motion.span>
          <h2>{already ? 'Challenge replayed' : attempts ? 'You got it!' : 'Nice work!'}</h2>
          <p>
            {result.score} points · {Math.max(0.1, result.elapsed / 1000).toFixed(1)}s
          </p>
          {!practiceOnly && !already && result.xp > 0 && (
            <div className="earnings">
              <span>
                <Zap size={16} fill="currentColor" /> +{result.xp} XP
              </span>
              {result.coins > 0 && (
                <span>
                  <Coin /> +{result.coins} MindCoins
                </span>
              )}
            </div>
          )}
          <div className="result-actions">
            {next && (
              <button className="button primary" onClick={next}>
                {practiceOnly ? 'Next game' : 'Next challenge'} <ArrowRight size={16} />
              </button>
            )}
            {replay && (
              <button className="button soft" onClick={replay}>
                <RotateCw size={15} /> Replay
              </button>
            )}
          </div>
        </motion.div>
      ) : (
        <div className="game-body">
          <span className="game-prompt">{c.prompt}</span>
          {c.options && (
            <>
              <motion.div
                initial={{ opacity: 0.5, scale: 0.97 }}
                animate={{ opacity: active ? 1 : 0.6, scale: active ? 1 : 0.97 }}
                transition={{ duration: 0.2 }}
                className={
                  'question ' +
                  (c.game === 'logic' ||
                  c.game === 'advanced' ||
                  c.game === 'word' ||
                  c.game === 'trivia'
                    ? 'question-sentence'
                    : '') +
                  (c.game === 'pattern' ? ' question-sequence' : '')
                }
                style={c.ink ? { color: c.ink } : undefined}
              >
                {c.display}
              </motion.div>
              <div className="answer-grid">
                {c.options.map((option) => (
                  <button
                    key={option}
                    onClick={() => submit(option)}
                    disabled={!active}
                    className="answer"
                  >
                    {option}
                  </button>
                ))}
              </div>
            </>
          )}
          {c.game === 'visual' && (
            <>
              <p className="game-instruction">
                {reveal ? 'Get a good look…' : 'Tap the tiles you saw light up.'}
              </p>
              <div
                className="tile-grid"
                style={{ gridTemplateColumns: 'repeat(' + c.columns + ',1fr)' }}
              >
                {c.tiles?.map((_, i) => (
                  <button
                    className={
                      'tile ' +
                      ((reveal ? (c.answer as number[]).includes(i) : selected.includes(i))
                        ? 'selected'
                        : '')
                    }
                    key={i}
                    aria-label={'Tile ' + (i + 1)}
                    aria-pressed={
                      reveal ? (c.answer as number[]).includes(i) : selected.includes(i)
                    }
                    disabled={reveal || !active}
                    onClick={() => choose(i)}
                  />
                ))}
              </div>
              {!reveal && (
                <button
                  className="button primary"
                  disabled={!selected.length}
                  onClick={() => submit(selected)}
                >
                  Check pattern
                </button>
              )}
            </>
          )}
          {c.game === 'recall' &&
            (reveal ? (
              <div className="question digit-display" aria-live="polite">
                {c.display}
              </div>
            ) : (
              <form
                className="recall-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  submit(digits);
                }}
              >
                <label htmlFor={'recall-' + c.id}>Enter the digits in order</label>
                <input
                  id={'recall-' + c.id}
                  inputMode="numeric"
                  autoComplete="off"
                  value={digits}
                  maxLength={c.display.length}
                  onChange={(e) => setDigits(e.target.value.replace(/\D/g, ''))}
                  disabled={!active}
                />
                <button className="button primary" disabled={!digits || !active}>
                  Check digits
                </button>
              </form>
            ))}
          {c.game === 'odd' && (
            <div
              className="tile-grid odd-grid"
              style={{ gridTemplateColumns: 'repeat(' + c.columns + ',1fr)' }}
            >
              {c.tiles?.map((symbol, i) => (
                <button
                  className="tile"
                  disabled={!active}
                  key={i}
                  aria-label={'Tile ' + (i + 1) + ' ' + symbol}
                  onClick={() => submit(i)}
                >
                  {symbol}
                </button>
              ))}
            </div>
          )}
          {c.game === 'match' && (
            <>
              <p className="game-instruction">
                {pairs.length / 2} / {Number(c.answer)} pairs found
              </p>
              <div
                className="tile-grid match-grid"
                style={{ gridTemplateColumns: 'repeat(' + c.columns + ',1fr)' }}
              >
                {c.tiles?.map((symbol, i) => {
                  const visible = pairs.includes(i) || open.includes(i);
                  return (
                    <button
                      className={
                        'tile ' +
                        (visible ? 'flipped' : '') +
                        (pairs.includes(i) ? ' selected' : '')
                      }
                      key={i}
                      disabled={pairs.includes(i) || !active}
                      aria-label={'Card ' + (i + 1) + (visible ? ' ' + symbol : ' hidden')}
                      onClick={() => turn(i)}
                    >
                      {visible ? symbol : '?'}
                    </button>
                  );
                })}
              </div>
            </>
          )}
          {c.game === 'reaction' && (
            <button className={'reaction-pad ' + reaction} disabled={!active} onClick={tapReaction}>
              <Timer size={34} />
              {reaction === 'idle' ? 'Start round' : reaction === 'wait' ? 'Wait…' : 'Tap now!'}
            </button>
          )}
          {memory && !reveal && attempts > 0 && (
            <button
              className="text-action"
              onClick={() => {
                setFeedback('');
                setSelected([]);
                setDigits('');
                setReveal(true);
              }}
            >
              Study again
            </button>
          )}
          <motion.div
            className="game-message"
            aria-live="polite"
            animate={feedback ? { x: [0, -4, 4, -2, 0] } : { x: 0 }}
            transition={{ duration: 0.24 }}
          >
            {feedback && (
              <span className="error-text">
                <TriangleAlert size={15} /> {feedback}
              </span>
            )}
            {!feedback && hint > 0 && (
              <span>
                <Lightbulb size={15} /> {hint === 1 ? hintFor(c) : extraHintFor(c)}
              </span>
            )}
          </motion.div>
        </div>
      )}
      <footer className="game-tools">
        {previous && (
          <button onClick={previous} disabled={!active} aria-label="Previous challenge">
            <ArrowLeft size={17} />
            <small>Back</small>
          </button>
        )}
        <button
          disabled={Boolean(result) || !active || hint === 2 || (hint === 1 && !extraHintAvailable)}
          onClick={() => {
            setFeedback('');
            if (hint === 0) {
              setHint(1);
              return;
            }
            if (extraHintAvailable) {
              update((s) => useItem(s, 'hint'));
              setHint(2);
            }
          }}
          aria-label={hint === 0 ? 'Reveal hint' : 'Use purchased hint'}
        >
          <Lightbulb size={20} />
          <small>{hint === 1 && extraHintAvailable ? 'Extra hint' : 'Hint'}</small>
        </button>
        {!guest && (
          <>
            <button
              onClick={() =>
                update((s) => ({
                  ...s,
                  savedChallenges: saved
                    ? s.savedChallenges.filter((x) => x.id !== c.id)
                    : [c, ...s.savedChallenges],
                }))
              }
              disabled={!active}
              aria-pressed={saved}
              aria-label={saved ? 'Unsave challenge' : 'Save challenge'}
            >
              <Bookmark size={19} fill={saved ? 'currentColor' : 'none'} />
              <small>{saved ? 'Saved' : 'Save'}</small>
            </button>
            <button
              disabled={!active}
              onClick={() =>
                void shareText(
                  info.name + ' on MindLoop',
                  toast,
                  window.location.origin +
                    '/#/play?game=' +
                    c.game +
                    '&seed=' +
                    encodeURIComponent(c.id.slice(0, c.id.lastIndexOf(':'))) +
                    '&difficulty=' +
                    c.difficulty,
                )
              }
              aria-label="Share challenge"
            >
              <Send size={19} />
              <small>Share</small>
            </button>
          </>
        )}
        {next && !result ? (
          <button onClick={next} disabled={!active} aria-label="Skip challenge">
            <SkipForward size={19} />
            <small>Skip</small>
          </button>
        ) : (
          mode !== 'practice' && (
            <span className="game-tool-static">
              <Sparkles size={18} />
              <small>
                {mode === 'daily'
                  ? 'Daily'
                  : mode === 'duel'
                    ? 'Duel'
                    : mode === 'boss'
                      ? 'Boss'
                      : 'Practice'}
              </small>
            </span>
          )
        )}
      </footer>
    </section>
  );
}
