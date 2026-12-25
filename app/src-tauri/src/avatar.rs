//! Avatars: sprite sheets the user imports. The bundled cat is the default and is not stored here.
//!
//! An imported avatar lives in `<app folder>/avatars/<id>/` as a copy of the sheet plus a small
//! `pet.json`. The sheet must be a PNG or WebP of equal frames: the classic 8 columns by 9 rows,
//! or 16 columns (two actions per row) by 9 or 18 rows of 192 x 208 frames.

use std::fs;
use std::path::{Path, PathBuf};

use serde::Serialize;
use serde_json::{json, Value};

use crate::imagesize::{self, Size};

/// The avatar used when nothing else is chosen.
pub const BUNDLED: &str = "bundled";
/// The classic grid. Every sheet has at least this, so the default poses always fit.
pub const GRID_COLS: u32 = 8;
pub const GRID_ROWS: u32 = 9;
/// The largest grid: two pages of 9 rows, two 8-frame actions per row.
pub const MAX_COLS: u32 = 16;
pub const MAX_ROWS: u32 = 18;
/// Frame size of the wide grids (and of every sheet fit-sheet makes).
const STANDARD_FRAME: (u32, u32) = (192, 208);
const WIDE_GRIDS: [(u32, u32); 2] = [(16, 18), (16, 9)];
const MIN_FRAME: u32 = 16;
const MAX_SHEET_BYTES: u64 = 20 * 1024 * 1024;
const MAX_ID_LEN: usize = 40;
const MAX_DESCRIPTION: usize = 400;

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AvatarInfo {
    pub id: String,
    pub display_name: String,
    pub frame_width: u32,
    pub frame_height: u32,
    pub columns: u32,
    pub rows: u32,
    /// What the character looks like, in the user's words (for the sheet prompts).
    pub description: String,
    /// Its id in the avatar gallery, if it was downloaded from there and not edited since.
    pub gallery: Option<String>,
}

/// A sheet's layout: frame size, columns and rows.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Grid {
    pub frame_width: u32,
    pub frame_height: u32,
    pub columns: u32,
    pub rows: u32,
}

/// The grid of a sheet of this pixel size. A wide grid is recognised only with 192 x 208
/// frames: a 16 x 18 sheet has the same proportions as an 8 x 9 sheet of frames twice as big,
/// so any other size is read as the classic 8 x 9.
pub fn grid_of(size: Size) -> Result<Grid, String> {
    let (sw, sh) = STANDARD_FRAME;
    if let Some(&(columns, rows)) = WIDE_GRIDS.iter().find(|(c, r)| size.width == c * sw && size.height == r * sh) {
        return Ok(Grid { frame_width: sw, frame_height: sh, columns, rows });
    }
    if size.width % GRID_COLS != 0 || size.height % GRID_ROWS != 0 {
        return Err(format!(
            "the sheet must be {GRID_COLS} columns by {GRID_ROWS} rows of equal frames, or 16 columns \
             by 9 or 18 rows of {sw}x{sh} frames; {}x{} px does not fit",
            size.width, size.height
        ));
    }
    let (fw, fh) = (size.width / GRID_COLS, size.height / GRID_ROWS);
    if fw < MIN_FRAME || fh < MIN_FRAME {
        return Err(format!("each frame must be at least {MIN_FRAME} px (got {fw}x{fh})"));
    }
    Ok(Grid { frame_width: fw, frame_height: fh, columns: GRID_COLS, rows: GRID_ROWS })
}

/// True for a grid the app can draw.
fn known_grid(columns: u32, rows: u32) -> bool {
    (columns, rows) == (GRID_COLS, GRID_ROWS) || WIDE_GRIDS.contains(&(columns, rows))
}

/// Characters that ship with the app (app/public/pets). Chosen without an import.
pub const BUILTIN: [&str; 2] = ["slime", "clad"];

/// Avatars that ship with the app, with their display names: the bundled Mochi, then BUILTIN.
const SHIPPED: [(&str, &str); 3] = [(BUNDLED, "Mochi"), ("slime", "Slime"), ("clad", "Clad")];

/// Characters that shipped before v1 and are gone, with the one that takes their place. Mochi
/// was a download before it became the default.
const RETIRED: [(&str, &str); 8] = [
    ("mochi", BUNDLED),
    ("puppy", BUNDLED),
    ("fluffy-dog", BUNDLED),
    ("pixel-slime", "slime"),
    ("byte-ghost", BUNDLED),
    ("bolt-bot", BUNDLED),
    ("pip-penguin", BUNDLED),
    ("claude", "clad"),
];

/// The character to use instead of a retired one. None for any other id, and for an avatar
/// the user imported under a retired name.
pub fn replacement(root: &Path, id: &str) -> Option<&'static str> {
    let (_, new) = RETIRED.iter().find(|(old, _)| *old == id)?;
    info(root, id).is_err().then_some(*new)
}

