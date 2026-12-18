/**
 * Card — surface container with spec radius + shadow + padding scale.
 *
 * Usage:
 *   <Card>content</Card>
 *   <Card padding="sm" className="mt-4">tighter card</Card>
 *   <Card as="section" aria-label="Summary">…</Card>
 *
 * padding:  sm (12px) | md (16px, default) | lg (20px) | none
 * as:       any HTML element tag string (default "div")
 */

const PADDING = {
  none: 'p-0',
  sm:   'p-3',       // 12px
  md:   'p-4',       // 16px — mobile default
  lg:   'p-5',       // 20px — desktop default
};

export default function Card({
  children,
  padding = 'md',
  className = '',
  as: Tag = 'div',
  ...rest
}) {
  return (
    <Tag
      className={[
        'bg-[--surface] rounded-[14px]',
        'shadow-[0_2px_8px_rgba(0,0,0,.06)]',
        'border border-[--border]',
        PADDING[padding] ?? PADDING.md,
        className,
      ].join(' ')}
      {...rest}
    >
      {children}
    </Tag>
  );
}
