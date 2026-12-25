import React from 'react';
import {
  Home,
  PauseCircle,
  ShieldAlert,
  Landmark,
  Mic,
  Plus,
} from 'lucide-react';
import { NavTab } from '../types/finance';
import { BrandLogo } from './ui/BrandLogo';

interface NavigationProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  onOpenQuickLog: () => void;
  onOpenVoice: () => void;
  unusedLeaksCount: number;
}

const NAV_ITEMS: {
  id: NavTab;
  label: string;
  description: string;
  icon: React.FC<{ className?: string; strokeWidth?: number }>;
}[] = [
  { id: 'today', label: 'Today', description: 'Daily balance & spend', icon: Home },
  { id: 'pause', label: 'Pause', description: 'Purchase check assistant', icon: PauseCircle },
  { id: 'leaks', label: 'Leaks', description: 'Subscriptions & mandates', icon: ShieldAlert },
  { id: 'vault', label: 'PennyVault', description: 'Savings & investing guide', icon: Landmark },
];

export const DesktopSidebar: React.FC<NavigationProps> = ({
  activeTab,
  onSelectTab,
  onOpenQuickLog,
  onOpenVoice,
  unusedLeaksCount,
}) => {
  return (
    <aside className="hidden lg:flex lg:flex-col lg:w-[256px] lg:shrink-0 lg:sticky lg:top-0 lg:h-screen bg-white border-r border-[#E2E8E3] px-5 py-6">
      <div className="flex items-center gap-3 px-1">
        <BrandLogo size="md" />
        <span className="font-display text-[20px] font-bold tracking-tight text-[#123D32] whitespace-nowrap">
          PennyWise
        </span>
      </div>

      <nav className="mt-9 flex-1 space-y-1.5" aria-label="Primary navigation">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`w-full flex items-center justify-between gap-3 px-3.5 py-3 rounded-xl text-left transition-colors min-h-[48px] ${
                isActive
                  ? 'bg-[#E8F5EE] text-[#123D32]'
                  : 'text-[#52605A] hover:bg-[#F3F6F4] hover:text-[#202B27]'
              }`}
            >
              <span className="flex items-center gap-3 min-w-0">
                <Icon
                  className={`h-[19px] w-[19px] shrink-0 ${
                    isActive ? 'text-[#123D32]' : 'text-[#7B8781]'
                  }`}
                  strokeWidth={isActive ? 2.2 : 1.85}
                />
                <span className={`text-[14px] whitespace-nowrap ${isActive ? 'font-semibold' : 'font-medium'}`}>
                  {item.label}
                </span>
              </span>
              {item.id === 'leaks' && unusedLeaksCount > 0 && (
                <span
                  className="text-[12px] font-semibold tabular-nums text-[#7C5208]"
                  aria-label={`${unusedLeaksCount} subscriptions need review`}
                >
                  {unusedLeaksCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="space-y-2.5 pt-5 border-t border-[#ECF0ED]">
        <button
          type="button"
          onClick={onOpenQuickLog}
          className="w-full min-h-[44px] flex items-center justify-center gap-2 rounded-xl border border-[#DCE3DE] bg-white px-4 py-2.5 text-[14px] font-medium text-[#123D32] hover:bg-[#F3F6F4] transition-colors whitespace-nowrap"
        >
          <Plus className="h-4 w-4 shrink-0" />
          Log cash expense
        </button>
        <button
          type="button"
          onClick={onOpenVoice}
          className="w-full min-h-[44px] flex items-center justify-center gap-2 rounded-xl bg-[#123D32] px-4 py-2.5 text-[14px] font-medium text-white hover:bg-[#0C2B23] transition-colors whitespace-nowrap"
        >
          <Mic className="h-4 w-4 shrink-0" />
          Voice assistant
        </button>
      </div>
    </aside>
  );
};

export const BottomNav: React.FC<{
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  unusedLeaksCount: number;
}> = ({ activeTab, onSelectTab, unusedLeaksCount }) => {
  return (
    <nav
      className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-[#E2E8E3] pb-safe"
      aria-label="Bottom navigation"
    >
      <div className="grid grid-cols-4 h-[64px] max-w-xl mx-auto">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`relative flex flex-col items-center justify-center gap-1 min-h-[44px] transition-colors ${
                isActive ? 'text-[#123D32]' : 'text-[#52605A]'
              }`}
            >
              {isActive && (
                <span
                  className="absolute top-0 left-1/2 -translate-x-1/2 h-[2.5px] w-8 rounded-b-full bg-[#123D32]"
                  aria-hidden="true"
                />
              )}
              <span className="relative flex items-center justify-center">
                <Icon className="h-[21px] w-[21px]" strokeWidth={isActive ? 2.25 : 1.8} />
                {item.id === 'leaks' && unusedLeaksCount > 0 && (
                  <span
                    className="sr-only"
                  >
                    {unusedLeaksCount} unused subscriptions
                  </span>
                )}
              </span>
              <span
                className={`text-[11px] leading-none whitespace-nowrap ${
                  isActive ? 'font-semibold text-[#123D32]' : 'font-medium text-[#52605A]'
                }`}
              >
                {item.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
