import { CommonModule } from '@angular/common';
import { ChangeDetectorRef, Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { capacityThreshold, parsePayments, replay } from './policy-replay';
import type { Payment } from './policy-replay';

@Component({
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  template: `
    <main class="space-y-5 text-ink">
      <header class="space-y-2">
        <a routerLink="/financial-risk" class="text-signal-intel underline">Open scenario simulator</a>
        <h1 class="text-2xl font-bold">Payment policy replay</h1>
        <p>Compare recorded decisions with a candidate policy on the same payments. Files stay in your browser.</p>
      </header>
      <section class="bracket bg-void-800 p-4 space-y-3">
        <label class="block">Import payment JSON (up to 10 MiB)
          <input class="block my-2" type="file" accept=".json,application/json" (change)="load($event)">
        </label>
        <button class="text-signal-intel underline" (click)="example()">Load six example payments</button>
        <details><summary>Import format</summary><p>Use unique transaction IDs, scores from 0 to 100, amounts in INR, and recorded APPROVE, REVIEW or BLOCK decisions. Use FRAUD, LEGITIMATE or UNKNOWN for the confirmed outcome.</p>
          <pre class="overflow-auto">{{ format }}</pre>
        </details>
        <p *ngIf="error" role="alert" class="text-signal-warn">{{ error }}</p>
      </section>
      <section *ngIf="payments.length" class="bracket bg-void-800 p-4 space-y-3">
        <h2 class="text-lg font-bold">{{ source }}</h2>
        <div class="flex flex-wrap gap-4">
          <label>Review at <input class="bg-void-900 w-20 p-1" type="number" min="0" max="100" [(ngModel)]="review" (ngModelChange)="compare()"></label>
          <label>Block at <input class="bg-void-900 w-20 p-1" type="number" min="0" max="100" [(ngModel)]="block" (ngModelChange)="compare()"></label>
        </div>
        <fieldset class="border border-line p-3 space-y-2">
          <legend class="px-1 font-bold">Review capacity planner</legend>
          <p>Keep the block threshold fixed and find the lowest whole-number review threshold that fits your team’s capacity for this batch.</p>
          <label>Maximum payments to review
            <input class="bg-void-900 w-24 p-1" type="number" min="0" step="1" [(ngModel)]="budget" (ngModelChange)="planMessage = ''">
          </label>
          <button class="text-signal-intel underline" (click)="plan()">Apply to replay</button>
          <p aria-live="polite">{{ planMessage }}</p>
        </fieldset>
        <ng-container *ngIf="result as r">
          <p>{{ r.changed }} of {{ r.total }} decisions change. Confirmed outcomes cover {{ r.labeled }} of {{ r.total }} payments.</p>
          <table class="text-left"><thead><tr><th>Measure</th><th>Recorded</th><th>Candidate</th></tr></thead>
          <tbody><tr><td>Confirmed fraud approved</td><td>{{ r.recorded.fraudApproved }}</td><td>{{ r.candidate.fraudApproved }}</td></tr>
          <tr><td>Approved fraud amount (INR)</td><td>{{ r.recorded.missedAmount | number:'1.0-2' }}</td><td>{{ r.candidate.missedAmount | number:'1.0-2' }}</td></tr>
          <tr><td>Confirmed legitimate payments blocked</td><td>{{ r.recorded.legitimateBlocked }}</td><td>{{ r.candidate.legitimateBlocked }}</td></tr>
          <tr><td>Payments sent to review</td><td>{{ r.recorded.reviews }}</td><td>{{ r.candidate.reviews }}</td></tr></tbody></table>
          <p>Outcome measures cover labeled payments. Review workload includes every payment. Approved fraud amount measures exposure before recoveries.</p>
          <h3 class="font-bold">Changed decisions (first 25)</h3>
          <p *ngIf="!r.changed">Both policies agree on every payment.</p>
          <table *ngIf="r.changed" class="text-left"><thead><tr><th>Transaction</th><th>Score</th><th>Recorded</th><th>Candidate</th></tr></thead>
          <tbody><tr *ngFor="let row of preview"><td>{{ row.transactionId }}</td><td>{{ row.score }}</td><td>{{ row.decision }}</td><td>{{ row.proposed }}</td></tr></tbody></table>
          <button class="text-signal-intel underline" (click)="download()">Download full replay JSON</button>
        </ng-container>
      </section>
    </main>`,
  styles: ['th,td {padding:.45rem .8rem;border-bottom:1px solid #334155} th:first-child,td:first-child {padding-left:0}']
})
export class PolicyReplayComponent {
  payments: Payment[] = [];
  source = '';
  review = 45;
  block = 75;
  error = '';
  budget = 1;
  planMessage = '';
  result?: ReturnType<typeof replay>;
  preview: ReturnType<typeof replay>['rows'] = [];
  private generation = 0;
  private readonly changeDetector = inject(ChangeDetectorRef);
  readonly format = JSON.stringify([{ transactionId: 'p-001', score: 55, decision: 'APPROVE', outcome: 'FRAUD', amountInr: 1800 }], null, 2);

  async load(event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    const generation = ++this.generation;
    this.payments = [];
    this.result = undefined;
    this.error = '';
    input.value = '';
    try {
      if (file.size > 10 * 1024 * 1024) throw new Error('File exceeds 10 MiB.');
      const raw = await file.text();
      if (generation !== this.generation) return;
      this.payments = parsePayments(JSON.parse(raw));
      this.source = file.name;
      this.compare();
    } catch (err) {
      if (generation === this.generation) this.error = err instanceof Error ? err.message : 'Could not read file.';
    } finally {
      this.changeDetector.markForCheck();
    }
  }

  example() {
    this.generation++;
    this.source = 'Synthetic example payments';
    this.review = 45;
    this.block = 75;
    this.payments = [
      { transactionId: 'p-001', score: 55, decision: 'APPROVE', outcome: 'FRAUD', amountInr: 1800 },
      { transactionId: 'p-002', score: 82, decision: 'REVIEW', outcome: 'LEGITIMATE', amountInr: 4200 },
      { transactionId: 'p-003', score: 22, decision: 'APPROVE', outcome: 'LEGITIMATE', amountInr: 310 },
      { transactionId: 'p-004', score: 75, decision: 'BLOCK', outcome: 'FRAUD', amountInr: 9100 },
      { transactionId: 'p-005', score: 45, decision: 'APPROVE', outcome: 'UNKNOWN', amountInr: 530 },
      { transactionId: 'p-006', score: 38, decision: 'REVIEW', outcome: 'FRAUD', amountInr: 2600 }
    ];
    this.compare();
  }

  plan() {
    try {
      const plan = capacityThreshold(this.payments, this.block, this.budget);
      if (!plan) {
        this.planMessage = 'No whole-number review threshold fits this capacity below the current block threshold.';
        return;
      }
      this.review = plan.threshold;
      this.compare();
      this.planMessage = 'Review threshold ' + plan.threshold + ' sends ' + plan.reviews + ' payments to review.';
    } catch (err) {
      this.planMessage = err instanceof Error ? err.message : 'Invalid review capacity.';
    }
  }

  compare() {
    this.planMessage = '';
    this.error = '';
    this.result = undefined;
    this.preview = [];
    try {
      this.result = replay(this.payments, this.review, this.block);
      this.preview = this.result.rows.filter(r => r.decision !== r.proposed).slice(0, 25);
    } catch (err) {
      this.error = err instanceof Error ? err.message : 'Invalid thresholds.';
    }
  }

  download() {
    if (!this.result) return;
    const blob = new Blob([JSON.stringify({ version: 1, source: this.source, ...this.result }, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'sentinel-policy-replay.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
