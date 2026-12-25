//! The avatar gallery: extra avatars in a public GitHub repo, downloaded one at a time.
//!
//! Only this and update.rs use the internet, and only when the user opens the gallery or the About
//! tab, or downloads something there. Everything is read from one fixed repo over HTTPS. A sheet
//! must match the size and SHA-256 in the catalog, and is then checked like any imported one.

use std::io::Read;
use std::net::{SocketAddr, TcpStream};
use std::path::Path;
use std::sync::{mpsc, Mutex};
use std::time::Duration;

use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use ureq::unversioned::resolver::{DefaultResolver, ResolvedSocketAddrs, Resolver};
use ureq::unversioned::transport::{DefaultConnector, NextTimeout};

use crate::avatar::{self, AvatarInfo};

/// Every address must start with this.
const BASE: &str = "https://raw.githubusercontent.com/clowneon1/agentpaw-avatars/main/";
const MAX_CATALOG_BYTES: u64 = 2 * 1024 * 1024;
const MAX_SHEET_BYTES: u64 = 20 * 1024 * 1024;

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Category {
    pub id: String,
    pub name: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct SheetFile {
    pub url: String,
    pub bytes: u64,
    pub sha256: String,
}

/// One avatar in the catalog.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Entry {
    pub id: String,
    pub name: String,
    pub categories: Vec<String>,
    #[serde(default)]
    pub tags: Vec<String>,
    #[serde(default)]
    pub description: String,
    pub author: String,
    pub license: String,
    pub version: u32,
    pub preview: String,
    pub sheet: SheetFile,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Catalog {
    pub categories: Vec<Category>,
    pub avatars: Vec<Entry>,
}

/// Reads an address, up to this many bytes. Tests pass their own.
pub type Fetch<'a> = &'a dyn Fn(&str, u64) -> Result<Vec<u8>, String>;

/// Reads an address over HTTPS, following no redirects.
pub fn fetch(url: &str, limit: u64) -> Result<Vec<u8>, String> {
    get(url, limit, true, 0, &|_| ())
}

/// Like `fetch`, and reports how much of an avatar's sheet is here, 0 to 100. The sheet's limit is
/// its exact size. The list is small and says nothing.
pub fn fetch_reporting(on_percent: &dyn Fn(u8)) -> impl Fn(&str, u64) -> Result<Vec<u8>, String> + '_ {
    move |url, limit| if url.ends_with("/catalog.json") { fetch(url, limit) } else { get(url, limit, true, 0, on_percent) }
}

/// Like `fetch_reporting`, for a release's installer, which GitHub keeps at another address.
pub fn fetch_release(on_percent: &dyn Fn(u8)) -> impl Fn(&str, u64) -> Result<Vec<u8>, String> + '_ {
    move |url, limit| if url == crate::update::LATEST { fetch(url, limit) } else { get(url, limit, true, 3, on_percent) }
}

/// Looks up a host as usual, but puts the address that answers first at the front. GitHub has eight,
/// ureq tries them one by one, and an address a network can't reach costs 5 seconds per request.
#[derive(Debug, Default)]
struct QuickestFirst(DefaultResolver);

impl Resolver for QuickestFirst {
    fn resolve(
        &self,
        uri: &ureq::http::Uri,
        config: &ureq::config::Config,
        timeout: NextTimeout,
    ) -> Result<ResolvedSocketAddrs, ureq::Error> {
        let mut found = self.0.resolve(uri, config, timeout)?;
        if let Some(best) = quickest(&found) {
            found[..=best].rotate_right(1);
        }
        Ok(found)
    }
}

/// Which of these answers first. None if none does within 5 seconds.
fn quickest(addresses: &[SocketAddr]) -> Option<usize> {
    let (tell, answers) = mpsc::channel();
    for (i, address) in addresses.iter().copied().enumerate() {
        let tell = tell.clone();
        std::thread::spawn(move || {
            if TcpStream::connect_timeout(&address, Duration::from_secs(5)).is_ok() {
                let _ = tell.send(i);
            }
        });
    }
    drop(tell); // so the wait ends when every address has failed
    answers.recv().ok()
}

