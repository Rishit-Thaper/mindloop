import { useState, type FormEvent } from 'react';
import { ArrowRight } from 'lucide-react';
import { Navigate, useLocation } from 'react-router-dom';
import { AvatarPicker } from '../components/AvatarPicker';
import { Brand } from '../components/ui';
import { useAppNavigate } from '../navigation/AppNavigation';
import { ApiError } from '../services/api';
import { useSaveProfileMutation } from '../services/queries';
import { usernameError } from '../services/repository';
import { avatarSlugForSrc, loopAvatars } from '../state/avatars';
import { useStore } from '../state/store';

export function ProfileSetup() {
  const {
    state,
    update,
    isRemotePendingSetup,
    isRemoteMember,
    syncRemoteSnapshot,
    remoteSnapshot,
  } = useStore();
  const navigate = useAppNavigate();
  const { state: routeState } = useLocation();
  const saveProfile = useSaveProfileMutation();
  const [handle, setHandle] = useState('');
  const [displayName, setDisplayName] = useState(
    state.profile.name && state.profile.name !== 'New player' ? state.profile.name : '',
  );
  const [avatar, setAvatar] = useState<string>(state.profile.avatar || loopAvatars[0].src);
  const [error, setError] = useState('');

  if (state.profile.id !== 'simulation:google' && !isRemotePendingSetup && !isRemoteMember) {
    return <Navigate to="/welcome" replace />;
  }
  if (state.googleProfileReady && !isRemotePendingSetup) {
    return <Navigate to={state.onboarding ? '/home' : '/onboarding'} state={routeState} replace />;
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const next = handle.trim().toLowerCase();
    if (!/^[a-z0-9_.]{2,24}$/.test(next)) {
      setError('Use 2–24 letters, numbers, dots, or underscores.');
      return;
    }

    if (isRemotePendingSetup) {
      setError('');
      try {
        const profile = await saveProfile.mutateAsync({
          username: next,
          avatar: avatarSlugForSrc(avatar),
          displayName: displayName.trim() || next,
          bio: '',
          discoverable: true,
        });
        syncRemoteSnapshot({
          profile,
          progress: remoteSnapshot?.progress ?? { xp: 0, coins: 0, level: 1, streak: 0 },
          unreadNotifications: remoteSnapshot?.unreadNotifications ?? 0,
        });
        navigate('/onboarding', { replace: true });
      } catch (err) {
        setError(
          err instanceof ApiError ? err.message : 'Could not save your profile. Please try again.',
        );
      }
      return;
    }

    const issue = usernameError(next, state.profile.id);
    if (issue) {
      setError(issue);
      return;
    }
    update((current) => ({
      ...current,
      googleProfileReady: true,
      profile: {
        ...current.profile,
        handle: next,
        name: displayName.trim() || current.profile.name,
        avatar,
      },
    }));
    navigate('/onboarding', { replace: true });
  }

  return (
    <main className="onboarding">
      <form className="onboarding-card panel form-stack" onSubmit={(event) => void submit(event)}>
        <Brand />
        <div>
          <h1>Make it yours</h1>
          <p>Pick a username and an avatar for your MindLoop profile.</p>
        </div>
        <label>
          Display name
          <input
            autoComplete="name"
            value={displayName}
            placeholder="Your name"
            maxLength={50}
            onChange={(event) => setDisplayName(event.target.value)}
          />
        </label>
        <label>
          Username
          <input
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            value={handle}
            placeholder="Your username"
            aria-describedby={error ? 'username-error' : 'username-hint'}
            aria-invalid={Boolean(error)}
            maxLength={24}
            onChange={(event) => {
              setHandle(event.target.value);
              setError('');
            }}
          />
        </label>
        {error ? (
          <p id="username-error" className="error-text" role="alert">
            {error}
          </p>
        ) : (
          <small id="username-hint" className="muted">
            2–24 letters, numbers, dots, or underscores.
          </small>
        )}
        <AvatarPicker value={avatar} onChange={setAvatar} />
        <button
          type="submit"
          className="button primary"
          disabled={!handle.trim() || saveProfile.isPending}
        >
          {saveProfile.isPending ? 'Saving…' : 'Continue'} <ArrowRight size={16} />
        </button>
      </form>
    </main>
  );
}
