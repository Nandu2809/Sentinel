export type Action = 'APPROVE' | 'REVIEW' | 'BLOCK';
export interface Payment {
  transactionId: string;
  score: number;
  decision: Action;
  outcome: 'FRAUD' | 'LEGITIMATE' | 'UNKNOWN';
  amountInr: number;
}

export function parsePayments(value: unknown): Payment[] {
  if (!Array.isArray(value) || !value.length || value.length > 50000) {
    throw new Error('Supply a JSON array of 1 to 50,000 payments.');
  }
  const ids = new Set<string>();
  return value.map((p, i) => {
    if (!p || typeof p.transactionId !== 'string' || !p.transactionId.trim() ||
        !['APPROVE', 'REVIEW', 'BLOCK'].includes(p.decision) ||
        !['FRAUD', 'LEGITIMATE', 'UNKNOWN'].includes(p.outcome) ||
        !Number.isFinite(p.score) || p.score < 0 || p.score > 100 ||
        !Number.isFinite(p.amountInr) || p.amountInr < 0) {
      throw new Error('Invalid payment at row ' + (i + 1) + '. Check the import format.');
    }
    const transactionId = p.transactionId.trim();
    if (ids.has(transactionId)) throw new Error('Duplicate transaction ID at row ' + (i + 1));
    ids.add(transactionId);
    return { transactionId, score: p.score, decision: p.decision, outcome: p.outcome, amountInr: p.amountInr };
  });
}

export function replay(payments: Payment[], review: number, block: number) {
  if (!Number.isFinite(review) || !Number.isFinite(block) || review < 0 || review >= block || block > 100) {
    throw new Error('Review must be below block. Both thresholds must be between 0 and 100.');
  }
  const rows = payments.map(p => {
    const proposed: Action = p.score >= block ? 'BLOCK' : p.score >= review ? 'REVIEW' : 'APPROVE';
    return { ...p, proposed };
  });
  function summarize(policy: 'decision' | 'proposed') {
    let missedAmount = 0, fraudApproved = 0, legitimateBlocked = 0, reviews = 0;
    for (const row of rows) {
      if (row[policy] === 'REVIEW') reviews++;
      if (row[policy] === 'BLOCK' && row.outcome === 'LEGITIMATE') legitimateBlocked++;
      if (row[policy] === 'APPROVE' && row.outcome === 'FRAUD') {
        missedAmount += row.amountInr;
        fraudApproved++;
      }
    }
    return { missedAmount, fraudApproved, legitimateBlocked, reviews };
  }
  return {
    thresholds: { review, block }, total: rows.length,
    labeled: rows.filter(r => r.outcome !== 'UNKNOWN').length,
    changed: rows.filter(r => r.decision !== r.proposed).length,
    recorded: summarize('decision'), candidate: summarize('proposed'), rows
  };
}

// Lower thresholds catch more payments for review. Keep equal scores together.
export function capacityThreshold(payments: Payment[], block: number, budget: number) {
  if (!Number.isFinite(block) || block <= 0 || block > 100) {
    throw new Error('Set a block threshold above 0 and at most 100.');
  }
  if (!Number.isSafeInteger(budget) || budget < 0) {
    throw new Error('Enter a whole, non-negative review capacity for this batch.');
  }
  const counts = new Array<number>(Math.ceil(block)).fill(0);
  let reviews = 0;
  for (const payment of payments) {
    if (payment.score < block) {
      counts[Math.floor(payment.score)]++;
      reviews++;
    }
  }
  for (let threshold = 0; threshold < counts.length; threshold++) {
    if (reviews <= budget) return { threshold, reviews };
    reviews -= counts[threshold];
  }
  return null;
}
