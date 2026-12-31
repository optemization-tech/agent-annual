const quarterHour = 900_000;

// Reads instants on the user's own calendar. Every current zone offset is a
// multiple of 15 minutes, so one formatter call can serve a whole quarter hour.
export function createClock(timeZone) {
  const format = new Intl.DateTimeFormat('en-US', {
    timeZone, calendar: 'gregory', numberingSystem: 'latn', hourCycle: 'h23',
    year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit',
  });
  const cache = new Map();
  return value => {
    const key = Math.floor(Number(value) / quarterHour);
    let local = cache.get(key);
    if (!local) {
      const parts = Object.fromEntries(format.formatToParts(key * quarterHour).map(({ type, value }) => [type, value]));
      const date = `${parts.year}-${parts.month}-${parts.day}`;
      local = {
        date, month: date.slice(0, 7), year: Number(parts.year), hour: Number(parts.hour),
        weekday: new Date(`${date}T00:00:00Z`).getUTCDay(),
      };
      cache.set(key, local);
    }
    return local;
  };
}