/// Finds an avatar from what a user typed: its id, its display name, or one word of either
/// ("cat", "slime", "dog"), ignoring case. Covers shipped and imported avatars.
/// Fails, naming the choices, when nothing or more than one avatar matches.
pub fn resolve(root: &Path, query: &str) -> Result<String, String> {
    let mut all: Vec<(String, String)> = SHIPPED.iter().map(|(i, n)| (i.to_string(), n.to_string())).collect();
    all.extend(list(root).into_iter().map(|a| (a.id, a.display_name)));
    let q = slug(query);
    let words = |s: &str| slug(s).split('-').map(str::to_string).collect::<Vec<_>>();
    let exact: Vec<&(String, String)> = all.iter().filter(|(id, name)| *id == q || slug(name) == q).collect();
    // An id is one avatar's alone; a name can be shared (a "mochi" downloaded before it shipped).
    if let Some((id, _)) = exact.iter().find(|(id, _)| *id == q) {
        return Ok(id.clone());
    }
    let matches = if exact.is_empty() {
        all.iter()
            .filter(|(id, name)| words(id).contains(&q) || words(name).contains(&q))
            .collect()
    } else {
        exact
    };
    match matches.as_slice() {
        [(id, _)] => Ok(id.clone()),
        [] => {
            let names: Vec<&str> = all.iter().map(|(_, n)| n.as_str()).collect();
            Err(format!(
                "no avatar called '{query}'. You have: {}. Get more in Settings, Pet, Get more avatars",
                names.join(", ")
            ))
        }
        several => {
            let names: Vec<&str> = several.iter().map(|(_, n)| n.as_str()).collect();
            Err(format!("'{query}' could be {}; use more of the name", names.join(" or ")))
        }
    }
}

/// The name to show for an avatar id.
pub fn display_name(root: &Path, id: &str) -> String {
    let shipped = SHIPPED.iter().find(|(i, _)| *i == id).map(|(_, name)| name.to_string());
    shipped.or_else(|| info(root, id).ok().map(|a| a.display_name)).unwrap_or_else(|| id.to_string())
}

/// True if the id names a shipped avatar.
pub fn is_shipped(id: &str) -> bool {
    SHIPPED.iter().any(|(i, _)| *i == id)
}

/// True if the app uses the id itself: a shipped avatar, or an older one it replaces.
pub fn is_reserved(id: &str) -> bool {
    is_shipped(id) || RETIRED.iter().any(|(old, _)| *old == id)
}

/// An id is safe as a folder name: lowercase letters, digits and single dashes, not empty.
pub fn valid_id(id: &str) -> bool {
    !id.is_empty()
        && id.len() <= MAX_ID_LEN
        && !id.starts_with('-')
        && !id.ends_with('-')
        && !id.contains("--")
        && id.bytes().all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'-')
}

/// A folder-safe id from a display name. Never empty.
pub fn slug(name: &str) -> String {
    let mut out = String::new();
    for c in name.chars().flat_map(|c| c.to_lowercase()) {
        if c.is_ascii_alphanumeric() {
            out.push(c);
        } else if !out.ends_with('-') {
            out.push('-');
        }
    }
    let trimmed: String = out.trim_matches('-').chars().take(MAX_ID_LEN).collect();
    let trimmed = trimmed.trim_matches('-').to_string();
    if trimmed.is_empty() { "avatar".to_string() } else { trimmed }
}

fn unique_id(root: &Path, base: &str) -> String {
    if !is_shipped(base) && !root.join(base).exists() {
        return base.to_string();
    }
    (2..)
        .map(|n| format!("{base}-{n}"))
        .find(|candidate| !root.join(candidate).exists())
        .expect("an unused name always exists")
}

