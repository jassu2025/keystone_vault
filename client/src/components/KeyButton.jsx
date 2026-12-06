import { Link } from 'react-router-dom';

export default function KeyButton({
  children,
  variant = 'primary',
  type = 'button',
  to = null,
  disabled = false,
  loading = false,
  onClick,
  className = '',
  ariaLabel,
  ...rest
}) {
  const isDanger = variant === 'danger';
  const fill = isDanger ? '#DC143C' : '#00E5A0';
  const fillText = isDanger ? '#D9FFF1' : '#14171A';

  const baseClass = [
    'kb-root group relative isolate inline-flex min-h-[44px] cursor-pointer select-none items-center justify-center gap-2 overflow-hidden rounded-[12px] border border-[#262B31] bg-[#1C2024] px-[22px] text-[15px] font-medium leading-none tracking-[0.01em] text-[#D9FFF1] no-underline outline-none',
    'shadow-[inset_0_1px_0_rgba(217,255,241,0.06)] transition-[transform,box-shadow,border-color] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)]',
    'active:scale-[0.97]',
    isDanger
      ? 'hover:border-[#DC143C] hover:shadow-[inset_0_1px_0_rgba(217,255,241,0.06),0_10px_28px_-8px_rgba(220,20,60,0.55)] focus-visible:outline-2 focus-visible:outline-[#DC143C] focus-visible:outline-offset-[3px]'
      : 'hover:border-[#00E5A0] hover:shadow-[inset_0_1px_0_rgba(217,255,241,0.06),0_10px_28px_-8px_rgba(0,229,160,0.55)] focus-visible:outline-2 focus-visible:outline-[#00E5A0] focus-visible:outline-offset-[3px]',
    'disabled:pointer-events-none disabled:cursor-default disabled:opacity-50',
    'motion-reduce:transition-none motion-reduce:active:scale-100',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  const content = (
    <>
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -translate-x-full transition-transform duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] group-hover:translate-x-0 motion-reduce:transition-none"
        style={{ backgroundColor: fill }}
      />
      <span
        className="relative z-10 inline-flex items-center gap-2 transition-colors duration-200 group-hover:text-[var(--kb-fill-text)]"
        style={{ '--kb-fill-text': fillText }}
      >
        {loading ? 'Please wait...' : children}
      </span>
    </>
  );

  if (to) {
    return (
      <Link to={to} className={baseClass} aria-label={ariaLabel} {...rest}>
        {content}
      </Link>
    );
  }

  return (
    <button
      type={type}
      disabled={disabled || loading}
      onClick={onClick}
      className={baseClass}
      aria-label={ariaLabel}
      {...rest}
    >
      {content}
    </button>
  );
}
