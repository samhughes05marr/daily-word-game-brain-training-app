import { useCloudStatus, type CloudStatus } from '../../state/cloud';
import { Icon } from './Icon';

const COPY: Record<CloudStatus, { icon: string; short: string; long: string }> = {
  local: { icon: 'device', short: 'Saved in this browser', long: 'Saved in this browser. No account, no tracking. Export a backup to move between devices.' },
  connecting: { icon: 'cloud', short: 'Restoring your history…', long: 'Restoring your history from your Claude account…' },
  synced: { icon: 'cloud', short: 'Saved to your Claude account', long: 'Saved privately to your Claude account, so your history follows you to any device where you open Lexathlon. Only you can see it.' },
  saving: { icon: 'cloud', short: 'Saving…', long: 'Saving to your Claude account…' },
  offline: { icon: 'cloudOff', short: 'Will sync when back online', long: 'Can’t reach your Claude account right now. Keep playing: your progress syncs as soon as the connection returns.' },
  readonly: { icon: 'cloudOff', short: 'This copy can’t save', long: 'Your access to this shared copy is view-only, so results can’t be saved to your account. Ask the owner for Contributor access, or export a backup.' },
  unavailable: { icon: 'cloudOff', short: 'Sign in to keep progress', long: 'Sign in to Claude to keep progress between visits. Until then it lasts only while this page stays open.' },
};

export function SaveStatus({ long }: { long?: boolean }) {
  const s = useCloudStatus();
  const c = COPY[s];
  const warn = s === 'offline' || s === 'readonly' || s === 'unavailable';
  return (
    <p class={`save-status ${warn ? 'is-warn' : ''} ${long ? 'is-long' : ''}`} role="status">
      <Icon name={c.icon} size={long ? 20 : 16} />
      <span>{long ? c.long : c.short}</span>
    </p>
  );
}
