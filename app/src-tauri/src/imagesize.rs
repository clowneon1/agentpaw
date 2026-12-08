//! Reads the pixel size of a PNG or WebP file from its header, without decoding the image.
//! Only what the avatar import needs: the width and height.

/// Width and height in pixels.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Size {
    pub width: u32,
    pub height: u32,
}

/// Size of a PNG or WebP file, or None if the bytes are neither or the header is cut short.
pub fn size_of(bytes: &[u8]) -> Option<Size> {
    png(bytes).or_else(|| webp(bytes))
}

fn png(b: &[u8]) -> Option<Size> {
    const SIGNATURE: [u8; 8] = [0x89, b'P', b'N', b'G', 0x0d, 0x0a, 0x1a, 0x0a];
    if b.len() < 24 || b[..8] != SIGNATURE || &b[12..16] != b"IHDR" {
        return None;
    }
    Some(Size {
        width: u32::from_be_bytes([b[16], b[17], b[18], b[19]]),
        height: u32::from_be_bytes([b[20], b[21], b[22], b[23]]),
    })
}

fn webp(b: &[u8]) -> Option<Size> {
    if b.len() < 30 || &b[0..4] != b"RIFF" || &b[8..12] != b"WEBP" {
        return None;
    }
    match &b[12..16] {
        // Extended: canvas size stored as 24-bit values minus one.
        b"VP8X" => Some(Size {
            width: 1 + u24(&b[24..27]),
            height: 1 + u24(&b[27..30]),
        }),
        // Lossless: 14-bit width and height minus one, packed after a signature byte.
        b"VP8L" => {
            if b.len() < 25 || b[20] != 0x2f {
                return None;
            }
            let bits = u32::from_le_bytes([b[21], b[22], b[23], b[24]]);
            Some(Size {
                width: (bits & 0x3fff) + 1,
                height: ((bits >> 14) & 0x3fff) + 1,
            })
        }
        // Lossy: frame start code 9d 01 2a, then 14-bit width and height.
        b"VP8 " => {
            if b.len() < 30 || b[23..26] != [0x9d, 0x01, 0x2a] {
                return None;
            }
            Some(Size {
                width: u32::from(u16::from_le_bytes([b[26], b[27]]) & 0x3fff),
                height: u32::from(u16::from_le_bytes([b[28], b[29]]) & 0x3fff),
            })
        }
        _ => None,
    }
}

fn u24(b: &[u8]) -> u32 {
    u32::from(b[0]) | (u32::from(b[1]) << 8) | (u32::from(b[2]) << 16)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn png_header(width: u32, height: u32) -> Vec<u8> {
        let mut v = vec![0x89, b'P', b'N', b'G', 0x0d, 0x0a, 0x1a, 0x0a];
        v.extend_from_slice(&[0, 0, 0, 13]); // IHDR length
        v.extend_from_slice(b"IHDR");
        v.extend_from_slice(&width.to_be_bytes());
        v.extend_from_slice(&height.to_be_bytes());
        v.extend_from_slice(&[8, 6, 0, 0, 0]);
        v
    }

    fn webp_chunk(kind: &[u8; 4], payload_at_12: &[u8]) -> Vec<u8> {
        let mut v = b"RIFF".to_vec();
        v.extend_from_slice(&[0, 0, 0, 0]);
        v.extend_from_slice(b"WEBP");
        v.extend_from_slice(kind);
        v.extend_from_slice(&[0; 4]);
        v.extend_from_slice(payload_at_12);
        v.resize(40, 0);
        v
    }

    #[test]
    fn png_size_is_read_from_ihdr() {
        assert_eq!(size_of(&png_header(1536, 1872)), Some(Size { width: 1536, height: 1872 }));
    }

    #[test]
    fn webp_extended_size_is_canvas_minus_one() {
        // VP8X: 4 bytes of flags at 20..24, then width-1 and height-1 as 24-bit values.
        let mut bytes = webp_chunk(b"VP8X", &[0; 4]);
        bytes[24..27].copy_from_slice(&1535u32.to_le_bytes()[..3]);
        bytes[27..30].copy_from_slice(&1871u32.to_le_bytes()[..3]);
        assert_eq!(size_of(&bytes), Some(Size { width: 1536, height: 1872 }));
    }

    #[test]
    fn webp_lossless_size_is_packed_14_bit_fields() {
        let w = 1536u32 - 1;
        let h = 1872u32 - 1;
        let bits = w | (h << 14);
        let mut bytes = webp_chunk(b"VP8L", &[]);
        bytes[20] = 0x2f;
        bytes[21..25].copy_from_slice(&bits.to_le_bytes());
        assert_eq!(size_of(&bytes), Some(Size { width: 1536, height: 1872 }));
    }

    #[test]
    fn webp_lossy_size_follows_the_start_code() {
        let mut bytes = webp_chunk(b"VP8 ", &[]);
        bytes[23..26].copy_from_slice(&[0x9d, 0x01, 0x2a]);
        bytes[26..28].copy_from_slice(&1536u16.to_le_bytes());
        bytes[28..30].copy_from_slice(&1872u16.to_le_bytes());
        assert_eq!(size_of(&bytes), Some(Size { width: 1536, height: 1872 }));
    }

    #[test]
    fn other_or_truncated_bytes_are_not_images() {
        assert_eq!(size_of(b"hello world, not an image at all"), None);
        assert_eq!(size_of(&png_header(10, 10)[..20]), None);
        assert_eq!(size_of(&[]), None);
    }
}
