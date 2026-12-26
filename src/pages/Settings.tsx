import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { AppLink as Link, useAppNavigate as useNavigate } from '../navigation/AppNavigation';
import {
  Bell,
  ChevronRight,
  Clock3,
  Gamepad2,
  HelpCircle,
  Layers,
  Leaf,
  LogOut,
  Moon,
  Shield,
  Smartphone,
  Trash2,
  UserRound,
} from 'lucide-react';
import { motion } from 'motion/react';
import { Avatar, Empty, Header, Modal, Toggle } from '../components/ui';
import { api, type ApiNotification } from '../services/api';
import { playSound } from '../services/sound';
import {
  useLogoutMutation,
  useMarkNotificationReadMutation,
  useNotificationsQuery,
} from '../services/queries';
import { native, type InterruptionPreview } from '../services/native';
import { apps, notificationKinds, people } from '../state/mock';
import { useStore } from '../state/store';
import type { Preferences } from '../state/types';

function formatRemoteNotice(notice: ApiNotification) {
  const stake = typeof notice.data.stake === 'number' ? notice.data.stake : null;
  const status = typeof notice.data.status === 'string' ? notice.data.status : null;
  if (notice.kind === 'stake_invitation') {
    return {
      text: stake
        ? `New MindCoin stake challenge (${stake} coins)`
        : 'New MindCoin stake challenge',
      type: 'Challenge',
      route: `/multiplayer?room=${notice.reference}`,
    };
  }
  if (notice.kind === 'duel_ready') {
    return {
      text: 'Your Brain Duel opponent is ready!',
      type: 'Duel',
      route: `/multiplayer?room=${notice.reference}`,
    };
  }
  return {
    text: status ? `Competition ${status}` : 'Competition update',
    type: 'Result',
    route: `/multiplayer?room=${notice.reference}`,
  };
}
function SettingsLink({
  to,
  title,
  detail,
  icon,
}: {
  to: string;
  title: string;
  detail?: string;
  icon: React.ReactNode;
}) {
  return (
    <Link className="data-row settings-link" to={to}>
      <span className="icon-tile mint">{icon}</span>
      <span>
        <strong>{title}</strong>
        {detail && <small>{detail}</small>}
      </span>
      <ChevronRight size={18} />
    </Link>
  );
}
export function Settings() {
  const { state, access, update, select, reset, toast, isRemoteMember } = useStore();
  const logout = useLogoutMutation();
  const [confirmation, setConfirmation] = useState<'logout' | 'reset'>();
  const navigate = useNavigate();
  const p = state.preferences;
  const save = <K extends keyof Preferences>(key: K, value: Preferences[K]) => {
    const next = update((s) => ({ ...s, preferences: { ...s.preferences, [key]: value } }));
    if (key === 'sound' && value === true) playSound('tap', true);
    if (isRemoteMember) {
      void api
        .savePreferences({
          theme: next.preferences.theme,
          sound: next.preferences.sound,
          soundVersion: 1,
          haptics: next.preferences.haptics,
          reduced: next.preferences.reduced,
          privateProfile: next.preferences.privateProfile,
          notifications: next.preferences.notifications,
        })
        .catch(() => {});
    }
  };
  return (
    <div className="page narrow">
      <Header title="Settings" back="/profile" />
      <section className="panel block">
        <h2>Account</h2>
        <SettingsLink
          to="/profile/edit"
          title="Edit profile"
          detail={
            state.profile.email ||
            (access !== 'guest' && state.profile.handle
              ? '@' + state.profile.handle
              : 'Guest account')
          }
          icon={<UserRound size={19} />}
        />
        <SettingsLink
          to="/onboarding"
          title="Practice preferences"
          detail={
            state.onboarding
              ? 'Daily target · ' + state.onboarding.duration + ' min'
              : 'Personalize your game feed'
          }
          icon={<Gamepad2 size={19} />}
        />
      </section>
      <section className="panel block">
        <div className="section-head">
          <h2>Appearance and accessibility</h2>
          <Moon size={20} />
        </div>
        <div className="chips">
          {(['light', 'dark', 'system'] as const).map((t) => (
            <button
              className={p.theme === t ? 'active' : ''}
              aria-pressed={p.theme === t}
              key={t}
              onClick={() => save('theme', t)}
            >
              {t[0].toUpperCase() + t.slice(1)}
            </button>
          ))}
        </div>
        <Toggle
          label="Reduce motion"
          description="Limit animations and use instant navigation."
          value={p.reduced}
          onChange={(v) => save('reduced', v)}
        />
        <Toggle label="Sound effects" value={p.sound} onChange={(v) => save('sound', v)} />
        <Toggle
          label="Haptic feedback"
          description="Vibration on supported browsers."
          value={p.haptics}
          onChange={(v) => save('haptics', v)}
        />
      </section>
      <section className="panel block">
        <h2>Preferences</h2>
        <SettingsLink
          to="/notifications/preferences"
          title="Notifications"
          icon={<Bell size={19} />}
        />
        <SettingsLink
          to="/interruptions"
          title="Smart interruptions"
          detail="Simulated monitoring"
          icon={<Smartphone size={19} />}
        />
        <SettingsLink to="/wellbeing" title="Digital wellbeing" icon={<Leaf size={19} />} />
        <Toggle
          label="Private profile"
          description="Hide your posts and pause publishing to the feed."
          value={p.privateProfile}
          onChange={(v) => save('privateProfile', v)}
        />
      </section>
      <section className="panel block">
        <h2>Help and privacy</h2>
        <SettingsLink to="/help" title="Help and support" icon={<HelpCircle size={19} />} />
        <SettingsLink to="/design-system" title="Design system" icon={<Layers size={19} />} />
        <SettingsLink to="/legal/terms" title="Terms and conditions" icon={<Shield size={19} />} />
        <SettingsLink to="/legal/privacy" title="Privacy" icon={<Shield size={19} />} />
      </section>
      <section className="panel block wrap-actions">
        <button className="button soft" onClick={() => setConfirmation('logout')}>
          <LogOut size={17} /> Log out
        </button>
        <button className="button danger" onClick={() => setConfirmation('reset')}>
          <Trash2 size={17} /> Reset prototype data
        </button>
      </section>
      {confirmation && (
        <Modal
          title={confirmation === 'logout' ? 'Log out?' : 'Reset prototype data?'}
          onClose={() => setConfirmation(undefined)}
        >
          <p>
            {confirmation === 'logout'
              ? 'Your progress stays on this device.'
              : 'This resets the current account’s progress, purchases, social activity, and preferences.'}
          </p>
          <div className="modal-actions">
            <button className="button soft" onClick={() => setConfirmation(undefined)}>
              Cancel
            </button>
            <button
              className={'button ' + (confirmation === 'reset' ? 'danger' : 'primary')}
              disabled={logout.isPending}
              onClick={() => {
                if (confirmation === 'reset') {
                  reset();
                  setConfirmation(undefined);
                } else {
                  void (async () => {
                    if (isRemoteMember) {
                      try {
                        await logout.mutateAsync();
                      } catch {
                        // Continue clearing local session even if the network call fails.
                      }
                    }
                    select('signed-out');
                    toast('Logged out');
                    navigate('/welcome', { replace: true });
                    setConfirmation(undefined);
                  })();
                }
              }}
            >
              {confirmation === 'logout' ? 'Log out' : 'Reset data'}
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
export function Notifications() {
  const { state, update, isRemoteMember } = useStore();
  const [filter, setFilter] = useState('All');
  const remoteNotices = useNotificationsQuery(isRemoteMember);
  const markRead = useMarkNotificationReadMutation();

  const items = isRemoteMember
    ? (remoteNotices.data ?? []).map((row) => {
        const formatted = formatRemoteNotice(row);
        return {
          id: row.id,
          text: formatted.text,
          type: formatted.type,
          time: new Date(row.created_at).toLocaleDateString(undefined, {
            month: 'short',
            day: 'numeric',
          }),
          route: formatted.route,
          read: Boolean(row.read_at),
          person: undefined as string | undefined,
        };
      })
    : state.notices;

  const visible = items.filter((n) => filter === 'All' || !n.read);

  function markOneRead(id: string) {
    if (isRemoteMember) {
      markRead.mutate(id);
      return;
    }
    update((s) => ({
      ...s,
      notices: s.notices.map((row) => (row.id === id ? { ...row, read: true } : row)),
    }));
  }

  function markAllRead() {
    if (isRemoteMember) {
      for (const item of items) {
        if (!item.read) markRead.mutate(item.id);
      }
      return;
    }
    update((s) => ({ ...s, notices: s.notices.map((n) => ({ ...n, read: true })) }));
  }

  return (
    <div className="page narrow">
      <Header
        title="Notifications"
        back="/home"
        actions={
          <Link className="button soft compact" to="/notifications/preferences">
            Preferences
          </Link>
        }
      />
      <div className="section-head">
        <div className="seg-tabs">
          {['All', 'Unread'].map((t) => (
            <button key={t} className={filter === t ? 'active' : ''} onClick={() => setFilter(t)}>
              {t}
            </button>
          ))}
        </div>
        <button className="text-action" disabled={items.every((n) => n.read)} onClick={markAllRead}>
          Mark all as read
        </button>
      </div>
      {visible.length ? (
        <section className="panel block notifications-list">
          {visible.map((n) => {
            const person = people.find((p) => p.id === n.person);
            return (
              <Link
                to={n.route}
                className={'data-row ' + (n.read ? '' : 'notification-unread')}
                key={n.id}
                onClick={() => {
                  if (!n.read) markOneRead(n.id);
                }}
              >
                {person ? (
                  <Avatar src={person.avatar} name={person.name} />
                ) : (
                  <span className="icon-tile mint">
                    <Bell size={20} />
                  </span>
                )}
                <span>
                  <strong>{n.text}</strong>
                  <small>
                    {n.type} · {n.time}
                  </small>
                </span>
                {!n.read && <i className="unread-dot" aria-label="Unread" />}
              </Link>
            );
          })}
        </section>
      ) : (
        <Empty
          title={filter === 'Unread' ? 'You’re all caught up' : 'No notifications yet'}
          text="New milestones and rewards will appear here."
        />
      )}
    </div>
  );
}
export function NotificationPreferences() {
  const { state, update } = useStore();
  return (
    <div className="page narrow">
      <Header title="Notification preferences" back="/notifications" />
      <section className="panel block">
        {notificationKinds.map((kind) => (
          <Toggle
            key={kind}
            label={kind}
            value={state.preferences.notifications[kind]}
            onChange={(value) =>
              update((s) => ({
                ...s,
                preferences: {
                  ...s.preferences,
                  notifications: { ...s.preferences.notifications, [kind]: value },
                },
              }))
            }
          />
        ))}
      </section>
    </div>
  );
}
export function Interruptions() {
  const { state, update, toast } = useStore();
  const p = state.preferences;
  const [preview, setPreview] = useState<InterruptionPreview>();
  const [app, setApp] = useState(p.apps[0] ?? 'Instagram');
  const [wait, setWait] = useState(0);
  const [issue, setIssue] = useState('');
  const [perms, setPerms] = useState({ usageStats: false, overlay: false, monitoring: false });
  const navigate = useNavigate();
  const save = <K extends keyof Preferences>(key: K, value: Preferences[K]) => {
    const next = update((s) => ({ ...s, preferences: { ...s.preferences, [key]: value } }));
    if (key === 'monitor' || key === 'apps' || key === 'snooze') {
      void native.configureBlocker(
        next.preferences.monitor,
        next.preferences.apps,
        next.preferences.snooze,
      );
    }
  };
  useEffect(() => {
    if (!native.isNative) return;
    const refresh = () => {
      void native.getBlockerPermissions().then(setPerms);
    };
    refresh();
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, []);
  useEffect(() => {
    if (!wait) return;
    const timer = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);
  function decide(action: 'play' | 'continue') {
    if (!preview) return;
    update((s) => ({
      ...s,
      decisions: [{ app: preview.app, action, at: Date.now() }, ...s.decisions],
    }));
    setPreview(undefined);
    setWait(0);
    if (action === 'play') navigate('/play');
    else toast('Simulated choice recorded');
  }
  async function enable(value: boolean) {
    setIssue('');
    try {
      if (!value) {
        save('monitor', false);
        return;
      }
      if (native.isNative) {
        const currentPerms = await native.getBlockerPermissions();
        setPerms(currentPerms);
        if (!currentPerms.usageStats) {
          setIssue('Enable Usage access for MindLoop in Android Settings, then come back.');
          await native.requestUsageStatsPermission();
          return;
        }
        save('monitor', true);
        toast('MindLoop Guard is active!');
        return;
      }
      save('monitor', await native.requestMonitoringPermission());
    } catch {
      setIssue('Could not start app monitoring. Try again.');
    }
  }
  return (
    <div className="page narrow">
      <Header
        title="Smart interruptions"
        sub={
          native.isNative
            ? 'Pause distracting apps and choose to play MindLoop or close them.'
            : 'A simulated pause before opening a distracting app.'
        }
        back="/settings"
      />
      <section className="panel block simulator-banner">
        <span className="icon-tile violet">
          <Smartphone size={23} />
        </span>
        <div>
          <h2>{native.isNative ? 'Android Focus Guard' : 'Web simulation'}</h2>
          <p>
            {native.isNative
              ? 'When you open a selected distracting app, MindLoop pauses it and lets you either play a quick game or close the app.'
              : 'MindLoop cannot detect or interrupt apps from the web. Install the Android app to enable real blocking.'}
          </p>
        </div>
      </section>
      {native.isNative && (
        <section className="panel block form-stack">
          <h2>Android permissions</h2>
          <div className="toggle-row">
            <div>
              <strong>Usage access</strong>
              <small>
                {perms.usageStats ? 'Granted' : 'Required to detect when blocked apps open'}
              </small>
            </div>
            <button
              className={'button compact ' + (perms.usageStats ? 'soft' : 'primary')}
              onClick={() => void native.requestUsageStatsPermission()}
            >
              {perms.usageStats ? 'Allowed' : 'Allow'}
            </button>
          </div>
          <div className="toggle-row">
            <div>
              <strong>Display over other apps</strong>
              <small>
                {perms.overlay ? 'Granted' : 'Recommended so the pause screen pops up reliably'}
              </small>
            </div>
            <button
              className={'button compact ' + (perms.overlay ? 'soft' : 'primary')}
              onClick={() => void native.requestOverlayPermission()}
            >
              {perms.overlay ? 'Allowed' : 'Allow'}
            </button>
          </div>
        </section>
      )}
      <section className="panel block">
        <h2>Monitoring</h2>
        <Toggle
          label={native.isNative ? 'Enable MindLoop Guard' : 'Enable simulated monitoring'}
          value={p.monitor}
          onChange={(v) => void enable(v)}
        />
        {issue && (
          <p className="error-text" role="alert">
            {issue}
          </p>
        )}
        <fieldset>
          <legend>Apps to monitor</legend>
          <div className="chips">
            {apps.map((name) => (
              <button
                key={name}
                aria-pressed={p.apps.includes(name)}
                className={p.apps.includes(name) ? 'active' : ''}
                onClick={() => {
                  const next = p.apps.includes(name)
                    ? p.apps.filter((x) => x !== name)
                    : [...p.apps, name];
                  save('apps', next);
                  if (!next.includes(app)) setApp(next[0] ?? 'Instagram');
                }}
              >
                {name}
              </button>
            ))}
          </div>
        </fieldset>
      </section>
      <section className="panel block form-stack">
        <h2>Interruption preferences</h2>
        <div className="time-fields">
          <label>
            Active from
            <input type="time" value={p.start} onChange={(e) => save('start', e.target.value)} />
          </label>
          <label>
            Active until
            <input type="time" value={p.end} onChange={(e) => save('end', e.target.value)} />
          </label>
        </div>
        <label>
          Frequency
          <select value={p.frequency} onChange={(e) => save('frequency', e.target.value)}>
            {[
              'Every app open',
              'Every 15 minutes',
              'Every 30 minutes',
              'Once an hour',
              'Once a day',
            ].map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </label>
        <label>
          Daily screen time goal (minutes)
          <input
            type="number"
            min={5}
            max={720}
            value={p.goal}
            onChange={(e) => save('goal', Math.min(720, Math.max(0, Number(e.target.value))))}
            onBlur={() => {
              if (p.goal < 5) save('goal', 5);
            }}
          />
        </label>
        <Toggle
          label="Allow immediate bypass"
          description="Continue to the app without a pause."
          value={p.bypass}
          onChange={(v) => save('bypass', v)}
        />
        <Toggle
          label="Offer a breathing pause"
          value={p.breathing}
          onChange={(v) => save('breathing', v)}
        />
        <div className="toggle-row">
          <div>
            <strong>Temporary snooze</strong>
            <small>
              {p.snooze > Date.now()
                ? 'Snoozed until ' +
                  new Date(p.snooze).toLocaleTimeString(undefined, {
                    hour: 'numeric',
                    minute: '2-digit',
                  })
                : 'Pause future simulated monitoring for an hour.'}
            </small>
          </div>
          <button
            className="button soft compact"
            onClick={() => save('snooze', p.snooze > Date.now() ? 0 : Date.now() + 3600000)}
          >
            {p.snooze > Date.now() ? 'End snooze' : 'Snooze 1 hour'}
          </button>
        </div>
      </section>
      <section className="panel block form-stack">
        <h2>Try an interruption</h2>
        <label>
          Preview app
          <select value={app} onChange={(e) => setApp(e.target.value)}>
            {(p.apps.length ? p.apps : ['Instagram']).map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </label>
        <button
          className="button primary"
          onClick={() => {
            setPreview(native.previewInterruption(app));
            setWait(p.bypass ? 0 : 10);
          }}
        >
          Preview interruption
        </button>
      </section>
      {preview && (
        <Modal
          title={'Opening ' + preview.app + '?'}
          onClose={() => {
            setPreview(undefined);
            setWait(0);
          }}
        >
          <div className="interruption-view">
            <motion.div
              className="breath-orb"
              animate={wait > 0 && !p.reduced ? { scale: [0.85, 1.13, 0.85] } : { scale: 1 }}
              transition={{ duration: 5, repeat: wait > 0 ? Infinity : 0 }}
            >
              <Leaf size={34} />
            </motion.div>
            <h3>Take a moment.</h3>
            <p>
              What would feel better right now? A quick brain game or a few minutes in {preview.app}
              ?
            </p>
            <span className="pill">Simulated interruption</span>
            {wait > 0 && (
              <p role="status">
                <Clock3 size={15} /> Pause · {wait}s
              </p>
            )}
            <div className="stack">
              <button className="button primary" onClick={() => decide('play')}>
                <Gamepad2 size={19} /> Play a quick challenge
              </button>
              <button
                className="button soft"
                disabled={wait > 0}
                onClick={() => decide('continue')}
              >
                Continue to app
              </button>
              {p.breathing && wait === 0 && (
                <button className="text-action" onClick={() => setWait(10)}>
                  Take a breathing pause
                </button>
              )}
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
export function Legal() {
  const { kind } = useParams();
  const privatePage = kind === 'privacy';
  return (
    <div className="page narrow">
      <Header title={privatePage ? 'Privacy' : 'Terms and conditions'} back="/settings" />
      <section className="panel block legal-copy">
        {privatePage ? (
          <>
            <h2>Data on this device</h2>
            <p>
              MindLoop stores your simulated account, activity, preferences, and social posts in
              this browser. Clearing site data removes your local accounts and their progress.
            </p>
            <h2>App monitoring and sharing</h2>
            <p>
              Interruption previews record the option you choose. Other apps and screen time are
              simulated. The Share button uses your device’s share sheet when available.
            </p>
          </>
        ) : (
          <>
            <h2>Prototype use</h2>
            <p>
              MindLoop is a demonstration of brain-training games and intentional scrolling. Use
              mock account information. Social profiles, opponents, currency, and rewards are
              simulated.
            </p>
            <h2>Game performance</h2>
            <p>
              XP, scores, and streaks are entertainment metrics. MindCoins have no monetary value.
            </p>
          </>
        )}
      </section>
    </div>
  );
}
export function Help() {
  return (
    <div className="page narrow">
      <Header title="Help and support" back="/settings" />
      <section className="panel block legal-copy">
        <details open>
          <summary>How do I move to the next game?</summary>
          <p>Swipe up, scroll your mouse wheel, or use the arrow controls beside the Play feed.</p>
        </details>
        <details>
          <summary>How do rewards work?</summary>
          <p>
            Completing a new challenge earns XP and MindCoins. Today’s Daily Challenge bonus is
            credited once.
          </p>
        </details>
        <details>
          <summary>Where is my progress stored?</summary>
          <p>
            Signed-in prototype progress is stored in this browser. Guest play is practice only.
          </p>
        </details>
        <details>
          <summary>Can MindLoop monitor my apps?</summary>
          <p>
            The web prototype only shows a simulated interruption. Try it in Smart interruptions.
          </p>
        </details>
      </section>
    </div>
  );
}
