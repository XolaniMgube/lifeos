import { describe, expect, it } from 'vitest';
import { parseLeads, planPaste } from './leadPaste';
import type { Lead } from './leads';

const fields = (text: string) => parseLeads(text).map((l) => l.fields);

describe('reading a pasted list', () => {
  it('reads spreadsheet cells by their headings, and loses nothing', () => {
    expect(fields('Business\tEmail\tPhone\tArea\tRating\nBlue Door Cafe\tinfo@bluedoor.example\t011 555 0100\tBenoni\t4.5\nCorner Garage\tn/a\t\t-\t\n')).toEqual([
      { name: 'Blue Door Cafe', email: 'info@bluedoor.example', phone: '011 555 0100', location: 'Benoni', notes: 'Rating: 4.5' },
      { name: 'Corner Garage' },
    ]);
  });

  it('reads a table drawn with lines', () => {
    expect(fields('| Company | Website | Priority |\n|---|:---:|---|\n| **Blue Door** | bluedoor.example | High |\n| Garage | | Low |')).toEqual([
      { name: 'Blue Door', website: 'https://bluedoor.example', priority: 'high' },
      { name: 'Garage', priority: 'low' },
    ]);
  });

  it('recognises the parts of plain lines', () => {
    expect(
      fields('1. Blue Door Cafe, info@bluedoor.example, +27 11 555 0100, Food, Benoni\n- Corner Garage - garage@example.com\n2020 Glass <glass@example.com>\nGarden Shop www.garden.example 011-555-0101\n\nJust a Name')
    ).toEqual([
      { name: 'Blue Door Cafe', email: 'info@bluedoor.example', phone: '+27 11 555 0100', industry: 'Food', location: 'Benoni' },
      { name: 'Corner Garage', email: 'garage@example.com' },
      { name: '2020 Glass', email: 'glass@example.com' },
      { name: 'Garden Shop', website: 'https://www.garden.example', phone: '011-555-0101' },
      { name: 'Just a Name' },
    ]);
  });

  it('names a bare address after the business, or the mailbox at a public provider', () => {
    expect(parseLeads('info@blue-door.co.za\ncorner.garage@gmail.com')).toEqual([
      { fields: { name: 'Blue door', email: 'info@blue-door.co.za' }, guessed: true },
      { fields: { name: 'Corner garage', email: 'corner.garage@gmail.com' }, guessed: true },
    ]);
  });

  it('keeps quoted commas, quotes and line breaks in one cell', () => {
    expect(fields('name,email,notes\n"Smith, Jones","a@example.com","Said ""yes""\nthen left"')).toEqual([
      { name: 'Smith, Jones', email: 'a@example.com', notes: 'Said "yes" then left' },
    ]);
  });

  it('has nothing to say about nothing', () => {
    expect(parseLeads(' \n\n')).toEqual([]);
  });
});

it('never adds a lead twice, and marks known ones as emailed', () => {
  const lead = (patch: Partial<Lead>): Lead => ({ id: patch.name!, workspaceId: 'w', userId: 'me', name: '', stage: 'new', ...patch });
  const leads = [
    lead({ name: 'Waiting', email: 'w@example.com' }),
    lead({ name: 'Written', stage: 'emailed' }),
    lead({ name: 'Left alone', optedOutOn: '2026-12-01' }),
  ];
  const pasted = parseLeads('Fresh\nFRESH\nOther name, W@example.com\nwritten\nLeft alone');
  expect(planPaste(pasted, leads, true).map((l) => l.outcome)).toEqual(['add', 'skip', 'mark', 'skip', 'skip']);
  expect(planPaste(pasted, leads, false).map((l) => l.outcome)).toEqual(['add', 'skip', 'skip', 'skip', 'skip']);
});