fn get(url: &str, limit: u64, https_only: bool, redirects: u32, on_percent: &dyn Fn(u8)) -> Result<Vec<u8>, String> {
    use ureq::tls::{RootCerts, TlsConfig, TlsProvider};
    // The TLS and certificates of the system (Schannel on Windows).
    let tls = TlsConfig::builder().provider(TlsProvider::NativeTls).root_certs(RootCerts::PlatformVerifier).build();
    let config = ureq::Agent::config_builder()
        .tls_config(tls)
        .https_only(https_only)
        .max_redirects(redirects)
        .user_agent("agentpaw")
        .timeout_connect(Some(Duration::from_secs(10)))
        .timeout_recv_response(Some(Duration::from_secs(30)))
        .timeout_global(Some(Duration::from_secs(600)))
        .build();
    let agent = ureq::Agent::with_parts(config, DefaultConnector::default(), QuickestFirst::default());
    let mut reply = agent.get(url).call().map_err(|e| match e {
        ureq::Error::StatusCode(code) => format!("GitHub answered with an error ({code}); try again later"),
        _ => "could not reach GitHub; check your internet connection".to_string(),
    })?;
    if reply.status().as_u16() != 200 {
        return Err(format!("GitHub answered with an error ({}); try again later", reply.status().as_u16()));
    }
    let mut body = reply.body_mut().with_config().limit(limit).reader();
    let (mut bytes, mut chunk, mut told) = (Vec::new(), [0; 16 * 1024], None);
    loop {
        let percent = (bytes.len() as u64 * 100 / limit.max(1)) as u8;
        if told != Some(percent) {
            told = Some(percent);
            on_percent(percent);
        }
        match body.read(&mut chunk) {
            Ok(0) => return Ok(bytes),
            Ok(n) => bytes.extend_from_slice(&chunk[..n]),
            Err(e) if e.kind() == std::io::ErrorKind::Interrupted => {}
            Err(e) => {
                return Err(match ureq::Error::from(e) {
                    ureq::Error::BodyExceedsLimit(_) => "the file is larger than expected".into(),
                    _ => "the download was interrupted; try again".into(),
                })
            }
        }
    }
}

fn safe_url(url: &str) -> bool {
    url.strip_prefix(BASE).is_some_and(|path| {
        !path.contains("..") && path.bytes().all(|b| b.is_ascii_alphanumeric() || b"/-_.".contains(&b))
    })
}

fn usable(entry: &Entry) -> bool {
    avatar::valid_id(&entry.id)
        && !avatar::is_reserved(&entry.id)
        && !entry.name.trim().is_empty()
        && safe_url(&entry.preview)
        && safe_url(&entry.sheet.url)
        && entry.sheet.bytes <= MAX_SHEET_BYTES
}

/// The catalog in this text. An avatar this version can't use is left out; the rest still show.
fn parse(text: &[u8]) -> Result<Catalog, String> {
    let broken = || "the avatar gallery's list could not be read; try again later".to_string();
    let value: Value = serde_json::from_slice(text).map_err(|_| broken())?;
    if value["format"] != "agentpaw-catalog" {
        return Err(broken());
    }
    if value["version"] != 1 {
        return Err("the avatar gallery needs a newer version of agentpaw".into());
    }
    let categories = Vec::deserialize(&value["categories"]).map_err(|_| broken())?;
    let avatars = value["avatars"].as_array().ok_or_else(broken)?;
    let avatars = avatars.iter().filter_map(|v| Entry::deserialize(v).ok()).filter(usable).collect();
    Ok(Catalog { categories, avatars })
}

/// What the gallery offers now.
pub fn catalog(fetch: Fetch) -> Result<Catalog, String> {
    parse(&fetch(&format!("{BASE}catalog.json"), MAX_CATALOG_BYTES)?)
}

/// Downloads one avatar into the avatars folder. If it is already there, returns that one.
pub fn download(root: &Path, id: &str, fetch: Fetch) -> Result<AvatarInfo, String> {
    // One at a time, so a double click can't install the same avatar twice.
    static BUSY: Mutex<()> = Mutex::new(());
    let _busy = BUSY.lock().unwrap_or_else(|e| e.into_inner());
    if let Some(have) = avatar::list(root).into_iter().find(|a| a.gallery.as_deref() == Some(id)) {
        return Ok(have);
    }
    let entry = catalog(fetch)?.avatars.into_iter().find(|a| a.id == id);
    let entry = entry.ok_or("this avatar is no longer in the gallery")?;
    let sheet = fetch(&entry.sheet.url, entry.sheet.bytes)?;
    let hash: String = Sha256::digest(&sheet).iter().map(|b| format!("{b:02x}")).collect();
    if sheet.len() as u64 != entry.sheet.bytes || hash != entry.sheet.sha256 {
        return Err("the download does not match the gallery's list; try again in a few minutes".into());
    }
    let saved = avatar::save(root, None, &entry.name, &entry.description, &sheet)?;
    let origin = json!({ "id": entry.id, "version": entry.version, "author": entry.author, "license": entry.license });
    avatar::mark_gallery(root, &saved.id, origin).inspect_err(|_| {
        let _ = avatar::remove(root, &saved.id);
    })
}

