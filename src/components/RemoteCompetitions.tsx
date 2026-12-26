import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Check, Gamepad2, LockKeyhole, RefreshCw, Search, Swords, Trophy, X } from 'lucide-react';
import { Avatar, Coin, Empty, Header } from './ui';
import { gameInfo, type GameId } from '../games/catalog';
import { difficultyFor, difficultyName, questionSizeClass, type Difficulty } from '../games/engine';
import { ApiError, type ApiCompetition, type PublicPlayer } from '../services/api';
import {
  useCompetitionActionMutation,
  useCompetitionQuery,
  useCompetitionsQuery,
  useCreateStakeMutation,
  useQueueDuelMutation,
  useSearchPlayersQuery,
  useSubmitRoundMutation,
} from '../services/queries';
import { playSound } from '../services/sound';
import { avatarSrcForSlug } from '../state/avatars';
import { useStore } from '../state/store';
import { RaceRooms } from './RaceRooms';

const ALL_GAMES: GameId[] = [
  'math',
  'visual',
  'pattern',
  'color',
  'recall',
  'odd',
  'match',
  'logic',
  'reaction',
  'word',
  'trivia',
  'advanced',
];

function stakeCapForLevel(level: number) {
  if (level < 3) return 0;
  if (level < 5) return 25;
  if (level < 12) return 100;
  return 1_073_741_823;
}

function formatCountdown(targetIso: string | null, now: number) {
  if (!targetIso) return 0;
  return Math.max(0, Math.ceil((new Date(targetIso).getTime() - now) / 1000));
}

