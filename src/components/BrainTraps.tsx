import { useEffect, useState, type FormEvent } from 'react';
import { Check, Clock, Flame, LockKeyhole, Plus, Timer, Trophy, X, Zap } from 'lucide-react';
import { AppLink as Link } from '../navigation/AppNavigation';
import { ApiError, type ApiBrainTrap, type BrainTrapKind } from '../services/api';
import {
  useAttemptBrainTrapMutation,
  useBrainTrapsQuery,
  useCreateBrainTrapMutation,
} from '../services/queries';
import { playSound } from '../services/sound';
import { avatarSrcForSlug } from '../state/avatars';
import { useStore } from '../state/store';
import { MascotPet } from './MascotPet';
import { Avatar, Coin, Empty, Modal } from './ui';

function BrainTrapCard({ trap }: { trap: ApiBrainTrap }) {
  const { state, isRemoteMember, toast } = useStore();
  const attempt = useAttemptBrainTrapMutation();
  const [playing, setPlaying] = useState(false);
  const [startedAt, setStartedAt] = useState(0);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [reveal, setReveal] = useState(true);
  const [selectedTiles, setSelectedTiles] = useState<number[]>([]);
  const [error, setError] = useState('');
  const [result, setResult] = useState<{
    correct: boolean;
    elapsedMs: number;
    bountyWon: number;
    xpWon?: number;
    correctAnswer: string | number | number[];
  } | null>(trap.myAttempt ? { ...trap.myAttempt } : null);

  useEffect(() => {
    if (!playing || result) return;
    const interval = setInterval(() => {
      setElapsedMs(Date.now() - startedAt);
    }, 100);
    return () => clearInterval(interval);
  }, [playing, result, startedAt]);

  useEffect(() => {
    if (!playing || trap.kind !== 'visual' || !reveal) return;
    const timer = setTimeout(() => setReveal(false), trap.payload.revealMs ?? 2000);
    return () => clearTimeout(timer);
  }, [playing, trap.kind, trap.payload.revealMs, reveal]);

  function start() {
    if (!isRemoteMember) {
      toast('Sign in with Google to play Brain Traps.');
      return;
    }
    setError('');
    setPlaying(true);
    setReveal(true);
    setSelectedTiles([]);
    setStartedAt(Date.now());
    setElapsedMs(0);
    playSound('tap', state.preferences.sound);
  }

  function submit(answer: string | number | number[]) {
    if (attempt.isPending || result) return;
    const finalMs = Math.max(100, Date.now() - startedAt);
    attempt.mutate(
      { trapId: trap.id, answer, elapsedMs: finalMs },
      {
        onSuccess: (res) => {
          setResult(res);
          setPlaying(false);
          playSound(res.correct ? 'correct' : 'wrong', state.preferences.sound);
        },
        onError: (err) => setError(err instanceof ApiError ? err.message : 'Could not submit.'),
      },
    );
  }

  const secondsLimit = (trap.timeLimitMs / 1000).toFixed(0);
  const bountyOpen = trap.bountyRemaining > 0 && trap.winnerCount < trap.maxWinners;

  return (
    <article className="panel post trap-card">
      <div className="post-head">
        {trap.author ? (
          <Link to={trap.isMine ? '/profile' : '/user/' + trap.author.username} className="inline">
            <Avatar
              src={avatarSrcForSlug(trap.author.avatar)}
              name={trap.author.display_name}
              size={38}
            />
            <span>
              <strong>{trap.author.display_name}</strong>
              <small>
                @{trap.author.username} · Lv {trap.author.level}
              </small>
            </span>
          </Link>
        ) : (
          <strong />
        )}
        <div className="trap-meta-pills">
          <span className="pill trap-kind-pill">
            {trap.kind === 'math' ? 'Math' : trap.kind === 'odd' ? 'Odd one' : 'Visual'}
          </span>
          {trap.bountyPool > 0 && (
            <span className={'pill ' + (bountyOpen ? 'trap-bounty-live' : '')}>
              <Coin /> {bountyOpen ? `${trap.bountyRemaining} left` : 'Claimed'}
            </span>
          )}
        </div>
      </div>

      <div className="trap-body">
        <div className="trap-header-row">
          <div>
            <h3>{trap.title}</h3>
            <p className="muted">{trap.prompt}</p>
          </div>
          {trap.author && <MascotPet pet={trap.author.pet} size={44} />}
        </div>

        <div className="trap-bounty-bar">
          <span>
            <Timer size={14} /> Under {secondsLimit}s
          </span>
          <span>
            <Trophy size={14} /> {trap.winnerCount}/{trap.maxWinners} winners
          </span>
          <span>
            <Flame size={14} /> {trap.playCount} tries
          </span>
        </div>

        {result ? (
          <div className={'trap-result ' + (result.correct ? 'ok' : 'miss')}>
            <div className="inline">
              {result.correct ? <Check size={18} /> : <X size={18} />}
              <strong>
                {trap.isMine
                  ? 'Your live Brain Trap'
                  : result.correct
                    ? `Solved in ${(result.elapsedMs / 1000).toFixed(1)}s!`
                    : `Missed (${(result.elapsedMs / 1000).toFixed(1)}s)`}
              </strong>
            </div>
            <div className="wrap-actions">
              {result.bountyWon > 0 && (
                <span className="pill">
                  <Coin /> +{result.bountyWon} coins
                </span>
              )}
              {(result.xpWon ?? 0) > 0 && (
                <span className="pill">
                  <Zap size={13} fill="currentColor" /> +{result.xpWon} XP
                </span>
              )}
              {!result.correct && (
                <span className="muted">
                  Answer:{' '}
                  {Array.isArray(result.correctAnswer)
                    ? result.correctAnswer.map((n) => n + 1).join(', ')
                    : trap.kind === 'odd' && typeof result.correctAnswer === 'number'
                      ? `Tile #${result.correctAnswer + 1}`
                      : String(result.correctAnswer)}
                </span>
              )}
            </div>
          </div>
        ) : !playing ? (
          <button className="button primary" onClick={start}>
            <Zap size={16} fill="currentColor" /> Play trap
            {bountyOpen ? ` · Win share of ${trap.bountyPool}` : ''}
          </button>
        ) : (
          <div className="trap-play-area">
            <div className="trap-live-timer">
              <Clock size={14} /> {(elapsedMs / 1000).toFixed(1)}s / {secondsLimit}s
            </div>

            {trap.kind === 'math' && trap.payload.options && (
              <>
                <div className="question question-sm">{trap.payload.display}</div>
                <div className="answer-grid">
                  {trap.payload.options.map((option) => (
                    <button
                      key={option}
                      className="answer"
                      disabled={attempt.isPending}
                      onClick={() => submit(option)}
                    >
                      {option}
                    </button>
                  ))}
                </div>
              </>
            )}

            {trap.kind === 'odd' && trap.payload.tiles && (
              <div
                className="tile-grid odd-grid trap-tile-grid"
                style={{ gridTemplateColumns: `repeat(${trap.payload.columns ?? 3}, 1fr)` }}
              >
                {trap.payload.tiles.map((sym, idx) => (
                  <button
                    key={idx}
                    className="tile"
                    disabled={attempt.isPending}
                    onClick={() => submit(idx)}
                  >
                    {sym}
                  </button>
                ))}
              </div>
            )}

            {trap.kind === 'visual' && trap.payload.tiles && (
              <>
                <p className="muted">
                  {reveal ? 'Memorize the pattern…' : 'Tap the tiles that flashed!'}
                </p>
                <div
                  className="tile-grid trap-tile-grid"
                  style={{ gridTemplateColumns: `repeat(${trap.payload.columns ?? 3}, 1fr)` }}
                >
                  {trap.payload.tiles.map((_, idx) => (
                    <button
                      key={idx}
                      className={
                        'tile ' + ((reveal ? false : selectedTiles.includes(idx)) ? 'selected' : '')
                      }
                      disabled={reveal || attempt.isPending}
                      onClick={() =>
                        setSelectedTiles((prev) =>
                          prev.includes(idx) ? prev.filter((x) => x !== idx) : [...prev, idx],
                        )
                      }
                    />
                  ))}
                </div>
                {!reveal && (
                  <button
                    className="button primary"
                    disabled={!selectedTiles.length || attempt.isPending}
                    onClick={() => submit([...selectedTiles].sort((a, b) => a - b))}
                  >
                    Submit pattern
                  </button>
                )}
              </>
            )}
          </div>
        )}
        {error && (
          <p className="error-text" role="alert">
            {error}
          </p>
        )}
      </div>
    </article>
  );
}

