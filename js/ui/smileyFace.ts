// js/ui/smileyFace.ts – das Gesicht des Klick-Buttons (Standard-Skin) als SVG.
// Die Animationen (Blinzeln, Schweben, Freude beim Klick) stehen in
// styles/05-game-core.css und greifen über die Klassen `.eye` und `.mouth`.

export const SMILEY_FACE_SVG = `
<svg class="smiley-face" viewBox="0 0 200 200" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
  <defs>
    <radialGradient id="sf-skin" cx="38%" cy="30%" r="80%">
      <stop offset="0%" stop-color="#fff59a"/>
      <stop offset="45%" stop-color="#ffd92e"/>
      <stop offset="100%" stop-color="#f0a200"/>
    </radialGradient>
    <radialGradient id="sf-shadow" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#000" stop-opacity=".35"/>
      <stop offset="100%" stop-color="#000" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <ellipse cx="100" cy="186" rx="58" ry="8" fill="url(#sf-shadow)"/>
  <circle cx="100" cy="98" r="86" fill="url(#sf-skin)" stroke="#d98c00" stroke-width="3"/>
  <ellipse cx="68" cy="48" rx="38" ry="20" fill="#fff" opacity=".42" transform="rotate(-28 68 48)"/>
  <circle cx="52" cy="122" r="13" fill="#ff7a59" opacity=".28"/>
  <circle cx="148" cy="122" r="13" fill="#ff7a59" opacity=".28"/>
  <g class="eye"><ellipse cx="72" cy="86" rx="10" ry="16" fill="#2b1a00"/><circle cx="76" cy="79" r="4" fill="#fff"/></g>
  <g class="eye"><ellipse cx="128" cy="86" rx="10" ry="16" fill="#2b1a00"/><circle cx="132" cy="79" r="4" fill="#fff"/></g>
  <path class="mouth" d="M58 120 Q100 164 142 120" fill="none" stroke="#2b1a00" stroke-width="8" stroke-linecap="round"/>
</svg>`;
