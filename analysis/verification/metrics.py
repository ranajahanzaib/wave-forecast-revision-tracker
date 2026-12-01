"""Independent observation verification helpers. Caller must supply defensible matches."""
from __future__ import annotations
from dataclasses import dataclass
import numpy as np
from scipy import stats

@dataclass(frozen=True)
class VerificationMetrics:
    sample_count: int
    bias: float
    mae: float
    rmse: float
    median_absolute_error: float
    pearson_r: float | None
    spearman_r: float | None

def scalar_metrics(forecast, observation) -> VerificationMetrics:
    """Calculate metrics for already time-, space-, unit-, and variable-matched pairs."""
    f=np.asarray(forecast,dtype=float); o=np.asarray(observation,dtype=float)
    if f.shape!=o.shape: raise ValueError("forecast and observation arrays must have equal shapes")
    valid=np.isfinite(f)&np.isfinite(o); f=f[valid];o=o[valid]
    if len(f)==0: raise ValueError("no finite matched forecast-observation pairs")
    error=f-o
    pearson=None; spearman=None
    if len(f)>=2 and np.ptp(f)>0 and np.ptp(o)>0:
        pearson=float(stats.pearsonr(f,o).statistic)
        spearman=float(stats.spearmanr(f,o).statistic)
    return VerificationMetrics(len(f),float(np.mean(error)),float(np.mean(np.abs(error))),float(np.sqrt(np.mean(error**2))),float(np.median(np.abs(error))),pearson,spearman)

def block_bootstrap_interval(values, *, confidence=0.95, replicates=2000, seed=20261201):
    """Percentile interval resampling whole supplied independent blocks, not rows."""
    blocks=[np.asarray(b,dtype=float) for b in values if len(b)]
    if len(blocks)<2: return None
    rng=np.random.default_rng(seed); estimates=np.empty(replicates)
    for i in range(replicates):
        chosen=rng.integers(0,len(blocks),len(blocks))
        sample=np.concatenate([blocks[j] for j in chosen])
        estimates[i]=np.mean(sample)
    tail=(1-confidence)/2
    return float(np.quantile(estimates,tail)),float(np.quantile(estimates,1-tail))
