'use client';

// FilterPickerSheet — bottom sheet for Country / Origin / Meaning selection.
// Mirrors iOS FilterPickerSheet: search bar + "All …s" row + scrollable list with checkmarks.

import { useEffect, useState } from 'react';
import { Check, Search, X } from 'lucide-react';

interface Props {
  isOpen: boolean;
  title: string;
  allLabel: string;
  searchPrompt: string;
  doneLabel: string;
  options: string[];
  selected: string;
  onSelect: (val: string) => void;
  onClose: () => void;
}

export default function FilterPickerSheet({
  isOpen, title, allLabel, searchPrompt, doneLabel,
  options, selected, onSelect, onClose,
}: Props) {
  const [searchText, setSearchText] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setSearchText('');
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
  }, [isOpen]);

  if (!isOpen) return null;

  const filtered = searchText
    ? options.filter(o => o.toLowerCase().includes(searchText.toLowerCase()))
    : options;

  return (
    <div
      className="fixed inset-0 z-[65] modal-overlay flex items-end justify-center"
      onClick={onClose}
    >
      <div
        className="bg-[#F9F5F0] rounded-t-3xl flex flex-col w-full max-w-[520px]"
        style={{ maxHeight: '88dvh' }}
        onClick={e => e.stopPropagation()}
        onTouchMove={e => e.stopPropagation()}
      >
        {/* Drag indicator */}
        <div className="flex justify-center pt-2 pb-1 flex-shrink-0">
          <div className="w-9 h-1 rounded-full bg-[#4A2C2A]/20" />
        </div>

        {/* Title + Done */}
        <div className="flex items-center justify-between px-5 pt-1 pb-2 flex-shrink-0">
          <button type="button" onClick={onClose} aria-label={doneLabel} className="active:opacity-60">
            <X size={18} color="#4A2C2A" />
          </button>
          <p className="text-[15px] font-bold text-[#4A2C2A]">{title}</p>
          <button
            type="button"
            onClick={onClose}
            className="text-[13px] font-semibold text-[#F28C82] active:opacity-70"
          >
            {doneLabel}
          </button>
        </div>

        {/* Search bar */}
        <div className="px-4 pb-3 flex-shrink-0">
          <div className="bg-white rounded-full px-4 py-2.5 flex items-center gap-2 shadow-[0_2px_4px_rgba(0,0,0,0.05)]">
            <Search size={14} color="rgba(74,44,42,0.4)" />
            <input
              type="text"
              value={searchText}
              onChange={e => setSearchText(e.target.value)}
              placeholder={searchPrompt}
              aria-label={searchPrompt}
              className="flex-1 bg-transparent outline-none text-[14px] text-[#4A2C2A] placeholder:text-[#4A2C2A]/40"
            />
            {searchText && (
              <button type="button" onClick={() => setSearchText('')} aria-label="Clear">
                <X size={14} color="rgba(74,44,42,0.4)" />
              </button>
            )}
          </div>
        </div>

        {/* Scrollable list */}
        <div
          className="flex-1 overflow-y-auto overscroll-contain touch-pan-y px-3 pb-6 space-y-1"
          // eslint-disable-next-line react/forbid-dom-props -- iOS momentum scroll
          style={{ WebkitOverflowScrolling: 'touch' }}
        >
          {/* "All …s" row */}
          <button
            type="button"
            onClick={() => { onSelect(''); onClose(); }}
            className="w-full flex items-center justify-between px-4 py-3 rounded-2xl bg-white shadow-[0_1px_3px_rgba(0,0,0,0.04)] text-left"
          >
            <span className="text-[14px] text-[#4A2C2A]">{allLabel}</span>
            {selected === '' && <Check size={16} color="#F28C82" strokeWidth={2.5} />}
          </button>

          {filtered.map(opt => (
            <button
              key={opt}
              type="button"
              onClick={() => { onSelect(opt); onClose(); }}
              className="w-full flex items-center justify-between px-4 py-3 rounded-2xl bg-white shadow-[0_1px_3px_rgba(0,0,0,0.04)] text-left"
            >
              <span className="text-[14px] text-[#4A2C2A]">{opt}</span>
              {selected === opt && <Check size={16} color="#F28C82" strokeWidth={2.5} />}
            </button>
          ))}

          {filtered.length === 0 && (
            <p className="text-center py-8 text-[12px] text-[#4A2C2A]/40">
              {searchText ? '—' : ''}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
