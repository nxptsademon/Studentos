import { ICONS, type IconName } from './icons';

interface IconProps { name: IconName; size?: 'sm' | 'md' | 'lg'; className?: string; label?: string }

/** Inline stroke icon. Decorative by default; pass `label` to expose it to screen readers. */
export function Icon({ name, size = 'md', className, label }: IconProps) {
  const cls = ['icon', size !== 'md' ? size : '', className ?? ''].filter(Boolean).join(' ');
  return (
    <svg className={cls} viewBox="0 0 24 24" aria-hidden={label ? undefined : true} role={label ? 'img' : undefined} aria-label={label}
      dangerouslySetInnerHTML={{ __html: ICONS[name] }} />
  );
}
