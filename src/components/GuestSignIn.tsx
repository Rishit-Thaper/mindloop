import { AppLink } from '../navigation/AppNavigation';
import { Header } from './ui';

const prompts: Record<string, { title: string; heading: string; detail: string }> = {
  feed: {
    title: 'Feed',
    heading: 'Sign in to see the feed',
    detail: 'See what other players are earning and share your own wins.',
  },
  leaderboard: {
    title: 'Ranks',
    heading: 'Sign in to compete',
    detail: 'Put your scores on the leaderboard and see how you rank.',
  },
  profile: {
    title: 'Profile',
    heading: 'Make a profile with Loop',
    detail: 'Choose your username and avatar, then track your progress.',
  },
  daily: {
    title: 'Daily Challenge',
    heading: 'Sign in for Daily Challenge',
    detail: 'Play the shared daily workout and keep your streak going.',
  },
  multiplayer: {
    title: 'Brain Duel',
    heading: 'Sign in to duel',
    detail: 'Play head-to-head and earn rewards for your wins.',
  },
  notifications: {
    title: 'Notifications',
    heading: 'Sign in for your updates',
    detail: 'Find your reminders, results, and invitations here.',
  },
};

export function GuestSignIn({ pathname }: { pathname: string }) {
  const section = pathname.split('/')[1];
  const prompt = prompts[section] ?? {
    title: 'MindLoop',
    heading: 'Sign in to open this page',
    detail: 'Create a profile to track your games, streak, and rewards.',
  };

  return (
    <div className="page narrow">
      <Header title={prompt.title} />
      <section className="panel guest-gate" aria-labelledby="guest-gate-heading">
        <img
          className="guest-pet"
          src="/loop-pet.svg"
          width="164"
          height="137"
          alt="Loop, the MindLoop pet"
        />
        <h2 id="guest-gate-heading">{prompt.heading}</h2>
        <p>{prompt.detail}</p>
        <AppLink to="/welcome" className="button primary">
          Sign in
        </AppLink>
      </section>
    </div>
  );
}
