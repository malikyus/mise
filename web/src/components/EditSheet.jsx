import { useState } from 'react';
import { plural, shortNoun } from '../format.js';
import { Sheet, Stepper } from './ui.jsx';

const REASONS = [
  ['leftovers', 'Leftovers last time'],
  ['quiet', 'Quiet night'],
  ['promo', 'Running a promo'],
  ['other', 'Other'],
];

export default function EditSheet({ line, onClose, onSave }) {
  const [qty, setQty] = useState(line.finalQty);
  const [reason, setReason] = useState(null);
  const [saving, setSaving] = useState(false);
  const noun = shortNoun(line.unit);

  const save = async () => {
    if (!reason || saving) return;
    setSaving(true);
    const ok = await onSave(line.itemId, qty, reason);
    setSaving(false);
    if (ok) onClose();
  };

  return (
    <Sheet onClose={onClose} label={`Change ${line.name}`}>
      <p className="text-[16px] text-muted">{line.name}</p>
      <h2 className="text-[24px] font-semibold tracking-tight">How many {plural(noun, 2)}?</h2>

      <div className="mt-4 flex items-center gap-4">
        <Stepper value={qty} onChange={setQty} label={`${plural(noun, 2)} to order`} big />
        <span className="text-[16px] text-muted">Mise said {line.suggestedQty}</span>
      </div>

      <p className="mt-6 text-[17px] font-medium">Why the change?</p>
      <div className="mt-3 flex flex-wrap gap-2">
        {REASONS.map(([value, text]) => {
          const on = reason === value;
          return (
            <button
              key={value}
              type="button"
              aria-pressed={on}
              onClick={() => setReason(value)}
              className={`rounded-full border px-4 py-2.5 text-[16px] font-medium transition-colors ${
                on ? 'border-ink bg-ink text-paper' : 'border-line bg-soft text-ink'
              }`}
            >
              {text}
            </button>
          );
        })}
      </div>

      <button
        type="button"
        onClick={save}
        disabled={!reason || saving}
        className="btn btn-dark mt-6 h-14 w-full text-[18px]"
      >
        {saving ? 'Saving' : reason ? `Order ${qty}` : 'Pick a reason'}
      </button>
      <button type="button" onClick={onClose} className="mt-3 h-12 w-full rounded-full text-[16px] text-muted hover:bg-soft">
        Cancel
      </button>
    </Sheet>
  );
}
