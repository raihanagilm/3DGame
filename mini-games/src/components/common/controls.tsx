import React from 'react';

// Kontrol inspector bersama: slider tegas, pilihan segmen, dan saklar.
// Satu warna aksen netral, tanpa lencana pastel/neon (prinsip UI dokumen).

export const RangeControl: React.FC<{
  label: string;
  value: number;
  min?: number;
  max?: number;
  step?: number;
  onChange: (v: number) => void;
}> = ({ label, value, min = 0, max = 1, step = 0.01, onChange }) => (
  <label className="ctl">
    <span className="ctl-head">
      <span>{label}</span>
      <span className="ctl-val">{value.toFixed(2)}</span>
    </span>
    <input
      type="range"
      min={min}
      max={max}
      step={step}
      value={value}
      onChange={(e) => onChange(parseFloat(e.target.value))}
    />
  </label>
);

export const SegmentedControl: React.FC<{
  label: string;
  value: string;
  options: readonly string[];
  onChange: (v: string) => void;
}> = ({ label, value, options, onChange }) => (
  <div className="ctl">
    <span className="ctl-head">
      <span>{label}</span>
    </span>
    <div className="seg" role="group" aria-label={label}>
      {options.map((opt) => (
        <button
          key={opt}
          type="button"
          className={opt === value ? 'seg-btn seg-on' : 'seg-btn'}
          onClick={() => onChange(opt)}
        >
          {opt}
        </button>
      ))}
    </div>
  </div>
);

export const ToggleControl: React.FC<{
  label: string;
  value: boolean;
  onChange: (v: boolean) => void;
}> = ({ label, value, onChange }) => (
  <div className="ctl ctl-row">
    <span>{label}</span>
    <button
      type="button"
      role="switch"
      aria-checked={value}
      className={value ? 'switch switch-on' : 'switch'}
      onClick={() => onChange(!value)}
    >
      <span className="switch-dot" />
    </button>
  </div>
);
