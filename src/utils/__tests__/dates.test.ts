import { addDays, daysUntil, describeExpectedDelivery, parseDateKey, toDateKey } from '../dates';

describe('date keys', () => {
  it('round-trips a local calendar day', () => {
    const date = new Date(2026, 11, 5, 23, 30);
    expect(toDateKey(date)).toBe('2026-12-05');
    expect(parseDateKey('2026-12-05')?.getDate()).toBe(5);
  });

  it('rejects malformed keys', () => {
    expect(parseDateKey('5/12/2026')).toBeNull();
    expect(daysUntil('nope')).toBeNull();
  });

  it('adds days across month and year boundaries', () => {
    expect(toDateKey(addDays(new Date(2026, 11, 31), 1))).toBe('2027-01-01');
  });
});

describe('describeExpectedDelivery', () => {
  const now = new Date(2026, 11, 2, 15, 0); // Wed 2 Dec 2026, afternoon

  it('labels today and tomorrow regardless of the current time', () => {
    expect(describeExpectedDelivery('2026-12-02', now)).toEqual({ text: 'Arriva oggi', tone: 'today' });
    expect(describeExpectedDelivery('2026-12-03', now)).toEqual({ text: 'Arriva domani', tone: 'soon' });
  });

  it('flags past days as overdue', () => {
    expect(describeExpectedDelivery('2026-12-01', now)?.tone).toBe('overdue');
    expect(describeExpectedDelivery('2026-11-20', now)?.tone).toBe('overdue');
  });

  it('distinguishes soon from later', () => {
    expect(describeExpectedDelivery('2026-12-05', now)?.tone).toBe('soon');
    expect(describeExpectedDelivery('2026-12-20', now)?.tone).toBe('later');
  });
});
