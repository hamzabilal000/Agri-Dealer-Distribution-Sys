// The shop works in Pakistan time (UTC+5) but the server usually runs in UTC.
const PKT = 5 * 60 * 60 * 1000;

// Cash book day, saved as midnight UTC of the Pakistan calendar date
function businessDate(value) {
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) return new Date(`${value}T00:00:00.000Z`);
  const d = new Date((value ? new Date(value) : new Date()).getTime() + PKT);
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}

// Real start and end moments of a Pakistan day
const dayStart = (value) => new Date(businessDate(value).getTime() - PKT);
const dayEnd = (value) => new Date(dayStart(value).getTime() + 24 * 60 * 60 * 1000 - 1);

// { $gte, $lte } for a from/to filter, or null when no dates are given
function dayRange(startDate, endDate) {
  if (!startDate && !endDate) return null;
  const range = {};
  if (startDate) range.$gte = dayStart(startDate);
  if (endDate) range.$lte = dayEnd(endDate);
  return range;
}

const pktDay = (value) => businessDate(value).toISOString().split('T')[0];

module.exports = { businessDate, dayStart, dayEnd, dayRange, pktDay };