export function BrainTrapsSection() {
  const { isRemoteMember, remoteSnapshot, toast } = useStore();
  const [filter, setFilter] = useState<'all' | 'bounty' | 'following'>('all');
  const [composerOpen, setComposerOpen] = useState(false);
  const trapsQuery = useBrainTrapsQuery(filter, isRemoteMember);
  const createTrap = useCreateBrainTrapMutation();
  const playerLevel = remoteSnapshot?.progress?.level ?? 1;
  const coins = remoteSnapshot?.progress?.coins ?? 0;

  // Composer state
  const [kind, setKind] = useState<BrainTrapKind>('math');
  const [title, setTitle] = useState('');
  const [prompt, setPrompt] = useState('Beat the clock to claim the bounty.');
  const [expression, setExpression] = useState('14 + 6 × 3 - 5');
  const [options, setOptions] = useState(['27', '55', '32', '24']);
  const [correctIdx, setCorrectIdx] = useState(0);
  const [gridCols, setGridCols] = useState(3);
  const [normalSym, setNormalSym] = useState('●');
  const [oddSym, setOddSym] = useState('◉');
  const [oddIdx, setOddIdx] = useState(4);
  const [litTiles, setLitTiles] = useState<number[]>([0, 2, 4, 7]);
  const [timeLimitSec, setTimeLimitSec] = useState(8);
  const [bountyPool, setBountyPool] = useState(50);
  const [maxWinners, setMaxWinners] = useState(5);
  const [error, setError] = useState('');

  function submitTrap(event: FormEvent) {
    event.preventDefault();
    setError('');
    if (!title.trim()) {
      setError('Give your Brain Trap a punchy title.');
      return;
    }
    let payload: Record<string, unknown> = {};
    let answer: string | number | number[] = '';
    if (kind === 'math') {
      const cleaned = options.map((opt) => opt.trim());
      if (cleaned.some((o) => !o)) {
        setError('Fill in all 4 answer choices.');
        return;
      }
      payload = { display: expression.trim(), options: cleaned };
      answer = cleaned[correctIdx];
    } else if (kind === 'odd') {
      const total = gridCols * gridCols;
      const tiles = Array.from({ length: total }, (_, idx) =>
        idx === oddIdx ? oddSym : normalSym,
      );
      payload = { tiles, columns: gridCols };
      answer = oddIdx;
    } else {
      const total = gridCols * gridCols;
      if (!litTiles.length) {
        setError('Tap at least one tile for the pattern.');
        return;
      }
      payload = { tiles: Array(total).fill(''), columns: gridCols, revealMs: 2200 };
      answer = [...litTiles].sort((a, b) => a - b);
    }

    createTrap.mutate(
      {
        kind,
        title: title.trim(),
        prompt: prompt.trim() || 'Beat the clock to claim the bounty.',
        payload,
        answer,
        timeLimitMs: timeLimitSec * 1000,
        bountyPool: Math.max(0, bountyPool),
        maxWinners,
      },
      {
        onSuccess: () => {
          toast('Brain Trap dropped into the Feed!');
          setComposerOpen(false);
          setTitle('');
        },
        onError: (err) =>
          setError(err instanceof ApiError ? err.message : 'Could not publish trap.'),
      },
    );
  }

  return (
    <section className="traps-section">
      <div className="section-head trap-head">
        <div>
          <h2>Brain Traps</h2>
          <p className="muted">Playable player-made challenges with MindCoin bounties.</p>
        </div>
        {isRemoteMember && playerLevel >= 5 ? (
          <button
            className="button primary compact trap-drop-btn"
            onClick={() => setComposerOpen(true)}
          >
            <Plus size={16} /> Drop trap
          </button>
        ) : (
          <span className="pill trap-drop-btn">
            <LockKeyhole size={14} /> Lv 5 to create
          </span>
        )}
      </div>

      <div className="seg-tabs">
        {(
          [
            ['all', 'All traps'],
            ['bounty', 'Active bounties'],
            ['following', 'Following'],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            className={filter === key ? 'active' : ''}
            onClick={() => setFilter(key)}
          >
            {label}
          </button>
        ))}
      </div>

      {!isRemoteMember ? (
        <Empty
          title="Sign in to play Brain Traps"
          text="Bounty pools and player-crafted puzzles require a verified MindLoop account."
        />
      ) : trapsQuery.isLoading ? (
        <Empty title="Loading Brain Traps…" />
      ) : trapsQuery.data?.length ? (
        <div className="feed-list">
          {trapsQuery.data.map((trap) => (
            <BrainTrapCard key={trap.id} trap={trap} />
          ))}
        </div>
      ) : (
        <Empty
          title="No Brain Traps yet"
          text={
            playerLevel >= 5
              ? 'Be the first to drop a wicked puzzle with a MindCoin bounty!'
              : 'Reach Level 5 to craft your own Brain Trap with a coin bounty.'
          }
          action={
            playerLevel >= 5 ? (
              <button className="button primary" onClick={() => setComposerOpen(true)}>
                <Plus size={16} /> Create first trap
              </button>
            ) : undefined
          }
        />
      )}

      {composerOpen && (
        <Modal title="Drop a Brain Trap" onClose={() => setComposerOpen(false)}>
          <form className="form-stack" onSubmit={submitTrap}>
            <div className="seg-tabs trap-seg-tabs">
              {(
                [
                  ['math', 'Math chain'],
                  ['odd', 'Odd one'],
                  ['visual', 'Visual'],
                ] as const
              ).map(([key, label]) => (
                <button
                  type="button"
                  key={key}
                  className={kind === key ? 'active' : ''}
                  onClick={() => setKind(key)}
                >
                  {label}
                </button>
              ))}
            </div>

            <label>
              Title
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Order-of-ops nightmare"
                maxLength={80}
                required
              />
            </label>

            <label>
              Prompt
              <input value={prompt} onChange={(e) => setPrompt(e.target.value)} maxLength={180} />
            </label>

            {kind === 'math' && (
              <>
                <label>
                  Expression
                  <input
                    value={expression}
                    onChange={(e) => setExpression(e.target.value)}
                    required
                  />
                </label>
                <div className="answer-grid">
                  {options.map((opt, idx) => (
                    <label key={idx}>
                      Option {idx + 1} {correctIdx === idx ? '✓' : ''}
                      <input
                        value={opt}
                        onChange={(e) =>
                          setOptions((prev) => prev.map((v, i) => (i === idx ? e.target.value : v)))
                        }
                        required
                      />
                    </label>
                  ))}
                </div>
                <label>
                  Correct option
                  <select
                    value={correctIdx}
                    onChange={(e) => setCorrectIdx(Number(e.target.value))}
                  >
                    {options.map((opt, idx) => (
                      <option key={idx} value={idx}>
                        Option {idx + 1}: {opt || '—'}
                      </option>
                    ))}
                  </select>
                </label>
              </>
            )}

            {kind === 'odd' && (
              <>
                <div className="time-fields">
                  <label>
                    Normal symbol
                    <input
                      value={normalSym}
                      onChange={(e) => setNormalSym(e.target.value.slice(0, 2))}
                    />
                  </label>
                  <label>
                    Odd symbol
                    <input value={oddSym} onChange={(e) => setOddSym(e.target.value.slice(0, 2))} />
                  </label>
                </div>
                <div className="chips">
                  {[3, 4].map((n) => (
                    <button
                      type="button"
                      key={n}
                      className={gridCols === n ? 'active' : ''}
                      onClick={() => {
                        setGridCols(n);
                        setOddIdx(0);
                      }}
                    >
                      {n}×{n}
                    </button>
                  ))}
                </div>
                <p className="muted">Tap the cell where the odd symbol hides:</p>
                <div
                  className="tile-grid odd-grid trap-tile-grid"
                  style={{ gridTemplateColumns: `repeat(${gridCols}, 1fr)` }}
                >
                  {Array.from({ length: gridCols * gridCols }).map((_, idx) => (
                    <button
                      type="button"
                      key={idx}
                      className={'tile ' + (idx === oddIdx ? 'selected' : '')}
                      onClick={() => setOddIdx(idx)}
                    >
                      {idx === oddIdx ? oddSym : normalSym}
                    </button>
                  ))}
                </div>
              </>
            )}

            {kind === 'visual' && (
              <>
                <div className="chips">
                  {[3, 4].map((n) => (
                    <button
                      type="button"
                      key={n}
                      className={gridCols === n ? 'active' : ''}
                      onClick={() => {
                        setGridCols(n);
                        setLitTiles([0, 2]);
                      }}
                    >
                      {n}×{n}
                    </button>
                  ))}
                </div>
                <p className="muted">Tap tiles to mark your secret pattern:</p>
                <div
                  className="tile-grid trap-tile-grid"
                  style={{ gridTemplateColumns: `repeat(${gridCols}, 1fr)` }}
                >
                  {Array.from({ length: gridCols * gridCols }).map((_, idx) => (
                    <button
                      type="button"
                      key={idx}
                      className={'tile ' + (litTiles.includes(idx) ? 'selected' : '')}
                      onClick={() =>
                        setLitTiles((prev) =>
                          prev.includes(idx) ? prev.filter((x) => x !== idx) : [...prev, idx],
                        )
                      }
                    />
                  ))}
                </div>
              </>
            )}

            <div className="time-fields">
              <label>
                Time limit (sec)
                <select
                  value={timeLimitSec}
                  onChange={(e) => setTimeLimitSec(Number(e.target.value))}
                >
                  {[5, 8, 12, 20, 30].map((s) => (
                    <option key={s} value={s}>
                      {s} seconds
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Winner slots
                <select value={maxWinners} onChange={(e) => setMaxWinners(Number(e.target.value))}>
                  {[3, 5, 10].map((n) => (
                    <option key={n} value={n}>
                      First {n}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <label>
              Bounty pool (MindCoins · balance {coins})
              <input
                type="number"
                min={0}
                max={coins}
                step={5}
                value={bountyPool}
                onChange={(e) => setBountyPool(Math.max(0, Number(e.target.value)))}
              />
            </label>

            {error && (
              <p className="error-text" role="alert">
                {error}
              </p>
            )}
            <button className="button primary" type="submit" disabled={createTrap.isPending}>
              {createTrap.isPending ? 'Publishing…' : 'Publish Brain Trap'}
            </button>
          </form>
        </Modal>
      )}
    </section>
  );
}
