import { ClipboardCheck, FileText, Home, LogOut, PhoneCall } from 'lucide-react';
import type { ReactNode } from 'react';
import type { ScreenId, UserRole } from '../../types/reva';
import { Avatar } from '../common/Avatar';
import { BrandLogo } from '../common/BrandLogo';

interface AppShellProps {
  role: UserRole;
  userName: string;
  userAvatar?: string;
  activeScreen: ScreenId;
  onNavigate: (screen: ScreenId) => void;
  onOpenCareTeam: () => void;
  onSwitchRole: () => void;
  children: ReactNode;
}

export function AppShell({
  role,
  userName,
  userAvatar,
  activeScreen,
  onNavigate,
  onOpenCareTeam,
  onSwitchRole,
  children,
}: AppShellProps) {
  const homeScreen: ScreenId =
    role === 'caregiver' ? 'caregiver-dashboard' : 'patient-dashboard';

  const navItems: Array<{
    id: string;
    label: string;
    icon: typeof Home;
    active: boolean;
    onClick: () => void;
  }> =
    role === 'caregiver'
      ? [
          {
            id: 'home',
            label: 'Overview',
            icon: Home,
            active: activeScreen === 'caregiver-dashboard',
            onClick: () => onNavigate('caregiver-dashboard'),
          },
          {
            id: 'plan',
            label: 'Recovery Plan',
            icon: FileText,
            active: activeScreen === 'recovery-plan',
            onClick: () => onNavigate('recovery-plan'),
          },
          {
            id: 'care',
            label: 'Care Team',
            icon: PhoneCall,
            active: false,
            onClick: onOpenCareTeam,
          },
        ]
      : [
          {
            id: 'home',
            label: 'Home',
            icon: Home,
            active: activeScreen === 'patient-dashboard',
            onClick: () => onNavigate('patient-dashboard'),
          },
          {
            id: 'plan',
            label: 'Recovery Plan',
            icon: FileText,
            active: activeScreen === 'recovery-plan',
            onClick: () => onNavigate('recovery-plan'),
          },
          {
            id: 'checkin',
            label: 'Check-In',
            icon: ClipboardCheck,
            active: activeScreen === 'daily-checkin',
            onClick: () => onNavigate('daily-checkin'),
          },
          {
            id: 'care',
            label: 'Care Team',
            icon: PhoneCall,
            active: false,
            onClick: onOpenCareTeam,
          },
        ];

  return (
    <div className="min-h-screen bg-[#F7F9F7] text-[#172623] flex flex-col">
      {/* Compact single-row top bar: 52px mobile, 64px desktop (keeps mobile sticky total well under 15%) */}
      <header className="sticky top-0 z-30 border-b border-[#DDE6E1] bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex h-[52px] md:h-16 max-w-6xl items-center justify-between gap-4 md:gap-8 px-4 sm:px-6 lg:px-8">
          <button
            type="button"
            onClick={() => onNavigate(homeScreen)}
            className="focus-visible:outline-2 focus-visible:outline-offset-4 rounded-lg whitespace-nowrap shrink-0"
            aria-label="Go to REVA home"
          >
            <BrandLogo compact />
          </button>

          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-7"
          >
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={item.onClick}
                aria-current={item.active ? 'page' : undefined}
                className={`relative py-2 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                  item.active
                    ? 'text-[#145C50]'
                    : 'text-[#50635E] hover:text-[#172623]'
                }`}
              >
                {item.label}
                {item.active ? (
                  <span
                    className="absolute bottom-0 left-0 right-0 h-0.5 rounded-full bg-[#145C50]"
                    aria-hidden="true"
                  />
                ) : null}
              </button>
            ))}
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onSwitchRole}
              className="inline-flex min-h-[38px] md:min-h-[40px] items-center gap-2 rounded-xl border border-[#DDE6E1] bg-white px-3.5 text-[13px] font-medium text-[#172623] transition-colors hover:bg-[#F7F9F7] whitespace-nowrap shrink-0"
            >
              <LogOut className="h-3.5 w-3.5 text-[#50635E]" aria-hidden="true" />
              <span>Switch role</span>
            </button>
            <div className="hidden lg:flex items-center">
              <Avatar name={userName} src={userAvatar} size="sm" />
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 sm:px-6 lg:px-8 pt-6 pb-24 md:py-8">
        {children}
      </main>

      {/* Mobile bottom navigation bar: 60px high (total sticky = 52 + 60 = 112px = 13.2% of 844px viewport) */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-30 border-t border-[#DDE6E1] bg-white/95 backdrop-blur-md pb-safe"
      >
        <div
          className={`grid h-[60px] items-center ${role === 'caregiver' ? 'grid-cols-3' : 'grid-cols-4'}`}
        >
          {navItems.map((item) => {
            const Icon = item.icon;
            const shortLabel =
              item.label === 'Recovery Plan' ? 'Plan' : item.label;
            return (
              <button
                key={item.id}
                type="button"
                onClick={item.onClick}
                aria-current={item.active ? 'page' : undefined}
                className={`flex min-h-[48px] flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors ${
                  item.active ? 'text-[#145C50]' : 'text-[#50635E]'
                }`}
              >
                <Icon className="h-5 w-5" aria-hidden="true" />
                <span className="whitespace-nowrap">{shortLabel}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
