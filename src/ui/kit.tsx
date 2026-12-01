/** Small presentational building blocks shared by every page. */
import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { Icon } from './Icon';
import type { IconName } from './icons';

type Variant = 'default' | 'primary' | 'accent' | 'ghost' | 'danger';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: 'sm' | 'md';
  icon?: IconName;
  /** Render as a square icon button; `title`/`aria-label` is then required for accessibility. */
  iconOnly?: boolean;
}

export function Button({ variant = 'default', size = 'md', icon, iconOnly, className, children, type = 'button', ...rest }: ButtonProps) {
  const cls = ['btn', variant !== 'default' ? variant : '', size === 'sm' ? 'sm' : '', iconOnly ? 'icon-only' : '', className ?? ''].filter(Boolean).join(' ');
  return (
    <button type={type} className={cls} aria-label={iconOnly ? (rest['aria-label'] ?? rest.title) : undefined} {...rest}>
      {icon && <Icon name={icon} size={size === 'sm' ? 'sm' : 'md'} />}
      {children}
    </button>
  );
}

export function Card({ title, icon, action, className, children }: { title?: ReactNode; icon?: IconName; action?: ReactNode; className?: string; children: ReactNode }) {
  return (
    <section className={['card', className ?? ''].filter(Boolean).join(' ')}>
      {(title || action) && (
        <header className="card-head">
          <h2>{icon && <Icon name={icon} size="sm" />}{title}</h2>
          {action}
        </header>
      )}
      {children}
    </section>
  );
}

export function EmptyState({ icon = 'check', title, children }: { icon?: IconName; title: string; children?: ReactNode }) {
  return (
    <div className="empty" role="status">
      <Icon name={icon} />
      <b>{title}</b>
      {children && <span className="small">{children}</span>}
    </div>
  );
}

export function Badge({ tone, children }: { tone?: 'accent' | 'ok' | 'bad'; children: ReactNode }) {
  return <span className={['badge', tone ?? ''].filter(Boolean).join(' ')}>{children}</span>;
}

export function Spinner({ label = 'Loading' }: { label?: string }) {
  return <div className="spinner" role="progressbar" aria-label={label} />;
}

export function ProgressBar({ value, color, label }: { value: number; color?: string; label?: string }) {
  const v = Math.max(0, Math.min(100, value));
  return (
    <div className="bar" role="progressbar" aria-valuenow={Math.round(v)} aria-valuemin={0} aria-valuemax={100} aria-label={label}>
      <i style={{ width: `${v}%`, ...(color ? { ['--c' as string]: color } : {}) }} />
    </div>
  );
}

export function Switch({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return <button type="button" className="switch" role="switch" aria-checked={checked} aria-label={label} onClick={() => onChange(!checked)} />;
}

export function Segmented<T extends string | number>({ value, options, onChange, label }: { value: T; options: readonly { value: T; label: ReactNode; icon?: IconName }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div className="seg" role="group" aria-label={label}>
      {options.map(o => (
        <button type="button" key={String(o.value)} aria-pressed={o.value === value} onClick={() => onChange(o.value)}>
          {o.icon && <Icon name={o.icon} size="sm" />}{o.label}
        </button>
      ))}
    </div>
  );
}