/// Saves a character made in the Character window: a PNG sheet, its name and description.
/// `existing` keeps that character's id (an edit); None makes a new one with a free id.
pub fn save(root: &Path, existing: Option<&str>, display_name: &str, description: &str, png: &[u8]) -> Result<AvatarInfo, String> {
    if png.len() as u64 > MAX_SHEET_BYTES {
        return Err("the sheet is larger than 20 MB".into());
    }
    if !png.starts_with(&[0x89, b'P', b'N', b'G']) {
        return Err("the sheet must be a PNG image".into());
    }
    let size = imagesize::size_of(png).ok_or("the sheet is not a readable PNG image")?;
    let grid = grid_of(size)?;
    let name: String = display_name.trim().chars().filter(|c| !c.is_control()).take(MAX_ID_LEN).collect();
    if name.is_empty() {
        return Err("a character needs a name".into());
    }
    let description: String = description.trim().chars().filter(|c| *c == '\n' || !c.is_control()).take(MAX_DESCRIPTION).collect();
    let id = match existing {
        Some(id) if is_shipped(id) => return Err("a built-in character can't be changed".into()),
        Some(id) => {
            info(root, id)?; // must already exist
            id.to_string()
        }
        None => unique_id(root, &slug(&name)),
    };
    let dir = root.join(&id);
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let sheet_file = "spritesheet.png";
    let tmp = dir.join("spritesheet.png.tmp");
    fs::write(&tmp, png).map_err(|e| e.to_string())?;
    fs::rename(&tmp, dir.join(sheet_file)).map_err(|e| e.to_string())?;
    let manifest = json!({
        "id": id,
        "displayName": name,
        "description": description,
        "spritesheetPath": sheet_file,
        "frameWidth": grid.frame_width,
        "frameHeight": grid.frame_height,
        "columns": grid.columns,
        "rows": grid.rows,
    });
    let text = serde_json::to_string_pretty(&manifest).map_err(|e| e.to_string())? + "\n";
    fs::write(dir.join("pet.json"), text).map_err(|e| e.to_string())?;
    info(root, &id)
}

/// Records in an avatar's pet.json that it came from the gallery. Editing the character later
/// writes a new pet.json without this, so it becomes the user's own.
pub fn mark_gallery(root: &Path, id: &str, gallery: Value) -> Result<AvatarInfo, String> {
    info(root, id)?;
    let dir = root.join(id);
    let mut manifest = read_manifest(&dir)?;
    manifest["gallery"] = gallery;
    let text = serde_json::to_string_pretty(&manifest).map_err(|e| e.to_string())? + "\n";
    fs::write(dir.join("pet.json"), text).map_err(|e| e.to_string())?;
    info(root, id)
}

/// Deletes an avatar's folder.
pub fn remove(root: &Path, id: &str) -> Result<(), String> {
    info(root, id)?;
    fs::remove_dir_all(root.join(id)).map_err(|e| e.to_string())
}

/// Reads an avatar's info. Fails if the id is unsafe, or the folder or its manifest is missing
/// or wrong.
pub fn info(root: &Path, id: &str) -> Result<AvatarInfo, String> {
    if !valid_id(id) {
        return Err(format!("not a valid avatar id: {id}"));
    }
    let manifest = read_manifest(&root.join(id))?;
    parse_info(id, &manifest)
}

fn read_manifest(dir: &Path) -> Result<Value, String> {
    let text = fs::read_to_string(dir.join("pet.json")).map_err(|e| e.to_string())?;
    serde_json::from_str(&text).map_err(|e| format!("pet.json is not valid JSON: {e}"))
}

fn parse_info(id: &str, manifest: &Value) -> Result<AvatarInfo, String> {
    let num = |key: &str| {
        manifest
            .get(key)
            .and_then(Value::as_u64)
            .map(|n| n as u32)
            .filter(|n| *n >= MIN_FRAME)
            .ok_or_else(|| format!("pet.json needs {key} of at least {MIN_FRAME}"))
    };
    let name = manifest
        .get("displayName")
        .and_then(Value::as_str)
        .unwrap_or(id)
        .to_string();
    // Older pet.json files have no grid: they are the classic 8 x 9.
    let count = |key: &str, default: u32| manifest.get(key).and_then(Value::as_u64).map_or(default, |n| n as u32);
    let (columns, rows) = (count("columns", GRID_COLS), count("rows", GRID_ROWS));
    if !known_grid(columns, rows) {
        return Err(format!("pet.json grid {columns}x{rows} is not 8x9, 16x9 or 16x18"));
    }
    let description = manifest.get("description").and_then(Value::as_str).unwrap_or("").to_string();
    let gallery = manifest.pointer("/gallery/id").and_then(Value::as_str).map(str::to_string);
    Ok(AvatarInfo {
        id: id.to_string(),
        display_name: name,
        frame_width: num("frameWidth")?,
        frame_height: num("frameHeight")?,
        columns,
        rows,
        description,
        gallery,
    })
}

/// Every imported avatar that is readable and valid, sorted by name. Broken ones are skipped.
pub fn list(root: &Path) -> Vec<AvatarInfo> {
    let Ok(entries) = fs::read_dir(root) else { return Vec::new() };
    let mut out: Vec<AvatarInfo> = entries
        .filter_map(Result::ok)
        .filter(|e| e.path().is_dir())
        .filter_map(|e| {
            let id = e.file_name().into_string().ok()?;
            info(root, &id).ok()
        })
        .collect();
    out.sort_by(|a, b| a.display_name.cmp(&b.display_name));
    out
}

