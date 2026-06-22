/**
 * applyRoomTheme.ts — client-side bootstrap for per-module room theming.
 *
 * Add this as a client script to your room Astro page/layout:
 *   <script src="/scripts/applyRoomTheme.ts"></script>  (or import in frontmatter)
 *
 * The script reads `data-module` from `.room-shell` (set server-side),
 * applies the right palette, and wires the Paper/Ink toggle button.
 */

import { applyRoomModule, ROOM_MODULES, type ModuleKey, type Surface } from '../lib/roomModules';

const LS_SURFACE = 'wsai_room_surface';

function init() {
  const shell = document.querySelector<HTMLElement>('.room-shell');
  if (!shell) return;

  // Module is set server-side as data-module="STI" on .room-shell
  const moduleKey = (shell.dataset.module as ModuleKey) ?? 'STI';
  if (!ROOM_MODULES[moduleKey]) {
    console.warn(`[applyRoomTheme] Unknown module key: "${moduleKey}"`);
    return;
  }

  // Surface preference persists across sessions
  const savedSurface = (localStorage.getItem(LS_SURFACE) as Surface) ?? 'paper';
  let surface: Surface = savedSurface;

  // Initial apply
  applyRoomModule(moduleKey, surface, shell);

  // Wire the Paper/Ink toggle button (expects class .room-ctl--theme)
  const toggleBtn = shell.querySelector<HTMLElement>('.room-ctl--theme');
  if (toggleBtn) {
    updateToggleLabel(toggleBtn, surface);
    toggleBtn.addEventListener('click', () => {
      surface = surface === 'paper' ? 'ink' : 'paper';
      applyRoomModule(moduleKey, surface, shell);
      updateToggleLabel(toggleBtn, surface);
      localStorage.setItem(LS_SURFACE, surface);
    });
  }
}

function updateToggleLabel(btn: HTMLElement, surface: Surface) {
  btn.textContent = surface === 'ink' ? 'Switch to Paper' : 'Switch to Ink';
}

// Run on DOMContentLoaded (Astro hydration-safe)
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}
