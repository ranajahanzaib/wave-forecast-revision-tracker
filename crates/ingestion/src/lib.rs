//! Pinned, retryable acquisition of the operational marine forecast source artifacts.
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::{fs, io::Write, path::Path, thread, time::Duration};

const REPO: &str = "tharinduperera/sl-fisheries-weather-daily";

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct Artifact {
    pub path: String,
    pub bytes: u64,
    pub sha256: String,
}
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct IngestionManifest {
    pub repository: String,
    pub revision: String,
    pub downloaded_at_utc: String,
    pub artifacts: Vec<Artifact>,
}
#[derive(Deserialize)]
struct RepoInfo {
    sha: String,
    siblings: Vec<Sibling>,
}
#[derive(Deserialize)]
struct Sibling {
    #[serde(alias = "path")]
    rfilename: String,
}

fn request(client: &reqwest::blocking::Client, url: &str) -> Result<Vec<u8>, String> {
    let mut last = String::new();
    for attempt in 0..5 {
        match client
            .get(url)
            .send()
            .and_then(|r| r.error_for_status())
            .and_then(|r| r.bytes())
        {
            Ok(bytes) => return Ok(bytes.to_vec()),
            Err(e) => {
                last = e.to_string();
                if attempt < 4 {
                    thread::sleep(Duration::from_millis(
                        250_u64.saturating_mul(2_u64.pow(attempt)),
                    ));
                }
            }
        }
    }
    Err(format!("download failed after retries: {url}: {last}"))
}

pub fn discover_revision(client: &reqwest::blocking::Client) -> Result<RepoInfoOwned, String> {
    let bytes = request(
        client,
        &format!("https://huggingface.co/api/datasets/{REPO}"),
    )?;
    let info: RepoInfo = serde_json::from_slice(&bytes).map_err(|e| e.to_string())?;
    Ok(RepoInfoOwned {
        revision: info.sha,
        paths: info.siblings.into_iter().map(|x| x.rfilename).collect(),
    })
}
pub struct RepoInfoOwned {
    pub revision: String,
    pub paths: Vec<String>,
}

pub fn download(root: &Path, requested: Option<&str>) -> Result<IngestionManifest, String> {
    let client = reqwest::blocking::Client::builder()
        .user_agent("WaveTrace/0.1 (reproducible marine forecast ingestion)")
        .build()
        .map_err(|e| e.to_string())?;
    let discovery = discover_revision(&client)?;
    let revision = requested.unwrap_or(&discovery.revision).to_string();
    if revision.len() < 7 || !revision.chars().all(|c| c.is_ascii_hexdigit()) {
        return Err("revision must be a Hugging Face commit hash".into());
    }
    let paths = if revision == discovery.revision {
        discovery.paths
    } else {
        let bytes = request(
            &client,
            &format!("https://huggingface.co/api/datasets/{REPO}/tree/{revision}?recursive=true"),
        )?;
        let list: Vec<Sibling> = serde_json::from_slice(&bytes).map_err(|e| e.to_string())?;
        list.into_iter().map(|x| x.rfilename).collect()
    };
    let mut selected: Vec<_> = paths
        .into_iter()
        .filter(|p| {
            p.starts_with("data/marine_forecasts/") && p.ends_with(".parquet")
                || [
                    "metadata/sites.csv",
                    "metadata/manifest.json",
                    "metadata/coverage.json",
                    "README.md",
                ]
                .contains(&p.as_str())
        })
        .collect();
    selected.sort();
    if !selected
        .iter()
        .any(|x| x.starts_with("data/marine_forecasts/"))
    {
        return Err("no marine forecast Parquet artifacts discovered in this revision".into());
    }
    let mut artifacts = Vec::new();
    for path in selected {
        let relative = format!("data/raw/releases/{revision}/{path}");
        let target = root.join(relative);
        if let Some(parent) = target.parent() {
            fs::create_dir_all(parent).map_err(|e| e.to_string())?;
        }
        let url = format!("https://huggingface.co/datasets/{REPO}/resolve/{revision}/{path}");
        let bytes = request(&client, &url)?;
        let digest = hex_digest(&Sha256::digest(&bytes));
        if target.exists() && hash_file(&target)? == digest {
            artifacts.push(Artifact {
                path,
                bytes: bytes.len() as u64,
                sha256: digest,
            });
            continue;
        }
        let temp = target.with_extension(format!(
            "{}.partial",
            target
                .extension()
                .and_then(|x| x.to_str())
                .unwrap_or("data")
        ));
        {
            let mut f = fs::File::create(&temp).map_err(|e| e.to_string())?;
            f.write_all(&bytes).map_err(|e| e.to_string())?;
            f.sync_all().map_err(|e| e.to_string())?;
        }
        fs::rename(&temp, &target).map_err(|e| e.to_string())?;
        if hash_file(&target)? != digest {
            return Err(format!("checksum verification failed for {path}"));
        }
        artifacts.push(Artifact {
            path,
            bytes: bytes.len() as u64,
            sha256: digest,
        });
    }
    let now = chrono::Utc::now().to_rfc3339();
    let manifest = IngestionManifest {
        repository: REPO.into(),
        revision: revision.clone(),
        downloaded_at_utc: now,
        artifacts,
    };
    let manifest_path = root.join(format!("data/manifests/upstream-{revision}.json"));
    fs::create_dir_all(manifest_path.parent().unwrap()).map_err(|e| e.to_string())?;
    let temp = manifest_path.with_extension("json.partial");
    fs::write(
        &temp,
        serde_json::to_vec_pretty(&manifest).map_err(|e| e.to_string())?,
    )
    .map_err(|e| e.to_string())?;
    fs::rename(temp, manifest_path).map_err(|e| e.to_string())?;
    let active = root.join("data/manifests/active.json");
    let active_tmp = active.with_extension("json.partial");
    fs::write(
        &active_tmp,
        serde_json::to_vec_pretty(&serde_json::json!({"repository":REPO,"revision":revision}))
            .map_err(|e| e.to_string())?,
    )
    .map_err(|e| e.to_string())?;
    fs::rename(active_tmp, active).map_err(|e| e.to_string())?;
    Ok(manifest)
}

pub fn hash_file(path: &Path) -> Result<String, String> {
    let bytes = fs::read(path).map_err(|e| format!("{}: {e}", path.display()))?;
    Ok(hex_digest(&Sha256::digest(bytes)))
}

fn hex_digest(bytes: &[u8]) -> String {
    bytes.iter().map(|b| format!("{b:02x}")).collect()
}
