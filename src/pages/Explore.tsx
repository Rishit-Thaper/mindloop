import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { AppLink as Link } from '../navigation/AppNavigation';
import { LockKeyhole, Play, Search, Zap } from 'lucide-react';
import { categories, categoryPath, games } from '../games/catalog';
import { difficultyFor, difficultyName } from '../games/engine';
import { Bar, Empty, Header } from '../components/ui';
import { canPlayGame, levelFor } from '../state/mock';
import { useStore } from '../state/store';
import { GameCard } from '../components/GameLibrary';
import { LibraryArt } from '../components/LibraryArt';

export function Explore() {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('All');
  const search = query.trim().toLowerCase();
  const visible = games.filter(
    (game) =>
      (category === 'All' || game.category === category) &&
      (game.name + ' ' + game.category).toLowerCase().includes(search),
  );
  return (
    <div className="page library-page">
      <Header title="All games" back="/home" />
      <div className="search-box">
        <Search size={20} />
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search games and categories"
          aria-label="Search games and categories"
        />
        {query && (
          <button className="text-action" type="button" onClick={() => setQuery('')}>
            Clear
          </button>
        )}
      </div>
      <div className="library-filters" role="group" aria-label="Filter the game catalog">
        {['All', ...categories].map((choice) => (
          <button
            key={choice}
            aria-pressed={category === choice}
            onClick={() => setCategory(choice)}
          >
            {choice}
          </button>
        ))}
      </div>
      {visible.length ? (
        <div className="library-card-grid">
          {visible.map((game) => (
            <GameCard key={game.id} id={game.id} />
          ))}
        </div>
      ) : (
        <Empty
          title="No matching games"
          action={
            <button
              className="button soft"
              onClick={() => {
                setQuery('');
                setCategory('All');
              }}
            >
              Clear filters
            </button>
          }
        />
      )}
    </div>
  );
}

export function CategoryLibrary() {
  const { slug } = useParams();
  const category = categories.find((choice) => categoryPath(choice) === '/category/' + slug);
  if (!category)
    return (
      <div className="page">
        <Header title="Category unavailable" back="/home" />
        <Empty title="This category doesn’t exist" />
      </div>
    );
  const entries = games.filter((game) => game.category === category);
  return (
    <div className="page library-page">
      <Header
        title={category}
        sub={entries.length + (entries.length === 1 ? ' game' : ' games')}
        back="/home"
      />
      <div className="library-detail-art">
        <LibraryArt art={category} />
      </div>
      <div className="library-card-grid">
        {entries.map((game) => (
          <GameCard key={game.id} id={game.id} />
        ))}
      </div>
    </div>
  );
}

export function GameDetails() {
  const { id } = useParams();
  const { state, access, isRemoteMember, remoteSnapshot } = useStore();
  const guest = access === 'guest';
  const info = games.find((game) => game.id === id);
  if (!info)
    return (
      <div className="page">
        <Header title="Game unavailable" back="/explore" />
        <Empty title="This game doesn’t exist" />
      </div>
    );
  const wins = state.wins.filter((win) => win.game === info.id);
  const playerLevel = isRemoteMember ? (remoteSnapshot?.progress?.level ?? 1) : levelFor(state.xp);
  const difficulty = difficultyFor(wins.length, playerLevel);
  const locked = !canPlayGame(state, info);
  const best = wins.reduce((score, win) => Math.max(score, win.score), 0);
  const nextTier = wins.length < 4 ? 4 : 12;
  const mastery =
    wins.length >= 12
      ? 100
      : wins.length < 4
        ? (wins.length / 4) * 100
        : ((wins.length - 4) / 8) * 100;
  return (
    <div className="page narrow">
      <Header title={info.name} sub={info.category} back={categoryPath(info.category)} />
      <section className="panel game-details">
        <div className="library-detail-art">
          <LibraryArt art={info.id} />
        </div>
        <div className="block">
          <p>{info.description}</p>
          {!guest && (
            <div className="stat-grid">
              <div>
                <strong>{difficultyName(difficulty)}</strong>
                <small>Current difficulty</small>
              </div>
              <div>
                <strong>{best || '—'}</strong>
                <small>Personal best</small>
              </div>
              <div>
                <strong>{wins.length}</strong>
                <small>Completed</small>
              </div>
            </div>
          )}
          {locked ? (
            <div className="empty">
              <LockKeyhole size={25} />
              <h3>Unlocks at Level {info.level}</h3>
              <Link to="/progress" className="button soft">
                View progression
              </Link>
            </div>
          ) : (
            <Link to={'/play?game=' + id} className="button primary">
              <Play size={17} fill="currentColor" /> Play now
            </Link>
          )}
        </div>
      </section>
      {!guest && (
        <section className="panel block">
          <div className="section-head">
            <h2>Game progression</h2>
            <Zap size={19} />
          </div>
          <p>
            {wins.length >= 12
              ? 'Hard difficulty unlocked.'
              : 'Complete ' +
                (nextTier - wins.length) +
                ' more to unlock ' +
                (nextTier === 4 ? 'Medium' : 'Hard') +
                '.'}
          </p>
          <Bar value={mastery} label="Game mastery" />
        </section>
      )}
    </div>
  );
}
