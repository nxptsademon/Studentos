/** Provider registry. Adding a school system = registering one adapter here. */
import type { Provider } from './types';
import { icalProvider, managebacProvider } from './providers/ical';
import { onerosterProvider } from './providers/oneroster';
import { sandboxProvider } from './providers/sandbox';

const providers = new Map<string, Provider>();
export function register(p: Provider): Provider {
  if (!p.id || typeof p.read !== 'function') throw new Error('Invalid provider');
  providers.set(p.id, p);
  return p;
}
export const getProvider = (id: string) => providers.get(id);
export const listProviders = () => [...providers.values()];

[managebacProvider, onerosterProvider, icalProvider, sandboxProvider].forEach(register);
