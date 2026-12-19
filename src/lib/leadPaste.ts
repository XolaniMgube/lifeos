// Turns a pasted list into leads: cells from a spreadsheet, a table from a chat,
// CSV, or plain lines such as "Blue Door Cafe, info@bluedoor.co.za, 011 555 0100".

import type { Lead, LeadPriority } from '@/lib/leads';
import { toUrl } from '@/lib/projects';

type TextKey = 'name' | 'contactPerson' | 'email' | 'phone' | 'website' | 'socials' | 'industry' | 'location' | 'source' | 'pitch' | 'offer' | 'services' | 'priority' | 'notes';

/** `guessed` means no name was given, so it comes from the address. */
export type PastedLead = { fields: Partial<Lead> & { name: string }; guessed: boolean };

export const PASTE_LIMIT = 200;

const HEADERS: Record<TextKey, string[]> = {
  name: ['name', 'business', 'business name', 'company', 'company name', 'lead'],
  contactPerson: ['contact', 'contact person', 'contact name', 'person', 'owner'],
  email: ['email', 'e-mail', 'email address', 'mail'],
  phone: ['phone', 'phone number', 'tel', 'telephone', 'cell', 'cellphone', 'mobile', 'number', 'contact number'],
  website: ['website', 'current website', 'site', 'web', 'url'],
  socials: ['socials', 'social media', 'facebook', 'instagram'],
  industry: ['industry', 'category', 'sector', 'type'],
  location: ['location', 'area', 'city', 'town', 'suburb', 'address'],
  source: ['source', 'found'],
  pitch: ['pitch', 'pitch angle', 'angle'],
  offer: ['offer', 'service to offer', 'what to offer'],
  services: ['services', 'service', 'offer type'],
  priority: ['priority'],
  notes: ['notes', 'note', 'comments', 'description'],
};

const EMAIL = /[^\s<>(),;:|"']+@[^\s<>(),;:|"']+\.[a-z]{2,}/i;
const PHONE = /(?:\+\d|0)[\d\s()-]{7,}\d/;
const LINK = /(?:https?:\/\/|www\.)[^\s,;|]+/i;
const DOMAIN = /^(?:[a-z0-9-]+\.)+[a-z]{2,}(?:\/\S*)?$/i;
const MAILBOXES = /^(gmail|googlemail|yahoo|hotmail|outlook|live|icloud|mweb|telkomsa|webmail|vodamail|absamail|iafrica|wol|netactive)\./i;

/** Splits into cells. Quoted cells may hold the separator and line breaks. */
function cells(text: string): string[][] {
  const separator = text.includes('\t') ? '\t' : /\S *\| *\S/.test(text) ? '|' : text.includes(';') ? ';' : ',';
  const rows: string[][] = [['']];
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    const row = rows[rows.length - 1];
    if (c === '"' && (quoted || !row[row.length - 1].trim())) {
      if (quoted && text[i + 1] === '"') row[row.length - 1] += text[++i];
      else quoted = !quoted;
    } else if (!quoted && c === separator) row.push('');
    else if (!quoted && c === '\n') rows.push(['']);
    else row[row.length - 1] += c;
  }
  return rows
    .map((row) => row.map((cell) => cell.replace(/\*\*/g, '').replace(/\s+/g, ' ').trim()))
    // The outer edges of a table drawn with | are not cells.
    .map((row) => (separator === '|' ? row.slice(row[0] === '' ? 1 : 0, row[row.length - 1] === '' ? -1 : undefined) : row))
    // Lines that only draw a table.
    .filter((row) => row.some((cell) => cell && !/^(?:-|:|=|\s)+$/.test(cell)));
}

const headerKey = (cell: string) => (Object.keys(HEADERS) as TextKey[]).find((key) => HEADERS[key].includes(cell.toLowerCase().replace(/:$/, '')));

const isBlank = (cell: string) => /^(|-|–|—|n\/?a|none|unknown|unscored)$/i.test(cell);

function nameFrom(address: string): string {
  const [local, domain] = address.includes('@') ? address.split('@') : ['', address.replace(/^https?:\/\/(www\.)?/i, '')];
  const word = (local && MAILBOXES.test(domain) ? local : domain.split('.')[0]).replace(/[._-]+/g, ' ').trim();
  return word.charAt(0).toUpperCase() + word.slice(1);
}

