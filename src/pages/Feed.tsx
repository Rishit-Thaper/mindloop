import { useState, type FormEvent } from 'react';
import { AppLink as Link } from '../navigation/AppNavigation';
import { Bookmark, Heart, LockKeyhole, MessageCircle, Plus, Send } from 'lucide-react';
import { Avatar, Empty, Header, Modal, shareText, SymbolIcon } from '../components/ui';
import { BrainTrapsSection } from '../components/BrainTraps';
import { MascotPet } from '../components/MascotPet';
import { ApiError, type ApiFeedPost } from '../services/api';
import {
  useAddCommentMutation,
  useCreatePostMutation,
  useFeedQuery,
  useToggleFollowMutation,
  useToggleLikeMutation,
  useToggleSaveMutation,
} from '../services/queries';
import { avatarSrcForSlug } from '../state/avatars';
import { feed as mockFeed, people } from '../state/mock';
import { useStore } from '../state/store';
import type { Post } from '../state/types';

function RemotePostCard({ post, playerLevel }: { post: ApiFeedPost; playerLevel: number }) {
  const { toast, remoteSnapshot } = useStore();
  const toggleLike = useToggleLikeMutation();
  const toggleSave = useToggleSaveMutation();
  const toggleFollow = useToggleFollowMutation();
  const addComment = useAddCommentMutation();
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const [commentError, setCommentError] = useState('');
  const isSelf = remoteSnapshot?.profile?.id === post.author.id;

  function submitComment(event: FormEvent) {
    event.preventDefault();
    const text = draft.trim();
    if (!text) return;
    setCommentError('');
    addComment.mutate(
      { postId: post.id, body: text },
      {
        onSuccess: () => setDraft(''),
        onError: (err) =>
          setCommentError(err instanceof ApiError ? err.message : 'Could not post comment.'),
      },
    );
  }

  return (
    <article className="panel post">
      <div className="post-head">
        <Link to={isSelf ? '/profile' : '/user/' + post.author.username} className="inline">
          <Avatar
            src={avatarSrcForSlug(post.author.avatar)}
            name={post.author.display_name}
            size={40}
          />
          <span>
            <strong>{post.author.display_name}</strong>
            <small>
              @{post.author.username} · Lv {post.author.level}
            </small>
          </span>
        </Link>
        {!isSelf && (
          <button
            className="button soft compact"
            disabled={toggleFollow.isPending}
            onClick={() => toggleFollow.mutate(post.author.username)}
          >
            {post.following ? 'Following' : 'Follow'}
          </button>
        )}
      </div>

      <div className={'milestone-card ' + post.tone}>
        <div>
          <span>{post.tag}</span>
          <h3>{post.title}</h3>
          <strong>
            {post.value} {post.unit && <small>{post.unit}</small>}
          </strong>
        </div>
        <MascotPet pet={post.author.pet} size={58} />
      </div>

      {post.caption && <p>{post.caption}</p>}

      <div className="post-actions">
        <button
          aria-label={post.liked ? 'Unlike post' : 'Like post'}
          aria-pressed={post.liked}
          onClick={() => toggleLike.mutate(post.id)}
        >
          <Heart size={19} fill={post.liked ? 'currentColor' : 'none'} />
          <small>{post.likes}</small>
        </button>
        <button aria-label="Comments" onClick={() => setCommentsOpen((open) => !open)}>
          <MessageCircle size={19} />
          <small>{post.comments.length}</small>
        </button>
        <button
          aria-label={post.saved ? 'Unsave post' : 'Save post'}
          aria-pressed={post.saved}
          onClick={() => toggleSave.mutate(post.id)}
        >
          <Bookmark size={19} fill={post.saved ? 'currentColor' : 'none'} />
        </button>
        <button
          aria-label="Share post"
          onClick={() =>
            void shareText(`${post.author.display_name}: ${post.title} on MindLoop`, toast)
          }
        >
          <Send size={18} />
        </button>
      </div>

      {commentsOpen && (
        <div className="comments-box">
          {post.comments.map((cm) => (
            <p key={cm.id}>
              <strong>{cm.display_name}</strong> {cm.body}
            </p>
          ))}
          {playerLevel < 2 ? (
            <small className="muted inline">
              <LockKeyhole size={13} /> Reach Level 2 to comment on posts.
            </small>
          ) : (
            <form className="comment-form" onSubmit={submitComment}>
              <input
                value={draft}
                maxLength={240}
                placeholder="Write a comment…"
                onChange={(e) => setDraft(e.target.value)}
              />
              <button
                className="button primary compact"
                disabled={!draft.trim() || addComment.isPending}
              >
                Post
              </button>
            </form>
          )}
          {commentError && (
            <small className="error-text" role="alert">
              {commentError}
            </small>
          )}
        </div>
      )}
    </article>
  );
}

