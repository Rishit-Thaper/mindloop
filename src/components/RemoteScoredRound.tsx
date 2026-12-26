import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, RotateCw, SkipForward, X, Zap } from 'lucide-react';
import { motion } from 'motion/react';
import { gameInfo, type GameId } from '../games/catalog';
import { difficultyName, questionSizeClass, type Difficulty } from '../games/engine';
import { ApiError, type ApiRound, type RoundAnswer } from '../services/api';
import { useStartRoundMutation, useSubmitRoundMutation } from '../services/queries';
import { enqueueRoundSubmit, verifySoloAnswerHash } from '../services/syncQueue';
import { native } from '../services/native';
import { playSound } from '../services/sound';
import { useStore } from '../state/store';
import { Coin } from './ui';

type Props = {
  game: GameId;
  difficulty: Difficulty;
  active: boolean;
  /** Preloads the question while the player is still on the previous card for 0 ms swipes. */
  preload?: boolean;
  previous?: () => void;
  next?: () => void;
};

export function RemoteScoredRound({
  game,
  difficulty,
  active,
  preload = false,
  previous,
  next,
}: Props) {
  const { state, remoteSnapshot, applyOptimisticReward, toast } = useStore();
  const info = gameInfo(game);
  const startRound = useStartRoundMutation();
  const submitRound = useSubmitRoundMutation();
  const requestIdRef = useRef<string>(crypto.randomUUID());
  const startedRef = useRef(false);
  const activeRef = useRef(active);
  activeRef.current = active;

  const [round, setRound] = useState<ApiRound | null>(null);
  const [submittedAnswer, setSubmittedAnswer] = useState<RoundAnswer | null>(null);
  const [answerGame, setAnswerGame] = useState<GameId>(game);
  const [error, setError] = useState('');
  const [exhausted, setExhausted] = useState(false);

  // Interactive game state
  const [reveal, setReveal] = useState(true);
  const [selectedTiles, setSelectedTiles] = useState<number[]>([]);
  const [digits, setDigits] = useState('');
  const [openCards, setOpenCards] = useState<number[]>([]);
  const [matchedPairs, setMatchedPairs] = useState<number[]>([]);
  const [reaction, setReaction] = useState<'idle' | 'wait' | 'go'>('idle');
  const [feedback, setFeedback] = useState('');
  const [visualSecondsLeft, setVisualSecondsLeft] = useState(15);
  const [visualTimedOut, setVisualTimedOut] = useState(false);
  const reactedAt = useRef(0);
  const shownAt = useRef(0);
  const pairTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const level = remoteSnapshot?.progress?.level ?? 1;
  const xpAward = 15 + 5 * difficulty;
  const q = round?.question ?? null;
  const memory = q?.game === 'visual' || q?.game === 'recall';

  function resetInteractive() {
    setReveal(true);
    setSelectedTiles([]);
    setDigits('');
    setOpenCards([]);
    setMatchedPairs([]);
    setReaction('idle');
    setFeedback('');
    setVisualSecondsLeft(15);
    setVisualTimedOut(false);
  }

  function loadRound(fresh = false) {
    if (fresh) {
      requestIdRef.current = crypto.randomUUID();
      setRound(null);
      setSubmittedAnswer(null);
      resetInteractive();
    }
    setError('');
    setExhausted(false);
    startRound.mutate(
      { game, difficulty, requestId: requestIdRef.current },
      {
        onSuccess: (data) => {
          setRound(data);
          if (data.question?.game) setAnswerGame(data.question.game);
          resetInteractive();
        },
        onError: (err) => {
          if (err instanceof ApiError && err.status === 409) {
            setExhausted(true);
            setError(err.message);
          } else {
            setError(err instanceof ApiError ? err.message : 'Could not load this round.');
          }
        },
      },
    );
  }

  // Start immediately when active OR preloading the upcoming card (index + 1).
  useEffect(() => {
    if ((!active && !preload) || startedRef.current) return;
    startedRef.current = true;
    loadRound(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, preload]);

  // Start timing when the card becomes active with a loaded question.
  useEffect(() => {
    if (!active || !q) return;
    shownAt.current = performance.now();
  }, [active, q]);

  // Memory flash timer only starts once the player actually lands on this card.
  useEffect(() => {
    if (!active || !memory || !q?.revealMs || !reveal) return;
    const timeout = setTimeout(() => setReveal(false), q.revealMs);
    return () => clearTimeout(timeout);
  }, [active, memory, q?.revealMs, reveal]);

  // 15-second solve timer for Visual Memory after tiles hide.
  useEffect(() => {
    if (
      !active ||
      q?.game !== 'visual' ||
      reveal ||
      submittedAnswer !== null ||
      round?.correct !== null ||
      visualTimedOut
    ) {
      return;
    }
    const deadline = Date.now() + 15_000;
    setVisualSecondsLeft(15);
    const interval = setInterval(() => {
      const remaining = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      setVisualSecondsLeft(remaining);
      if (remaining === 0) {
        clearInterval(interval);
        setVisualTimedOut(true);
        playSound('timeout', state.preferences.sound);
        if (state.preferences.haptics) native.feedback('error');
      }
    }, 100);
    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, q?.game, reveal, submittedAnswer, round?.correct, visualTimedOut]);

  // Reaction green-signal timer.
  useEffect(() => {
    if (!active || q?.game !== 'reaction' || reaction !== 'wait' || !q.revealMs) return;
    const timeout = setTimeout(() => {
      reactedAt.current = performance.now();
      setReaction('go');
    }, q.revealMs);
    return () => clearTimeout(timeout);
  }, [active, q?.game, q?.revealMs, reaction]);

  useEffect(() => () => clearTimeout(pairTimer.current), []);

  function vibrate(ok: boolean) {
    if (state.preferences.haptics) native.feedback(ok ? 'success' : 'error');
    playSound(ok ? 'correct' : 'wrong', state.preferences.sound);
  }

  function submit(answer: RoundAnswer) {
    if (!round || submittedAnswer !== null || round.correct !== null) return;
    setSubmittedAnswer(answer);
    setError('');
    setFeedback('');

    const durationMs = shownAt.current
      ? Math.max(100, Math.round(performance.now() - shownAt.current))
      : 1000;

    // Fast path: 0 ms local check via salted SHA-256 hash + 15s background sync queue!
    if (round.answerHash && q) {
      const targetHash = round.answerHash;
      void (async () => {
        const isCorrect =
          q.game === 'reaction' && typeof answer === 'number'
            ? answer >= 70 && answer <= 450
            : await verifySoloAnswerHash(round.id, answer, targetHash);
        const localScore = isCorrect
          ? Math.max(20, difficulty * 120 - Math.floor(durationMs / 1000) * 2)
          : 0;
        setRound({
          ...round,
          correct: isCorrect,
          score: localScore,
          elapsedMs: durationMs,
        });
        vibrate(isCorrect);
        if (isCorrect) applyOptimisticReward(xpAward, 5);
        enqueueRoundSubmit(round.id, answer);
      })();
      return;
    }

    // Fallback when answerHash isn't available yet (e.g., before migration 001400 runs).
    submitRound.mutate(
      { roundId: round.id, answer },
      {
        onSuccess: (result) => {
          setRound(result);
          if (!activeRef.current && result.correct) {
            toast(`+${xpAward} XP · +5 MindCoins verified`);
          }
          vibrate(Boolean(result.correct));
        },
        onError: (err) => {
          setSubmittedAnswer(null);
          setError(err instanceof ApiError ? err.message : 'Could not submit answer.');
          vibrate(false);
        },
      },
    );
  }

  function toggleTile(index: number) {
    setSelectedTiles((prev) =>
      prev.includes(index) ? prev.filter((item) => item !== index) : [...prev, index],
    );
  }

  function turnCard(index: number) {
    if (
      !q?.tiles ||
      !active ||
      matchedPairs.includes(index) ||
      openCards.includes(index) ||
      openCards.length === 2 ||
      submittedAnswer !== null
    ) {
      return;
    }
    if (openCards.length === 0) {
      setOpenCards([index]);
      return;
    }
    const first = openCards[0];
    if (q.tiles[first] === q.tiles[index]) {
      const nextPairs = [...matchedPairs, first, index];
      setMatchedPairs(nextPairs);
      setOpenCards([]);
      playSound('match', state.preferences.sound);
      if (nextPairs.length === q.tiles.length) submit(nextPairs.length / 2);
      return;
    }
    setOpenCards([first, index]);
    pairTimer.current = setTimeout(() => setOpenCards([]), 650);
  }

  function tapReaction() {
    if (reaction === 'idle') {
      setReaction('wait');
      setFeedback('');
      return;
    }
    if (reaction === 'wait') {
      setReaction('idle');
      setFeedback('Too soon! Wait for green.');
      vibrate(false);
      return;
    }
    const ms = Math.max(70, Math.round(performance.now() - reactedAt.current));
    setReaction('idle');
    submit(ms);
  }

  const finished = round !== null && round.correct !== null;
  const lockedPending = submittedAnswer !== null && !finished;

  return (
    <section className={'game-round panel game-' + info.tone} aria-label={info.name}>
      <header className="game-top">
        <div className="game-label">
          <span className={'icon-tile ' + info.tone}>{info.glyph}</span>
          <span>
            <strong>{info.name}</strong>
            <small>
              {info.category} <i>·</i> {difficultyName(difficulty)}
            </small>
          </span>
        </div>
        <span className="game-level">Level {level}</span>
      </header>

      {finished || lockedPending ? (
        <motion.div
          className="game-result"
          initial={{ opacity: 0, scale: 0.94 }}
          animate={{ opacity: 1, scale: 1 }}
          role="status"
        >
          <span className="result-icon">
            {lockedPending ? (
              <Zap size={34} fill="currentColor" />
            ) : round?.correct ? (
              <Check size={41} strokeWidth={3} />
            ) : (
              <X size={36} strokeWidth={3} />
            )}
          </span>
          <h2>{lockedPending ? 'Nice!' : round?.correct ? 'You got it!' : 'Not quite'}</h2>
          <p>
            {lockedPending
              ? 'Swipe or jump straight to the next challenge — rewards sync automatically.'
              : `${round?.score ?? 0} points · ${Math.max(0.1, (round?.elapsedMs ?? 0) / 1000).toFixed(1)}s`}
          </p>
          {finished &&
            !round.correct &&
            round.correctAnswer !== undefined &&
            round.correctAnswer !== null && (
              <p className="pill" role="status">
                {answerGame === 'visual' && Array.isArray(round.correctAnswer)
                  ? `Lit tiles: ${round.correctAnswer.map((idx) => idx + 1).join(', ')}`
                  : answerGame === 'odd' && typeof round.correctAnswer === 'number'
                    ? `Odd symbol was tile #${round.correctAnswer + 1}`
                    : answerGame === 'reaction' && typeof round.correctAnswer === 'number'
                      ? `Target: under ${round.correctAnswer} ms`
                      : `Correct answer: ${String(round.correctAnswer)}`}
              </p>
            )}
          {finished && round.correct && (
            <div className="earnings">
              <span>
                <Zap size={16} fill="currentColor" /> +{xpAward} XP
              </span>
              <span>
                <Coin /> +5 MindCoins
              </span>
            </div>
          )}
          <div className="result-actions">
            {next && (
              <button className="button primary" onClick={next}>
                Next challenge <ArrowRight size={16} />
              </button>
            )}
            <button className="button soft" onClick={() => loadRound(true)}>
              <RotateCw size={15} /> New round
            </button>
          </div>
        </motion.div>
      ) : (
        <div className="game-body">
          {startRound.isPending && !round ? (
            <div className="celebration" role="status">
              <span className="spinner" />
              <p>Loading round…</p>
            </div>
          ) : exhausted ? (
            <div className="celebration" role="status">
              <h3>You cleared this set!</h3>
              <p>
                You’ve played all {difficultyName(difficulty).toLowerCase()} {info.name} rounds for
                now.
              </p>
              {next && (
                <button className="button primary" onClick={next}>
                  Next game <ArrowRight size={16} />
                </button>
              )}
            </div>
          ) : error && !round ? (
            <div className="celebration" role="alert">
              <p className="error-text">{error}</p>
              <button className="button soft" onClick={() => loadRound(false)}>
                <RotateCw size={15} /> Retry
              </button>
            </div>
          ) : q ? (
            <>
              <span className="game-prompt">{q.prompt}</span>

              {q.options && (
                <>
                  <motion.div
                    initial={{ opacity: 0.5, scale: 0.97 }}
                    animate={{ opacity: active ? 1 : 0.6, scale: active ? 1 : 0.97 }}
                    transition={{ duration: 0.2 }}
                    className={'question ' + questionSizeClass(q.game, q.display)}
                    style={q.ink ? { color: q.ink } : undefined}
                  >
                    {q.display}
                  </motion.div>
                  <div className="answer-grid">
                    {q.options.map((option) => (
                      <button
                        key={option}
                        onClick={() => submit(option)}
                        disabled={!active || lockedPending}
                        className={'answer ' + (submittedAnswer === option ? 'selected' : '')}
                      >
                        {option}
                      </button>
                    ))}
                  </div>
                </>
              )}

              {q.game === 'visual' && q.tiles && (
                <>
                  <p className="game-instruction">
                    {reveal
                      ? 'Get a good look…'
                      : visualTimedOut
                        ? 'Time’s up!'
                        : 'Tap the tiles you saw light up.'}
                  </p>
                  {!reveal && !visualTimedOut && (
                    <div className="memory-timer" role="timer" aria-live="off">
                      <div
                        className={'memory-timer-meta ' + (visualSecondsLeft <= 5 ? 'urgent' : '')}
                      >
                        <span>Time left</span>
                        <span>{visualSecondsLeft}s</span>
                      </div>
                      <div
                        className={'memory-timer-track ' + (visualSecondsLeft <= 5 ? 'urgent' : '')}
                      >
                        <span style={{ width: `${(visualSecondsLeft / 15) * 100}%` }} />
                      </div>
                    </div>
                  )}
                  <div
                    className="tile-grid"
                    style={{ gridTemplateColumns: `repeat(${q.columns ?? 3}, 1fr)` }}
                  >
                    {q.tiles.map((_, idx) => (
                      <button
                        key={idx}
                        className={
                          'tile ' +
                          ((reveal ? Boolean(q.lit?.includes(idx)) : selectedTiles.includes(idx))
                            ? 'selected'
                            : '')
                        }
                        aria-label={`Tile ${idx + 1}`}
                        disabled={reveal || visualTimedOut || !active || lockedPending}
                        onClick={() => toggleTile(idx)}
                      />
                    ))}
                  </div>
                  {!reveal && !visualTimedOut && (
                    <button
                      className="button primary"
                      disabled={!selectedTiles.length || !active || lockedPending}
                      onClick={() => submit([...selectedTiles].sort((a, b) => a - b))}
                    >
                      Check tiles
                    </button>
                  )}
                  {visualTimedOut && (
                    <div className="result-actions">
                      {next && (
                        <button className="button primary" onClick={next}>
                          Next challenge <ArrowRight size={16} />
                        </button>
                      )}
                      <button className="button soft" onClick={() => loadRound(true)}>
                        <RotateCw size={15} /> New round
                      </button>
                    </div>
                  )}
                </>
              )}

              {q.game === 'recall' && (
                <>
                  {reveal ? (
                    <div className="question digit-display" aria-live="polite">
                      {q.display}
                    </div>
                  ) : (
                    <form
                      className="recall-form"
                      onSubmit={(event) => {
                        event.preventDefault();
                        if (digits) submit(digits);
                      }}
                    >
                      <input
                        autoFocus={active}
                        inputMode="numeric"
                        pattern="[0-9]*"
                        placeholder="Enter digits"
                        value={digits}
                        disabled={!active || lockedPending}
                        onChange={(event) => setDigits(event.target.value.replace(/\D/g, ''))}
                      />
                      <button
                        className="button primary"
                        disabled={!digits || !active || lockedPending}
                      >
                        Check digits
                      </button>
                    </form>
                  )}
                </>
              )}

              {q.game === 'odd' && q.tiles && (
                <div
                  className="tile-grid odd-grid"
                  style={{ gridTemplateColumns: `repeat(${q.columns ?? 4}, 1fr)` }}
                >
                  {q.tiles.map((symbol, idx) => (
                    <button
                      key={idx}
                      className="tile"
                      aria-label={`Symbol ${idx + 1}`}
                      disabled={!active || lockedPending}
                      onClick={() => submit(idx)}
                    >
                      {symbol}
                    </button>
                  ))}
                </div>
              )}

              {q.game === 'match' && q.tiles && (
                <>
                  <p className="game-instruction">
                    {matchedPairs.length / 2} of {q.tiles.length / 2} pairs found
                  </p>
                  <div
                    className="tile-grid match-grid"
                    style={{ gridTemplateColumns: `repeat(${q.columns ?? 4}, 1fr)` }}
                  >
                    {q.tiles.map((symbol, idx) => {
                      const shown = matchedPairs.includes(idx) || openCards.includes(idx);
                      return (
                        <button
                          key={idx}
                          className={'tile ' + (shown ? 'selected' : '')}
                          aria-label={shown ? symbol : `Hidden card ${idx + 1}`}
                          disabled={!active || lockedPending}
                          onClick={() => turnCard(idx)}
                        >
                          {shown ? symbol : '?'}
                        </button>
                      );
                    })}
                  </div>
                </>
              )}

              {q.game === 'reaction' && (
                <button
                  className={'reaction-pad ' + reaction}
                  disabled={!active || lockedPending}
                  onClick={tapReaction}
                >
                  {reaction === 'idle'
                    ? 'Tap to begin'
                    : reaction === 'wait'
                      ? 'Wait for green…'
                      : 'TAP NOW!'}
                </button>
              )}

              {feedback && (
                <p className="error-text" role="alert">
                  {feedback}
                </p>
              )}
              {error && (
                <p className="error-text" role="alert">
                  {error}
                </p>
              )}
            </>
          ) : null}
        </div>
      )}

      <footer className="game-tools">
        {previous ? (
          <button onClick={previous} disabled={!active} aria-label="Previous challenge">
            <ArrowLeft size={19} />
            <small>Back</small>
          </button>
        ) : (
          <span />
        )}
        {next && !finished && (
          <button onClick={next} disabled={!active} aria-label="Skip challenge">
            <SkipForward size={19} />
            <small>Skip</small>
          </button>
        )}
      </footer>
    </section>
  );
}
