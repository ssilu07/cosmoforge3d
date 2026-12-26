// ============================================================================
// CosmoForge: App language (English and Hindi)
// English text is the key: t('Zoom In') shows the Hindi from hi.ts, or the
// English itself when there is no translation.
// ============================================================================

import { useSyncExternalStore } from 'react';
import { BodyType } from '../types';
import { HI } from './hi';

export type Language = 'en' | 'hi';
export type TextParams = Record<string, string | number>;

/** Text kept in state untranslated, so it follows a later language change. */
export interface Message {
  text: string;
  params?: TextParams;
}

const LANGUAGE_KEY = 'cosmoforge_language_v1';

function initialLanguage(): Language {
  try {
    const saved = localStorage.getItem(LANGUAGE_KEY);
    if (saved === 'en' || saved === 'hi') return saved;
  } catch {
    // ignore storage errors
  }
  return typeof navigator !== 'undefined' && navigator.language?.toLowerCase().startsWith('hi')
    ? 'hi'
    : 'en';
}

let language: Language = initialLanguage();
const listeners = new Set<() => void>();

function applyToDocument(): void {
  if (typeof document !== 'undefined') document.documentElement.lang = language;
}
applyToDocument();

export function getLanguage(): Language {
  return language;
}

export function setLanguage(next: Language): void {
  if (next === language) return;
  language = next;
  try {
    localStorage.setItem(LANGUAGE_KEY, next);
  } catch {
    // ignore storage errors
  }
  applyToDocument();
  listeners.forEach((notify) => notify());
}

export function msg(text: string, params?: TextParams): Message {
  return { text, params };
}

export function t(source: string | Message, params?: TextParams): string {
  const text = typeof source === 'string' ? source : source.text;
  const values = typeof source === 'string' ? params : source.params;
  const template = language === 'hi' ? (HI[text] ?? text) : text;
  return values
    ? template.replace(/\{(\w+)\}/g, (whole, key: string) => String(values[key] ?? whole))
    : template;
}

/** Returns `t` and re-renders the component when the language changes. */
export function useT(): typeof t {
  useSyncExternalStore(subscribe, getLanguage, getLanguage);
  return t;
}

function subscribe(notify: () => void): () => void {
  listeners.add(notify);
  return () => listeners.delete(notify);
}

export const BODY_TYPE_NAMES: Record<BodyType, string> = {
  asteroid: 'Asteroid',
  comet: 'Comet',
  moon: 'Moon',
  dwarf_planet: 'Dwarf Planet',
  spacecraft: 'Space Probe',
  terrestrial: 'Earth-like',
  gas_giant: 'Gas Giant',
  red_dwarf: 'Red Dwarf',
  star: 'Yellow Sun',
  white_dwarf: 'White Dwarf',
  hypergiant: 'Hypergiant',
  pulsar: 'Pulsar',
  black_hole: 'Black Hole',
};

/** Display name of a body. The stored name stays English, so shared universes work in any language. */
export function bodyName(name: string): string {
  if (language === 'en') return name;
  if (HI[name]) return HI[name];
  const launched = /^([A-Z ]+)-(\d+)$/.exec(name);
  if (launched) {
    const type = launched[1].toLowerCase().replace(' ', '_') as BodyType;
    if (BODY_TYPE_NAMES[type]) return `${t(BODY_TYPE_NAMES[type])}-${launched[2]}`;
  }
  const moonOf = /^(.+) Moon$/.exec(name);
  if (moonOf) return t('{name} Moon', { name: bodyName(moonOf[1]) });
  const remnantOf = /^(.+) Pulsar Remnant$/.exec(name);
  if (remnantOf) return t('{name} Pulsar Remnant', { name: bodyName(remnantOf[1]) });
  return name;
}
