import { ArrowRight, Check, HeartHandshake, Stethoscope, User } from 'lucide-react';
import { useState } from 'react';
import { DEMO_IMAGES, ROLE_OPTIONS } from '../../data/demoData';
import type { UserRole } from '../../types/reva';
import { BrandLogo } from '../common/BrandLogo';
import { DemoNotice } from '../common/DemoNotice';

interface WelcomeScreenProps {
  selectedRole: UserRole;
  onSelectRole: (role: UserRole) => void;
  onContinue: () => void;
}

const ROLE_ICONS: Record<UserRole, typeof User> = {
  patient: User,
  clinician: Stethoscope,
  caregiver: HeartHandshake,
};

export function WelcomeScreen({
  selectedRole,
  onSelectRole,
  onContinue,
}: WelcomeScreenProps) {
  const [heroError, setHeroError] = useState(false);

  return (
    <div className="min-h-screen bg-[#F7F9F7] text-[#172623] flex flex-col">
      <main className="mx-auto flex w-full max-w-6xl flex-1 items-center px-4 py-8 sm:px-6 lg:px-8 lg:py-12">
        <div className="grid w-full grid-cols-1 gap-8 lg:grid-cols-12 lg:items-stretch lg:gap-10">
          {/* Left editorial welcome panel */}
          <section className="lg:col-span-6 flex flex-col justify-between gap-6">
            <div className="space-y-5">
              <BrandLogo />
              <div className="space-y-3">
                <h1 className="text-[clamp(2rem,3.6vw,3rem)] font-bold leading-[1.1] tracking-tight text-[#172623]">
                  Your recovery, supported.
                </h1>
                <p className="max-w-xl text-[16px] leading-relaxed text-[#50635E]">
                  REVA helps patients after hospital discharge stay organized around their
                  recovery plan, daily check-ins, caregiver support, and clinic follow-ups.
                </p>
              </div>
            </div>

            <div className="relative overflow-hidden rounded-2xl border border-[#DDE6E1] bg-[#ECF8F2] aspect-[4/3] lg:aspect-auto lg:flex-1 lg:min-h-[300px]">
              {heroError ? (
                <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[#DDF3E9] to-[#ECF8F2] p-8 text-center">
                  <div className="max-w-xs space-y-2">
                    <p className="text-lg font-semibold text-[#145C50]">Calm home recovery</p>
                    <p className="text-sm text-[#3E524D]">
                      Clear daily guidance for patients, clinicians, and family caregivers.
                    </p>
                  </div>
                </div>
              ) : (
                <>
                  <img
                    src={DEMO_IMAGES.welcomeHero}
                    alt="Sunlit living room prepared for calm home recovery with linen sofa and tea"
                    referrerPolicy="no-referrer"
                    onError={() => setHeroError(true)}
                    className="h-full w-full object-cover"
                  />
                  <div
                    className="absolute inset-0 bg-gradient-to-t from-[#0B2C26]/75 via-[#0B2C26]/15 to-transparent"
                    aria-hidden="true"
                  />
                  <div className="absolute inset-x-0 bottom-0 p-5 sm:p-6 text-white">
                    <p className="text-sm font-medium text-[#DDF3E9]">
                      Post-discharge companion demo
                    </p>
                    <p className="mt-1 text-[15px] leading-snug text-white/95 max-w-md [text-wrap:balance]">
                      Clear daily routines on mobile, calm oversight on desktop.
                    </p>
                  </div>
                </>
              )}
            </div>
          </section>

          {/* Right role selector panel */}
          <section
            aria-labelledby="demo-access-heading"
            className="lg:col-span-6 reva-card-elevated p-6 sm:p-8 flex flex-col justify-between gap-6"
          >
            <div className="space-y-5">
              <div className="space-y-1.5">
                <p className="text-[13px] font-medium text-[#145C50]">
                  Fictional demo access
                </p>
                <h2
                  id="demo-access-heading"
                  className="text-2xl font-semibold tracking-tight text-[#172623]"
                >
                  Choose a workspace to explore
                </h2>
                <p className="text-sm leading-relaxed text-[#50635E]">
                  No password or account is required. Select a fictional role below to preview
                  how REVA supports each person involved in recovery.
                </p>
              </div>

              <div role="radiogroup" aria-label="Demo role selection" className="space-y-3">
                {ROLE_OPTIONS.map((option) => {
                  const Icon = ROLE_ICONS[option.role];
                  const isSelected = selectedRole === option.role;
                  return (
                    <button
                      key={option.role}
                      type="button"
                      role="radio"
                      aria-checked={isSelected}
                      onClick={() => onSelectRole(option.role)}
                      className={`group flex w-full items-start gap-4 rounded-xl border p-4 text-left transition-colors ${
                        isSelected
                          ? 'border-[#145C50] bg-[#ECF8F2]'
                          : 'border-[#DDE6E1] bg-white hover:border-[#B2C7BC] hover:bg-[#F7F9F7]'
                      }`}
                    >
                      <span
                        className={`mt-0.5 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-colors ${
                          isSelected
                            ? 'bg-[#145C50] text-white'
                            : 'bg-[#F0F4F2] text-[#145C50]'
                        }`}
                        aria-hidden="true"
                      >
                        <Icon className="h-5 w-5" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center justify-between gap-2">
                          <span className="text-[15px] font-semibold text-[#172623]">
                            {option.title}
                          </span>
                          <span
                            className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition-colors ${
                              isSelected
                                ? 'border-[#145C50] bg-[#145C50] text-white'
                                : 'border-[#C6D5CD] bg-white'
                            }`}
                            aria-hidden="true"
                          >
                            {isSelected ? <Check className="h-3 w-3" strokeWidth={3} /> : null}
                          </span>
                        </span>
                        <span className="mt-0.5 block text-[13px] font-medium text-[#145C50]">
                          {option.personaName} · {option.personaDetail}
                        </span>
                        <span className="mt-1 block text-[13.5px] leading-snug text-[#50635E]">
                          {option.description}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-4">
              <button
                type="button"
                onClick={onContinue}
                className="flex w-full min-h-[50px] items-center justify-center gap-2 rounded-xl bg-[#145C50] px-5 py-3 text-[15px] font-semibold text-white transition-colors hover:bg-[#0F463D] whitespace-nowrap"
              >
                <span>
                  Continue as {ROLE_OPTIONS.find((r) => r.role === selectedRole)?.title}
                </span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>

              <DemoNotice
                title="Demo disclaimer:"
                message="All profiles, instructions, medications, and check-ins are fictional demo data. REVA does not diagnose, prescribe, or replace professional medical care, and does not provide real authentication, database storage, clinician monitoring, or emergency dispatch."
                variant="neutral"
              />
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
