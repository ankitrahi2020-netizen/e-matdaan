import React from 'react';
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';
import type { ToastItem } from '../context/useApp';

export function Card({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={`civic-card bg-white rounded-2xl border border-slate-200/80 shadow-sm p-5 sm:p-6 ${className}`}>
      {children}
    </div>
  );
}

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'saffron' | 'success' | 'danger' | 'outline' | 'outlineLight' | 'ghost';
  size?: 'sm' | 'md' | 'lg';
}

const BTN_VARIANTS: Record<NonNullable<ButtonProps['variant']>, string> = {
  primary: 'bg-[#0B1F3A] hover:bg-[#16335B] text-white shadow-sm',
  saffron: 'bg-[#FF9933] hover:bg-[#ea841d] text-[#0B1F3A] font-bold shadow-sm',
  success: 'bg-[#138808] hover:bg-[#0f6e06] text-white shadow-sm',
  danger: 'bg-red-600 hover:bg-red-700 text-white shadow-sm',
  outline: 'bg-white hover:bg-slate-50 text-[#0B1F3A] border border-slate-300',
  outlineLight: 'bg-white/5 hover:bg-white/15 text-white border-2 border-white/80',
  ghost: 'bg-transparent hover:bg-slate-100 text-slate-700',
};

const BTN_SIZES: Record<NonNullable<ButtonProps['size']>, string> = {
  sm: 'min-h-[44px] px-3.5 py-2 text-sm',
  md: 'min-h-[44px] px-5 py-2.5 text-sm sm:text-base',
  lg: 'min-h-[48px] px-6 py-3 text-base',
};

export function Button({
  variant = 'primary',
  size = 'md',
  className = '',
  children,
  ...props
}: ButtonProps) {
  return (
    <button
      className={`touch-target inline-flex items-center justify-center gap-2 rounded-xl font-semibold transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer ${BTN_VARIANTS[variant]} ${BTN_SIZES[size]} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}

export function Badge({
  children,
  variant = 'neutral',
  className = '',
}: {
  children: React.ReactNode;
  variant?: 'navy' | 'saffron' | 'green' | 'red' | 'amber' | 'neutral' | 'purple';
  className?: string;
}) {
  const styles = {
    navy: 'bg-[#0B1F3A]/10 text-[#0B1F3A] border-[#0B1F3A]/20',
    saffron: 'bg-orange-100 text-orange-900 border-orange-300',
    green: 'bg-emerald-100 text-[#138808] border-emerald-300',
    red: 'bg-red-100 text-red-800 border-red-300',
    amber: 'bg-amber-100 text-amber-900 border-amber-300',
    neutral: 'bg-slate-100 text-slate-700 border-slate-200',
    purple: 'bg-purple-100 text-purple-800 border-purple-200',
  }[variant];

  return (
    <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold border ${styles} ${className}`}>
      {children}
    </span>
  );
}

export function SimulatedBadge({ label = 'SIMULATED' }: { label?: string }) {
  return (
    <Badge variant="purple" className="uppercase tracking-wider text-[10px]">
      🧪 {label}
    </Badge>
  );
}

export function AlertBanner({
  variant = 'info',
  title,
  children,
  className = '',
}: {
  variant?: 'info' | 'success' | 'warning' | 'error';
  title?: string;
  children: React.ReactNode;
  className?: string;
}) {
  const styles = {
    info: 'bg-blue-50 border-blue-200 text-blue-950',
    success: 'bg-emerald-50 border-emerald-200 text-emerald-950',
    warning: 'bg-amber-50 border-amber-300 text-amber-950',
    error: 'bg-red-50 border-red-300 text-red-950',
  }[variant];

  const Icon = {
    info: Info,
    success: CheckCircle2,
    warning: AlertTriangle,
    error: XCircle,
  }[variant];

  return (
    <div
      role={variant === 'error' || variant === 'warning' ? 'alert' : 'status'}
      className={`flex items-start gap-3 p-4 rounded-xl border text-sm ${styles} ${className}`}
    >
      <Icon size={18} className="mt-0.5 shrink-0" aria-hidden="true" />
      <div className="flex-1">
        {title && <div className="font-bold mb-0.5">{title}</div>}
        <div>{children}</div>
      </div>
    </div>
  );
}

