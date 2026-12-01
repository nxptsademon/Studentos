import { Icon } from './Icon';
import { dismiss, useToasts } from './toast';

export function Toaster() {
  const toasts = useToasts();
  return (
    <div className="toasts" role="region" aria-live="polite" aria-label="Notifications">
      {toasts.map(t => (
        <div className="toast" key={t.id}>
          <Icon name={t.icon ?? 'check'} size="sm" />
          <div>
            <b>{t.title}</b>
            {t.body && <span className="small">{t.body}</span>}
          </div>
          {t.action && <button type="button" className="act" onClick={() => { t.action!.run(); dismiss(t.id); }}>{t.action.label}</button>}
          <button type="button" className="x" aria-label="Dismiss" onClick={() => dismiss(t.id)}><Icon name="x" size="sm" /></button>
        </div>
      ))}
    </div>
  );
}
