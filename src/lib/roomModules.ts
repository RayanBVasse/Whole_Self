/**
 * Room module palette definitions — WSAI "Twilight" theme.
 * Each of the five indices gets its own frame + canvas token set.
 *
 * Usage (client-side):
 *   import { applyRoomModule } from './roomModules';
 *   applyRoomModule('STI', 'paper');   // on page load
 *   applyRoomModule('STI', 'ink');     // on toggle
 *
 * Usage (server-side / Astro):
 *   Add data-module="STI" to the .room-shell element.
 *   The applyRoomTheme.ts client script reads it on load.
 */

export type ModuleKey = 'STI' | 'PFI' | 'BTI' | 'CCI' | 'PRI';
export type Surface   = 'paper' | 'ink';

interface FrameTokens {
  bg: string; surface: string; surface2: string; border: string;
  text: string; soft: string; faint: string;
  accent: string; accentDeep: string; glow: string;
}
interface CanvasTokens {
  canvas: string; canvas2: string; canvasText: string;
  canvasSoft: string; canvasFaint: string; canvasBorder: string;
  canvasAccent: string; msgSelene: string; msgUser: string;
  /** Distinct background for the mini-report card — "document within document". */
  reportBg?: string;
}
interface ModuleDef {
  name: string;
  full: string;
  frame: FrameTokens;
  paper: CanvasTokens;
  ink:   CanvasTokens;
}

export const ROOM_MODULES: Record<ModuleKey, ModuleDef> = {
  STI: {
    name: 'Solitude', full: 'Solitude Tolerance Index',
    frame: {
      bg: '#2B3242', surface: '#252C3A', surface2: '#2F3749', border: '#3F475A',
      text: '#E9EAF1', soft: '#C2C6D2', faint: '#969DB0',
      accent: '#E3AB5C', accentDeep: '#EFC07E', glow: 'rgba(227,171,92,.20)',
    },
    paper: {
      canvas: '#F3EDE2', canvas2: '#EAE1D1', canvasText: '#2E2B25',
      canvasSoft: '#6B6052', canvasFaint: '#9A8F7E', canvasBorder: '#DDD5C2',
      canvasAccent: '#A96E20', msgSelene: '#F8F3E9', msgUser: '#EDE4CF',
      reportBg: '#E3D8C5',
    },
    ink: {
      canvas: '#1D2233', canvas2: '#252C3C', canvasText: '#E9EAF1',
      canvasSoft: '#C2C6D2', canvasFaint: '#8A91A2', canvasBorder: '#323A4F',
      canvasAccent: '#E3AB5C', msgSelene: '#222939', msgUser: '#2A3145',
      reportBg: '#293A54',
    },
  },

  PFI: {
    name: 'Persona', full: 'Persona Fluidity Index',
    frame: {
      bg: '#2A2338', surface: '#231C31', surface2: '#2F283E', border: '#453A58',
      text: '#EDE8F2', soft: '#C4BAD0', faint: '#9A8FAA',
      accent: '#C490D8', accentDeep: '#D8AAEA', glow: 'rgba(196,144,216,.18)',
    },
    paper: {
      canvas: '#F0ECF6', canvas2: '#E6E0EF', canvasText: '#261E35',
      canvasSoft: '#6A5E7A', canvasFaint: '#9A8FAA', canvasBorder: '#D8D0E6',
      canvasAccent: '#8A4AAA', msgSelene: '#F6F2FA', msgUser: '#E6DAEE',
      reportBg: '#D8D0E8',
    },
    ink: {
      canvas: '#1E1828', canvas2: '#251F30', canvasText: '#EDE8F2',
      canvasSoft: '#C4BAD0', canvasFaint: '#9A8FAA', canvasBorder: '#3A3048',
      canvasAccent: '#C490D8', msgSelene: '#221C30', msgUser: '#2C2440',
      reportBg: '#2C2442',
    },
  },

  BTI: {
    name: 'Belonging', full: 'Beyond Tribes Index',
    frame: {
      bg: '#2C2018', surface: '#261A12', surface2: '#33241B', border: '#4A3526',
      text: '#F0E8DF', soft: '#CEC0B0', faint: '#A08870',
      accent: '#D4834A', accentDeep: '#E89E6A', glow: 'rgba(212,131,74,.20)',
    },
    paper: {
      canvas: '#F5EDE4', canvas2: '#EDE2D5', canvasText: '#2C1E14',
      canvasSoft: '#7A6050', canvasFaint: '#A08870', canvasBorder: '#DDD0BC',
      canvasAccent: '#B06030', msgSelene: '#FAF3EC', msgUser: '#EEDDCA',
      reportBg: '#E2D5C0',
    },
    ink: {
      canvas: '#221510', canvas2: '#2A1C14', canvasText: '#F0E8DF',
      canvasSoft: '#CEC0B0', canvasFaint: '#A08870', canvasBorder: '#3E2D20',
      canvasAccent: '#D4834A', msgSelene: '#261812', msgUser: '#301E14',
      reportBg: '#352618',
    },
  },

  CCI: {
    name: 'Cross-Cultural', full: 'Cross-Cultural Index',
    frame: {
      bg: '#1C2E2A', surface: '#182826', surface2: '#213530', border: '#334E48',
      text: '#E8F0EC', soft: '#B4C8C0', faint: '#88A89E',
      accent: '#6AB89A', accentDeep: '#88D0B4', glow: 'rgba(106,184,154,.18)',
    },
    paper: {
      canvas: '#EEF2EE', canvas2: '#E4EAE6', canvasText: '#182818',
      canvasSoft: '#587060', canvasFaint: '#88A898', canvasBorder: '#CEDAD4',
      canvasAccent: '#3A8A68', msgSelene: '#F2F7F4', msgUser: '#DCEEE6',
      reportBg: '#D8E2DB',
    },
    ink: {
      canvas: '#141E1C', canvas2: '#1A2622', canvasText: '#E8F0EC',
      canvasSoft: '#B4C8C0', canvasFaint: '#88A89E', canvasBorder: '#2C3E3A',
      canvasAccent: '#6AB89A', msgSelene: '#18221E', msgUser: '#1E2E28',
      reportBg: '#1E3530',
    },
  },

  PRI: {
    name: 'Richness', full: 'Psychological Richness Index',
    frame: {
      bg: '#1C1A28', surface: '#181522', surface2: '#22202E', border: '#352F45',
      text: '#EDECF5', soft: '#C0BAD0', faint: '#8E88A4',
      accent: '#E8C87A', accentDeep: '#F5D898', glow: 'rgba(232,200,122,.26)',
    },
    paper: {
      canvas: '#F6F2E8', canvas2: '#EEE8D8', canvasText: '#201A0A',
      canvasSoft: '#6A5A40', canvasFaint: '#9A8A70', canvasBorder: '#DED5C0',
      canvasAccent: '#A8780A', msgSelene: '#FAF7EE', msgUser: '#EEE4CE',
      reportBg: '#E5DEC8',
    },
    ink: {
      canvas: '#161220', canvas2: '#1C1828', canvasText: '#EDECF5',
      canvasSoft: '#C0BAD0', canvasFaint: '#8E88A4', canvasBorder: '#2E2840',
      canvasAccent: '#E8C87A', msgSelene: '#1A1624', msgUser: '#221C30',
      reportBg: '#242038',
    },
  },
};

