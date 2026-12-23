"use client";

import { AccountSection } from "@/components/account/account-panel";
import { useColorVision } from "@/hooks/use-color-vision";
import { COLOR_VISION_MODES, DEFAULT_COLOR_VISION, MAX_STRENGTH } from "@/lib/color-vision";
import type { ColorVisionMode } from "@/lib/color-vision";

const MODES: Record<ColorVisionMode, { label: string; hint: string }>= {
  off: { label: "Off", hint: "Original colors" },
  deuteranope: { label: "Deuteranope", hint: "Hard to tell green from red" },
  protanope: { label: "Protanope", hint: "Red looks dark, close to green" },
  tritanope: { label: "Tritanope", hint: "Hard to tell blue from green" },
};

function Preview() {
  return (
    <figure className="color-vision-preview">
      <figcaption>Preview</figcaption>
      <div className="color-vision-samples">
        <span className="threat-report-severity high">High</span>
        <span className="threat-report-severity medium">Medium</span>
        <span className="threat-report-severity low">Low</span>
      </div>
      <ul className="color-vision-swatches">
        <li><span className="swatch-danger" />Danger</li>
        <li><span className="swatch-warn" />Warning</li>
        <li><span className="swatch-good" />Good</li>
        <li><span className="swatch-info" />Info</li>
        <li><span className="swatch-linddun" />LINDDUN</li>
      </ul>
    </figure>
  );
}

export function ColorVisionSettings() {
  const { colorVision, setColorVision }= useColorVision();
  const { mode, strength }= colorVision;
  const isDefault= mode === DEFAULT_COLOR_VISION.mode && strength === DEFAULT_COLOR_VISION.strength;

  return (
    <AccountSection title="Color blind mode">
      <p>Moves the colors you confuse further apart, on the whole site. A screen cannot bring back colors your eyes do not detect, so greys and most purples stay as they are. PDF reports keep the original colors. The choice stays in this browser and is never sent to RepoPrint.</p>
      <div className="color-vision">
        <div className="color-vision-controls">
          <fieldset>
            <legend>Type</legend>
            {COLOR_VISION_MODES.map((value) => (
              <label key={value} className="color-vision-option">
                <input type="radio" name="color-vision" value={value} checked={mode === value} onChange={() => setColorVision({ ...colorVision, mode: value })} />
                <span><strong>{MODES[value].label}</strong><small>{MODES[value].hint}</small></span>
              </label>
            ))}
          </fieldset>
          <label className="color-vision-strength" htmlFor="color-vision-strength">
            <span>Strength</span>
            <output htmlFor="color-vision-strength">{strength}</output>
          </label>
          <input
            id="color-vision-strength"
            type="range"
            min={0}
            max={MAX_STRENGTH}
            step={1}
            value={strength}
            disabled={mode === "off"}
            onChange={(event) => setColorVision({ ...colorVision, strength: Number(event.target.value) })}
          />
          <button type="button" className="button button-outline" disabled={isDefault} onClick={() => setColorVision(DEFAULT_COLOR_VISION)}>Restore original colors</button>
        </div>
        <Preview />
      </div>
    </AccountSection>
  );
}