function RemoteFeed() {
  const { remoteSnapshot, toast } = useStore();
  const [tab, setTab] = useState<'all' | 'traps' | 'following' | 'saved'>('all');
  const [composeOpen, setComposeOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [caption, setCaption] = useState('');
  const [error, setError] = useState('');
  const feedQuery = useFeedQuery(tab === 'traps' ? 'all' : tab, tab !== 'traps');
  const createPost = useCreatePostMutation();
  const playerLevel = remoteSnapshot?.progress?.level ?? 1;

  function submitPost(event: FormEvent) {
    event.preventDefault();
    if (!title.trim()) return;
    setError('');
    createPost.mutate(
      {
        title: title.trim(),
        caption: caption.trim(),
        tag: 'MILESTONE',
        value: `Lv ${playerLevel}`,
        unit: '',
        tone: 'mint',
      },
      {
        onSuccess: () => {
          setTitle('');
          setCaption('');
          setComposeOpen(false);
          toast('Posted to Feed!');
        },
        onError: (err) =>
          setError(err instanceof ApiError ? err.message : 'Could not publish post.'),
      },
    );
  }

  const rows = feedQuery.data ?? [];

  return (
    <div className="page narrow">
      <Header
        title="Feed"
        sub="Real wins from the MindLoop community"
        actions={
          <button
            className="button primary compact"
            disabled={playerLevel < 5}
            title={playerLevel < 5 ? 'Unlocks at Level 5' : 'Share a milestone'}
            onClick={() => setComposeOpen(true)}
          >
            {playerLevel < 5 ? <LockKeyhole size={14} /> : <Plus size={16} />} Post
          </button>
        }
      />

      <div className="seg-tabs">
        {(['all', 'traps', 'following', 'saved'] as const).map((t) => (
          <button key={t} className={tab === t ? 'active' : ''} onClick={() => setTab(t)}>
            {t === 'all'
              ? 'For you'
              : t === 'traps'
                ? 'Brain Traps'
                : t === 'following'
                  ? 'Following'
                  : 'Saved'}
          </button>
        ))}
      </div>

      {tab === 'traps' ? (
        <BrainTrapsSection />
      ) : rows.length ? (
        <div className="feed-list">
          {rows.map((post) => (
            <RemotePostCard key={post.id} post={post} playerLevel={playerLevel} />
          ))}
        </div>
      ) : (
        <Empty
          title={
            feedQuery.isLoading
              ? 'Loading feed…'
              : tab === 'saved'
                ? 'Nothing saved yet'
                : tab === 'following'
                  ? 'No posts from people you follow'
                  : 'No posts yet'
          }
          text={
            playerLevel < 5
              ? 'Reach Level 5 to publish your first milestone post!'
              : 'Share your first milestone with the community.'
          }
        />
      )}

      {composeOpen && (
        <Modal title="Share a milestone" onClose={() => setComposeOpen(false)}>
          <form className="form-stack" onSubmit={submitPost}>
            <label>
              Headline
              <input
                value={title}
                maxLength={80}
                placeholder="e.g., Hit a 7-day streak!"
                onChange={(e) => setTitle(e.target.value)}
              />
            </label>
            <label>
              Caption
              <textarea
                value={caption}
                maxLength={280}
                placeholder="Share a quick thought or tip…"
                onChange={(e) => setCaption(e.target.value)}
              />
            </label>
            {error && (
              <p className="error-text" role="alert">
                {error}
              </p>
            )}
            <div className="modal-actions">
              <button type="button" className="button soft" onClick={() => setComposeOpen(false)}>
                Cancel
              </button>
              <button className="button primary" disabled={!title.trim() || createPost.isPending}>
                {createPost.isPending ? 'Publishing…' : 'Publish'}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}

function LocalPostCard({ post }: { post: Post }) {
  const { state, update, toast } = useStore();
  const own = post.author === state.profile.id;
  const person = own ? state.profile : (people.find((p) => p.id === post.author) ?? people[0]);
  const liked = state.liked.includes(post.id);
  const saved = state.savedPosts.includes(post.id);
  return (
    <article className="panel post">
      <div className="post-head">
        <Link to={own ? '/profile' : '/user/' + person.id} className="inline">
          <Avatar src={person.avatar} name={person.name} size={40} />
          <span>
            <strong>{person.name}</strong>
            <small>{post.time}</small>
          </span>
        </Link>
      </div>
      <div className={'milestone-card ' + post.tone}>
        <div>
          <span>{post.tag}</span>
          <h3>{post.title}</h3>
          <strong>
            {post.value} <small>{post.unit}</small>
          </strong>
        </div>
        <SymbolIcon name="award" size={34} />
      </div>
      <p>{post.caption}</p>
      <div className="post-actions">
        <button
          aria-label="Like"
          aria-pressed={liked}
          onClick={() =>
            update((s) => ({
              ...s,
              liked: liked ? s.liked.filter((id) => id !== post.id) : [...s.liked, post.id],
            }))
          }
        >
          <Heart size={19} fill={liked ? 'currentColor' : 'none'} />
          <small>{post.likes + (liked ? 1 : 0)}</small>
        </button>
        <button
          aria-label="Save"
          aria-pressed={saved}
          onClick={() =>
            update((s) => ({
              ...s,
              savedPosts: saved
                ? s.savedPosts.filter((id) => id !== post.id)
                : [...s.savedPosts, post.id],
            }))
          }
        >
          <Bookmark size={19} fill={saved ? 'currentColor' : 'none'} />
        </button>
        <button
          aria-label="Share"
          onClick={() => void shareText(post.title + ' on MindLoop', toast)}
        >
          <Send size={18} />
        </button>
      </div>
    </article>
  );
}

export function Feed() {
  const { state, isRemoteMember } = useStore();
  const [tab, setTab] = useState('For you');
  if (isRemoteMember) return <RemoteFeed />;
  const all = [...state.posts, ...mockFeed];
  const visible =
    tab === 'Saved'
      ? all.filter((post) => state.savedPosts.includes(post.id))
      : tab === 'Following'
        ? all.filter((post) => state.followed.includes(post.author))
        : all;
  return (
    <div className="page narrow">
      <Header title="Feed" sub="Prototype social milestones" />
      <div className="seg-tabs">
        {['For you', 'Following', 'Saved'].map((t) => (
          <button key={t} className={tab === t ? 'active' : ''} onClick={() => setTab(t)}>
            {t}
          </button>
        ))}
      </div>
      {visible.length ? (
        <div className="feed-list">
          {visible.map((post) => (
            <LocalPostCard key={post.id} post={post} />
          ))}
        </div>
      ) : (
        <Empty title={tab === 'Saved' ? 'Nothing saved yet' : 'No posts from people you follow'} />
      )}
    </div>
  );
}
