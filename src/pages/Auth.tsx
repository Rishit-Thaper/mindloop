import { useEffect, useState } from 'react';
import { useAppNavigate as useNavigate } from '../navigation/AppNavigation';
import { ArrowLeft, ArrowRight, Check } from 'lucide-react';
import { motion } from 'motion/react';
import { Bar, Brand } from '../components/ui';
import { WelcomePet } from '../components/WelcomePet';
import { categories, type Category } from '../games/catalog';
import { api, GOOGLE_AUTH_URL } from '../services/api';
import { createAccount, hasAccount, repository } from '../services/repository';
import { native } from '../services/native';
import { apps, goals } from '../state/mock';
import { GUEST_ID } from '../state/access';
import { useStore } from '../state/store';
import type { Onboarding } from '../state/types';

const googleProfile = {
  id: 'simulation:google',
  name: 'Taylor Reed',
  handle: 'taylor.reed',
  email: 'google@mindloop.demo',
  bio: '',
  avatar: '',
  theme: 'mint',
};

export function Auth() {
  const navigate = useNavigate();
  const { select, state, remoteSnapshot, remotePrefsReady, isRemoteMember, isRemotePendingSetup } =
    useStore();
  const [error, setError] = useState('');
  const [checking, setChecking] = useState(false);

  // If the user returned from Google OAuth with an active session, advance automatically.
  // Wait for server preferences to hydrate so existing users on a new device skip onboarding.
  useEffect(() => {
    if (isRemotePendingSetup) {
      navigate('/profile/setup', { replace: true });
      return;
    }
    if (!isRemoteMember || !remotePrefsReady) return;
    const isReturningUser =
      Boolean(state.onboarding) ||
      (remoteSnapshot?.progress?.xp ?? 0) > 0 ||
      (remoteSnapshot?.progress?.streak ?? 0) > 0;
    navigate(isReturningUser ? '/home' : '/onboarding', { replace: true });
  }, [
    isRemoteMember,
    isRemotePendingSetup,
    navigate,
    remotePrefsReady,
    remoteSnapshot?.progress?.streak,
    remoteSnapshot?.progress?.xp,
    state.onboarding,
  ]);

  async function signInWithGoogle() {
    setError('');
    setChecking(true);
    try {
      await api.health();
      // Opens same-origin proxy on web, or system browser (Custom Tabs / SFSafariViewController) on native.
      await native.openAuthUrl(GOOGLE_AUTH_URL);
      if (native.isNative) setChecking(false);
    } catch (err) {
      if (native.isNative) {
        setChecking(false);
        setError(
          err instanceof Error
            ? `Could not reach MindLoop servers: ${err.message}`
            : 'Could not reach MindLoop servers. Check your internet connection.',
        );
        return;
      }
      // Backend API isn't running yet — fall back to local simulation so prototyping still works.
      setChecking(false);
      try {
        const id = googleProfile.id;
        if (!hasAccount(id)) createAccount(googleProfile);
        const previous = repository.load(id);
        select(id);
        navigate(
          previous?.onboarding
            ? '/home'
            : previous?.googleProfileReady
              ? '/onboarding'
              : '/profile/setup',
          { replace: true },
        );
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not sign in. Try again.');
      }
    }
  }

  function continueAsGuest() {
    select(GUEST_ID);
    navigate('/home', { replace: true });
  }

  return (
    <main className="welcome">
      <div className="welcome-brand">
        <Brand linked={false} />
      </div>
      <WelcomePet reduceMotion={state.preferences.reduced} />
      <div className="welcome-content">
        <h1>
          Make every <span>scroll count.</span>
        </h1>
        <div className="welcome-actions" role="group" aria-label="Continue to MindLoop">
          <button
            className="button primary"
            disabled={checking}
            onClick={() => void signInWithGoogle()}
          >
            <span className="provider-mark" aria-hidden="true">
              G
            </span>{' '}
            {checking ? 'Connecting…' : 'Continue with Google'}
          </button>
          <button className="button subtle" onClick={continueAsGuest}>
            Continue as guest
          </button>
        </div>
        {error && (
          <p className="error-text" role="alert">
            {error}
          </p>
        )}
      </div>
    </main>
  );
}

