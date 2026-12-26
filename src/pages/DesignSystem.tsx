import { useState, type CSSProperties } from 'react';
import { Bell, Bookmark, Check } from 'lucide-react';
import { TextButton, TextLink } from '../components/Action';
import { AvatarPicker } from '../components/AvatarPicker';
import { DailyBanner } from '../components/DailyBanner';
import { GameCard } from '../components/GameLibrary';
import { LibraryArt } from '../components/LibraryArt';
import { Bar, Empty, Header, Modal, Toggle } from '../components/ui';
import { loopAvatars } from '../state/avatars';

const palette = [
  ['Canvas', '--bg'],
  ['Surface', '--surface'],
  ['Raised surface', '--surface-soft'],
  ['Text', '--ink'],
  ['Secondary text', '--muted'],
  ['Border', '--border'],
  ['Primary action', '--primary-bg'],
] as const;
const sizes = [
  ['Small', 4],
  ['Medium', 8],
  ['Large', 12],
  ['Section', 16],
  ['Page', 24],
  ['Wide', 32],
] as const;

export function DesignSystem() {
  const [avatar, setAvatar] = useState<string>(loopAvatars[0].src);
  const [enabled, setEnabled] = useState(false);
  const [dialog, setDialog] = useState(false);

  return (
    <div className="page">
      <Header
        title="MindLoop design system"
        sub="Patterns and components used in the app."
        back="/settings"
      />

      <section className="panel block">
        <h2>Color</h2>
        <div className="design-swatches">
          {palette.map(([name, token]) => (
            <div key={token}>
              <span
                style={{ '--swatch': 'var(' + token + ')' } as CSSProperties}
                aria-hidden="true"
              />
              <strong>{name}</strong>
              <code>{token}</code>
            </div>
          ))}
        </div>
      </section>

      <div className="page-grid">
        <section className="panel block design-type">
          <h2>Typography</h2>
          <p className="design-display">Your games</p>
          <p className="design-section-title">Daily challenge</p>
          <p>Pick up your favourite game.</p>
          <small className="muted">Medium · Best 97 pts</small>
        </section>
        <section className="panel block">
          <h2>Spacing</h2>
          <div className="design-scale">
            {sizes.map(([label, px]) => (
              <div key={px}>
                <span style={{ width: px }} aria-hidden="true" />
                <small>
                  {label} · {px} px
                </small>
              </div>
            ))}
          </div>
        </section>
      </div>

      <section className="panel block">
        <h2>Actions and feedback</h2>
        <div className="wrap-actions design-controls">
          <button className="button primary" onClick={() => setDialog(true)}>
            Open sample dialog
          </button>
          <TextLink to="/profile/edit">Edit profile</TextLink>
          <button className="button soft" disabled>
            Disabled
          </button>
          <TextLink to="/notifications">
            <Bell size={17} /> Notifications
          </TextLink>
        </div>
        <Toggle label="Sample preference" value={enabled} onChange={setEnabled} />
        <div className="design-progress">
          <small className="muted">Workout progress · 2 of 3</small>
          <Bar label="Sample workout progress" value={67} />
        </div>
      </section>

      <div className="page-grid">
        <section className="panel block form-stack">
          <h2>Identity</h2>
          <label>
            Username
            <input placeholder="Your username" autoComplete="off" />
          </label>
          <AvatarPicker value={avatar} onChange={setAvatar} />
        </section>
        <section className="panel block">
          <h2>Screen states</h2>
          <Empty
            title="No saved challenges"
            text="Save a game to find it here."
            action={
              <TextLink to="/play">
                <Bookmark size={15} /> Browse challenges
              </TextLink>
            }
          />
        </section>
      </div>

      <section className="page-section">
        <h2>Game and category artwork</h2>
        <div className="page-grid">
          <GameCard id="visual" />
          <div className="library-detail-art">
            <LibraryArt art="Logic" />
          </div>
        </div>
      </section>

      <DailyBanner
        heading="Daily challenge"
        detail="25 games · 4 random categories"
        to="/daily"
        action="View challenge"
      />

      {dialog && (
        <Modal title="Sample dialog" onClose={() => setDialog(false)}>
          <p>Dialogs keep focus on a single decision.</p>
          <div className="modal-actions">
            <TextButton onClick={() => setDialog(false)}>
              <Check size={16} /> Done
            </TextButton>
          </div>
        </Modal>
      )}
    </div>
  );
}
