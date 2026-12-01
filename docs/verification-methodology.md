# Verification methodology

The active forecast source does not contain independent observations. Accuracy statistics are therefore unavailable until suitable station observations are imported and matched.

An import must retain station location, UTC timestamp and offset, observation variable, measurement type, unit, quality flag, source and source revision. The available importer validates these fields and preserves rejected-row reasons. A future matching step must document maximum station distance, daily timezone aggregation, quality filtering, required temporal completeness, and whether the observed quantity is compatible with the daily forecast aggregate.

Compatible scalar pairs use `error = forecast - observation`, MAE, RMSE, bias, median absolute error and sample count. Correlations require at least two non-constant paired samples. Directional verification requires circular error. Threshold-event verification requires a declared event threshold and a confusion matrix.

Do not compare maximum individual wave height with significant wave height. Nearby offshore observations may not represent harbour conditions. Reanalysis may assimilate relevant observations and is not automatically an independent truth source. Forecast-to-forecast agreement, agreement with reanalysis and latest-snapshot agreement are reference comparisons, not independent observational verification.