function toLead(values: Partial<Record<TextKey, string>>, leftovers: string[]): PastedLead | null {
  const { email: rawEmail, website: rawWebsite, priority: rawPriority, notes, name: rawName, ...rest } = values;
  const extra = [...leftovers];
  const email = rawEmail?.match(EMAIL)?.[0];
  if (rawEmail && !email) extra.push(rawEmail);
  const website = rawWebsite && !rawWebsite.includes(' ') ? toUrl(rawWebsite) : undefined;
  if (rawWebsite && !website) extra.push(rawWebsite);
  const priority = ['high', 'medium', 'low'].find((p) => p === rawPriority?.toLowerCase()) as LeadPriority | undefined;
  const given = rawName?.replace(/^(\d{1,3}[.)]|[-•*])\s+/, '').trim();
  const name = given || (email ?? website ? nameFrom((email ?? website)!) : '');
  if (!name) return null;
  const fields = { ...rest, name: name.slice(0, 120), email, website, priority, notes: [notes, ...extra].filter(Boolean).join('\n') || undefined };
  return { fields: Object.fromEntries(Object.entries(fields).filter(([, value]) => value)) as PastedLead['fields'], guessed: !given };
}

/** Without a heading row, each piece is recognised by what it looks like. */
function recognise(row: string[]): PastedLead | null {
  const values: Partial<Record<TextKey, string>> = {};
  const texts: string[] = [];
  for (const cell of row) {
    let rest = cell;
    const take = (key: TextKey, pattern: RegExp) => {
      const found = values[key] ? undefined : rest.match(pattern)?.[0];
      if (!found) return;
      values[key] = found;
      rest = rest.replace(found, ' ');
    };
    take('email', EMAIL);
    take('website', LINK);
    take('website', DOMAIN);
    take('phone', PHONE);
    take('priority', /^(high|medium|low)$/i);
    rest = rest.replace(/<\s*>|\(\s*\)/g, ' ').replace(/\s+/g, ' ').replace(/^[\s:,–—-]+(?=\S)|[\s:,–—-]+$/g, (edge, at) => (at === 0 && /^-\s/.test(edge) ? edge : '')).trim();
    if (!isBlank(rest)) texts.push(rest);
  }
  const [name, industry, location, ...others] = texts;
  return toLead({ ...values, name, industry, location }, others);
}

export function parseLeads(text: string): PastedLead[] {
  const rows = cells(text.replace(/\r\n?/g, '\n'));
  const keys = rows[0]?.map(headerKey) ?? [];
  const hasHeader = keys.some(Boolean) && !rows[0].some((cell) => EMAIL.test(cell));
  if (!hasHeader) return rows.map(recognise).filter((lead) => lead !== null);

  const titles = rows[0];
  return rows
    .slice(1)
    .map((row) => {
      const values: Partial<Record<TextKey, string>> = {};
      const leftovers: string[] = [];
      row.forEach((cell, i) => {
        const key = keys[i];
        if (isBlank(cell)) return;
        if (key && !values[key]) values[key] = cell;
        else leftovers.push(titles[i] ? `${titles[i]}: ${cell}` : cell);
      });
      return toLead(values, leftovers);
    })
    .filter((lead) => lead !== null);
}

export type PasteLine = PastedLead & { outcome: 'add' | 'mark' | 'skip'; reason?: string; existing?: Lead };

const same = (a?: string, b?: string) => !!a && !!b && a.trim().toLowerCase() === b.trim().toLowerCase();

/**
 * What saving would do with each line. A lead that is already there is never
 * added twice; if the list was emailed, it is marked as emailed instead.
 */
export function planPaste(pasted: PastedLead[], leads: Lead[], emailed: boolean): PasteLine[] {
  return pasted.map((line, i) => {
    const matches = (other: { name?: string; email?: string }) => same(other.email, line.fields.email) || same(other.name, line.fields.name);
    if (pasted.slice(0, i).some((earlier) => matches(earlier.fields))) return { ...line, outcome: 'skip', reason: 'Twice in this list' };
    const existing = leads.find((l) => same(l.email, line.fields.email)) ?? leads.find(matches);
    if (!existing) return { ...line, outcome: 'add' };
    if (existing.optedOutOn) return { ...line, existing, outcome: 'skip', reason: 'Asked not to be contacted' };
    if (emailed && existing.stage === 'new') return { ...line, existing, outcome: 'mark', reason: 'Will be marked as emailed' };
    return { ...line, existing, outcome: 'skip', reason: emailed ? 'Already emailed' : 'Already a lead' };
  });
}
