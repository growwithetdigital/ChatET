import { ArenaModelId, ArenaModelOption } from '../types';

export const ARENA_MODELS: ArenaModelOption[] = [
  {
    id: 'auto',
    label: 'ChatET Auto · Fastest',
    shortLabel: 'Auto (Fast)',
    engineName: 'gemini-4-hydrogen · Low Thinking',
    speedTag: 'Fastest',
    description: 'Rapid low-latency answers with automatic web & sports grounding when needed.',
  },
  {
    id: 'flash-lite',
    label: 'Gemini 3.1 Flash Lite',
    shortLabel: '3.1 Flash Lite',
    engineName: 'gemini-3.1-flash-lite',
    speedTag: 'Instant',
    description: 'Ultra-low-latency model for quick drafts, rapid brainstorming, and crisp Q&A.',
  },
  {
    id: 'hydrogen-balanced',
    label: 'Gemini 4 Hydrogen · Balanced',
    shortLabel: '4 Hydrogen',
    engineName: 'gemini-4-hydrogen · Medium Thinking',
    speedTag: 'Balanced',
    description: 'Strong analytical balance for GOS strategy, Etsy POD unit math, and crisp breakdowns.',
  },
  {
    id: 'hydrogen-deep',
    label: 'Gemini 4 Hydrogen · Deep Think',
    shortLabel: '4 Deep Think',
    engineName: 'gemini-4-hydrogen · XHigh Thinking',
    speedTag: 'Deep',
    description: 'Maximum reasoning depth for first-principles architecture, audits, and complex tradeoffs.',
  },
  {
    id: 'hydrogen-verified',
    label: 'Gemini 4 · Fact-Verified',
    shortLabel: '4 Verified',
    engineName: 'gemini-4-hydrogen · High + Web Check',
    speedTag: 'Grounded',
    description: 'Forces live web verification and explicitly separates verified facts from assumptions.',
  },
];

export function getArenaModelOption(id?: ArenaModelId | string): ArenaModelOption {
  return ARENA_MODELS.find((m) => m.id === id) || ARENA_MODELS[0];
}
