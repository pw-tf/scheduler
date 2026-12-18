// Date math on 'YYYY-MM-DD' strings, done in UTC so DST never shifts a day.
const parse = s => new Date(Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)));
const fmt = d => d.toISOString().slice(0, 10);
const today = () => { const t = new Date(); return fmt(new Date(t - t.getTimezoneOffset() * 6e4)); };
const addDays = (s, n) => { const d = parse(s); d.setUTCDate(d.getUTCDate() + n); return fmt(d); };
const diff = (a, b) => Math.round((parse(b) - parse(a)) / 864e5);
const weekday = s => parse(s).getUTCDay(); // 0 = Sunday
const weekStart = s => addDays(s, -((weekday(s) + 6) % 7)); // Monday
const daysIn = s => new Date(Date.UTC(+s.slice(0, 4), +s.slice(5, 7), 0)).getUTCDate();
const range = (s, n) => Array.from({ length: n }, (_, i) => addDays(s, i));
const addMonths = (s, n) => {
  const first = fmt(new Date(Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1 + n, 1)));
  return first.slice(0, 8) + String(Math.min(+s.slice(8), daysIn(first))).padStart(2, '0');
};

// Does entry e happen on day? e: { date, freq, every, days: '1,3' (weekly), until }
function occursOn(e, day) {
  if (day < e.date || (e.until && day > e.until)) return false;
  const n = e.every || 1;
  const [y0, m0, d0] = e.date.split('-').map(Number), [y, m, d] = day.split('-').map(Number);
  switch (e.freq) {
    case 'daily': return diff(e.date, day) % n === 0;
    case 'weekly': {
      const days = e.days ? e.days.split(',').map(Number) : [weekday(e.date)];
      return days.includes(weekday(day)) && (diff(weekStart(e.date), weekStart(day)) / 7) % n === 0;
    }
    // ponytail: a 31st (or 29 Feb) skips months/years without that day, like most calendars
    case 'monthly': return d === d0 && ((y - y0) * 12 + m - m0) % n === 0;
    case 'yearly': return m === m0 && d === d0 && (y - y0) % n === 0;
    default: return day === e.date;
  }
}
