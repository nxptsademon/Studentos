/** Native Windows notifications on the desktop (Tauri plugin), browser notifications elsewhere. */
import { isDesktop } from './desktop';

export async function notify(title: string, body: string): Promise<void> {
  try {
    if (isDesktop()) {
      const n = await import('@tauri-apps/plugin-notification');
      let ok = await n.isPermissionGranted();
      if (!ok) ok = (await n.requestPermission()) === 'granted';
      if (ok) n.sendNotification({ title, body });
      return;
    }
    if (typeof Notification === 'undefined') return;
    if (Notification.permission === 'default') await Notification.requestPermission();
    if (Notification.permission === 'granted') new Notification(title, { body });
  } catch (e) {
    console.warn('[StudentOS] notification failed', e);
  }
}
