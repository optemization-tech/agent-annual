const MIN_MESSAGES = 12;
const sum = (values) => values.reduce((total, value) => total + value, 0);
const number = (value) => value.toLocaleString('en');

// Each persona compares one habit with a typical amount of it. A habit at its
// typical amount has strength 0.5. The strongest habit above that wins, so the
// kinds of evidence stay comparable. Descriptions state counts and no names.
export function personaFor({ habits, skills, subagents, connectors, days, short = 0, long = 0 }) {
  const { messages, hours, weekdays, longestStreak } = habits;
  if (messages < MIN_MESSAGES) return null;
  const chosen = skills.top.filter(({ count, inferred }) => count > inferred).length;
  const runs = sum(subagents.top.map((entry) => entry.runs));
  const calls = sum(connectors.top.map((entry) => entry.calls));
  const share = (part) => 100 * part / messages;
  const night = share(sum(hours.slice(0, 5)) + sum(hours.slice(22)));
  const morning = share(sum(hours.slice(5, 9)));
  const weekend = share(weekdays[0] + weekdays[6]);
  const streak = longestStreak?.days ?? 0;
  const most = subagents.mostInOneSession;

  const candidates = [
    ['The Toolsmith', chosen, 8, `You used ${number(chosen)} different skills this year.`],
    ['The Crew Chief', runs >= 20 ? share(runs) : 0, 5, `You put subagents to work ${number(runs)} times, up to ${number(most ?? 0)} in one session.`],
    ['The Switchboard', calls >= 50 && connectors.top.length > 1 ? share(calls) : 0, 50,
      `You kept ${number(connectors.top.length)} connectors in play.`],
    ['The Marathoner', streak, 14, `You worked with agents ${number(streak)} days in a row.`],
    ['The Night Owl', night, 25, `${Math.round(night)}% of your messages went out between 10 PM and 5 AM.`],
    ['The Early Bird', morning, 25, `${Math.round(morning)}% of your messages went out between 5 and 9 AM.`],
    ['The Weekend Builder', weekend, 35, `${Math.round(weekend)}% of your messages went out on a weekend.`],
    ['The Context Builder', share(long), 30, `${Math.round(share(long))}% of your messages ran to 60 words or more.`],
    ['The Minimalist', share(short), 30, `${Math.round(share(short))}% of your messages were three words or fewer.`],
  ].map(([name, value, typical, description]) => ({ name, description, strength: value / (value + typical) }))
    .sort((a, b) => b.strength - a.strength);
  const [{ name, description, strength }] = candidates;
  if (strength >= 0.5) return { name, description };
  return {
    name: 'The Steady Hand',
    description: days > 1 ? `You worked with agents on ${number(days)} days this year.`
      : `You sent your agents ${number(messages)} messages this year.`,
  };
}
