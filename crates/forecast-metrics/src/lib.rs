//! Descriptive revision statistics. Inference requires a separate sampling design.

#[derive(Clone, Debug, PartialEq)]
pub struct RevisionSummary {
    pub count: usize,
    pub mean_signed: Option<f64>,
    pub mean_absolute: Option<f64>,
    pub median_absolute: Option<f64>,
    pub rmse: Option<f64>,
    pub max_absolute: Option<f64>,
    pub p90_absolute: Option<f64>,
    pub p95_absolute: Option<f64>,
    pub standard_deviation_signed: Option<f64>,
}

#[derive(Clone, Debug, PartialEq)]
pub struct TargetStability {
    pub forecast_range: Option<f64>,
    pub standard_deviation: Option<f64>,
    pub total_absolute_revision: Option<f64>,
    pub first_to_last_change: Option<f64>,
    pub revision_count: usize,
    pub direction_changes: usize,
    pub oscillation_rate: Option<f64>,
    pub largest_upward: Option<f64>,
    pub largest_downward: Option<f64>,
    pub path_efficiency: Option<f64>,
}
#[derive(Clone, Debug, PartialEq)]
pub struct CircularSummary {
    pub count: usize,
    pub mean_direction_deg: Option<f64>,
    pub resultant_length: Option<f64>,
    pub variance: Option<f64>,
    pub standard_deviation_deg: Option<f64>,
}
#[derive(Clone, Debug, PartialEq)]
pub struct Disagreement {
    pub model_count: usize,
    pub spread: Option<f64>,
    pub mean_pairwise_absolute: Option<f64>,
    pub standard_deviation: Option<f64>,
    pub median: Option<f64>,
    pub iqr: Option<f64>,
}

fn quantile(sorted: &[f64], q: f64) -> Option<f64> {
    if sorted.is_empty() {
        return None;
    }
    let i = (sorted.len() - 1) as f64 * q;
    let lo = i.floor() as usize;
    let hi = i.ceil() as usize;
    Some(sorted[lo] + (sorted[hi] - sorted[lo]) * (i - lo as f64))
}

pub fn target_stability(values: &[f64], tolerance: f64) -> TargetStability {
    let x: Vec<_> = values.iter().copied().filter(|v| v.is_finite()).collect();
    if x.is_empty() {
        return TargetStability {
            forecast_range: None,
            standard_deviation: None,
            total_absolute_revision: None,
            first_to_last_change: None,
            revision_count: 0,
            direction_changes: 0,
            oscillation_rate: None,
            largest_upward: None,
            largest_downward: None,
            path_efficiency: None,
        };
    }
    let rev: Vec<_> = x.windows(2).map(|w| w[1] - w[0]).collect();
    let signs: Vec<_> = rev
        .iter()
        .map(|r| {
            if r.abs() <= tolerance {
                0
            } else if *r > 0.0 {
                1_i8
            } else {
                -1_i8
            }
        })
        .filter(|s| *s != 0)
        .collect();
    let flips = signs.windows(2).filter(|w| w[0] != w[1]).count();
    let total = rev.iter().map(|r| r.abs()).sum::<f64>();
    let first_last = x.last().unwrap() - x.first().unwrap();
    let mean = x.iter().sum::<f64>() / x.len() as f64;
    let sd = if x.len() > 1 {
        Some((x.iter().map(|v| (v - mean).powi(2)).sum::<f64>() / (x.len() - 1) as f64).sqrt())
    } else {
        None
    };
    TargetStability {
        forecast_range: Some(
            x.iter().copied().fold(f64::NEG_INFINITY, f64::max)
                - x.iter().copied().fold(f64::INFINITY, f64::min),
        ),
        standard_deviation: sd,
        total_absolute_revision: Some(total),
        first_to_last_change: Some(first_last),
        revision_count: rev.len(),
        direction_changes: flips,
        oscillation_rate: if signs.len() > 1 {
            Some(flips as f64 / (signs.len() - 1) as f64)
        } else {
            None
        },
        largest_upward: rev
            .iter()
            .copied()
            .filter(|x| *x > tolerance)
            .reduce(f64::max),
        largest_downward: rev
            .iter()
            .copied()
            .filter(|x| *x < -tolerance)
            .reduce(f64::min),
        path_efficiency: if total > 0.0 {
            Some(first_last.abs() / total)
        } else {
            None
        },
    }
}

pub fn circular_summary(degrees: &[f64]) -> CircularSummary {
    let x: Vec<_> = degrees
        .iter()
        .copied()
        .filter(|v| v.is_finite() && *v >= 0.0 && *v <= 360.0)
        .collect();
    let n = x.len();
    if n == 0 {
        return CircularSummary {
            count: 0,
            mean_direction_deg: None,
            resultant_length: None,
            variance: None,
            standard_deviation_deg: None,
        };
    }
    let (sin, cos) = x.iter().fold((0.0, 0.0), |(s, c), d| {
        let r = d.to_radians();
        (s + r.sin(), c + r.cos())
    });
    let r = ((sin / n as f64).powi(2) + (cos / n as f64).powi(2))
        .sqrt()
        .min(1.0);
    let mean = sin.atan2(cos).to_degrees().rem_euclid(360.0);
    let sd = if r > 0.0 {
        Some((-2.0 * r.ln()).sqrt().to_degrees())
    } else {
        None
    };
    CircularSummary {
        count: n,
        mean_direction_deg: Some(mean),
        resultant_length: Some(r),
        variance: Some(1.0 - r),
        standard_deviation_deg: sd,
    }
}

