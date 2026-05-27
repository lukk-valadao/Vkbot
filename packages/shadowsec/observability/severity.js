const severityRank = {
  low: 10,
  medium: 20,
  high: 30,
  critical: 40,
};

function normalizeSeverity(severity = 'low') {
  const normalized = String(severity || 'low').toLowerCase();
  return severityRank[normalized] ? normalized : 'low';
}

function highestSeverity(items = []) {
  return items.reduce((highest, item) => {
    const current = normalizeSeverity(item.severity);
    return severityRank[current] > severityRank[highest] ? current : highest;
  }, 'low');
}

module.exports = {
  severityRank,
  normalizeSeverity,
  highestSeverity,
};
