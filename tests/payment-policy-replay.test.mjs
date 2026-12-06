import test from 'node:test';
import assert from 'node:assert/strict';
import { capacityThreshold, parsePayments, replay } from '../frontend/sentinel/src/app/features/financial-risk/policy-replay.ts';

const row = {transactionId: 'p1', score: 45, amountInr: 200, outcome: 'FRAUD', decision: 'APPROVE'};

test('inclusive boundaries, exposure, legitimate blocks and unlabeled workload', () => {
  const rows = parsePayments([row,
    {...row, transactionId:'p2', score:75, decision:'REVIEW', outcome:'LEGITIMATE'},
    {...row, transactionId:'p3', score:46, outcome:'UNKNOWN'},
    {...row, transactionId:'p4', score:44, decision:'BLOCK'}]);
  const r = replay(rows, 45, 75);
  assert.deepEqual(r.recorded, {missedAmount:200, fraudApproved:1, legitimateBlocked:0, reviews:1});
  assert.deepEqual(r.candidate, {missedAmount:200, fraudApproved:1, legitimateBlocked:1, reviews:2});
  assert.deepEqual(r.rows.map(p=>p.proposed), ['REVIEW','BLOCK','REVIEW','APPROVE']);
  assert.equal(r.labeled, 3);
  assert.equal(r.changed, 4);
});

test('invalid or duplicate rows are rejected before replay', () => {
  for (const batch of [[], [null], [row, {...row,transactionId:' p1 '}], [{...row, score:null}],
      [{...row, decision:'ALLOW'}], [{...row, amountInr:-1}], [{...row,outcome:'PENDING'}]]) {
    assert.throws(()=>parsePayments(batch));
  }
});

test('invalid thresholds prevent comparison', () => {
  for (const [review, block] of [[45,45], [60,50], [-1,70], [45,101], [null,75]]) {
    assert.throws(()=>replay([row], review, block));
  }
});

test('capacity planner keeps tied scores together and preserves the block boundary', () => {
  const payments = [0, 44.5, 44.9, 70, 75].map(score => ({...row, score}));
  const plan = capacityThreshold(payments, 75, 2);
  assert.deepEqual(plan, {threshold:45, reviews:1});
  assert.equal(replay(payments, plan.threshold, 75).candidate.reviews, 1);
  assert.deepEqual(capacityThreshold(payments, 75, 5), {threshold:0, reviews:4});
  assert.deepEqual(capacityThreshold(payments, 75, 0), {threshold:71, reviews:0});
});

test('capacity planner reports infeasible and invalid limits', () => {
  assert.equal(capacityThreshold([{...row, score:74.9}], 75, 0), null);
  for (const limit of [-1, 1.5, null]) assert.throws(() => capacityThreshold([row], 75, limit));
  assert.throws(() => capacityThreshold([row], 0, 1));
});
