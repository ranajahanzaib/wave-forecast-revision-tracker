//! Canonical temporal and source provenance fields shared by ingestion consumers.
use chrono::NaiveDate;
use serde::{Deserialize, Serialize};

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct CanonicalForecast {
    pub forecast_id: String,
    pub site_id: String,
    pub model_id: String,
    pub target_date_local: NaiveDate,
    pub snapshot_id: String,
    pub snapshot_date: Option<NaiveDate>,
    pub lead_days: Option<i64>,
    pub wave_height_max_m: Option<f64>,
    pub wave_period_max_s: Option<f64>,
    pub wave_direction_dominant_deg: Option<f64>,
    pub source_type: String,
    pub source_revision: String,
    pub source_file: String,
    pub source_row_reference: u64,
    pub quality_flags: Vec<String>,
}

impl CanonicalForecast {
    pub fn prospective(&self) -> bool {
        self.lead_days.is_some_and(|days| days >= 0)
    }
    pub fn zero_day(&self) -> bool {
        self.lead_days == Some(0)
    }
}