/** Apply a module's full token set to a .room-shell element. */
export function applyRoomModule(
  key: ModuleKey,
  surface: Surface,
  el: HTMLElement = document.querySelector('.room-shell') as HTMLElement,
): void {
  if (!el) return;
  const m = ROOM_MODULES[key];
  const f = m.frame;
  const c = surface === 'ink' ? m.ink : m.paper;
  const s = el.style;

  s.setProperty('--rm-bg',           f.bg);
  s.setProperty('--rm-surface',      f.surface);
  s.setProperty('--rm-surface-2',    f.surface2);
  s.setProperty('--rm-border',       f.border);
  s.setProperty('--rm-text',         f.text);
  s.setProperty('--rm-soft',         f.soft);
  s.setProperty('--rm-faint',        f.faint);
  s.setProperty('--rm-accent',       f.accent);
  s.setProperty('--rm-accent-deep',  f.accentDeep);
  s.setProperty('--rm-glow',         f.glow);

  s.setProperty('--rm-canvas',        c.canvas);
  s.setProperty('--rm-canvas-2',      c.canvas2);
  s.setProperty('--rm-canvas-text',   c.canvasText);
  s.setProperty('--rm-canvas-soft',   c.canvasSoft);
  s.setProperty('--rm-canvas-faint',  c.canvasFaint);
  s.setProperty('--rm-canvas-border', c.canvasBorder);
  s.setProperty('--rm-canvas-accent', c.canvasAccent);
  s.setProperty('--rm-msg-selene',    c.msgSelene);
  s.setProperty('--rm-msg-user',      c.msgUser);
  s.setProperty('--rm-report-bg',     c.reportBg ?? c.canvas2);

  // keep data-theme for any CSS-only consumers
  if (surface === 'ink') el.setAttribute('data-theme', 'dark');
  else el.removeAttribute('data-theme');
}