/// Deletes a downloaded avatar. Never one the user made, which could not be downloaded again.
pub fn remove(root: &Path, id: &str) -> Result<(), String> {
    if avatar::info(root, id)?.gallery.is_none() {
        return Err("only avatars from the gallery can be removed here".into());
    }
    avatar::remove(root, id)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::cell::RefCell;
    use std::fs;
    use std::path::PathBuf;

    fn temp_root(name: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("agentpaw-gallery-{}-{name}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        dir
    }

    /// A PNG header of a classic sheet: enough for the checks, which read only the size.
    fn sheet() -> Vec<u8> {
        let mut v = vec![0x89, b'P', b'N', b'G', 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13];
        v.extend_from_slice(b"IHDR");
        v.extend_from_slice(&1536u32.to_be_bytes());
        v.extend_from_slice(&1872u32.to_be_bytes());
        v.extend_from_slice(&[8, 6, 0, 0, 0, 0, 0, 0, 0]);
        v
    }

    fn entry(id: &str, bytes: &[u8]) -> Value {
        let hash: String = Sha256::digest(bytes).iter().map(|b| format!("{b:02x}")).collect();
        json!({
            "id": id, "name": "Fox", "categories": ["animals", "pets"], "tags": ["forest"],
            "description": "A small fox.", "author": "someone", "license": "CC-BY-4.0", "version": 3,
            "preview": format!("{BASE}avatars/{id}/preview.png"),
            "sheet": { "url": format!("{BASE}avatars/{id}/sheet.png"), "bytes": bytes.len(), "sha256": hash },
        })
    }

    fn catalog_text(avatars: Vec<Value>) -> Vec<u8> {
        let categories = json!([{ "id": "animals", "name": "Animals" }, { "id": "pets", "name": "Pets" }]);
        json!({ "format": "agentpaw-catalog", "version": 1, "categories": categories, "avatars": avatars })
            .to_string()
            .into_bytes()
    }

    /// A gallery that serves this catalog, and `sheet` for every other address.
    fn serve(catalog: Vec<u8>, sheet: Vec<u8>) -> impl Fn(&str, u64) -> Result<Vec<u8>, String> {
        move |url, _| Ok(if url.ends_with("catalog.json") { catalog.clone() } else { sheet.clone() })
    }

    #[test]
    fn an_avatar_downloads_once_and_can_be_removed() {
        let root = temp_root("download");
        let web = serve(catalog_text(vec![entry("red-fox", &sheet())]), sheet());
        assert_eq!(catalog(&web).unwrap().avatars[0].categories, ["animals", "pets"]);
        assert!(avatar::list(&root).is_empty(), "listing downloads nothing");
        let saved = download(&root, "red-fox", &web).unwrap();
        assert_eq!((saved.display_name.as_str(), saved.gallery.as_deref()), ("Fox", Some("red-fox")));
        let text = fs::read_to_string(root.join(&saved.id).join("pet.json")).unwrap();
        assert!(text.contains("CC-BY-4.0") && text.contains("someone"), "the credit is kept: {text}");
        assert_eq!(download(&root, "red-fox", &web).unwrap().id, saved.id);
        assert_eq!(avatar::list(&root).len(), 1);
        remove(&root, &saved.id).unwrap();
        assert!(avatar::list(&root).is_empty());
    }

    #[test]
    fn the_users_own_avatars_are_never_replaced_or_removed() {
        let root = temp_root("own");
        let own = avatar::save(&root, None, "Fox", "mine", &sheet()).unwrap();
        let saved = download(&root, "fox", &serve(catalog_text(vec![entry("fox", &sheet())]), sheet())).unwrap();
        assert_ne!(saved.id, own.id);
        assert_eq!(avatar::info(&root, &own.id).unwrap().description, "mine");
        assert!(remove(&root, &own.id).is_err());
        assert!(remove(&root, "../evil").is_err());
        // Editing a downloaded avatar makes it the user's own.
        avatar::save(&root, Some(&saved.id), "My fox", "", &sheet()).unwrap();
        assert!(remove(&root, &saved.id).is_err());
    }

    #[test]
    fn a_wrong_download_saves_nothing() {
        let root = temp_root("bad");
        let list = catalog_text(vec![entry("fox", &sheet())]);
        let mut other = sheet();
        *other.last_mut().unwrap() = 9;
        assert!(download(&root, "fox", &serve(list.clone(), other)).unwrap_err().contains("does not match"));
        assert!(download(&root, "cat", &serve(list, sheet())).unwrap_err().contains("no longer"));
        let text = b"not a picture".to_vec();
        assert!(download(&root, "fox", &serve(catalog_text(vec![entry("fox", &text)]), text)).is_err());
        assert!(download(&root, "fox", &|_, _| Err("offline".into())).is_err());
        assert_eq!(fs::read_dir(&root).unwrap().count(), 0);
    }

    #[test]
    fn unusable_entries_are_left_out_and_never_fetched() {
        let with = |id: &str, path: &str, value: Value| {
            let mut e = entry(id, &sheet());
            *e.pointer_mut(path).unwrap() = value;
            e
        };
        let list = catalog_text(vec![
            entry("fox", &sheet()),
            entry("slime", &sheet()),
            entry("mochi", &sheet()),
            entry("maple", &sheet()),
            entry("../evil", &sheet()),
            with("a", "/sheet/url", json!("https://example.com/sheet.png")),
            with("b", "/sheet/url", json!(format!("{BASE}../../other/sheet.png"))),
            with("c", "/preview", json!("javascript:alert(1)")),
            with("d", "/sheet/bytes", json!(MAX_SHEET_BYTES + 1)),
            json!({ "id": "e" }),
        ]);
        let asked = RefCell::new(Vec::new());
        let web = |url: &str, _: u64| {
            asked.borrow_mut().push(url.to_string());
            Ok(list.clone())
        };
        let ids: Vec<String> = catalog(&web).unwrap().avatars.into_iter().map(|a| a.id).collect();
        assert_eq!(ids, ["fox", "maple"]);
        assert!(download(&temp_root("unusable"), "a", &web).is_err());
        assert!(asked.borrow().iter().all(|u| u.ends_with("/catalog.json")), "{asked:?}");
    }

    #[test]
    fn other_and_newer_catalogs_are_refused() {
        assert!(parse(b"<html>").unwrap_err().contains("could not be read"));
        assert!(parse(b"{}").unwrap_err().contains("could not be read"));
        assert!(parse(br#"{"format":"agentpaw-catalog","version":2}"#).unwrap_err().contains("newer version"));
    }

    #[test]
    fn fetching_stops_at_the_limit_on_errors_and_without_https() {
        let server = tiny_http::Server::http("127.0.0.1:0").unwrap();
        let base = format!("http://{}", server.server_addr().to_ip().unwrap());
        std::thread::spawn(move || {
            for request in server.incoming_requests() {
                let reply = match request.url() {
                    "/ok" => tiny_http::Response::from_string("12345"),
                    "/big" => tiny_http::Response::from_string("x".repeat(400_000)),
                    "/moved" => tiny_http::Response::from_string("").with_status_code(302).with_header(
                        "Location: /ok".parse::<tiny_http::Header>().unwrap(),
                    ),
                    _ => tiny_http::Response::from_string("no").with_status_code(404),
                };
                let _ = request.respond(reply);
            }
        });
        let get = |url: &str, limit, https_only| get(url, limit, https_only, 0, &|_| ());
        assert_eq!(get(&format!("{base}/ok"), 5, false).unwrap(), b"12345");
        assert!(get(&format!("{base}/ok"), 4, false).unwrap_err().contains("larger"));
        assert!(get(&format!("{base}/missing"), 5, false).unwrap_err().contains("404"));
        assert!(get(&format!("{base}/moved"), 5, false).is_err());
        assert_eq!(super::get(&format!("{base}/moved"), 5, false, 1, &|_| ()).unwrap(), b"12345");
        assert!(fetch(&format!("{base}/ok"), 5).is_err(), "plain http is refused");
        assert!(get("http://127.0.0.1:1/", 5, false).unwrap_err().contains("internet connection"));

        let told = RefCell::new(Vec::new());
        super::get(&format!("{base}/big"), 400_000, false, 0, &|p| told.borrow_mut().push(p)).unwrap();
        let told = told.into_inner();
        assert_eq!((told[0], *told.last().unwrap()), (0, 100));
        assert!(told.len() > 3 && told.windows(2).all(|w| w[0] < w[1]), "each step once, going up: {told:?}");
    }

    #[test]
    fn an_address_that_does_not_answer_is_not_waited_for() {
        let server = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
        // 192.0.2.0/24 is set aside for examples: nothing is there.
        let dead: SocketAddr = "192.0.2.1:443".parse().unwrap();
        let start = std::time::Instant::now();
        assert_eq!(quickest(&[dead, dead, server.local_addr().unwrap()]), Some(2));
        assert!(start.elapsed() < Duration::from_secs(3));
        assert_eq!(quickest(&[]), None);
    }

    #[test]
    #[ignore = "needs the internet: cargo test -- --ignored"]
    fn github_can_be_read_over_https() {
        let license = "https://raw.githubusercontent.com/clowneon1/agentpaw/main/LICENSE";
        assert!(String::from_utf8(fetch(license, 100_000).unwrap()).unwrap().contains("MIT"));
    }
}
