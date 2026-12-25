import { useState } from 'react';
import { AppLink as Link } from '../navigation/AppNavigation';
import { Bookmark, Heart, MessageCircle, MoreHorizontal, Send } from 'lucide-react';
import { Avatar, Empty, Header, Modal, shareText, SymbolIcon } from '../components/ui';
import { feed, people } from '../state/mock';
import { useStore } from '../state/store';
import type { Post } from '../state/types';
function Activity() {
  return (
    <section className="friend-activity" aria-label="Friend activity">
      <h2>Friend activity</h2>
      <div className="activity-list">
        {people.slice(0, 5).map((person) => (
          <Link
            className="activity-person"
            key={person.id}
            to={'/user/' + person.id}
            aria-label={person.name + ', ' + person.badge}
          >
            <Avatar src={person.avatar} name={person.name} size={47} />
            <strong>{person.name.split(' ')[0]}</strong>
            <small>{person.badge}</small>
          </Link>
        ))}
      </div>
    </section>
  );
}
function PostCard({ post }: { post: Post }) {
  const { state, update, toast } = useStore();
  const [comments, setComments] = useState(false);
  const [menu, setMenu] = useState(false);
  const [draft, setDraft] = useState('');
  const own = post.author === state.profile.id;
  const person = own ? state.profile : (people.find((p) => p.id === post.author) ?? people[0]);
  const profile = own ? '/profile' : '/user/' + person.id;
  const liked = state.liked.includes(post.id),
    saved = state.savedPosts.includes(post.id),
    followed = state.followed.includes(person.id);
  const chat = [...post.comments, ...(state.comments[post.id] ?? [])];
  const toggle = (key: 'liked' | 'savedPosts') =>
    update((s) => ({
      ...s,
      [key]: s[key].includes(post.id) ? s[key].filter((i) => i !== post.id) : [...s[key], post.id],
    }));
  return (
    <article className="post panel" id={post.id}>
      <header className="post-heading">
        <Link to={profile}>
          <Avatar src={person.avatar} name={person.name} />
          <span>
            <strong>{person.name}</strong>
            <small>
              @{person.handle} <i>·</i> {post.time}
            </small>
          </span>
        </Link>
        <button className="icon-button" aria-label="Post options" onClick={() => setMenu(true)}>
          <MoreHorizontal size={21} />
        </button>
      </header>
      <p className="post-copy">{post.caption}</p>
      <div className={'achievement-art ' + post.tone + (post.id === 'p1' ? ' flame-art' : '')}>
        <div className="art-text">
          <span>{post.tag}</span>
          <strong>{post.value}</strong>
          <b>{post.unit}</b>
        </div>
        {post.id !== 'p1' && (
          <div className="art-glyph">
            <SymbolIcon
              name={
                post.tone === 'rose'
                  ? 'brain'
                  : post.tone === 'mint'
                    ? 'target'
                    : post.tone === 'blue'
                      ? 'clock'
                      : 'trophy'
              }
              size={85}
            />
          </div>
        )}
      </div>
      <div className="post-actions">
        <button
          className={liked ? 'liked' : ''}
          aria-label={liked ? 'Unlike post' : 'Like post'}
          aria-pressed={liked}
          onClick={() => toggle('liked')}
        >
          <Heart size={21} fill={liked ? 'currentColor' : 'none'} />
          <span>{post.likes + Number(liked)}</span>
        </button>
        <button aria-label="View comments" onClick={() => setComments(true)}>
          <MessageCircle size={20} />
          <span>{chat.length}</span>
        </button>
        <button
          aria-label="Share post"
          onClick={() =>
            void shareText(
              person.name + ' · ' + post.title,
              toast,
              window.location.origin + '/#/feed?post=' + post.id,
            )
          }
        >
          <Send size={19} />
        </button>
        <button
          className={'post-save ' + (saved ? 'saved' : '')}
          aria-label={saved ? 'Unsave post' : 'Save post'}
          aria-pressed={saved}
          onClick={() => toggle('savedPosts')}
        >
          <Bookmark size={20} fill={saved ? 'currentColor' : 'none'} />
        </button>
      </div>
      {comments && (
        <Modal title="Comments" onClose={() => setComments(false)}>
          <div className="comment-list">
            {chat.length === 0 ? (
              <p className="muted">Be the first to comment.</p>
            ) : (
              chat.map((c, i) => (
                <p key={i}>
                  <strong>{c.name}</strong>
                  <br />
                  {c.text}
                </p>
              ))
            )}
          </div>
          <form
            className="inline-form"
            onSubmit={(e) => {
              e.preventDefault();
              if (!draft.trim()) return;
              update((s) => ({
                ...s,
                comments: {
                  ...s.comments,
                  [post.id]: [
                    ...(s.comments[post.id] ?? []),
                    { name: s.profile.name, text: draft.trim() },
                  ],
                },
              }));
              setDraft('');
            }}
          >
            <input
              placeholder="Add a comment"
              aria-label="Add a comment"
              value={draft}
              maxLength={260}
              onChange={(e) => setDraft(e.target.value)}
              required
            />
            <button className="button primary" type="submit">
              Post
            </button>
          </form>
        </Modal>
      )}
      {menu && (
        <Modal title="Post options" onClose={() => setMenu(false)}>
          <div className="stack">
            {!own && (
              <button
                className="button soft"
                onClick={() => {
                  update((s) => ({
                    ...s,
                    followed: followed
                      ? s.followed.filter((id) => id !== person.id)
                      : [...s.followed, person.id],
                  }));
                  setMenu(false);
                }}
              >
                {followed ? 'Unfollow' : 'Follow'} {person.name.split(' ')[0]}
              </button>
            )}
            <Link className="button soft" to={profile} onClick={() => setMenu(false)}>
              View profile
            </Link>
            <button
              className="button soft"
              onClick={() => {
                toggle('savedPosts');
                setMenu(false);
                toast(saved ? 'Post removed from saved' : 'Post saved');
              }}
            >
              {saved ? 'Remove from saved' : 'Save achievement'}
            </button>
            {own && (
              <button
                className="button danger"
                onClick={() => {
                  update((s) => ({ ...s, posts: s.posts.filter((p) => p.id !== post.id) }));
                  setMenu(false);
                  toast('Post removed');
                }}
              >
                Remove post
              </button>
            )}
          </div>
        </Modal>
      )}
    </article>
  );
}
export function Feed() {
  const { state } = useStore();
  const [tab, setTab] = useState('For you');
  const address = new URLSearchParams(window.location.hash.split('?')[1]).get('post');
  const all = [...(state.preferences.privateProfile ? [] : state.posts), ...feed];
  const selected = address ? all.find((x) => x.id === address) : undefined;
  const list = (selected ? [selected, ...all.filter((p) => p.id !== address)] : all).filter((p) =>
    tab === 'Following'
      ? state.followed.includes(p.author) || p.author === state.profile.id
      : tab === 'Saved'
        ? state.savedPosts.includes(p.id)
        : true,
  );
  return (
    <div className="feed-layout">
      <Header title="Feed" />
      <Activity />
      <div className="seg-tabs feed-tabs" role="group" aria-label="Filter achievements">
        {['For you', 'Following', 'Saved'].map((x) => (
          <button
            key={x}
            className={tab === x ? 'active' : ''}
            aria-pressed={tab === x}
            onClick={() => setTab(x)}
          >
            {x}
          </button>
        ))}
      </div>
      <div className="post-list">
        {list.length ? (
          list.map((post) => <PostCard key={post.id} post={post} />)
        ) : (
          <Empty
            title={tab === 'Saved' ? 'Nothing saved yet' : 'No posts from people you follow'}
            text={tab === 'Saved' ? 'Save an achievement to find it here.' : undefined}
          />
        )}
      </div>
    </div>
  );
}