function RoomView({
  room,
  myId,
  onBack,
}: {
  room: ApiCompetition;
  myId: string;
  onBack: () => void;
}) {
  const { toast, state } = useStore();
  const submitRound = useSubmitRoundMutation();
  const action = useCompetitionActionMutation();
  const [now, setNow] = useState(() => Date.now());
  const [submitError, setSubmitError] = useState('');
  const playedStartSound = useState(() => ({ done: false }))[0];

  const round = room.round;
  const opensIn = formatCountdown(round?.opensAt ?? room.startsAt, now);
  const waitingForOpen = Boolean(round && !round.question && round.score === null && opensIn > 0);
  const me = room.players.find((player) => player.id === myId);
  const opponent = room.players.find((player) => player.id !== myId);

  useEffect(() => {
    if (round?.question && !playedStartSound.done) {
      playedStartSound.done = true;
      playSound('duelStart', state.preferences.sound);
    }
  }, [round?.question, playedStartSound, state.preferences.sound]);

  useEffect(() => {
    if (!waitingForOpen && room.status !== 'active' && room.status !== 'waiting') return;
    const timer = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(timer);
  }, [waitingForOpen, room.status]);

  async function pickOption(option: string) {
    if (!round || submitRound.isPending) return;
    setSubmitError('');
    try {
      const result = await submitRound.mutateAsync({ roundId: round.id, answer: option });
      playSound(result.correct ? 'correct' : 'wrong', state.preferences.sound);
      toast(result.correct ? `Locked in · ${result.score} pts` : 'Answer submitted');
    } catch (err) {
      setSubmitError(err instanceof ApiError ? err.message : 'Could not submit answer.');
    }
  }

  async function runAction(kind: 'accept' | 'cancel' | 'refresh') {
    setSubmitError('');
    try {
      await action.mutateAsync({ id: room.id, action: kind });
    } catch (err) {
      setSubmitError(err instanceof ApiError ? err.message : 'Action failed.');
    }
  }

  const info = gameInfo(room.game);
  const won = room.winnerId === myId;
  const tied = room.status === 'finished' && room.winnerId === null;

  return (
    <section className="panel block duel-card">
      <div className="section-head">
        <div>
          <h2>{room.kind === 'duel' ? 'Brain Duel' : `Stake Challenge · ${room.stake} coins`}</h2>
          <small className="muted">
            {info.name} · {difficultyName(room.difficulty)} · {room.status}
          </small>
        </div>
        <button className="button soft compact" onClick={onBack}>
          All rooms
        </button>
      </div>

      <div className="versus">
        <div>
          <Avatar
            src={avatarSrcForSlug(me?.avatar ?? 'orbit')}
            name={me?.username ?? 'You'}
            size={60}
          />
          <strong>@{me?.username ?? 'you'}</strong>
          <small>{me?.submitted ? `${me.score ?? '…'} pts` : 'Playing'}</small>
        </div>
        <span className="icon-tile violet">
          <Swords size={24} />
        </span>
        <div>
          {opponent ? (
            <>
              <Avatar src={avatarSrcForSlug(opponent.avatar)} name={opponent.username} size={60} />
              <strong>@{opponent.username}</strong>
              <small>{opponent.submitted ? `${opponent.score ?? '…'} pts` : 'Waiting'}</small>
            </>
          ) : (
            <>
              <span className="avatar unknown-avatar">?</span>
              <strong>Matching…</strong>
              <small>Open slot</small>
            </>
          )}
        </div>
      </div>

      {room.status === 'waiting' && (
        <div className="celebration" role="status">
          <span className="spinner" />
          <p>Waiting for another player at {difficultyName(room.difficulty)} difficulty…</p>
          <button
            className="button soft"
            disabled={action.isPending}
            onClick={() => void runAction('cancel')}
          >
            Cancel queue
          </button>
        </div>
      )}

      {room.status === 'invited' && (
        <div className="celebration">
          {me?.submitted ? (
            <>
              <p>Challenge sent! Waiting for @{opponent?.username} to accept or decline.</p>
              <button
                className="button soft"
                disabled={action.isPending}
                onClick={() => void runAction('cancel')}
              >
                Cancel &amp; refund stake
              </button>
            </>
          ) : (
            <>
              <p>
                Match {room.stake} MindCoins to challenge @{opponent?.username}’s score (
                {opponent?.score ?? 0} pts).
              </p>
              <div className="wrap-actions">
                <button
                  className="button primary"
                  disabled={action.isPending}
                  onClick={() => void runAction('accept')}
                >
                  <Check size={16} /> Accept &amp; play
                </button>
                <button
                  className="button soft"
                  disabled={action.isPending}
                  onClick={() => void runAction('cancel')}
                >
                  <X size={16} /> Decline
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {waitingForOpen && (
        <div className="celebration" role="status">
          <strong className="countdown">{opensIn}</strong>
          <p>Get ready — both players see the same question.</p>
        </div>
      )}

      {round?.question && round.score === null && (
        <div className="game-body">
          <span className="game-prompt">{round.question.prompt}</span>
          <div
            className={'question ' + questionSizeClass(round.question.game, round.question.display)}
            style={round.question.ink ? { color: round.question.ink } : undefined}
          >
            {round.question.display}
          </div>
          <div className="answer-grid">
            {(round.question.options ?? []).map((option) => (
              <button
                key={option}
                className="answer"
                disabled={submitRound.isPending}
                onClick={() => void pickOption(option)}
              >
                {option}
              </button>
            ))}
          </div>
          {submitRound.isPending && <small className="muted">Verifying answer on server…</small>}
        </div>
      )}

      {round && round.score !== null && room.status !== 'finished' && (
        <div className="celebration" role="status">
          <Check size={28} />
          <p>
            You scored <strong>{round.score} pts</strong> ({round.correct ? 'Correct' : 'Incorrect'}
            ). Waiting for your opponent…
          </p>
          {!round.correct && round.correctAnswer !== undefined && round.correctAnswer !== null && (
            <span className="pill">Correct answer: {String(round.correctAnswer)}</span>
          )}
          <button
            className="button soft compact"
            disabled={action.isPending}
            onClick={() => void runAction('refresh')}
          >
            <RefreshCw size={14} /> Refresh
          </button>
        </div>
      )}

      {(room.status === 'finished' || room.status === 'cancelled' || room.status === 'expired') && (
        <div className="celebration">
          <span className={'icon-tile ' + (won ? 'gold' : 'violet')}>
            <Trophy size={30} />
          </span>
          <h2>
            {room.status === 'finished'
              ? won
                ? 'You won!'
                : tied
                  ? 'It’s a draw'
                  : 'Opponent won'
              : room.status === 'cancelled'
                ? 'Challenge cancelled'
                : 'Challenge expired'}
          </h2>
          {won && (
            <span className="pill">
              <Coin /> +{room.kind === 'duel' ? 20 : room.stake * 2} MindCoins
            </span>
          )}
          {(tied || room.status !== 'finished') && room.kind === 'stake' && (
            <small className="muted">Held MindCoins are automatically refunded.</small>
          )}
        </div>
      )}

      {submitError && (
        <p className="error-text" role="alert">
          {submitError}
        </p>
      )}
    </section>
  );
}

export function RemoteCompetitions() {
  const { remoteSnapshot, toast } = useStore();
  const [query, setQuery] = useSearchParams();
  const selectedId = query.get('room') ?? undefined;
  const presetTab =
    query.get('tab') === 'stake' ? 'stake' : query.get('tab') === 'rooms' ? 'rooms' : 'duel';
  const presetOpponent = query.get('opponent') ?? '';

  const [tab, setTab] = useState<'duel' | 'stake' | 'rooms'>(presetTab);
  const [game, setGame] = useState<GameId>('math');
  const playerLevel = remoteSnapshot?.progress?.level ?? 1;
  const [difficulty, setDifficulty] = useState<Difficulty>(() => difficultyFor(0, playerLevel));
  const [searchTerm, setSearchTerm] = useState(presetOpponent);
  const [pickedPlayer, setPickedPlayer] = useState<PublicPlayer | null>(null);
  const [stakeAmount, setStakeAmount] = useState(10);
  const [formError, setFormError] = useState('');

  const myId = remoteSnapshot?.profile?.id ?? '';
  const coins = remoteSnapshot?.progress?.coins ?? 0;
  const stakeCap = stakeCapForLevel(playerLevel);
  const maxAllowedStake = Math.min(coins, stakeCap);

  const rooms = useCompetitionsQuery(true);
  const activeRoom = useCompetitionQuery(selectedId, Boolean(selectedId));
  const playerSearch = useSearchPlayersQuery(searchTerm, tab === 'stake');
  const queueDuel = useQueueDuelMutation();
  const createStake = useCreateStakeMutation();

  useEffect(() => {
    if (presetOpponent && playerSearch.data?.length) {
      const exact = playerSearch.data.find(
        (p) => p.username.toLowerCase() === presetOpponent.toLowerCase(),
      );
      if (exact) setPickedPlayer(exact);
    }
  }, [presetOpponent, playerSearch.data]);

  async function startDuel() {
    setFormError('');
    try {
      const room = await queueDuel.mutateAsync({
        game,
        difficulty,
        requestId: crypto.randomUUID(),
      });
      setQuery({ room: room.id }, { replace: true });
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Could not join duel queue.');
    }
  }

  async function sendStake() {
    if (!pickedPlayer) return;
    setFormError('');
    try {
      const room = await createStake.mutateAsync({
        username: pickedPlayer.username,
        game,
        difficulty,
        stake: stakeAmount,
        requestId: crypto.randomUUID(),
      });
      toast('Complete your round to send the challenge');
      setQuery({ room: room.id }, { replace: true });
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Could not create stake challenge.');
    }
  }

  return (
    <div className="page narrow">
      <Header
        title="Duel & Stakes"
        sub="Live server-verified matches"
        back="/leaderboard"
        actions={
          <span className="top-chip balance-chip">
            <Coin size={18} /> <strong>{coins.toLocaleString()}</strong>
          </span>
        }
      />

      {selectedId && activeRoom.data ? (
        <RoomView
          room={activeRoom.data}
          myId={myId}
          onBack={() => setQuery({}, { replace: true })}
        />
      ) : (
        <>
          <div className="seg-tabs">
            <button className={tab === 'duel' ? 'active' : ''} onClick={() => setTab('duel')}>
              Brain Duel
            </button>
            <button className={tab === 'stake' ? 'active' : ''} onClick={() => setTab('stake')}>
              Stake Challenge
            </button>
            <button className={tab === 'rooms' ? 'active' : ''} onClick={() => setTab('rooms')}>
              Rooms (30)
            </button>
          </div>

          {tab === 'rooms' ? (
            <RaceRooms />
          ) : (
            <>
              <section className="panel block form-stack">
                <label>
                  Game
                  <select value={game} onChange={(e) => setGame(e.target.value as GameId)}>
                    {ALL_GAMES.map((id) => (
                      <option key={id} value={id}>
                        {gameInfo(id).name}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Difficulty
                  <select
                    value={difficulty}
                    onChange={(e) => setDifficulty(Number(e.target.value) as Difficulty)}
                  >
                    {[1, 2, 3].map((level) => (
                      <option key={level} value={level}>
                        {difficultyName(level as Difficulty)}
                      </option>
                    ))}
                  </select>
                </label>

                {tab === 'duel' ? (
                  playerLevel < 2 ? (
                    <div className="celebration">
                      <LockKeyhole size={26} />
                      <strong>Unlocks at Level 2</strong>
                      <small className="muted">
                        Play a few rounds to unlock free live Brain Duels (+20 MindCoins per win).
                      </small>
                    </div>
                  ) : (
                    <button
                      className="button primary"
                      disabled={queueDuel.isPending}
                      onClick={() => void startDuel()}
                    >
                      <Gamepad2 size={18} /> {queueDuel.isPending ? 'Matching…' : 'Find opponent'}
                    </button>
                  )
                ) : playerLevel < 3 ? (
                  <div className="celebration">
                    <LockKeyhole size={26} />
                    <strong>Unlocks at Level 3</strong>
                    <small className="muted">
                      Stake up to 25 MindCoins at Level 3, 100 at Level 5, and unlimited at Level
                      12.
                    </small>
                  </div>
                ) : (
                  <>
                    <label>
                      Search opponent
                      <input
                        autoCapitalize="none"
                        spellCheck={false}
                        value={searchTerm}
                        placeholder="Search by username or name"
                        onChange={(e) => {
                          setSearchTerm(e.target.value);
                          setPickedPlayer(null);
                          setFormError('');
                        }}
                      />
                    </label>

                    <div className="player-pick-list" role="listbox" aria-label="Choose opponent">
                      {playerSearch.isFetching ? (
                        <small className="muted">Searching players…</small>
                      ) : playerSearch.data?.length ? (
                        playerSearch.data.map((player) => {
                          const active = pickedPlayer?.id === player.id;
                          return (
                            <button
                              key={player.id}
                              type="button"
                              role="option"
                              aria-selected={active}
                              className={'data-row player-pick-row ' + (active ? 'selected' : '')}
                              onClick={() => setPickedPlayer(player)}
                            >
                              <Avatar
                                src={avatarSrcForSlug(player.avatar)}
                                name={player.display_name}
                                size={34}
                              />
                              <span>
                                <strong>{player.display_name}</strong>
                                <small>
                                  @{player.username}
                                  {player.level ? ` · Lv ${player.level}` : ''}
                                </small>
                              </span>
                              {active && <Check size={16} />}
                            </button>
                          );
                        })
                      ) : (
                        <div className="data-row">
                          <Search size={16} />
                          <small className="muted">No discoverable players found.</small>
                        </div>
                      )}
                    </div>

                    <label>
                      MindCoin stake{' '}
                      <small className="muted">
                        (
                        {stakeCap >= 1_000_000
                          ? 'Unlimited cap'
                          : `Max ${stakeCap} at Lv ${playerLevel}`}
                        )
                      </small>
                      <input
                        type="number"
                        min={1}
                        max={Math.max(1, maxAllowedStake)}
                        value={stakeAmount}
                        onChange={(e) => setStakeAmount(Math.max(1, Number(e.target.value) || 1))}
                      />
                    </label>
                    <button
                      className="button primary"
                      disabled={
                        !pickedPlayer ||
                        createStake.isPending ||
                        stakeAmount > coins ||
                        stakeAmount > stakeCap
                      }
                      onClick={() => void sendStake()}
                    >
                      <Coin />{' '}
                      {createStake.isPending ? 'Creating…' : `Stake ${stakeAmount} MindCoins`}
                    </button>
                  </>
                )}

                {formError && (
                  <p className="error-text" role="alert">
                    {formError}
                  </p>
                )}
              </section>

              <section className="panel block">
                <h2>Your rooms</h2>
                {rooms.data?.length ? (
                  rooms.data.map((room) => (
                    <button
                      key={room.id}
                      className="data-row"
                      onClick={() => setQuery({ room: room.id }, { replace: true })}
                    >
                      <span className="icon-tile violet">
                        <Swords size={18} />
                      </span>
                      <span>
                        <strong>
                          {gameInfo(room.game).name} ·{' '}
                          {room.kind === 'duel' ? 'Duel' : `${room.stake} coins`}
                        </strong>
                        <small>{room.status}</small>
                      </span>
                      <b>Open</b>
                    </button>
                  ))
                ) : (
                  <Empty
                    title="No active challenges"
                    text="Queue a Brain Duel or challenge a friend with MindCoins."
                  />
                )}
              </section>
            </>
          )}
        </>
      )}
    </div>
  );
}
