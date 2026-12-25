import React from 'react';
import {
  Utensils,
  TrainFront,
  ShoppingBag,
  ShoppingBasket,
  ReceiptText,
  GraduationCap,
  HeartPulse,
  Film,
  Plane,
  Smile,
  Wallet,
  X,
} from 'lucide-react';
import { ExpenseCategory } from '../../types/finance';

export const CategoryIcon: React.FC<{ category: ExpenseCategory; className?: string }> = ({
  category,
  className = 'h-4 w-4',
}) => {
  switch (category) {
    case 'Food':
    case 'Food & Dining':
      return <Utensils className={className} aria-hidden="true" />;
    case 'Transport':
      return <TrainFront className={className} aria-hidden="true" />;
    case 'Shopping':
      return <ShoppingBag className={className} aria-hidden="true" />;
    case 'Groceries':
      return <ShoppingBasket className={className} aria-hidden="true" />;
    case 'Bills':
    case 'Bills & Utilities':
      return <ReceiptText className={className} aria-hidden="true" />;
    case 'Education':
      return <GraduationCap className={className} aria-hidden="true" />;
    case 'Health':
      return <HeartPulse className={className} aria-hidden="true" />;
    case 'Entertainment':
      return <Film className={className} aria-hidden="true" />;
    case 'Travel':
      return <Plane className={className} aria-hidden="true" />;
    case 'Personal Care':
      return <Smile className={className} aria-hidden="true" />;
    default:
      return <Wallet className={className} aria-hidden="true" />;
  }
};

interface ProgressBarProps {
  value: number;
  max: number;
  tone?: 'emerald' | 'forest' | 'amber' | 'danger' | 'onDark';
  heightClass?: string;
  label?: string;
}

export const ProgressBar: React.FC<ProgressBarProps> = ({
  value,
  max,
  tone = 'emerald',
  heightClass = 'h-2',
  label,
}) => {
  const pct = max > 0 ? Math.max(0, Math.min(100, Math.round((value / max) * 100))) : 0;

  const trackClass = tone === 'onDark' ? 'bg-white/15' : 'bg-[#EAF0EC]';
  const fillClass =
    tone === 'onDark'
      ? 'bg-[#6CE0AC]'
      : tone === 'forest'
        ? 'bg-[#123D32]'
        : tone === 'amber'
          ? 'bg-[#E5A32E]'
          : tone === 'danger'
            ? 'bg-[#C44D42]'
            : 'bg-[#16A36A]';

  return (
    <div
      className={`w-full overflow-hidden rounded-full ${heightClass} ${trackClass}`}
      role="progressbar"
      aria-valuenow={pct}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={label || 'Progress'}
    >
      <div
        className={`h-full rounded-full transition-all duration-300 ease-out ${fillClass}`}
        style={{ width: `${pct}%` }}
      />
    </div>
  );
};

interface SurfaceCardProps {
  children: React.ReactNode;
  className?: string;
}

export const SurfaceCard: React.FC<SurfaceCardProps> = ({ children, className = '' }) => (
  <section
    className={`bg-white border border-[#E2E8E3] rounded-2xl ${className}`}
  >
    {children}
  </section>
);

interface SectionHeaderProps {
  title: string;
  meta?: string;
  action?: React.ReactNode;
}

export const SectionHeader: React.FC<SectionHeaderProps> = ({ title, meta, action }) => (
  <div className="flex items-start justify-between gap-4">
    <div className="min-w-0">
      <h2 className="font-display text-[17px] font-semibold tracking-tight text-[#202B27]">
        {title}
      </h2>
      {meta && (
        <p className="mt-0.5 text-[13px] text-[#52605A] leading-snug">{meta}</p>
      )}
    </div>
    {action && <div className="shrink-0">{action}</div>}
  </div>
);

interface EmptyStateProps {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  title,
  description,
  actionLabel,
  onAction,
}) => (
  <div className="py-10 px-6 text-center">
    <p className="font-display text-[15px] font-semibold text-[#202B27]">{title}</p>
    <p className="mt-1.5 text-[13px] text-[#52605A] max-w-sm mx-auto leading-relaxed">
      {description}
    </p>
    {actionLabel && onAction && (
      <button
        type="button"
        onClick={onAction}
        className="mt-4 inline-flex items-center justify-center rounded-xl bg-[#123D32] px-4 py-2.5 text-[13px] font-medium text-white hover:bg-[#0C2B23] transition-colors whitespace-nowrap"
      >
        {actionLabel}
      </button>
    )}
  </div>
);

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  cancelLabel?: string;
  onConfirm: () => void;
  onClose: () => void;
  children?: React.ReactNode;
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  open,
  title,
  description,
  confirmLabel,
  cancelLabel = 'Cancel',
  onConfirm,
  onClose,
  children,
}) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0C2B23]/45 backdrop-blur-[2px] p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pw-dialog-title"
      onClick={onClose}
    >
      <div
        className="animate-sheet-in w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-2xl border border-[#E2E8E3] p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-[#DCE3DE] sm:hidden" />
        <div className="flex items-start justify-between gap-4">
          <h3
            id="pw-dialog-title"
            className="font-display text-[18px] font-semibold text-[#202B27] tracking-tight"
          >
            {title}
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="h-9 w-9 -mr-2 -mt-1 rounded-xl flex items-center justify-center text-[#52605A] hover:bg-[#F1F5F2] transition-colors shrink-0"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <p className="mt-2 text-[14px] text-[#52605A] leading-relaxed">{description}</p>
        {children && <div className="mt-4">{children}</div>}
        <div className="mt-6 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-4 py-2 rounded-xl border border-[#DCE3DE] text-[14px] font-medium text-[#202B27] hover:bg-[#F4F7F5] transition-colors whitespace-nowrap"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="min-h-[44px] px-5 py-2 rounded-xl bg-[#123D32] text-[14px] font-medium text-white hover:bg-[#0C2B23] transition-colors whitespace-nowrap"
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};

interface LoadingSkeletonProps {
  lines?: number;
}

export const LoadingSkeleton: React.FC<LoadingSkeletonProps> = ({ lines = 3 }) => (
  <div className="space-y-2.5 animate-pulse" aria-hidden="true">
    {Array.from({ length: lines }).map((_, idx) => (
      <div
        key={idx}
        className={`h-3.5 rounded-md bg-[#E8EEE9] ${
          idx === lines - 1 ? 'w-2/3' : 'w-full'
        }`}
      />
    ))}
  </div>
);
