import React, { useMemo, useState } from 'react';
import { ASSET_CATALOG, defaultValues } from './catalog';
import type { PropValue } from './catalog';
import { PreviewScene } from '../../scenes/PreviewScene';
import { RangeControl, SegmentedControl, ToggleControl } from '../common/controls';

// Asset Studio (Bagian 4 dokumen): light mode bersih, daftar aset,
// panggung pratinjau 3D interaktif, dan State Slider Inspector.
export const AssetStudio: React.FC = () => {
  const [selectedId, setSelectedId] = useState(ASSET_CATALOG[0].id);
  const [playing, setPlaying] = useState(true);
  const [valuesById, setValuesById] = useState<Record<string, Record<string, PropValue>>>({});

  const entry = useMemo(
    () => ASSET_CATALOG.find((e) => e.id === selectedId) ?? ASSET_CATALOG[0],
    [selectedId],
  );
  const values = valuesById[entry.id] ?? defaultValues(entry);
  const setValue = (key: string, val: PropValue) =>
    setValuesById((prev) => ({ ...prev, [entry.id]: { ...(prev[entry.id] ?? defaultValues(entry)), [key]: val } }));
  const reset = () => setValuesById((prev) => ({ ...prev, [entry.id]: defaultValues(entry) }));

  const groups = useMemo(() => {
    const map = new Map<string, typeof ASSET_CATALOG>();
    for (const e of ASSET_CATALOG) {
      const list = map.get(e.group) ?? [];
      list.push(e);
      map.set(e.group, list);
    }
    return [...map.entries()];
  }, []);

  return (
    <div className="studio">
      <header className="studio-header">
        <div>
          <h1>Kebun Raka — Asset Studio</h1>
          <p>Tahap 1–2: katalog aset 3D mini-game boss + background arena. Pilih aset atau background, lalu gerakkan tiap prop state lewat inspector.</p>
        </div>
        <div className="header-actions">
          <span className="count">{ASSET_CATALOG.length} aset</span>
          <button type="button" className="btn" onClick={() => setPlaying((p) => !p)}>
            {playing ? 'Jeda Animasi' : 'Putar Animasi'}
          </button>
        </div>
      </header>

      <div className="studio-body">
        <nav className="asset-list" aria-label="Daftar aset">
          {groups.map(([group, items]) => (
            <div key={group} className="asset-group">
              <h2>{group}</h2>
              {items.map((e) => (
                <button
                  key={e.id}
                  type="button"
                  className={e.id === entry.id ? 'asset-item asset-on' : 'asset-item'}
                  onClick={() => setSelectedId(e.id)}
                >
                  <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true">
                    <path d="M12 2 3 7v10l9 5 9-5V7l-9-5zM3 7l9 5m0 0 9-5m-9 5v10" fill="none" stroke="currentColor" strokeWidth="1.6" />
                  </svg>
                  <span>{e.name}</span>
                </button>
              ))}
            </div>
          ))}
        </nav>

        <main className="stage-wrap">
          <div className="stage-title">
            <h2>{entry.name}</h2>
            <p>{entry.note}</p>
          </div>
          <div className="stage-canvas">
            <PreviewScene playing={playing}>{(phase) => entry.render(values, phase)}</PreviewScene>
          </div>
          <p className="stage-hint">Seret untuk mengorbit, gulir untuk memperbesar, klik kanan untuk menggeser.</p>
        </main>

        <aside className="inspector" aria-label="State Slider Inspector">
          <div className="inspector-head">
            <h2>State Inspector</h2>
            <button type="button" className="btn btn-small" onClick={reset}>
              Atur Ulang
            </button>
          </div>
          {entry.props.length === 0 && <p className="empty">Aset ini tidak memiliki prop state; animasinya digerakkan fase panggung.</p>}
          {entry.props.map((p) =>
            p.kind === 'range' ? (
              <RangeControl
                key={p.key}
                label={p.label}
                value={values[p.key] as number}
                min={p.min ?? 0}
                max={p.max ?? 1}
                step={p.step ?? 0.01}
                onChange={(v) => setValue(p.key, v)}
              />
            ) : p.kind === 'segmented' ? (
              <SegmentedControl
                key={p.key}
                label={p.label}
                value={values[p.key] as string}
                options={p.options}
                onChange={(v) => setValue(p.key, v)}
              />
            ) : (
              <ToggleControl
                key={p.key}
                label={p.label}
                value={values[p.key] as boolean}
                onChange={(v) => setValue(p.key, v)}
              />
            ),
          )}
          <div className="inspector-note">
            <h3>Cara memeriksa</h3>
            <p>
              Untuk boss: atur combatState ke stunned / enraged / friendly, naikkan enrageIntensity, dan khusus Golem
              turunkan emergeProgress untuk melihatnya tenggelam ke lubang. Untuk Raka: pilih actionState lalu geser
              actionProgress dari 0 ke 1. Untuk background arena (grup Background Arena — Tahap 2): geser fogIntensity,
              lightLevel, dan prop khas tiap wilayah (lavaGlow, dustLevel, pollutionLevel) untuk melihat perubahan latar.
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
};