/// Path to an avatar's sheet file. The manifest's file name must be a plain name inside the folder.
pub fn sheet_path(root: &Path, id: &str) -> Result<PathBuf, String> {
    info(root, id)?;
    let manifest = read_manifest(&root.join(id))?;
    let file = manifest
        .get("spritesheetPath")
        .and_then(Value::as_str)
        .ok_or("pet.json needs spritesheetPath")?;
    let plain = !file.is_empty() && !file.contains(['/', '\\']) && file != "." && file != "..";
    if !plain {
        return Err("spritesheetPath must be a file name inside the avatar folder".into());
    }
    Ok(root.join(id).join(file))
}

/// The sheet as a data URL, so the webview can show it without any file access of its own.
pub fn data_url(root: &Path, id: &str) -> Result<String, String> {
    let path = sheet_path(root, id)?;
    let bytes = fs::read(&path).map_err(|e| e.to_string())?;
    let mime = match path.extension().and_then(|e| e.to_str()) {
        Some("png") => "image/png",
        _ => "image/webp",
    };
    Ok(format!("data:{mime};base64,{}", base64(&bytes)))
}

/// Most a reference picture may weigh.
const MAX_REFERENCE_BYTES: usize = 10 * 1024 * 1024;
/// Most an `.agentpaw` file may weigh.
pub const MAX_PACK_BYTES: u64 = 40 * 1024 * 1024;
/// The format name inside an `.agentpaw` file.
pub const PACK_FORMAT: &str = "agentpaw-character";
const REFERENCE_KINDS: [(&str, &str); 3] = [("png", "image/png"), ("jpg", "image/jpeg"), ("webp", "image/webp")];

/// The file extension and MIME type of a PNG, JPEG or WebP image, from its first bytes.
fn image_kind(bytes: &[u8]) -> Option<(&'static str, &'static str)> {
    if bytes.starts_with(&[0x89, b'P', b'N', b'G']) {
        Some(REFERENCE_KINDS[0])
    } else if bytes.starts_with(&[0xff, 0xd8, 0xff]) {
        Some(REFERENCE_KINDS[1])
    } else if bytes.len() >= 12 && &bytes[..4] == b"RIFF" && &bytes[8..12] == b"WEBP" {
        Some(REFERENCE_KINDS[2])
    } else {
        None
    }
}

/// A character's reference picture, if it has one: `reference.png`, `.jpg` or `.webp`.
fn reference_file(root: &Path, id: &str) -> Option<(PathBuf, &'static str)> {
    REFERENCE_KINDS
        .iter()
        .map(|(ext, mime)| (root.join(id).join(format!("reference.{ext}")), *mime))
        .find(|(path, _)| path.is_file())
}

/// Keeps the picture the character was drawn from, replacing any earlier one. The app never
/// reads it; it is there to attach to prompts again later.
pub fn save_reference(root: &Path, id: &str, bytes: &[u8]) -> Result<(), String> {
    info(root, id)?;
    if is_shipped(id) {
        return Err("a built-in character can't be changed".into());
    }
    if bytes.len() > MAX_REFERENCE_BYTES {
        return Err("the reference picture is larger than 10 MB".into());
    }
    let (ext, _) = image_kind(bytes).ok_or("the reference must be a PNG, JPEG or WebP image")?;
    if let Some((old, _)) = reference_file(root, id) {
        fs::remove_file(old).map_err(|e| e.to_string())?;
    }
    let dir = root.join(id);
    let tmp = dir.join("reference.tmp");
    fs::write(&tmp, bytes).map_err(|e| e.to_string())?;
    fs::rename(&tmp, dir.join(format!("reference.{ext}"))).map_err(|e| e.to_string())
}

/// The reference picture as a data URL, or None if the character has none.
pub fn reference_data_url(root: &Path, id: &str) -> Result<Option<String>, String> {
    info(root, id)?;
    let Some((path, mime)) = reference_file(root, id) else { return Ok(None) };
    let bytes = fs::read(path).map_err(|e| e.to_string())?;
    Ok(Some(format!("data:{mime};base64,{}", base64(&bytes))))
}

/// A character as one `.agentpaw` file: JSON with its name, description, PNG sheet and
/// reference picture, so it can be shared and imported elsewhere.
pub fn pack(root: &Path, id: &str) -> Result<String, String> {
    let info = info(root, id)?;
    let sheet = fs::read(sheet_path(root, id)?).map_err(|e| e.to_string())?;
    if !sheet.starts_with(&[0x89, b'P', b'N', b'G']) {
        return Err("only PNG sheets can be exported: open the character in the Character window and save it once".into());
    }
    let reference = match reference_file(root, id) {
        Some((path, mime)) => {
            let bytes = fs::read(path).map_err(|e| e.to_string())?;
            json!({ "type": mime, "data": base64(&bytes) })
        }
        None => Value::Null,
    };
    let pack = json!({
        "format": PACK_FORMAT,
        "version": 1,
        "name": info.display_name,
        "description": info.description,
        "sheet": base64(&sheet),
        "reference": reference,
    });
    serde_json::to_string(&pack).map_err(|e| e.to_string())
}

