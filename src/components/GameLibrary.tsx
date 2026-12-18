import { LockKeyhole, Play } from 'lucide-react';
import { Link } from 'react-router-dom';
import { gameInfo, type GameId } from '../games/catalog';
import { difficultyFor, difficultyName } from '../games/engine';
import { levelFor } from '../state/mock';
import { useStore } from '../state/store';

export function GameRow({ id }: { id: GameId }) {
  const { state } = useStore();
  const game = gameInfo(id);
  const plays = state.wins.filter((result) => result.game === id);
  const best = plays.reduce((score, result) => Math.max(score, result.score), 0);
  const locked = game.level > levelFor(state.xp) && !state.unlockedGames.includes(id);
  const difficulty = difficultyName(difficultyFor(plays.length));
  return (
    <div className="library-row">
      <Link className="library-row-details" to={'/game/' + id}>
        <span className={'library-mark ' + game.tone} aria-hidden="true">{game.glyph}</span>
        <span className="library-row-text">
          <strong>{game.name}</strong>
          <small>{locked ? 'Unlocks at level ' + game.level : difficulty + (best ? ' · Best ' + best + ' pts' : '')}</small>
        </span>
      </Link>
      <Link
        to={locked ? '/game/' + id : '/play?game=' + id}
        className="library-row-action"
        aria-label={locked ? 'Unlock requirements for ' + game.name : 'Play ' + game.name}
      >
        {locked ? <LockKeyhole size={15} /> : <Play size={15} fill="currentColor" />}
      </Link>
    </div>
  );
}
