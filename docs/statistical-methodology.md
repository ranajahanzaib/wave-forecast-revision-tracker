# Statistical methodology

The current release supports descriptive revisions. It does not yet support inferential model comparisons because only one operational forecast model is present in the archive.

Forecast rows overlap in target dates, snapshots and locations. Statistical work must state the independent sampling unit, cohort selection, missing-data rule, eligible sample count, confidence level, seed and multiple-testing correction. Paired comparisons should first match the same harbour, target, variable, comparable lead transition and snapshot gap. Temporal, target and location dependence should be handled by clustered or block resampling where coverage supports it.

The Python verification helpers implement paired scalar metrics and a deterministic percentile block bootstrap over caller-supplied blocks. A block interval is suppressed if fewer than two blocks are supplied. Wilcoxon tests, effect sizes, multiple-comparison procedures and sensitivity analyses should only be reported after a defensible cohort design is supplied.
