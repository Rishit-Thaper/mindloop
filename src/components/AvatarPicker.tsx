import { Check } from 'lucide-react';
import { loopAvatars } from '../state/avatars';
import { Avatar } from './ui';

export function AvatarPicker({
  value,
  onChange,
}: {
  value: string;
  onChange: (avatar: string) => void;
}) {
  return (
    <fieldset className="avatar-picker">
      <legend>Choose an avatar</legend>
      <div className="avatar-grid">
        {loopAvatars.map((avatar) => (
          <button
            key={avatar.src}
            type="button"
            aria-label={avatar.name}
            aria-pressed={value === avatar.src}
            onClick={() => onChange(avatar.src)}
          >
            <Avatar src={avatar.src} name={avatar.name} size={46} />
            <small>{avatar.name}</small>
            {value === avatar.src && (
              <Check className="avatar-selected" size={13} aria-hidden="true" />
            )}
          </button>
        ))}
      </div>
    </fieldset>
  );
}
