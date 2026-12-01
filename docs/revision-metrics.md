# Revision metrics

For consecutive available values `x[t-1]` and `x[t]`:

```text
signed revision      = x[t] - x[t-1]
absolute revision    = abs(signed revision)
revision rate / day  = signed revision / calendar snapshot gap
```

Revision summaries include count, mean signed revision, mean/median absolute change, RMSE of changes, maximum, 90th and 95th percentiles and signed-change standard deviation. These describe forecast movement only.

At target level, range, sample standard deviation, total absolute path length, first-to-last difference, number of revisions, direction changes, largest upward/downward revision and path efficiency are separate quantities. Path efficiency is the absolute endpoint change divided by the total absolute path; it is undefined for a zero-length path.

Small changes can be set to zero through a documented tolerance for oscillation analysis. Oscillation rate divides non-zero sign changes by eligible adjacent non-zero revision-sign pairs. Gap-spanning transitions remain identifiable and can be excluded from matched cadence comparisons.

Descriptive stability must not be interpreted as predictive accuracy or as a universal model score.
