function scoreRequest(input = {}) {
  let score = 0;
  const reasons = [];

  if (input.failedAuthCount >= 5) {
    score += 30;
    reasons.push('multiple_failed_auth');
  }
  if (input.messageRatePerMinute >= 30) {
    score += 25;
    reasons.push('high_message_rate');
  }
  if (input.payloadSizeBytes >= 100_000) {
    score += 20;
    reasons.push('large_payload');
  }
  if (input.promptRiskLevel >= 25) {
    score += input.promptRiskLevel;
    reasons.push('prompt_risk');
  }

  return {
    score: Math.min(score, 100),
    suspicious: score >= 50,
    reasons,
  };
}

module.exports = { scoreRequest };
