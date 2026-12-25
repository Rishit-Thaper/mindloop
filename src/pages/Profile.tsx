import { TextLink } from '../components/Action';
import { AvatarPicker } from '../components/AvatarPicker';
import { usernameError } from '../services/repository';
import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { AppLink as Link } from '../navigation/AppNavigation';
import {
  Award,
  Bookmark,
  ChartNoAxesCombined,
  ChevronRight,
  Flame,
  Leaf,
  Settings,
  Share2,
  Zap,
} from 'lucide-react';
import { Avatar, Bar, Coin, Empty, Header, Modal, shareText, SymbolIcon } from '../components/ui';
import { gameInfo } from '../games/catalog';
import { currentStreak, longestStreak } from '../state/economy';
import { achievementList, levelFor, people } from '../state/mock';
import { useStore } from '../state/store';
import type { Post } from '../state/types';
import { shortDate, uid } from '../utils/date';
export function Profile() {
  const { state, update, toast, isRemoteMember, remoteSnapshot } = useStore();
  const { profile } = state;
  const [tab, setTab] = useState('Achievements');
  const [selected, setSelected] = useState<(typeof achievementList)[number]>();
  const [published, setPublished] = useState(false);
  const level = isRemoteMember ? (remoteSnapshot?.progress?.level ?? 1) : levelFor(state.xp);
  const streak = isRemoteMember ? (remoteSnapshot?.progress?.streak ?? 0) : currentStreak(state);
  const redirected = state.decisions.filter((d) => d.action === 'play').length;
  const tabs = ['Achievements', 'Statistics', 'Saved challenges', 'Game history'];
  function publish() {
    if (!selected || !state.achievements.includes(selected.id) || state.preferences.privateProfile)
      return;
    const post: Post = {
      id: uid(),
      author: profile.id,
      title: selected.title,
      caption: 'I unlocked ' + selected.title + ' on MindLoop!',
      tag: 'ACHIEVEMENT UNLOCKED',
      value: '★',
      unit: selected.title,
      tone: state.activeRewards.includes('card') ? 'midnight' : selected.tone,
      likes: 0,
      time: 'Just now',
      comments: [],
    };
    update((s) => ({ ...s, posts: [post, ...s.posts] }));
    toast('Achievement published to Feed');
    setPublished(true);
  }
  return (
    <div className="page">
      <Header
        title="Your profile"
        actions={
          <Link to="/settings" className="icon-button" aria-label="Settings">
            <Settings size={21} />
          </Link>
        }
      />
      <section className="panel profile-card">
        <div
          className={
            'profile-cover ' + (state.activeRewards.includes('profile') ? 'violet' : profile.theme)
          }
        >
          <div className="profile-cover-shape" />
          <span className="pill">
            <Zap size={15} fill="currentColor" /> Level {level}
          </span>
        </div>
        <div className="profile-info">
          <div className="profile-top">
            <Avatar
              src={profile.avatar}
              name={profile.name}
              size={88}
              theme={state.activeRewards.includes('avatar') ? 'prism' : profile.theme}
            />
            <TextLink to="/profile/edit" className="profile-edit-link">
              Edit profile
            </TextLink>
          </div>
          <h2>{profile.name}</h2>
          <p className="muted">@{profile.handle}</p>
          <p>{profile.bio || 'Your journal of small wins.'}</p>
          <div className="inline profile-social">
            <strong>
              {profile.id === 'demo' ? 128 : 0} <span>followers</span>
            </strong>
            <strong>
              {state.followed.length} <span>following</span>
            </strong>
          </div>
          {profile.id === 'demo' && (
            <Link to="/welcome" className="text-action">
              Create your own profile <ChevronRight size={15} />
            </Link>
          )}
        </div>
        <div className="profile-stats">
          <div>
            <strong>{state.wins.length}</strong>
            <small>Challenges</small>
          </div>
          <div>
            <strong>
              {streak} <Flame size={16} />
            </strong>
            <small>Current streak</small>
          </div>
          <div>
            <strong>{longestStreak(state)}</strong>
            <small>Longest streak</small>
          </div>
          <div>
            <strong>{state.xp.toLocaleString()}</strong>
            <small>Total XP</small>
          </div>
          <div>
            <strong>{redirected * 3}m</strong>
            <small>Est. time reclaimed</small>
          </div>
        </div>
      </section>
      <nav className="profile-shortcuts" aria-label="Your practice">
        <Link to="/streak">
          <Flame size={17} /> Streak
        </Link>
        <Link to="/shop">
          <Coin /> {state.coins.toLocaleString()} MindCoins
        </Link>
        <Link to="/progress">
          <Zap size={17} /> Progress
        </Link>
        <Link to="/wellbeing">
          <Leaf size={17} /> Wellbeing
        </Link>
      </nav>
      <div className="seg-tabs shop-tabs">
        {tabs.map((t) => (
          <button key={t} className={tab === t ? 'active' : ''} onClick={() => setTab(t)}>
            {t}
          </button>
        ))}
      </div>
      {tab === 'Achievements' && (
        <div className="achievement-grid">
          {achievementList.map((a) => {
            const earned = state.achievements.includes(a.id);
            return (
              <button
                key={a.id}
                className={'panel block achievement-tile ' + (!earned ? 'locked' : '')}
                onClick={() => {
                  setSelected(a);
                  setPublished(false);
                }}
              >
                <span className={'icon-tile ' + a.tone}>
                  <SymbolIcon name={a.icon} size={25} />
                </span>
                <strong>{a.title}</strong>
                <small>{earned ? 'Earned' : a.description}</small>
              </button>
            );
          })}
        </div>
      )}
      {tab === 'Statistics' && (
        <div className="panel block">
          <div className="section-head">
            <h2>Practice overview</h2>
            <ChartNoAxesCombined size={21} />
          </div>
          <div className="stat-grid">
            <div>
              <strong>
                {state.wins.length
                  ? Math.round(
                      (100 * state.wins.length) / state.wins.reduce((a, w) => a + w.tries, 0),
                    )
                  : 0}
                %
              </strong>
              <small>Accuracy</small>
            </div>
            <div>
              <strong>
                {state.wins.length
                  ? Math.round(
                      state.wins.reduce((a, w) => a + w.elapsed, 0) / state.wins.length / 1000,
                    )
                  : 0}
                s
              </strong>
              <small>Average time</small>
            </div>
          </div>
          <Link className="button primary" to="/performance">
            View performance
          </Link>
        </div>
      )}
      {tab === 'Saved challenges' &&
        (state.savedChallenges.length ? (
          <section className="panel block">
            {state.savedChallenges.map((c) => (
              <div className="data-row" key={c.id}>
                <span className={'icon-tile ' + gameInfo(c.game).tone}>
                  {gameInfo(c.game).glyph}
                </span>
                <Link to={'/play?saved=' + encodeURIComponent(c.id)}>
                  <strong>{gameInfo(c.game).name}</strong>
                  <small>{c.prompt}</small>
                </Link>
                <button
                  className="icon-button"
                  aria-label={'Remove saved ' + gameInfo(c.game).name}
                  onClick={() =>
                    update((s) => ({
                      ...s,
                      savedChallenges: s.savedChallenges.filter((ch) => ch.id !== c.id),
                    }))
                  }
                >
                  <Bookmark size={18} fill="currentColor" />
                </button>
              </div>
            ))}
          </section>
        ) : (
          <Empty
            title="No saved challenges"
            text="Save a game from the Play feed to try it again."
            action={
              <Link className="button soft" to="/play">
                Open Play
              </Link>
            }
          />
        ))}
      {tab === 'Game history' &&
        (state.wins.length ? (
          <section className="panel block">
            {state.wins.map((w) => (
              <Link className="data-row" key={w.id} to={'/game/' + w.game}>
                <span className={'icon-tile ' + gameInfo(w.game).tone}>
                  {gameInfo(w.game).glyph}
                </span>
                <span>
                  <strong>{gameInfo(w.game).name}</strong>
                  <small>
                    {shortDate(w.day)} · {w.mode}
                  </small>
                </span>
                <b>{w.score} pts</b>
              </Link>
            ))}
          </section>
        ) : (
          <Empty
            title="No games played yet"
            action={
              <Link className="button soft" to="/play">
                Play a challenge
              </Link>
            }
          />
        ))}
      {selected && (
        <Modal title={selected.title} onClose={() => setSelected(undefined)}>
          <div className="celebration">
            <span className={'icon-tile ' + selected.tone}>
              <SymbolIcon name={selected.icon} size={35} />
            </span>
            <p>{selected.description}</p>
            {state.achievements.includes(selected.id) && (
              <div className="wrap-actions">
                <button
                  className="button soft"
                  onClick={() =>
                    void shareText('I unlocked ' + selected.title + ' on MindLoop!', toast)
                  }
                >
                  <Share2 size={16} /> Share
                </button>
                {published ? (
                  <Link to="/feed" className="button primary">
                    View feed
                  </Link>
                ) : state.preferences.privateProfile ? (
                  <Link className="button soft" to="/settings">
                    Manage profile privacy
                  </Link>
                ) : (
                  <button className="button primary" onClick={publish}>
                    Publish to feed
                  </button>
                )}
              </div>
            )}
          </div>
        </Modal>
      )}
    </div>
  );
}
const avatarThemes: Record<string, string> = {
  mint: 'Plain',
  violet: 'Outline',
  rose: 'Dotted',
  blue: 'Dashed',
  gold: 'Double',
  prism: 'Orbit',
};
export function EditProfile() {
  const { state, update, toast } = useStore();
  const [draft, setDraft] = useState(state.profile);
  const [error, setError] = useState('');
  return (
    <div className="page narrow">
      <Header title="Edit profile" back="/profile" />
      <form
        className="panel block form-stack"
        onSubmit={(e) => {
          e.preventDefault();
          if (!draft.name.trim() || !draft.handle.trim()) return;
          const issue = usernameError(draft.handle, state.profile.id);
          if (issue) {
            setError(issue);
            return;
          }
          update((s) => ({
            ...s,
            profile: { ...draft, name: draft.name.trim(), handle: draft.handle.trim() },
          }));
          toast('Profile updated');
        }}
      >
        <div className="inline">
          <Avatar src={draft.avatar} name={draft.name} size={65} theme={draft.theme} />
          <strong>Profile photo</strong>
        </div>
        <AvatarPicker value={draft.avatar} onChange={(avatar) => setDraft({ ...draft, avatar })} />
        <label>
          Display name
          <input
            value={draft.name}
            onChange={(e) => setDraft({ ...draft, name: e.target.value })}
            required
            maxLength={40}
          />
        </label>
        <label>
          Username
          <input
            value={draft.handle}
            onChange={(e) => {
              setError('');
              setDraft({
                ...draft,
                handle: e.target.value.toLowerCase().replace(/[^a-z0-9_.]/g, ''),
              });
            }}
            required
            pattern="[a-z0-9_.]{2,24}"
            maxLength={24}
          />
        </label>
        <label>
          Bio
          <textarea
            value={draft.bio}
            onChange={(e) => setDraft({ ...draft, bio: e.target.value })}
            maxLength={150}
            rows={3}
          />
        </label>
        <fieldset>
          <legend>Avatar theme</legend>
          <div className="chips">
            {[
              'mint',
              'violet',
              'rose',
              'blue',
              'gold',
              ...(state.activeRewards.includes('avatar') ? ['prism'] : []),
            ].map((t) => (
              <button
                type="button"
                className={draft.theme === t ? 'active' : ''}
                key={t}
                aria-pressed={draft.theme === t}
                onClick={() => setDraft({ ...draft, theme: t })}
              >
                {avatarThemes[t]}
              </button>
            ))}
          </div>
        </fieldset>
        {error && (
          <p className="error-text" role="alert">
            {error}
          </p>
        )}
        <button className="button primary" type="submit">
          Save changes
        </button>
      </form>
    </div>
  );
}
export function PublicProfile() {
  const { id } = useParams(),
    { state, update } = useStore();
  const person = people.find((p) => p.id === id);
  if (!person)
    return (
      <div className="page narrow">
        <Header title="Player profile" back="/feed" />
        <Empty title="Player unavailable" />
      </div>
    );
  const following = state.followed.includes(person.id);
  return (
    <div className="page narrow">
      <Header title={person.name} back="/feed" />
      <section className="panel profile-card">
        <div className={'profile-cover ' + person.tone}>
          <span className="pill">
            <Zap size={16} /> Level {person.level}
          </span>
        </div>
        <div className="profile-info">
          <div className="profile-top">
            <Avatar src={person.avatar} name={person.name} size={88} />
            <button
              className={'button ' + (following ? 'soft' : 'primary')}
              onClick={() =>
                update((s) => ({
                  ...s,
                  followed: following
                    ? s.followed.filter((id) => id !== person.id)
                    : [...s.followed, person.id],
                }))
              }
            >
              {following ? 'Unfollow' : 'Follow'}
            </button>
          </div>
          <h2>{person.name}</h2>
          <p className="muted">@{person.handle}</p>
          <p>{person.bio}</p>
          <div className="inline profile-social">
            <strong>
              {person.followers + Number(following)} <span>followers</span>
            </strong>
            <strong>
              {Math.floor(person.followers * 0.4)} <span>following</span>
            </strong>
          </div>
        </div>
        <div className="profile-stats">
          <div>
            <strong>{person.level * 8}</strong>
            <small>Challenges</small>
          </div>
          <div>
            <strong>{person.level * 240}</strong>
            <small>XP</small>
          </div>
          <div>
            <strong>{person.score}</strong>
            <small>Daily points</small>
          </div>
        </div>
      </section>
      <section className="panel block">
        <div className="section-head">
          <h2>Latest achievement</h2>
          <Award size={20} />
        </div>
        <div className="data-row">
          <span className={'icon-tile ' + person.tone}>
            <SymbolIcon name={person.icon} />
          </span>
          <span>
            <strong>{person.badge}</strong>
            <small>Recently earned</small>
          </span>
        </div>
        <Bar value={(person.level / 20) * 100} label="Progression" />
      </section>
    </div>
  );
}
