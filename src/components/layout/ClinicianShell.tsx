import {
  CalendarClock,
  ClipboardList,
  FileText,
  LayoutDashboard,
  LogOut,
  Menu,
  Users,
  X,
} from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { DEMO_IMAGES } from '../../data/demoData';
import type { ClinicianSection, ScreenId } from '../../types/reva';
import { Avatar } from '../common/Avatar';
import { BrandLogo } from '../common/BrandLogo';

interface ClinicianShellProps {
  activeSection: ClinicianSection;
  onSelectSection: (section: ClinicianSection) => void;
  onNavigate: (screen: ScreenId) => void;
  onSwitchRole: () => void;
  pendingCount: number;
  reviewCount: number;
  children: ReactNode;
}

export function ClinicianShell({
  activeSection,
  onSelectSection,
  onNavigate,
  onSwitchRole,
  pendingCount,
  reviewCount,
  children,
}: ClinicianShellProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const navItems: Array<{
    id: ClinicianSection;
    label: string;
    icon: typeof LayoutDashboard;
    count?: number;
  }> = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'patients', label: 'Patients', icon: Users },
    { id: 'checkins', label: 'Check-Ins', icon: ClipboardList, count: reviewCount + pendingCount },
    { id: 'appointments', label: 'Appointments', icon: CalendarClock },
  ];

  const handleSelect = (section: ClinicianSection) => {
    onSelectSection(section);
    setMobileMenuOpen(false);
  };

  return (
    <div className="min-h-screen bg-[#F7F9F7] text-[#172623] lg:flex">
      {/* Desktop sidebar */}
      <aside className="hidden lg:flex lg:w-[252px] lg:shrink-0 lg:flex-col lg:border-r lg:border-[#DDE6E1] lg:bg-white lg:sticky lg:top-0 lg:h-screen">
        <div className="flex h-16 items-center px-6 border-b border-[#EDF2EF]">
          <button
            type="button"
            onClick={() => handleSelect('overview')}
            className="rounded-lg focus-visible:outline-2 focus-visible:outline-offset-4"
            aria-label="Go to clinician overview"
          >
            <BrandLogo />
          </button>
        </div>

        <nav aria-label="Clinician workspace navigation" className="flex-1 px-3 py-5 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelect(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`flex w-full min-h-[44px] items-center justify-between gap-3 rounded-xl px-3.5 text-sm font-medium transition-colors ${
                  active
                    ? 'bg-[#DDF3E9] text-[#145C50]'
                    : 'text-[#50635E] hover:bg-[#F7F9F7] hover:text-[#172623]'
                }`}
              >
                <span className="inline-flex items-center gap-3 whitespace-nowrap">
                  <Icon className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
                  {item.label}
                </span>
                {typeof item.count === 'number' && item.count > 0 ? (
                  <span className="text-xs font-medium tabular-nums text-[#145C50]">
                    {item.count}
                  </span>
                ) : null}
              </button>
            );
          })}

          <div className="pt-5 mt-5 border-t border-[#EDF2EF] space-y-1">
            <button
              type="button"
              onClick={() => onNavigate('recovery-plan')}
              className="flex w-full min-h-[44px] items-center gap-3 rounded-xl px-3.5 text-sm font-medium text-[#50635E] transition-colors hover:bg-[#F7F9F7] hover:text-[#172623] whitespace-nowrap"
            >
              <FileText className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
              Sample Recovery Plan
            </button>
          </div>
        </nav>

        <div className="border-t border-[#EDF2EF] p-4 space-y-3">
          <div className="flex items-center gap-3 px-1">
            <Avatar name="Dr. Claire Bennett" src={DEMO_IMAGES.clinicianAvatar} size="sm" />
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-[#172623]">Dr. Claire Bennett</p>
              <p className="truncate text-xs text-[#667A75]">Clinician demo profile</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onSwitchRole}
            className="flex w-full min-h-[40px] items-center justify-center gap-2 rounded-xl border border-[#DDE6E1] bg-white px-3 text-[13px] font-medium text-[#172623] transition-colors hover:bg-[#F7F9F7] whitespace-nowrap"
          >
            <LogOut className="h-3.5 w-3.5 text-[#50635E]" aria-hidden="true" />
            Switch demo role
          </button>
        </div>
      </aside>

      {/* Mobile header */}
      <div className="lg:hidden sticky top-0 z-30 flex h-[54px] items-center justify-between border-b border-[#DDE6E1] bg-white px-4">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            aria-label="Open clinician navigation menu"
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-[#172623] hover:bg-[#F7F9F7]"
          >
            <Menu className="h-5 w-5" aria-hidden="true" />
          </button>
          <BrandLogo compact />
        </div>
        <button
          type="button"
          onClick={onSwitchRole}
          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#DDE6E1] px-3 text-[13px] font-medium text-[#172623] whitespace-nowrap"
        >
          <LogOut className="h-3.5 w-3.5 text-[#50635E]" aria-hidden="true" />
          Role
        </button>
      </div>

      {/* Mobile slide-over drawer */}
      {mobileMenuOpen ? (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-[#0B231F]/40"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 flex w-[272px] max-w-[82vw] flex-col bg-white shadow-xl">
            <div className="flex h-14 items-center justify-between px-4 border-b border-[#EDF2EF]">
              <BrandLogo compact />
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close navigation menu"
                className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-[#50635E] hover:bg-[#F7F9F7]"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = activeSection === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelect(item.id)}
                    className={`flex w-full min-h-[46px] items-center justify-between rounded-xl px-3.5 text-sm font-medium ${
                      active ? 'bg-[#DDF3E9] text-[#145C50]' : 'text-[#50635E] hover:bg-[#F7F9F7]'
                    }`}
                  >
                    <span className="inline-flex items-center gap-3">
                      <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
                      {item.label}
                    </span>
                    {typeof item.count === 'number' && item.count > 0 ? (
                      <span className="text-xs font-medium tabular-nums text-[#145C50]">
                        {item.count}
                      </span>
                    ) : null}
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onNavigate('recovery-plan');
                }}
                className="flex w-full min-h-[46px] items-center gap-3 rounded-xl px-3.5 text-sm font-medium text-[#50635E] hover:bg-[#F7F9F7]"
              >
                <FileText className="h-[18px] w-[18px]" aria-hidden="true" />
                Sample Recovery Plan
              </button>
            </nav>
            <div className="border-t border-[#EDF2EF] p-4 flex items-center gap-3">
              <Avatar name="Dr. Claire Bennett" src={DEMO_IMAGES.clinicianAvatar} size="sm" />
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-[#172623]">Dr. Claire Bennett</p>
                <p className="truncate text-xs text-[#667A75]">Fictional demo clinician</p>
              </div>
            </div>
          </aside>
        </div>
      ) : null}

      <div className="flex-1 min-w-0">
        <main className="mx-auto w-full max-w-[1160px] px-4 sm:px-6 lg:px-8 py-6 lg:py-8">
          {children}
        </main>
      </div>
    </div>
  );
}
