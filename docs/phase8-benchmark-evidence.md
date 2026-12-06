# Financial risk benchmark evidence

The saved Phase 6F synthetic test set contains 3,000 transactions with 231 fraud labels. The [machine-readable summary](../data/financial/phase6f/evaluation/benchmark_summary.json) records the run timestamp, confusion matrices and scenario results.

| Classifier | True positives | False positives | True negatives | False negatives |
| --- | ---: | ---: | ---: | ---: |
| Baseline | 230 | 6 | 2763 | 1 |
| Graph-enhanced | 216 | 1 | 2768 | 15 |

Graph features improved evasive-fraud recall from 95.65% to 100%. Low-and-slow ring recall fell from 100% to 42.31%. These results describe generated scenarios.

The [policy cost evaluation](../data/financial/phase6f/evaluation/cost_metrics.csv) applies separate review and block thresholds to the same cohort. The baseline sent 8 payments to review, and the enhanced policy sent 27. Their modeled total costs were 156 and 263 in experiment cost units. Classifier false positives and policy review counts measure different events.
