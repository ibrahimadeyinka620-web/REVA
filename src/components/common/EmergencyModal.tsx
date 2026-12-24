import { AlertTriangle, PhoneCall } from 'lucide-react';
import { ModalShell } from './ModalShell';

interface EmergencyModalProps {
  open: boolean;
  onClose: () => void;
}

const URGENT_SIGNS = [
  'Chest pain, pressure, or sudden shortness of breath',
  'Severe, uncontrolled bleeding around an incision site',
  'Sudden severe swelling, warmth, or pain in the calf or leg',
  'High fever, chills, confusion, or fainting',
];

export function EmergencyModal({ open, onClose }: EmergencyModalProps) {
  return (
    <ModalShell
      open={open}
      onClose={onClose}
      title="Emergency Help Guidance"
      subtitle="Important notice about urgent medical support"
      maxWidth="md"
    >
      <div className="space-y-5">
        <div
          role="alert"
          className="rounded-xl border border-[#F5C6C3] bg-[#FEECEB] p-4 text-[14px] leading-relaxed text-[#7A1811]"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[#B42318]" aria-hidden="true" />
            <div>
              <p className="font-semibold text-[#7A1811]">
                REVA does not connect to emergency services
              </p>
              <p className="mt-1">
                This application is a frontend demo only. It does not place calls, dispatch help, or
                notify any hospital or clinician.
              </p>
            </div>
          </div>
        </div>

        <div className="space-y-2">
          <h3 className="text-[15px] font-semibold text-[#172623]">
            In a real medical emergency
          </h3>
          <p className="text-sm leading-relaxed text-[#50635E]">
            Contact your local emergency services or go to the nearest emergency department
            immediately. Do not wait for a response through this demo application.
          </p>
        </div>

        <p className="text-xs leading-relaxed text-[#50635E]">
          REVA is a fictional demonstration interface and does not diagnose, prescribe, monitor
          symptoms, or replace professional medical care.
        </p>

        <div className="rounded-xl border border-[#DDE6E1] bg-[#F7F9F7] p-4">
          <p className="text-[13px] font-semibold text-[#172623]">
            Examples of urgent symptoms requiring immediate real-world care
          </p>
          <ul className="mt-2.5 space-y-2 text-[13.5px] leading-snug text-[#3E524D]">
            {URGENT_SIGNS.map((sign) => (
              <li key={sign} className="flex items-start gap-2.5">
                <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#B42318]" aria-hidden="true" />
                <span>{sign}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="flex items-center justify-between gap-3 pt-1">
          <span className="inline-flex items-center gap-1.5 text-[12.5px] text-[#667A75]">
            <PhoneCall className="h-3.5 w-3.5" aria-hidden="true" />
            No live dialing enabled in demo
          </span>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] rounded-xl bg-[#145C50] px-5 py-2 text-sm font-medium text-white hover:bg-[#0F463D] whitespace-nowrap"
          >
            Understood
          </button>
        </div>
      </div>
    </ModalShell>
  );
}
