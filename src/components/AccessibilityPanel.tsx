import { useState } from 'react';
import { Accessibility, Contrast, EyeOff, Type, X } from 'lucide-react';
import { useApp } from '../context/useApp';

export function AccessibilityPanel() {
  const { textSize, setTextSize, highContrast, setHighContrast, reduceMotion, setReduceMotion } = useApp();
  const [open, setOpen] = useState(false);

  return (
    <div className="fixed bottom-5 right-5 z-40">
      {open && (
        <div
          role="dialog"
          aria-label="Accessibility settings"
          className="mb-3 w-72 bg-white rounded-2xl border border-slate-200 shadow-2xl p-4 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="font-bold text-sm text-[#0B1F3A] flex items-center gap-2">
              <Accessibility size={16} /> Accessibility Options
            </h2>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close accessibility panel"
              className="min-h-[36px] min-w-[36px] rounded-lg hover:bg-slate-100 flex items-center justify-center cursor-pointer"
            >
              <X size={16} />
            </button>
          </div>

          {/* Text size A- / A / A+ */}
          <div>
            <div className="text-xs font-semibold text-slate-600 mb-2 flex items-center gap-1.5">
              <Type size={13} /> Text Size
            </div>
            <div className="grid grid-cols-3 gap-2" role="group" aria-label="Text size">
              {([
                ['sm', 'A-'],
                ['base', 'A'],
                ['lg', 'A+'],
              ] as const).map(([val, label]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setTextSize(val)}
                  aria-pressed={textSize === val}
                  className={`min-h-[44px] rounded-xl font-bold text-sm border cursor-pointer ${
                    textSize === val
                      ? 'bg-[#0B1F3A] text-white border-[#0B1F3A]'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* High contrast */}
          <label className="flex items-center justify-between min-h-[44px] px-3 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer">
            <span className="text-sm font-medium text-slate-800 flex items-center gap-2">
              <Contrast size={15} /> High Contrast
            </span>
            <input
              type="checkbox"
              checked={highContrast}
              onChange={(e) => setHighContrast(e.target.checked)}
              className="w-5 h-5 accent-[#0B1F3A]"
            />
          </label>

          {/* Reduce motion */}
          <label className="flex items-center justify-between min-h-[44px] px-3 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer">
            <span className="text-sm font-medium text-slate-800 flex items-center gap-2">
              <EyeOff size={15} /> Reduce Motion
            </span>
            <input
              type="checkbox"
              checked={reduceMotion}
              onChange={(e) => setReduceMotion(e.target.checked)}
              className="w-5 h-5 accent-[#0B1F3A]"
            />
          </label>
        </div>
      )}

      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-label="Open accessibility panel"
        className="min-h-[48px] min-w-[48px] px-4 rounded-full bg-[#0B1F3A] hover:bg-[#16335B] text-white shadow-xl border-2 border-[#FF9933] flex items-center gap-2 font-semibold text-sm cursor-pointer"
      >
        <Accessibility size={20} />
        <span className="hidden sm:inline">Accessibility</span>
      </button>
    </div>
  );
}
