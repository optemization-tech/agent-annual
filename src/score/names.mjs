const labels = { skills: 'Skill', connectors: 'Connector', subagents: 'Subagent' };

// Call this before every render, export or share. Set report.namesHidden first.
export function displayReport(report) {
  if (!report.namesHidden) return report;
  const hidden = { ...report };
  for (const [key, label] of Object.entries(labels)) {
    if (!report[key]) continue;
    hidden[key] = {
      ...report[key],
      top: (report[key].top ?? []).map((entry, index) => ({
        ...entry,
        name: key === 'subagents' && entry.name.toLowerCase() === 'default' ? entry.name : `${label} ${index + 1}`,
      })),
    };
  }
  return hidden;
}
