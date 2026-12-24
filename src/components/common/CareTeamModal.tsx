import { CheckCircle2, Clock, Phone } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { CARE_TEAM_MEMBERS } from '../../data/demoData';
import { Avatar } from './Avatar';
import { DemoNotice } from './DemoNotice';
import { ModalShell } from './ModalShell';

interface CareTeamModalProps {
  open: boolean;
  onClose: () => void;
}

export function CareTeamModal({ open, onClose }: CareTeamModalProps) {
  const [topic, setTopic] = useState('Scheduling or follow-up');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);

  const handleClose = () => {
    setTopic('Scheduling or follow-up');
    setError('');
    setSent(false);
    setNote('');
    onClose();
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (note.trim().length < 5) {
      setError('Enter a brief non-urgent note (at least 5 characters) to preview the demo flow.');
      return;
    }
    setError('');
    setSent(true);
  };

  return (
    <ModalShell
      open={open}
      onClose={handleClose}
      title="Contact Care Team"
      subtitle="Non-urgent clinic contacts and demo message preview"
      maxWidth="lg"
    >
      <div className="space-y-5">
        <DemoNotice
          title="Demo directory only."
          message="These contacts and messages are fictional. No message is sent to a clinic, submissions are not monitored, and REVA does not diagnose, prescribe, or replace professional medical care. For a medical emergency, contact your local emergency services or go to the nearest emergency department."
        />

        <div className="divide-y divide-[#EDF2EF] rounded-xl border border-[#DDE6E1]">
          {CARE_TEAM_MEMBERS.map((member) => (
            <div key={member.id} className="flex items-start gap-3.5 p-4">
              <Avatar name={member.name} src={member.avatarUrl} size="md" />
              <div className="min-w-0 flex-1">
                <p className="text-[15px] font-semibold text-[#172623]">{member.name}</p>
                <p className="text-[13px] text-[#50635E]">
                  {member.role} · {member.department}
                </p>
                <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-[#3E524D] tabular-nums">
                  <span className="inline-flex items-center gap-1.5">
                    <Phone className="h-3.5 w-3.5 text-[#145C50]" aria-hidden="true" />
                    {member.phoneDemo}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Clock className="h-3.5 w-3.5 text-[#145C50]" aria-hidden="true" />
                    {member.hours}
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>

        {sent ? (
          <div
            role="status"
            className="rounded-xl bg-[#ECF8F2] border border-[#C6E5D6] p-4 text-sm text-[#12453C]"
          >
            <div className="flex items-center gap-2 font-semibold text-[#145C50]">
              <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
              Demo message saved locally
            </div>
            <p className="mt-1.5 leading-relaxed">
              Your preview note under <span className="font-medium">{topic}</span> was confirmed in
              this frontend demo only. For real medical questions, contact your clinic directly.
            </p>
            <button
              type="button"
              onClick={handleClose}
              className="mt-4 min-h-[42px] rounded-xl bg-[#145C50] px-4 py-2 text-sm font-medium text-white hover:bg-[#0F463D]"
            >
              Done
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-3.5 pt-1" noValidate>
            <h3 className="text-sm font-semibold text-[#172623]">Send a non-urgent demo note</h3>
            <div>
              <label htmlFor="care-team-topic" className="block text-[13px] font-medium text-[#3E524D] mb-1">
                Topic
              </label>
              <select
                id="care-team-topic"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-[#C6D5CD] bg-white px-3.5 text-sm text-[#172623] focus:border-[#145C50] focus:outline-none focus:ring-2 focus:ring-[#145C50]/20"
              >
                <option>Scheduling or follow-up</option>
                <option>Dressing supply question</option>
                <option>Paperwork or work note</option>
                <option>General recovery plan clarification</option>
              </select>
            </div>
            <div>
              <label htmlFor="care-team-note" className="block text-[13px] font-medium text-[#3E524D] mb-1">
                Message (fictional preview)
              </label>
              <textarea
                id="care-team-note"
                rows={3}
                maxLength={500}
                value={note}
                onChange={(e) => {
                  setNote(e.target.value);
                  if (error) setError('');
                }}
                placeholder="Write a sample non-urgent question for your care team..."
                className="w-full rounded-xl border border-[#C6D5CD] bg-white px-3.5 py-2.5 text-sm text-[#172623] placeholder:text-[#7E928C] focus:border-[#145C50] focus:outline-none focus:ring-2 focus:ring-[#145C50]/20"
              />
              {error ? (
                <p role="alert" className="mt-1.5 text-[13px] text-[#B42318]">
                  {error}
                </p>
              ) : null}
            </div>
            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 pt-1">
              <button
                type="button"
                onClick={handleClose}
                className="min-h-[44px] rounded-xl border border-[#DDE6E1] px-4 py-2 text-sm font-medium text-[#3E524D] hover:bg-[#F7F9F7]"
              >
                Close
              </button>
              <button
                type="submit"
                className="min-h-[44px] rounded-xl bg-[#145C50] px-5 py-2 text-sm font-medium text-white hover:bg-[#0F463D]"
              >
                Preview Send
              </button>
            </div>
          </form>
        )}
      </div>
    </ModalShell>
  );
}