pub fn disagreement(values: &[f64]) -> Disagreement {
    let x: Vec<_> = values.iter().copied().filter(|v| v.is_finite()).collect();
    if x.is_empty() {
        return Disagreement {
            model_count: 0,
            spread: None,
            mean_pairwise_absolute: None,
            standard_deviation: None,
            median: None,
            iqr: None,
        };
    }
    let mut sorted = x.clone();
    sorted.sort_by(f64::total_cmp);
    let mean = x.iter().sum::<f64>() / x.len() as f64;
    let pairs = x
        .iter()
        .enumerate()
        .flat_map(|(i, a)| x.iter().skip(i + 1).map(move |b| (a - b).abs()))
        .collect::<Vec<_>>();
    Disagreement {
        model_count: x.len(),
        spread: Some(sorted[sorted.len() - 1] - sorted[0]),
        mean_pairwise_absolute: if pairs.is_empty() {
            None
        } else {
            Some(pairs.iter().sum::<f64>() / pairs.len() as f64)
        },
        standard_deviation: Some(
            (x.iter().map(|v| (v - mean).powi(2)).sum::<f64>() / x.len() as f64).sqrt(),
        ),
        median: quantile(&sorted, 0.5),
        iqr: if x.len() >= 4 {
            Some(quantile(&sorted, 0.75).unwrap() - quantile(&sorted, 0.25).unwrap())
        } else {
            None
        },
    }
}

pub fn threshold_crossings(values: &[f64], threshold: f64) -> (usize, usize) {
    let mut up = 0;
    let mut down = 0;
    for pair in values.windows(2) {
        if pair[0] < threshold && pair[1] >= threshold {
            up += 1
        } else if pair[0] >= threshold && pair[1] < threshold {
            down += 1
        }
    }
    (up, down)
}

pub fn summarize(values: &[f64]) -> RevisionSummary {
    let x: Vec<_> = values.iter().copied().filter(|v| v.is_finite()).collect();
    let n = x.len();
    if n == 0 {
        return RevisionSummary {
            count: 0,
            mean_signed: None,
            mean_absolute: None,
            median_absolute: None,
            rmse: None,
            max_absolute: None,
            p90_absolute: None,
            p95_absolute: None,
            standard_deviation_signed: None,
        };
    }
    let mean = x.iter().sum::<f64>() / n as f64;
    let abs: Vec<_> = x.iter().map(|v| v.abs()).collect();
    let mut sorted = abs.clone();
    sorted.sort_by(f64::total_cmp);
    let mean_abs = abs.iter().sum::<f64>() / n as f64;
    let rmse = (x.iter().map(|v| v * v).sum::<f64>() / n as f64).sqrt();
    let sd = if n > 1 {
        Some((x.iter().map(|v| (v - mean).powi(2)).sum::<f64>() / (n - 1) as f64).sqrt())
    } else {
        None
    };
    RevisionSummary {
        count: n,
        mean_signed: Some(mean),
        mean_absolute: Some(mean_abs),
        median_absolute: quantile(&sorted, 0.5),
        rmse: Some(rmse),
        max_absolute: sorted.last().copied(),
        p90_absolute: quantile(&sorted, 0.9),
        p95_absolute: quantile(&sorted, 0.95),
        standard_deviation_signed: sd,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn handles_empty_and_nonfinite() {
        assert_eq!(summarize(&[]).count, 0);
        assert_eq!(summarize(&[f64::NAN, 1.0]).mean_absolute, Some(1.0));
    }
    #[test]
    fn computes_descriptive_statistics() {
        let s = summarize(&[-1.0, 2.0]);
        assert_eq!(s.mean_signed, Some(0.5));
        assert_eq!(s.mean_absolute, Some(1.5));
        assert_eq!(s.rmse, Some((2.5_f64).sqrt()));
    }
    #[test]
    fn target_path_efficiency_and_oscillation_are_distinct() {
        let s = target_stability(&[1.0, 1.2, 1.1, 1.4], 0.01);
        assert_eq!(s.revision_count, 3);
        assert_eq!(s.direction_changes, 2);
        assert_eq!(s.oscillation_rate, Some(1.0));
        assert!((s.path_efficiency.unwrap() - 0.4 / 0.6).abs() < 1e-12);
    }
    #[test]
    fn circular_mean_respects_wraparound() {
        let s = circular_summary(&[350.0, 10.0]);
        assert!(
            s.mean_direction_deg.unwrap() < 1e-8
                || (s.mean_direction_deg.unwrap() - 360.0).abs() < 1e-8
        );
        assert!(s.resultant_length.unwrap() > 0.98);
    }
    #[test]
    fn disagreement_and_threshold_crossings() {
        let d = disagreement(&[1.0, 2.0, 3.0, 4.0]);
        assert_eq!(d.spread, Some(3.0));
        assert_eq!(d.mean_pairwise_absolute, Some(1.6666666666666667));
        assert_eq!(threshold_crossings(&[1.4, 1.6, 1.7, 1.3, 1.8], 1.5), (2, 1));
    }
}
