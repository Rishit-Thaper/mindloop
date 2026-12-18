import { useState } from 'react';
import { Play, Search, SlidersHorizontal } from 'lucide-react';
import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import { GameRow } from '../components/GameLibrary';
import { Empty, Modal } from '../components/ui';
import { categories, games, type Category } from '../games/catalog';
import { favoriteCategories, levelFor } from '../state/mock';
import { useStore } from '../state/store';

export function Home() {
  const { state, update } = useStore();
  const picks = favoriteCategories(state);
  const [category, setCategory] = useState<Category | null>(null);
  const [draft, setDraft] = useState<Category[] | null>(null);
  const activeCategory = category && picks.includes(category) ? category : null;
  const selected = activeCategory ? [activeCategory] : picks;
  const visible = games.filter((game) => selected.includes(game.category));
  const isPlayable = (game: typeof games[number]) =>
    game.level <= levelFor(state.xp) || state.unlockedGames.includes(game.id);
  const last = state.wins[0]?.game;
  const featured = activeCategory ? undefined :
    visible.find((game) => game.id === last && isPlayable(game)) ??
    visible.find((game) => game.category === picks[0] && isPlayable(game)) ??
    visible.find(isPlayable);

  function saveCategories() {
    if (!draft?.length) return;
    update((current) => ({ ...current, favoriteCategories: draft }));
    setCategory(null);
    setDraft(null);
  }

  return (
    <div className="page library-page">
      <header className="library-heading">
        <div>
          <h1>Your games</h1>
          <p>{picks.length} {picks.length === 1 ? 'category' : 'categories'} · {games.filter((game) => picks.includes(game.category)).length} games</p>
        </div>
        <div className="library-actions">
          <Link to="/explore" className="icon-button" aria-label="Search all games"><Search size={21} /></Link>
          <button className="icon-button" aria-label="Choose game categories" onClick={() => setDraft([...picks])}><SlidersHorizontal size={20} /></button>
        </div>
      </header>

      <div className="library-filters" role="group" aria-label="Filter your games">
        <button aria-pressed={!activeCategory} onClick={() => setCategory(null)}>All picks</button>
        {picks.map((pick) => (
          <button key={pick} aria-pressed={activeCategory === pick} onClick={() => setCategory(pick)}>{pick}</button>
        ))}
      </div>

      {featured && (
        <motion.div className="library-feature-wrap" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.22 }}>
          <Link to={'/play?game=' + featured.id} className="library-feature" aria-label={'Play '+featured.name}>
            <span className="feature-shape" aria-hidden="true">{featured.glyph}</span>
            <span className="feature-copy">
              <small>{featured.id === last ? featured.category+' · Play again' : featured.category}</small>
              <strong>{featured.name}</strong>
            </span>
            <span className="feature-play" aria-hidden="true"><Play size={17} fill="currentColor" /></span>
          </Link>
        </motion.div>
      )}

      <div className="library-sections">
        {selected.map((group) => {
          const entries = visible.filter((game) => game.category === group && game.id !== featured?.id);
          if (!entries.length) return null;
          return (
            <section key={group} className="library-section">
              <h2>{group}</h2>
              <div className="library-rows">{entries.map((game) => <GameRow key={game.id} id={game.id} />)}</div>
            </section>
          );
        })}
      </div>

      {!visible.length && <Empty title="Pick a category to get started" action={<button className="button primary" onClick={() => setDraft([...picks])}>Choose categories</button>} />}

      {draft && (
        <Modal title="Choose your categories" onClose={() => setDraft(null)}>
          <div className="library-filters category-picker" role="group" aria-label="Game categories">
            {categories.map((choice) => (
              <button
                key={choice}
                aria-pressed={draft.includes(choice)}
                onClick={() => setDraft((current) => current?.includes(choice)
                  ? current.filter((value) => value !== choice)
                  : [...(current ?? []), choice])}
              >
                {choice}
              </button>
            ))}
          </div>
          <div className="modal-actions">
            <button className="button primary" onClick={saveCategories} disabled={!draft.length}>Save categories</button>
          </div>
        </Modal>
      )}
    </div>
  );
}
