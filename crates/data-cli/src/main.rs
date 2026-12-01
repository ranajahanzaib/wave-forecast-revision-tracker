use chrono::NaiveDate;
use serde::Deserialize;
use std::{collections::HashMap, env, fs, path::PathBuf, process::ExitCode};

#[derive(Deserialize)]
struct Row {
    site_id: String,
    model_id: String,
    target_date_local: String,
    snapshot_date: String,
    wave_height_max_m: Option<f64>,
    wave_period_max_s: Option<f64>,
    wave_direction_dominant_deg: Option<f64>,
}

fn main() -> ExitCode {
    let mut args = env::args().skip(1);
    let Some(command) = args.next() else {
        usage();
        return ExitCode::from(2);
    };
    let root = env::var_os("WAVETRACE_ROOT")
        .map(PathBuf::from)
        .unwrap_or_else(|| PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../.."));
    match command.as_str() {
        "download" => {
            let revision = args.next();
            match wavetrace_ingestion::download(&root, revision.as_deref()) {
                Ok(m) => {
                    println!("Pinned dataset release {}", m.revision);
                    for a in m.artifacts {
                        println!("{}  {} bytes  sha256:{}", a.path, a.bytes, a.sha256)
                    }
                    ExitCode::SUCCESS
                }
                Err(e) => {
                    eprintln!("ingestion failed: {e}");
                    ExitCode::FAILURE
                }
            }
        }
        "history" => history(&root, args.collect()),
        _ => {
            usage();
            ExitCode::from(2)
        }
    }
}
fn history(root: &std::path::Path, args: Vec<String>) -> ExitCode {
    let mut opts = HashMap::new();
    let mut it = args.into_iter();
    while let Some(k) = it.next() {
        if let Some(v) = it.next() {
            opts.insert(k.trim_start_matches("--").to_string(), v);
        }
    }
    let required = ["site", "model", "target", "variable"];
    for k in required {
        if !opts.contains_key(k) {
            eprintln!("missing --{k}");
            return ExitCode::from(2);
        }
    }
    let variable = &opts["variable"];
    let path = root.join(
        opts.get("input")
            .map(String::as_str)
            .unwrap_or("data/processed/forecasts.json"),
    );
    let bytes = match fs::read(&path) {
        Ok(x) => x,
        Err(e) => {
            eprintln!("{}: {e}", path.display());
            return ExitCode::FAILURE;
        }
    };
    let rows: Vec<Row> = match serde_json::from_slice(&bytes) {
        Ok(x) => x,
        Err(e) => {
            eprintln!("invalid forecast JSON: {e}");
            return ExitCode::FAILURE;
        }
    };
    let target = match NaiveDate::parse_from_str(&opts["target"], "%Y-%m-%d") {
        Ok(x) => x,
        Err(_) => {
            eprintln!("--target must be YYYY-MM-DD");
            return ExitCode::from(2);
        }
    };
    let cutoff = match opts.get("as-of") {
        Some(s) => match NaiveDate::parse_from_str(s, "%Y-%m-%d") {
            Ok(x) => Some(x),
            Err(_) => {
                eprintln!("--as-of must be YYYY-MM-DD");
                return ExitCode::from(2);
            }
        },
        None => None,
    };
    let mut history = Vec::new();
    for row in rows {
        if row.site_id != opts["site"] || row.model_id != opts["model"] {
            continue;
        };
        let date = match NaiveDate::parse_from_str(&row.target_date_local, "%Y-%m-%d") {
            Ok(x) => x,
            Err(_) => continue,
        };
        if date != target {
            continue;
        };
        let snapshot = match NaiveDate::parse_from_str(&row.snapshot_date, "%Y-%m-%d") {
            Ok(x) => x,
            Err(_) => continue,
        };
        if cutoff.is_some_and(|c| snapshot > c) {
            continue;
        };
        let value = match variable.as_str() {
            "wave_height_max_m" => row.wave_height_max_m,
            "wave_period_max_s" => row.wave_period_max_s,
            "wave_direction_dominant_deg" => row.wave_direction_dominant_deg,
            _ => None,
        };
        if let Some(value) = value {
            history.push(wavetrace_revision_engine::Forecast {
                site_id: row.site_id,
                model_id: row.model_id,
                target_date: date,
                snapshot_date: snapshot,
                variable: variable.clone(),
                value,
            })
        }
    }
    history.sort_by_key(|r| r.snapshot_date);
    let points: Vec<_> = history.iter().collect();
    let transitions = match wavetrace_revision_engine::revisions(&points) {
        Ok(x) => x,
        Err(e) => {
            eprintln!("revision failed: {e:?}");
            return ExitCode::FAILURE;
        }
    };
    let result = serde_json::json!({"site_id":opts["site"],"model_id":opts["model"],"target_date":target,"variable":variable,"as_of":cutoff,"reconstruction":"snapshot-date based","history":history,"revisions":transitions});
    println!("{}", serde_json::to_string_pretty(&result).unwrap());
    ExitCode::SUCCESS
}
fn usage() {
    eprintln!(
        "Usage:\n  cargo run -p wavetrace-data -- download [UPSTREAM_COMMIT]\n  cargo run -p wavetrace-data -- history --site ID --model MODEL --target YYYY-MM-DD --variable wave_height_max_m [--as-of YYYY-MM-DD] [--input PATH]"
    );
}