/// Imports an `.agentpaw` file as a new character. The sheet is checked like a saved one. A
/// broken reference picture is skipped; the character still comes in.
pub fn unpack(root: &Path, text: &str) -> Result<AvatarInfo, String> {
    let pack: Value = serde_json::from_str(text).map_err(|_| "this is not an .agentpaw file".to_string())?;
    if pack.get("format").and_then(Value::as_str) != Some(PACK_FORMAT) {
        return Err("this is not an .agentpaw file".into());
    }
    if pack.get("version").and_then(Value::as_u64) != Some(1) {
        return Err("this .agentpaw file is from a newer version of agentpaw".into());
    }
    let text_of = |key: &str| pack.get(key).and_then(Value::as_str).unwrap_or("");
    let sheet = base64_decode(text_of("sheet")).ok_or("the sheet in this file is damaged")?;
    let saved = save(root, None, text_of("name"), text_of("description"), &sheet)?;
    let reference = pack.get("reference").and_then(|r| r.get("data")).and_then(Value::as_str).and_then(base64_decode);
    if let Some(bytes) = reference {
        let _ = save_reference(root, &saved.id, &bytes);
    }
    Ok(saved)
}

const ALPHABET: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

/// Decodes standard base64 (padding optional). None if it is not base64.
pub fn base64_decode(text: &str) -> Option<Vec<u8>> {
    let text = text.trim_end_matches('=');
    let mut out = Vec::with_capacity(text.len() * 3 / 4);
    let (mut acc, mut bits) = (0u32, 0u32);
    for c in text.bytes() {
        let v = ALPHABET.iter().position(|&a| a == c)? as u32;
        acc = (acc << 6) | v;
        bits += 6;
        if bits >= 8 {
            bits -= 8;
            out.push((acc >> bits) as u8);
            acc &= (1 << bits) - 1;
        }
    }
    Some(out)
}