const questions = [
  { title: 'What’s your primary goal?', help: 'We’ll use it to tune your first game feed.' },
  {
    title: 'How much time do you spend scrolling?',
    help: 'An estimate for a typical day is fine.',
  },
  { title: 'What do you like to play?', help: 'Choose as many categories as you like.' },
  { title: 'How long should your daily practice be?', help: 'You can change your target later.' },
  {
    title: 'Pick your streak goal',
    help: 'Your mascot celebrates every streak day and fills this goal.',
  },
  {
    title: 'Which apps distract you?',
    help: 'Choose any apps you’d like to be more intentional about.',
  },
  {
    title: 'Set up smart interruptions',
    help: 'App monitoring needs optional native permission in a future mobile app. MindLoop on the web only simulates the permission and the interruption.',
  },
];
const streakGoalOptions = [3, 7, 14, 30, 50, 100];
const recommended: Record<string, Category[]> = {
  'Improve memory': ['Memory'],
  'Practise logical reasoning': ['Logic', 'Mathematics'],
  'Improve focus': ['Attention', 'Visual perception'],
  'Learn new things': ['Vocabulary', 'General knowledge'],
  'Reduce social media usage': ['Attention', 'Reaction speed'],
  'Have fun': ['Logic', 'Memory'],
};
export function OnboardingPage() {
  const navigate = useNavigate();
  const { state, update, toast, isRemoteMember, syncRemoteSnapshot } = useStore();
  const [step, setStep] = useState(0);
  const [choice, setChoice] = useState<Onboarding>(
    () =>
      state.onboarding ?? {
        goal: '',
        scrolling: '',
        categories: [],
        duration: 0,
        streakGoal: 7,
        apps: [],
        monitor: false,
      },
  );
  const [pending, setPending] = useState(false);
  const [issue, setIssue] = useState('');
  const valid = [
    !!choice.goal,
    !!choice.scrolling,
    true,
    !!choice.duration,
    !!choice.streakGoal,
    true,
    true,
  ][step];
  const options =
    step === 0
      ? goals
      : step === 1
        ? ['Less than 30 minutes', '30–60 minutes', '1–2 hours', '2–4 hours', 'More than 4 hours']
        : step === 2
          ? categories
          : step === 3
            ? ['3 minutes', '5 minutes', '10 minutes', '15 minutes']
            : step === 4
              ? streakGoalOptions.map((days) => `${days} days`)
              : step === 5
                ? apps
                : ['Enable simulated permission', 'Maybe later'];
  function isSelected(option: string) {
    return [
      choice.goal === option,
      choice.scrolling === option,
      choice.categories.includes(option as Category),
      choice.duration === parseInt(option),
      (choice.streakGoal ?? 7) === parseInt(option),
      choice.apps.includes(option),
      (choice.monitor && option.startsWith('Enable')) ||
        (!choice.monitor && option === 'Maybe later'),
    ][step];
  }
  function selectOption(option: string) {
    if (step === 0) setChoice((c) => ({ ...c, goal: option }));
    if (step === 1) setChoice((c) => ({ ...c, scrolling: option }));
    if (step === 2)
      setChoice((c) => ({
        ...c,
        categories: c.categories.includes(option as Category)
          ? c.categories.filter((x) => x !== option)
          : [...c.categories, option as Category],
      }));
    if (step === 3) setChoice((c) => ({ ...c, duration: parseInt(option) }));
    if (step === 4) setChoice((c) => ({ ...c, streakGoal: parseInt(option) }));
    if (step === 5)
      setChoice((c) => ({
        ...c,
        apps: c.apps.includes(option) ? c.apps.filter((x) => x !== option) : [...c.apps, option],
      }));
    if (step === 6) setChoice((c) => ({ ...c, monitor: option.startsWith('Enable') }));
  }
  async function next() {
    if (step < 6) {
      setStep((s) => s + 1);
      return;
    }
    setPending(true);
    setIssue('');
    try {
      const permission = choice.monitor && (await native.requestMonitoringPermission());
      const finalOnboarding: Onboarding = {
        ...choice,
        streakGoal: choice.streakGoal ?? 7,
        monitor: permission,
        categories: choice.categories.length ? choice.categories : (recommended[choice.goal] ?? []),
      };
      update((s) => ({
        ...s,
        favoriteCategories: undefined,
        onboarding: finalOnboarding,
        preferences: {
          ...s.preferences,
          monitor: permission,
          apps: choice.apps,
          goal:
            {
              'Less than 30 minutes': 20,
              '30–60 minutes': 30,
              '1–2 hours': 45,
              '2–4 hours': 60,
              'More than 4 hours': 90,
            }[choice.scrolling] ?? 45,
        },
      }));
      if (isRemoteMember) {
        try {
          const snap = await api.setStreakGoal(finalOnboarding.streakGoal ?? 7);
          syncRemoteSnapshot(snap);
          await api.savePreferences({ onboarding: finalOnboarding });
        } catch {
          // Local onboarding still completes cleanly even if sync retries later.
        }
      }
      if (permission) {
        void native.configureBlocker(true, choice.apps);
      }
      toast('Your first game feed is ready');
      navigate('/play', { replace: true });
    } catch {
      setIssue('Permission preview could not start. Try again or choose Maybe later.');
    } finally {
      setPending(false);
    }
  }
  return (
    <main className="onboarding">
      <div className="onboarding-card panel">
        <Brand />
        <div className="onboarding-nav">
          <button
            className="icon-button"
            aria-label="Previous onboarding step"
            onClick={() => (step ? setStep((s) => s - 1) : navigate('/welcome'))}
          >
            <ArrowLeft size={19} />
          </button>
          <span>Step {step + 1} of 7</span>
        </div>
        <Bar value={((step + 1) / 7) * 100} label="Onboarding progress" />
        <motion.div key={step} initial={{ opacity: 0, x: 8 }} animate={{ opacity: 1, x: 0 }}>
          <h1>{questions[step].title}</h1>
          <p>{questions[step].help}</p>
          <div className="onboarding-options">
            {options.map((o) => (
              <button
                className={isSelected(o) ? 'active' : ''}
                key={o}
                aria-pressed={isSelected(o)}
                onClick={() => selectOption(o)}
              >
                <span>{o}</span>
                {isSelected(o) && <Check size={18} />}
              </button>
            ))}
          </div>
        </motion.div>
        {issue && (
          <p className="error-text" role="alert">
            {issue}
          </p>
        )}
        <button className="button primary" disabled={!valid || pending} onClick={() => void next()}>
          {pending ? 'Saving…' : step === 6 ? 'Start playing' : 'Continue'} <ArrowRight size={17} />
        </button>
      </div>
    </main>
  );
}
