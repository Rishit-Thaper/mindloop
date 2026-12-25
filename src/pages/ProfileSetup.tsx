import { useState, type FormEvent } from 'react';
import { ArrowRight } from 'lucide-react';
import { Navigate, useLocation } from 'react-router-dom';
import { AvatarPicker } from '../components/AvatarPicker';
import { Brand } from '../components/ui';
import { useAppNavigate } from '../navigation/AppNavigation';
import { usernameError } from '../services/repository';
import { loopAvatars } from '../state/avatars';
import { useStore } from '../state/store';

export function ProfileSetup() {
  const { state, update } = useStore();
  const navigate = useAppNavigate();
  const { state: routeState } = useLocation();
  const [handle, setHandle] = useState('');
  const [avatar, setAvatar] = useState<string>(state.profile.avatar || loopAvatars[0].src);
  const [error, setError] = useState('');
  if (state.profile.id !== 'simulation:google') return <Navigate to="/welcome" replace />;
  if (state.googleProfileReady)
    return <Navigate to={state.onboarding ? '/home' : '/onboarding'} state={routeState} replace />;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const next = handle.trim().toLowerCase();
    const issue = usernameError(next, state.profile.id);
    if (issue) {
      setError(issue);
      return;
    }
    update((current) => ({
      ...current,
      googleProfileReady: true,
      profile: { ...current.profile, handle: next, avatar },
    }));
    navigate('/onboarding', { replace: true });
  }

  return (
    <main className="onboarding">
      <form className="onboarding-card panel form-stack" onSubmit={submit}>
        <Brand />
        <div>
          <h1>Make it yours</h1>
          <p>Pick a username and an avatar for your MindLoop profile.</p>
        </div>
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
        <button type="submit" className="button primary" disabled={!handle.trim()}>
          Continue <ArrowRight size={16} />
        </button>
      </form>
    </main>
  );
}