/// Standard base64 with padding.
pub fn base64(bytes: &[u8]) -> String {
    let mut out = String::with_capacity(bytes.len().div_ceil(3) * 4);
    for chunk in bytes.chunks(3) {
        let b = [chunk[0], *chunk.get(1).unwrap_or(&0), *chunk.get(2).unwrap_or(&0)];
        let n = (u32::from(b[0]) << 16) | (u32::from(b[1]) << 8) | u32::from(b[2]);
        for i in 0..4 {
            if i <= chunk.len() {
                out.push(ALPHABET[((n >> (18 - 6 * i)) & 63) as usize] as char);
            } else {
                out.push('=');
            }
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    fn temp_root(name: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("agentpaw-avatar-{}-{name}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        dir
    }

    /// A PNG header with the given size. Enough for the importer, which reads only the size.
    fn png_bytes(width: u32, height: u32) -> Vec<u8> {
        let mut v = vec![0x89, b'P', b'N', b'G', 0x0d, 0x0a, 0x1a, 0x0a];
        v.extend_from_slice(&[0, 0, 0, 13]);
        v.extend_from_slice(b"IHDR");
        v.extend_from_slice(&width.to_be_bytes());
        v.extend_from_slice(&height.to_be_bytes());
        v.extend_from_slice(&[8, 6, 0, 0, 0, 0, 0, 0, 0]);
        v
    }

    /// Saves a sheet file as a new character, like the Character window does.
    fn import(root: &Path, source: &Path, name: &str) -> Result<AvatarInfo, String> {
        save(root, None, name, "", &fs::read(source).unwrap())
    }

    fn write_source(dir: &Path, name: &str, bytes: &[u8]) -> PathBuf {
        let p = dir.join(name);
        fs::write(&p, bytes).unwrap();
        p
    }

    fn grid(fw: u32, fh: u32, columns: u32, rows: u32) -> Grid {
        Grid { frame_width: fw, frame_height: fh, columns, rows }
    }

    const JPEG: &[u8] = &[0xff, 0xd8, 0xff, 0xe0, 1, 2, 3];

    #[test]
    fn a_reference_picture_is_kept_replaced_and_read_back() {
        let root = temp_root("reference");
        let saved = save(&root, None, "Snow Pup", "", &png_bytes(1536, 1872)).unwrap();
        assert_eq!(reference_data_url(&root, &saved.id), Ok(None));
        save_reference(&root, &saved.id, &png_bytes(10, 10)).unwrap();
        assert!(reference_data_url(&root, &saved.id).unwrap().unwrap().starts_with("data:image/png;base64,"));
        save_reference(&root, &saved.id, JPEG).unwrap();
        assert!(!root.join(&saved.id).join("reference.png").exists(), "the old one is replaced");
        assert!(reference_data_url(&root, &saved.id).unwrap().unwrap().starts_with("data:image/jpeg;base64,"));
        assert!(save_reference(&root, &saved.id, b"not an image").is_err());
        assert!(save_reference(&root, "missing", JPEG).is_err());
    }

    #[test]
    fn a_character_packs_into_one_file_and_unpacks_as_a_new_one() {
        let root = temp_root("pack");
        let saved = save(&root, None, "Snow Pup", "a fluffy pup", &png_bytes(3072, 3744)).unwrap();
        save_reference(&root, &saved.id, JPEG).unwrap();
        let text = pack(&root, &saved.id).unwrap();
        let other = temp_root("unpack");
        let back = unpack(&other, &text).unwrap();
        assert_eq!((back.display_name.as_str(), back.description.as_str()), ("Snow Pup", "a fluffy pup"));
        assert_eq!((back.columns, back.rows), (16, 18));
        assert_eq!(fs::read(sheet_path(&other, &back.id).unwrap()).unwrap(), png_bytes(3072, 3744));
        assert!(reference_data_url(&other, &back.id).unwrap().unwrap().starts_with("data:image/jpeg"));
        // Importing twice makes a second character, never overwriting the first.
        assert_ne!(unpack(&other, &text).unwrap().id, back.id);
    }

    #[test]
    fn unpack_refuses_other_files_and_newer_versions() {
        let root = temp_root("unpack-bad");
        assert!(unpack(&root, "{ nope").unwrap_err().contains("not an .agentpaw"));
        assert!(unpack(&root, r#"{"format":"other","version":1}"#).unwrap_err().contains("not an .agentpaw"));
        assert!(unpack(&root, r#"{"format":"agentpaw-character","version":2}"#).unwrap_err().contains("newer"));
        let bad_sheet = format!(r#"{{"format":"agentpaw-character","version":1,"name":"X","sheet":"{}"}}"#, base64(b"GIF89a"));
        assert!(unpack(&root, &bad_sheet).unwrap_err().contains("PNG"));
    }

    #[test]
    fn a_valid_8x9_sheet_gives_its_frame_size() {
        assert_eq!(grid_of(Size { width: 1536, height: 1872 }), Ok(grid(192, 208, 8, 9)));
        assert_eq!(grid_of(Size { width: 800, height: 900 }), Ok(grid(100, 100, 8, 9)));
    }

    #[test]
    fn wide_sheets_of_standard_frames_get_16_columns() {
        assert_eq!(grid_of(Size { width: 3072, height: 1872 }), Ok(grid(192, 208, 16, 9)));
        assert_eq!(grid_of(Size { width: 3072, height: 3744 }), Ok(grid(192, 208, 16, 18)));
        // Same proportions as 16 x 18 but other frames: the classic grid.
        assert_eq!(grid_of(Size { width: 1600, height: 1800 }), Ok(grid(200, 200, 8, 9)));
    }

    #[test]
    fn the_grid_is_kept_in_pet_json_and_old_files_are_8x9() {
        let root = temp_root("grid");
        let src = write_source(&root, "wide.png", &png_bytes(3072, 3744));
        let made = import(&root, &src, "Wide Pup").unwrap();
        assert_eq!((made.columns, made.rows), (16, 18));
        assert_eq!(super::info(&root, "wide-pup").unwrap(), made);
        fs::write(root.join("wide-pup").join("pet.json"), r#"{"spritesheetPath":"spritesheet.png","frameWidth":192,"frameHeight":208}"#).unwrap();
        assert_eq!((super::info(&root, "wide-pup").unwrap().columns, super::info(&root, "wide-pup").unwrap().rows), (8, 9));
        fs::write(root.join("wide-pup").join("pet.json"), r#"{"spritesheetPath":"s.png","frameWidth":192,"frameHeight":208,"columns":12,"rows":9}"#).unwrap();
        assert!(super::info(&root, "wide-pup").unwrap_err().contains("12x9"));
    }

    #[test]
    fn a_sheet_that_does_not_divide_evenly_is_refused_with_the_size() {
        let err = grid_of(Size { width: 1001, height: 1872 }).unwrap_err();
        assert!(err.contains("8 columns by 9 rows") && err.contains("1001x1872"), "{err}");
        assert!(grid_of(Size { width: 1536, height: 1870 }).is_err());
    }

    #[test]
    fn tiny_frames_are_refused() {
        assert!(grid_of(Size { width: 8 * 8, height: 9 * 8 }).unwrap_err().contains("at least 16"));
    }

    #[test]
    fn ids_are_safe_folder_names() {
        assert!(valid_id("three-word-cat"));
        assert!(!valid_id(""));
        assert!(!valid_id("../escape"));
        assert!(!valid_id("Upper"));
        assert!(!valid_id("a/b"));
        assert!(!valid_id("-lead"));
        assert!(!valid_id("double--dash"));
        assert_eq!(slug("  My Cat!! v2  "), "my-cat-v2");
        assert_eq!(slug("!!!"), "avatar");
        assert!(valid_id(&slug("Ünïcode name")));
    }

    #[test]
    fn import_copies_the_sheet_and_writes_a_manifest() {
        let root = temp_root("import");
        let src = write_source(&root, "Cat Sheet.png", &png_bytes(1536, 1872));
        let info = import(&root, &src, "My Cat").unwrap();
        assert_eq!(info.id, "my-cat");
        assert_eq!((info.frame_width, info.frame_height), (192, 208));
        let dir = root.join("my-cat");
        assert!(dir.join("spritesheet.png").exists());
        assert!(dir.join("pet.json").exists());
        assert_eq!(info, super::info(&root, "my-cat").unwrap());
    }

    #[test]
    fn importing_twice_gives_unique_ids() {
        let root = temp_root("twice");
        let src = write_source(&root, "a.png", &png_bytes(1536, 1872));
        assert_eq!(import(&root, &src, "Cat").unwrap().id, "cat");
        assert_eq!(import(&root, &src, "Cat").unwrap().id, "cat-2");
    }

    #[test]
    fn avatars_resolve_by_id_name_or_one_word() {
        let root = temp_root("resolve");
        let src = write_source(&root, "dog.png", &png_bytes(1536, 1872));
        import(&root, &src, "Snow Wolf").unwrap();
        for (typed, want) in [
            ("mochi", BUNDLED),
            ("Mochi", BUNDLED),
            ("bundled", BUNDLED),
            ("slime", "slime"),
            ("CLAD", "clad"),
            ("wolf", "snow-wolf"),
            ("Snow Wolf", "snow-wolf"),
        ] {
            assert_eq!(resolve(&root, typed), Ok(want.to_string()), "{typed}");
        }
        assert!(resolve(&root, "maple").unwrap_err().contains("Get more avatars"), "Maple is a download");
        import(&root, &src, "Maple").unwrap();
        assert_eq!(resolve(&root, "Maple"), Ok("maple".to_string()));
        // One called Mochi from before the app shipped its own is still the one meant by name.
        import(&root, &src, "Mochi").unwrap();
        assert_eq!(resolve(&root, "mochi"), Ok("mochi".to_string()));
        let unknown = resolve(&root, "dragon").unwrap_err();
        assert!(unknown.contains("dragon") && unknown.contains("Slime") && unknown.contains("Snow Wolf"), "{unknown}");
    }

    #[test]
    fn an_ambiguous_word_is_refused_but_an_exact_name_wins() {
        let root = temp_root("ambiguous");
        let src = write_source(&root, "c.png", &png_bytes(1536, 1872));
        import(&root, &src, "Space Dog").unwrap();
        import(&root, &src, "Snow Dog").unwrap();
        let err = resolve(&root, "dog").unwrap_err();
        assert!(err.contains("Snow Dog") && err.contains("Space Dog"), "{err}");
        assert_eq!(resolve(&root, "space dog"), Ok("space-dog".to_string()));
        assert!(is_shipped(BUNDLED) && is_shipped("clad") && !is_shipped("space-dog"));
    }

    #[test]
    fn shipped_list_matches_builtin() {
        let ids: Vec<&str> = SHIPPED.iter().skip(1).map(|(id, _)| *id).collect();
        assert_eq!(ids, BUILTIN.to_vec());
    }

    #[test]
    fn import_refuses_wrong_types_and_bad_grids() {
        let root = temp_root("refuse");
        let txt = write_source(&root, "notes.txt", b"hello");
        assert!(import(&root, &txt, "x").unwrap_err().contains("must be a PNG"));
        let bad = write_source(&root, "bad.png", &png_bytes(1000, 1000));
        assert!(import(&root, &bad, "x").is_err());
        assert!(list(&root).is_empty(), "nothing was stored");
    }

    #[test]
    fn list_skips_broken_avatars_and_sheet_path_must_stay_inside() {
        let root = temp_root("list");
        let src = write_source(&root, "ok.png", &png_bytes(1536, 1872));
        import(&root, &src, "Good").unwrap();
        fs::create_dir_all(root.join("broken")).unwrap();
        fs::write(root.join("broken").join("pet.json"), "{ nope").unwrap();
        let listed = list(&root);
        assert_eq!(listed.len(), 1);
        assert_eq!(listed[0].id, "good");

        fs::write(
            root.join("good").join("pet.json"),
            r#"{"displayName":"Good","spritesheetPath":"../secret.png","frameWidth":192,"frameHeight":208}"#,
        )
        .unwrap();
        assert!(sheet_path(&root, "good").unwrap_err().contains("inside the avatar folder"));
    }

    #[test]
    fn unsafe_ids_never_reach_the_filesystem() {
        let root = temp_root("unsafe");
        assert!(info(&root, "../etc").is_err());
        assert!(sheet_path(&root, "..").is_err());
    }

    #[test]
    fn saving_again_keeps_the_id_and_updates_name_description_and_sheet() {
        let root = temp_root("edit");
        let made = save(&root, None, "Snow Pup", "a white puppy", &png_bytes(1536, 1872)).unwrap();
        assert_eq!((made.id.as_str(), made.description.as_str(), made.columns), ("snow-pup", "a white puppy", 8));
        let edited = save(&root, Some("snow-pup"), "Snowy", "a white puppy with a bow", &png_bytes(3072, 3744)).unwrap();
        assert_eq!(edited.id, "snow-pup", "an edit keeps the id");
        assert_eq!((edited.display_name.as_str(), edited.columns, edited.rows), ("Snowy", 16, 18));
        assert_eq!(edited.description, "a white puppy with a bow");
        assert!(save(&root, Some("slime"), "x", "", &png_bytes(1536, 1872)).unwrap_err().contains("built-in"));
        assert!(save(&root, Some("nobody"), "x", "", &png_bytes(1536, 1872)).is_err(), "an edit needs a character");
        assert!(save(&root, None, "  ", "", &png_bytes(1536, 1872)).unwrap_err().contains("needs a name"));
    }

    #[test]
    fn base64_decodes_what_it_encodes() {
        for sample in [&b""[..], b"f", b"fo", b"foo", b"foobar", &[0u8, 255, 128, 7, 9]] {
            assert_eq!(base64_decode(&base64(sample)).as_deref(), Some(sample));
        }
        assert_eq!(base64_decode("Zm9v"), Some(b"foo".to_vec()));
        assert_eq!(base64_decode("no!"), None);
    }

    #[test]
    fn base64_matches_known_values() {
        assert_eq!(base64(b""), "");
        assert_eq!(base64(b"f"), "Zg==");
        assert_eq!(base64(b"fo"), "Zm8=");
        assert_eq!(base64(b"foo"), "Zm9v");
        assert_eq!(base64(b"foobar"), "Zm9vYmFy");
    }

    #[test]
    fn data_url_carries_the_mime_type() {
        let root = temp_root("url");
        let src = write_source(&root, "s.png", &png_bytes(1536, 1872));
        import(&root, &src, "Url Cat").unwrap();
        assert!(data_url(&root, "url-cat").unwrap().starts_with("data:image/png;base64,"));
    }

    #[test]
    fn builtin_characters_have_valid_ids_and_ship_their_sheets() {
        for id in BUILTIN {
            assert!(valid_id(id), "{id}");
            let sheet = std::path::Path::new(env!("CARGO_MANIFEST_DIR"))
                .join("../public/pets")
                .join(id)
                .join(format!("{id}.png"));
            let bytes = std::fs::read(&sheet).unwrap_or_else(|_| panic!("missing {}", sheet.display()));
            let size = crate::imagesize::size_of(&bytes).expect("a PNG");
            assert_eq!(grid_of(size), Ok(grid(192, 208, 16, 18)), "{id} has both pages");
        }
    }

    #[test]
    fn a_retired_character_is_replaced_unless_the_user_imported_one_by_that_name() {
        let root = temp_root("retired");
        assert_eq!(replacement(&root, "pixel-slime"), Some("slime"));
        assert_eq!(replacement(&root, "mochi"), Some(BUNDLED));
        assert_eq!(replacement(&root, "puppy"), Some(BUNDLED));
        assert_eq!(replacement(&root, "claude"), Some("clad"));
        for kept in [BUNDLED, "slime", "clad", "maple", "my-cat"] {
            assert_eq!(replacement(&root, kept), None, "{kept}");
        }
        for (old, new) in RETIRED {
            assert!(!is_shipped(old) && is_shipped(new), "{old} -> {new}");
        }
        let src = write_source(&root, "p.png", &png_bytes(1536, 1872));
        assert_eq!(import(&root, &src, "Puppy").unwrap().id, "puppy");
        assert_eq!(replacement(&root, "puppy"), None);
    }

    #[test]
    fn the_default_character_ships_both_pages() {
        let sheet = std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("../public/pets/mochi/mochi.png");
        let bytes = std::fs::read(&sheet).expect("the default sheet ships with the app");
        let size = crate::imagesize::size_of(&bytes).expect("a PNG");
        assert_eq!((size.width, size.height), (3072, 3744));
    }

}