export function Stepper({ steps, currentIndex }: { steps: string[]; currentIndex: number }) {
  return (
    <nav aria-label="Progress steps" className="mb-6">
      <ol className="flex items-center justify-between gap-2">
        {steps.map((label, idx) => {
          const done = idx < currentIndex;
          const active = idx === currentIndex;
          return (
            <li key={label} className="flex-1 flex items-center gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  aria-current={active ? 'step' : undefined}
                  className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold shrink-0 border-2 transition-colors ${
                    done
                      ? 'bg-[#138808] border-[#138808] text-white'
                      : active
                      ? 'bg-[#0B1F3A] border-[#0B1F3A] text-white'
                      : 'bg-white border-slate-300 text-slate-500'
                  }`}
                >
                  {done ? '✓' : idx + 1}
                </span>
                <span
                  className={`text-xs font-semibold truncate hidden sm:inline ${
                    active ? 'text-[#0B1F3A]' : done ? 'text-[#138808]' : 'text-slate-500'
                  }`}
                >
                  {label}
                </span>
              </div>
              {idx < steps.length - 1 && (
                <div className={`h-0.5 flex-1 rounded ${done ? 'bg-[#138808]' : 'bg-slate-200'}`} aria-hidden="true" />
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

export function SkeletonCard() {
  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-6 animate-pulse space-y-3" aria-busy="true">
      <div className="h-5 bg-slate-200 rounded w-1/3" />
      <div className="h-4 bg-slate-200 rounded w-2/3" />
      <div className="h-24 bg-slate-100 rounded-xl" />
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <Card className="text-center py-12">
      <div className="mx-auto w-14 h-14 rounded-2xl bg-slate-100 text-slate-500 flex items-center justify-center mb-3">
        {icon}
      </div>
      <h3 className="text-lg font-bold text-[#0B1F3A]">{title}</h3>
      <p className="text-sm text-slate-600 max-w-md mx-auto mt-1 mb-4">{description}</p>
      {action}
    </Card>
  );
}

export function InfoTooltip({ label, text }: { label: string; text: string }) {
  return (
    <span className="relative inline-flex items-center gap-1 group" tabIndex={0} aria-label={`${label}: ${text}`}>
      <span className="underline decoration-dotted underline-offset-4 cursor-help font-medium">{label}</span>
      <Info size={14} className="text-slate-500" aria-hidden="true" />
      <span
        role="tooltip"
        className="pointer-events-none opacity-0 group-hover:opacity-100 group-focus:opacity-100 transition-opacity absolute bottom-full left-1/2 -translate-x-1/2 mb-2 w-72 p-3 rounded-xl bg-[#0B1F3A] text-white text-xs shadow-xl z-50 leading-relaxed"
      >
        {text}
      </span>
    </span>
  );
}

export function ToastViewport({
  toasts,
  onDismiss,
}: {
  toasts: ToastItem[];
  onDismiss: (id: string) => void;
}) {
  if (toasts.length === 0) return null;
  return (
    <div
      className="fixed top-24 right-4 z-50 flex flex-col gap-2 w-[calc(100%-2rem)] max-w-sm"
      aria-live="polite"
      aria-atomic="true"
    >
      {toasts.map((t) => {
        const bg =
          t.variant === 'error'
            ? 'bg-red-900 border-red-700'
            : t.variant === 'success'
            ? 'bg-[#138808] border-emerald-700'
            : t.variant === 'warning'
            ? 'bg-amber-700 border-amber-600'
            : 'bg-[#0B1F3A] border-slate-700';
        return (
          <div key={t.id} className={`${bg} text-white rounded-xl border p-3.5 shadow-xl flex items-start gap-3`}>
            <div className="flex-1 min-w-0">
              <div className="font-bold text-sm">{t.title}</div>
              {t.description && <div className="text-xs text-white/90 mt-0.5 break-words">{t.description}</div>}
            </div>
            <button
              onClick={() => onDismiss(t.id)}
              className="min-h-[32px] min-w-[32px] flex items-center justify-center rounded-lg hover:bg-white/15 cursor-pointer"
              aria-label="Dismiss notification"
            >
              <X size={15} />
            </button>
          </div>
        );
      })}
    </div>
  );
}
