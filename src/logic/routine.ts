import { RoutineCategory } from '../types';
import { findTimeInText, parseTimeText } from './time';

export interface ParsedRoutine {
  title: string;
  time: string;
  category: RoutineCategory;
}
export interface SkippedLine {
  line: string;
  reason: 'no_time' | 'no_title';
}
export interface RoutineParseResult {
  tasks: ParsedRoutine[];
  skipped: SkippedLine[];
}

export function classifyCategory(title: string): RoutineCategory {
  const t = title.toLowerCase();
  if (/\b(pack|unpack|bag|backpack|charger|lab coat|lab manual)\b/.test(t)) return 'bag';
  if (/\b(study|read|revise|revision|homework|assignment|practice|learn|review|lecture|class|exam|quiz|notes|project)\b/.test(t)) return 'study';
  if (/\b(gym|workout|exercise|run|walk|jog|water|medicine|medication|meds?|vitamins?|sleep|stretch|yoga|breakfast|lunch|dinner|meal)\b/.test(t)) return 'health';
  return 'personal';
}

function cleanTitle(line: string, matchIndex: number, matchLength: number): string {
  let t = (line.slice(0, matchIndex) + ' ' + line.slice(matchIndex + matchLength)).replace(/\s+/g, ' ').trim();
  // only list markers are removed from the front: "- ", "* ", "1. ", "2) " — never plain quantities like "10 pushups"
  t = t.replace(/^(?:[-*\u2022]\s+|\d+[.)]\s+)/, '');
  t = t.replace(/^(?:at|@|by|around)\s+/i, '').replace(/\s+(?:at|@|by|around)$/i, '');
  t = t.replace(/^[\s,:;\-–—]+|[\s,:;\-–—]+$/g, '').trim();
  return t;
}

export function parseRoutineLocally(text: string): RoutineParseResult {
  const tasks: ParsedRoutine[] = [];
  const skipped: SkippedLine[] = [];
  for (const rawLine of text.split(/\r?\n|;/)) {
    const line = rawLine.trim();
    if (!line) continue;
    const found = findTimeInText(line);
    if (!found) {
      skipped.push({ line, reason: 'no_time' });
      continue;
    }
    const title = cleanTitle(line, found.index, found.length);
    if (!title) {
      skipped.push({ line, reason: 'no_title' });
      continue;
    }
    tasks.push({ title, time: found.time, category: classifyCategory(title) });
  }
  return { tasks, skipped };
}

/** Validates AI output. Rows without a real time are reported, never given a default time. */
export function normalizeAiRoutine(rows: unknown): RoutineParseResult {
  const tasks: ParsedRoutine[] = [];
  const skipped: SkippedLine[] = [];
  if (!Array.isArray(rows)) return { tasks, skipped };
  for (const row of rows) {
    if (!row || typeof row !== 'object') continue;
    const r = row as Record<string, unknown>;
    const title = typeof r.title === 'string' ? r.title.replace(/\s+/g, ' ').trim() : '';
    const time = parseTimeText(r.time);
    if (!title) {
      skipped.push({ line: JSON.stringify(row).slice(0, 60), reason: 'no_title' });
      continue;
    }
    if (!time) {
      skipped.push({ line: title, reason: 'no_time' });
      continue;
    }
    const cat = r.category;
    const category: RoutineCategory =
      cat === 'bag' || cat === 'study' || cat === 'health' || cat === 'personal' ? cat : classifyCategory(title);
    tasks.push({ title, time, category });
  }
  return { tasks, skipped };
}

export function describeSkipped(skipped: SkippedLine[]): string {
  if (!skipped.length) return '';
  const noTime = skipped.filter((s) => s.reason === 'no_time').map((s) => `"${s.line}"`);
  const parts: string[] = [];
  if (noTime.length) parts.push(`No time found for ${noTime.join(', ')} — add a time such as 07:30 or 7pm.`);
  const noTitle = skipped.filter((s) => s.reason === 'no_title').length;
  if (noTitle) parts.push(`${noTitle} line(s) had no task name.`);
  return parts.join(' ');
}
