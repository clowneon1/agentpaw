//! Updates: asks GitHub for the newest release when the About tab opens, and installs it when the
//! user says so. The installer must match the size and SHA-256 that GitHub lists for it.

use std::path::{Path, PathBuf};

use serde::Serialize;
use serde_json::Value;
use sha2::{Digest, Sha256};

use crate::gallery::Fetch;

pub const LATEST: &str = "https://api.github.com/repos/clowneon1/agentpaw/releases/latest";
const RELEASES: &str = "https://github.com/clowneon1/agentpaw/releases";
const MAX_RELEASE_BYTES: u64 = 1024 * 1024;
const MAX_INSTALLER_BYTES: u64 = 200 * 1024 * 1024;

#[derive(Debug, Clone, PartialEq, Eq)]
struct Installer {
    url: String,
    bytes: u64,
    sha256: String,
}

#[derive(Debug, Clone, PartialEq, Eq)]
struct Release {
    version: String,
    body: String,
    installer: Option<Installer>,
}

/// What the About tab shows.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Update {
    pub version: String,
    /// It is newer than this app.
    pub newer: bool,
    /// The release's page.
    pub notes: String,
    /// The text of that page, in Markdown.
    pub body: String,
    /// The installer's size. None if this copy can't update itself.
    pub bytes: Option<u64>,
}

/// "1.2.3" as numbers.
fn numbers(version: &str) -> Option<[u32; 3]> {
    let parts: Vec<u32> = version
        .split('.')
        .map(|p| p.bytes().all(|b| b.is_ascii_digit()).then(|| p.parse().ok()).flatten())
        .collect::<Option<_>>()?;
    parts.try_into().ok()
}

fn parse(text: &[u8]) -> Result<Release, String> {
    let broken = || "GitHub's answer about the newest version could not be read; try again later".to_string();
    let value: Value = serde_json::from_slice(text).map_err(|_| broken())?;
    let version = value["tag_name"].as_str().and_then(|t| t.strip_prefix('v')).ok_or_else(broken)?;
    numbers(version).ok_or_else(broken)?;
    // Only the file this repo's release build makes, from that release.
    let name = format!("agentpaw_{version}_x64-setup.exe");
    let url = format!("{RELEASES}/download/v{version}/{name}");
    let asset = value["assets"].as_array().and_then(|all| all.iter().find(|a| a["name"] == name.as_str()));
    let installer = asset.and_then(|a| {
        let bytes = a["size"].as_u64().filter(|b| (1..=MAX_INSTALLER_BYTES).contains(b))?;
        let sha256 = a["digest"].as_str()?.strip_prefix("sha256:")?.to_ascii_lowercase();
        (a["browser_download_url"] == url.as_str()).then_some(Installer { url, bytes, sha256 })
    });
    let body = value["body"].as_str().unwrap_or_default().to_string();
    Ok(Release { version: version.to_string(), body, installer })
}

fn newer(release: &Release, current: &str) -> bool {
    numbers(&release.version) > numbers(current)
}

/// The newest release. `installed`: this copy was put here by the installer, so it can update.
pub fn check(current: &str, installed: bool, fetch: Fetch) -> Result<Update, String> {
    let release = parse(&fetch(LATEST, MAX_RELEASE_BYTES)?)?;
    Ok(Update {
        newer: newer(&release, current),
        notes: format!("{RELEASES}/tag/v{}", release.version),
        body: release.body,
        bytes: release.installer.filter(|_| installed).map(|i| i.bytes),
        version: release.version,
    })
}

/// Downloads the newest release's installer into `folder`, checks it, and returns where it is.
/// Asks GitHub again, so that a window can't choose what gets installed.
pub fn download(current: &str, folder: &Path, fetch: Fetch) -> Result<PathBuf, String> {
    let release = parse(&fetch(LATEST, MAX_RELEASE_BYTES)?)?;
    if !newer(&release, current) {
        return Err("you already have the newest version".into());
    }
    let installer = release.installer.ok_or("this release has no installer to download; see its page")?;
    let bytes = fetch(&installer.url, installer.bytes)?;
    let hash: String = Sha256::digest(&bytes).iter().map(|b| format!("{b:02x}")).collect();
    if bytes.len() as u64 != installer.bytes || hash != installer.sha256 {
        return Err("the download does not match what GitHub lists, so it was not installed; try again".into());
    }
    let failed = |e: std::io::Error| format!("could not save the update: {e}");
    std::fs::create_dir_all(folder).map_err(failed)?;
    let path = folder.join(format!("agentpaw_{}_x64-setup.exe", release.version));
    std::fs::write(&path, &bytes).map_err(failed)?;
    Ok(path)
}

