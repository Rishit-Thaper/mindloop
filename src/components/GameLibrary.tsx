import { LockKeyhole, Play } from 'lucide-react';
import { AppLink as Link } from '../navigation/AppNavigation';
import { gameInfo, type GameId } from '../games/catalog';
import { difficultyFor, difficultyName } from '../games/engine';
import { canPlayGame, levelFor } from '../state/mock';
import { useStore } from '../state/store';
import { LibraryArt } from './LibraryArt';

export function GameCard({ id }: { id: GameId }) {
  const { state, access, isRemoteMember, remoteSnapshot } = useStore();
  const game = gameInfo(id);
  const plays = state.wins.filter((result) => result.game === id);
  const best = plays.reduce((score, result) => Math.max(score, result.score), 0);
  const locked = !canPlayGame(state, game);
  const playerLevel = isRemoteMember ? (remoteSnapshot?.progress?.level ?? 1) : levelFor(state.xp);
  const difficulty = difficultyName(difficultyFor(plays.length, playerLevel));
  const detail =
    access === 'guest'
      ? 'Practice'
      : locked
        ? 'Unlocks at level ' + game.level
        : difficulty + (best ? ' · Best ' + best + ' pts' : '');
  return (
    <article className="library-card">
      <Link className="library-card-details" to={'/game/' + id}>
        <div className="library-card-art">
          <LibraryArt art={id} />
        </div>
        <div className="library-card-copy">
          <h3>{game.name}</h3>
          <p>{detail}</p>
        </div>
      </Link>
      <Link
        to={locked ? '/game/' + id : '/play?game=' + id}
        className="library-card-action"
        aria-label={locked ? 'Unlock requirements for ' + game.name : 'Play ' + game.name}
      >
        {locked ? <LockKeyhole size={15} /> : <Play size={15} fill="currentColor" />}
      </Link>
    </article>
  );
}
