//! Deterministic snapshot-date reconstruction and revision calculations.
use chrono::NaiveDate;
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
pub struct Forecast {
    pub site_id: String,
    pub model_id: String,
    pub target_date: NaiveDate,
    pub snapshot_date: NaiveDate,
    pub variable: String,
    pub value: f64,
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
pub struct Revision {
    pub site_id: String,
    pub model_id: String,
    pub target_date: NaiveDate,
    pub variable: String,
    pub previous_snapshot: NaiveDate,
    pub current_snapshot: NaiveDate,
    pub previous_value: f64,
    pub current_value: f64,
    pub signed_revision: f64,
    pub absolute_revision: f64,
    pub snapshot_gap_days: i64,
    pub previous_lead_days: i64,
    pub current_lead_days: i64,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub enum RevisionError {
    NonIncreasingSnapshots,
    NonFiniteValue,
}

pub fn lead_days(target: NaiveDate, snapshot: NaiveDate) -> i64 {
    (target - snapshot).num_days()
}

/// Shortest signed angular change in degrees, in [-180, 180).
pub fn angular_revision(previous: f64, current: f64) -> f64 {
    (current - previous + 180.0).rem_euclid(360.0) - 180.0
}

pub fn calculate(previous: &Forecast, current: &Forecast) -> Result<Revision, RevisionError> {
    if !previous.value.is_finite() || !current.value.is_finite() {
        return Err(RevisionError::NonFiniteValue);
    }
    if previous.snapshot_date >= current.snapshot_date {
        return Err(RevisionError::NonIncreasingSnapshots);
    }
    if (
        previous.site_id.as_str(),
        previous.model_id.as_str(),
        previous.target_date,
        previous.variable.as_str(),
    ) != (
        current.site_id.as_str(),
        current.model_id.as_str(),
        current.target_date,
        current.variable.as_str(),
    ) {
        return Err(RevisionError::NonIncreasingSnapshots);
    }
    let direction = previous.variable.ends_with("_deg");
    let delta = if direction {
        angular_revision(previous.value, current.value)
    } else {
        current.value - previous.value
    };
    Ok(Revision {
        site_id: current.site_id.clone(),
        model_id: current.model_id.clone(),
        target_date: current.target_date,
        variable: current.variable.clone(),
        previous_snapshot: previous.snapshot_date,
        current_snapshot: current.snapshot_date,
        previous_value: previous.value,
        current_value: current.value,
        signed_revision: delta,
        absolute_revision: delta.abs(),
        snapshot_gap_days: (current.snapshot_date - previous.snapshot_date).num_days(),
        previous_lead_days: lead_days(previous.target_date, previous.snapshot_date),
        current_lead_days: lead_days(current.target_date, current.snapshot_date),
    })
}

/// Reconstruct the latest available row as of a snapshot-date cutoff. Publication-hour semantics are unavailable.
pub fn as_of<'a>(rows: &'a [Forecast], cutoff: NaiveDate) -> Vec<&'a Forecast> {
    let mut latest: BTreeMap<(&str, &str, NaiveDate, &str), &Forecast> = BTreeMap::new();
    for row in rows.iter().filter(|r| r.snapshot_date <= cutoff) {
        let key = (
            row.site_id.as_str(),
            row.model_id.as_str(),
            row.target_date,
            row.variable.as_str(),
        );
        if latest
            .get(&key)
            .is_none_or(|old| old.snapshot_date < row.snapshot_date)
        {
            latest.insert(key, row);
        }
    }
    latest.into_values().collect()
}

pub fn history<'a>(
    rows: &'a [Forecast],
    site: &str,
    model: &str,
    target: NaiveDate,
    variable: &str,
) -> Vec<&'a Forecast> {
    let mut result: Vec<_> = rows
        .iter()
        .filter(|r| {
            r.site_id == site
                && r.model_id == model
                && r.target_date == target
                && r.variable == variable
        })
        .collect();
    result.sort_by_key(|r| r.snapshot_date);
    result
}

pub fn revisions(history: &[&Forecast]) -> Result<Vec<Revision>, RevisionError> {
    history.windows(2).map(|w| calculate(w[0], w[1])).collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    fn d(s: &str) -> NaiveDate {
        NaiveDate::parse_from_str(s, "%Y-%m-%d").unwrap()
    }
    fn f(snapshot: &str, value: f64) -> Forecast {
        Forecast {
            site_id: "a".into(),
            model_id: "m".into(),
            target_date: d("2026-01-05"),
            snapshot_date: d(snapshot),
            variable: "wave_height_max_m".into(),
            value,
        }
    }
    #[test]
    fn calendar_lead_and_zero_day_are_preserved() {
        assert_eq!(lead_days(d("2026-01-05"), d("2026-01-04")), 1);
        assert_eq!(lead_days(d("2026-01-05"), d("2026-01-05")), 0);
        assert_eq!(lead_days(d("2026-01-04"), d("2026-01-05")), -1);
    }
    #[test]
    fn revision_uses_snapshot_gap_and_signed_delta() {
        let r = calculate(&f("2026-01-01", 1.1), &f("2026-01-03", 1.5)).unwrap();
        assert!((r.signed_revision - 0.4).abs() < 1e-12);
        assert_eq!(r.snapshot_gap_days, 2);
        assert_eq!(r.previous_lead_days, 4);
        assert_eq!(r.current_lead_days, 2);
    }
    #[test]
    fn direction_wraparound_takes_shortest_path() {
        assert_eq!(angular_revision(350.0, 10.0), 20.0);
        assert_eq!(angular_revision(10.0, 350.0), -20.0);
    }
    #[test]
    fn as_of_never_reads_later_snapshots() {
        let rows = vec![f("2026-01-01", 1.0), f("2026-01-02", 2.0)];
        let result = as_of(&rows, d("2026-01-01"));
        assert_eq!(result.len(), 1);
        assert_eq!(result[0].value, 1.0);
    }
    #[test]
    fn out_of_order_snapshots_are_rejected() {
        assert_eq!(
            calculate(&f("2026-01-02", 1.0), &f("2026-01-01", 2.0)),
            Err(RevisionError::NonIncreasingSnapshots)
        );
    }
}