/// Whether this copy was put here by the installer: its uninstaller is beside it.
pub fn installed() -> bool {
    std::env::current_exe().is_ok_and(|exe| exe.with_file_name("uninstall.exe").exists())
}

/// Starts the installer: a progress bar only, then the app opens again.
pub fn run(installer: &Path) -> Result<(), String> {
    std::process::Command::new(installer)
        .args(["/P", "/R", "/UPDATE"])
        .spawn()
        .map(|_| ())
        .map_err(|e| format!("could not start the update: {e}"))
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    const SETUP: &[u8] = b"an installer";

    fn release(version: &str) -> Value {
        let hash: String = Sha256::digest(SETUP).iter().map(|b| format!("{b:02x}")).collect();
        let name = format!("agentpaw_{version}_x64-setup.exe");
        json!({
            "tag_name": format!("v{version}"),
            "body": "- **Quicker.**",
            "assets": [{
                "name": name, "size": SETUP.len(), "digest": format!("sha256:{hash}"),
                "browser_download_url": format!("{RELEASES}/download/v{version}/{name}"),
            }],
        })
    }

    fn serve(release: Value, setup: &'static [u8]) -> impl Fn(&str, u64) -> Result<Vec<u8>, String> {
        move |url, _| Ok(if url == LATEST { release.to_string().into_bytes() } else { setup.to_vec() })
    }

    #[test]
    fn only_a_higher_version_is_newer() {
        let is_newer = |latest: &str, mine: &str| check(mine, true, &serve(release(latest), SETUP)).unwrap().newer;
        assert!(is_newer("1.1.2", "1.1.1"));
        assert!(is_newer("1.10.0", "1.9.9"), "numbers, not letters");
        assert!(!is_newer("1.1.1", "1.1.1"));
        assert!(!is_newer("1.1.0", "1.1.1"));
    }

    #[test]
    fn the_answer_has_the_size_and_the_release_page() {
        let got = check("1.0.0", true, &serve(release("1.2.0"), SETUP)).unwrap();
        assert_eq!((got.version.as_str(), got.bytes), ("1.2.0", Some(SETUP.len() as u64)));
        assert_eq!(got.body, "- **Quicker.**");
        assert_eq!(got.notes, "https://github.com/clowneon1/agentpaw/releases/tag/v1.2.0");
        // A copy that was not installed is told about it, but can't update itself.
        assert_eq!(check("1.0.0", false, &serve(release("1.2.0"), SETUP)).unwrap().bytes, None);
    }

    #[test]
    fn strange_answers_are_refused() {
        for text in [json!({}), json!({ "tag_name": "v1.2" }), json!({ "tag_name": "v1.2.3/../x" }), json!({ "tag_name": "v1.+2.3" })] {
            assert!(check("1.0.0", true, &serve(text.clone(), SETUP)).is_err(), "{text}");
        }
        for (field, value) in [
            ("browser_download_url", json!("https://example.com/agentpaw_1.2.0_x64-setup.exe")),
            ("digest", Value::Null),
            ("size", json!(MAX_INSTALLER_BYTES + 1)),
            ("name", json!("other.exe")),
        ] {
            let mut bad = release("1.2.0");
            bad["assets"][0][field] = value;
            assert_eq!(check("1.0.0", true, &serve(bad, SETUP)).unwrap().bytes, None, "{field}");
        }
    }

    #[test]
    fn only_a_matching_and_newer_installer_is_saved() {
        let folder = std::env::temp_dir().join(format!("agentpaw-update-test-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&folder);
        assert!(download("1.2.0", &folder, &serve(release("1.2.0"), SETUP)).unwrap_err().contains("already"));
        assert!(download("1.0.0", &folder, &serve(release("1.2.0"), b"an evil file")).unwrap_err().contains("does not match"));
        assert!(!folder.exists(), "nothing was saved");
        let path = download("1.0.0", &folder, &serve(release("1.2.0"), SETUP)).unwrap();
        assert_eq!(std::fs::read(&path).unwrap(), SETUP);
        std::fs::remove_dir_all(&folder).unwrap();
    }

    #[test]
    #[ignore = "needs the internet: cargo test -- --ignored"]
    fn github_lists_an_installer_that_downloads() {
        let folder = std::env::temp_dir().join(format!("agentpaw-update-real-{}", std::process::id()));
        let percent = std::cell::Cell::new(0);
        let tell = |p| percent.set(p);
        let path = download("1.0.0", &folder, &crate::gallery::fetch_release(&tell)).unwrap();
        assert!(std::fs::metadata(&path).unwrap().len() > 1_000_000);
        assert_eq!(percent.get(), 100);
        std::fs::remove_dir_all(&folder).unwrap();
    }
}
