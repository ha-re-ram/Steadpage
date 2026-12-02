export function buildGroundedMentorReview({ scope, targetDate, items, journalEntries = [], includeJournal = false }) {
  const total = items.length;
  const done = items.filter((item) => item.status === 'done');
  const partial = items.filter((item) => item.status === 'partial');
  const missed = items.filter((item) => item.status === 'missed');
  const rescheduled = items.filter((item) => item.status === 'rescheduled');
  const plannedOnly = items.filter((item) => item.status === 'planned');

  if (!total && (!includeJournal || !journalEntries.length)) {
    return {
      evidenceSummary: `0 recorded activities for ${targetDate}`,
      observation: `No activities are recorded for ${targetDate}.`,
      suggestion: 'Begin with one small, honest block—even 15 minutes—so tomorrow has a clear starting point.'
    };
  }

  const citedNames = items
    .slice(0, 4)
    .map((item) => `“${item.title}” (${item.status})`)
    .join(', ');

  const evidenceParts = [];
  if (total) {
    evidenceParts.push(`${total} ${total === 1 ? 'activity' : 'activities'} (${done.length} done, ${partial.length} partial, ${missed.length} missed, ${rescheduled.length} rescheduled)`);
  }
  if (includeJournal && journalEntries.length) {
    const moods = journalEntries.map((j) => j.mood).filter(Boolean);
    evidenceParts.push(`${journalEntries.length} journal ${journalEntries.length === 1 ? 'page' : 'pages'}${moods.length ? ` (${moods.join(', ')})` : ''}`);
  }

  let observation = total
    ? `Observation (${scope === 'week' ? `7 days ending ${targetDate}` : targetDate}): Based on ${citedNames || `${total} entries`}, you completed ${done.length} of ${total} planned ${total === 1 ? 'item' : 'items'}.`
    : `Observation (${targetDate}): You wrote ${journalEntries.length} journal ${journalEntries.length === 1 ? 'page' : 'pages'} without scheduled timetable items.`;

  if (missed.length) {
    const missedSample = missed.slice(0, 2).map((m) => `“${m.title}”`).join(' and ');
    observation += ` ${missedSample} ${missed.length === 1 ? 'was' : 'were'} marked missed.`;
  } else if (plannedOnly.length === total && total > 0) {
    observation += ' None of the planned items have a recorded outcome yet.';
  }

  let suggestion;
  if (missed.length || partial.length) {
    const target = (missed[0] || partial[0]);
    suggestion = `Hypothesis & next step: ${target.time ? `The ${target.time} slot for “${target.title}”` : `“${target.title}”`} may have been too large or placed at a low-energy hour. Try shortening it by 15 minutes or moving it to a steadier block tomorrow.`;
  } else if (done.length === total && total > 0) {
    suggestion = 'Hypothesis & next step: Your timetable fit the day well. Keep the same block sizes tomorrow rather than over-expanding the list.';
  } else {
    suggestion = 'Next step: Record what actually happened on your open blocks before the day ends, even if the plan changed.';
  }

  return {
    evidenceSummary: evidenceParts.join(' · '),
    observation,
    suggestion
  };
}
