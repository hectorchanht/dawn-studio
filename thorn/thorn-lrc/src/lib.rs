//! thorn-lrc — Thorn Studio crate #1.
//!
//! Parses LRC timed lyrics (`[mm:ss.xx] words`) into lines sorted by start
//! time and answers "which line is playing at t ms?" with a binary search.
//! It is the job behind a line-by-line lyric view (OpenLanguage's loop-one-line
//! lesson, OpenMusic's lyric pane), written once in Rust so the same tested
//! code can run natively and in the browser as WebAssembly.
//!
//! Supported: several stamps on one line (`[00:12.00][01:30.50]chorus`),
//! `mm:ss`, `mm:ss.f|ff|fff` and `mm:ss:ff` stamps, minutes past 99,
//! `[offset:+/-ms]` (positive = lyrics shown sooner), metadata tags
//! (`[ar:...]`, `[ti:...]`) skipped, UTF-8 BOM and CRLF tolerated.
//! Lines that carry no valid stamp are ignored, never guessed.

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Line {
    pub start_ms: u32,
    pub text: String,
}

/// Parse a timestamp body like `01:02.34` into milliseconds.
pub fn parse_stamp(body: &str) -> Option<u32> {
    let (min, rest) = body.split_once(':')?;
    if min.is_empty() || !min.bytes().all(|b| b.is_ascii_digit()) {
        return None;
    }
    let (sec, frac) = match rest.find(|c| c == '.' || c == ':') {
        Some(i) => (&rest[..i], Some(&rest[i + 1..])),
        None => (rest, None),
    };
    if sec.is_empty() || sec.len() > 2 || !sec.bytes().all(|b| b.is_ascii_digit()) {
        return None;
    }
    let min: u32 = min.parse().ok()?;
    let sec: u32 = sec.parse().ok()?;
    if sec >= 60 {
        return None;
    }
    let ms = match frac {
        None => 0,
        Some(f) if f.is_empty() || f.len() > 3 || !f.bytes().all(|b| b.is_ascii_digit()) => return None,
        Some(f) => {
            let v: u32 = f.parse().ok()?;
            match f.len() {
                1 => v * 100,
                2 => v * 10,
                _ => v,
            }
        }
    };
    min.checked_mul(60_000)?.checked_add(sec * 1000 + ms)
}

/// Parse a whole LRC document. Output is sorted by start time; lines that
/// share a start time keep their order in the file.
pub fn parse(src: &str) -> Vec<Line> {
    let src = src.strip_prefix('\u{feff}').unwrap_or(src);
    let mut offset: i64 = 0;
    let mut out: Vec<Line> = Vec::new();
    for raw in src.lines() {
        let mut rest = raw.trim_end_matches('\r').trim_start();
        let mut stamps: Vec<u32> = Vec::new();
        while let Some(after) = rest.strip_prefix('[') {
            let Some(close) = after.find(']') else { break };
            let tag = &after[..close];
            if let Some(ms) = parse_stamp(tag) {
                stamps.push(ms);
            } else if let Some(v) = tag.strip_prefix("offset:") {
                if let Ok(n) = v.trim().parse::<i64>() {
                    offset = n;
                }
            } else if stamps.is_empty() {
                // metadata tag such as [ar:Artist]: the line carries no lyric
                rest = "";
                break;
            } else {
                break; // a bracket inside the lyric text itself
            }
            rest = &after[close + 1..];
        }
        if stamps.is_empty() {
            continue;
        }
        let text = rest.trim().to_string();
        for s in stamps {
            out.push(Line { start_ms: s, text: text.clone() });
        }
    }
    if offset != 0 {
        for l in &mut out {
            l.start_ms = (l.start_ms as i64 - offset).clamp(0, u32::MAX as i64) as u32;
        }
    }
    out.sort_by_key(|l| l.start_ms); // stable
    out
}

/// Index of the line playing at `ms`: the last line whose start is <= ms.
/// `None` before the first line.
pub fn line_at(lines: &[Line], ms: u32) -> Option<usize> {
    match lines.partition_point(|l| l.start_ms <= ms) {
        0 => None,
        n => Some(n - 1),
    }
}

/// Raw WebAssembly ABI (no bindings generator needed). The page calls
/// `thorn_alloc(len)`, copies UTF-8 bytes into memory, calls
/// `thorn_parse(ptr, len)` (which frees the buffer), then reads lines back
/// with `thorn_start_ms`, `thorn_text_ptr` / `thorn_text_len` and
/// `thorn_line_at`.
pub mod abi {
    use super::{line_at, parse, Line};
    use std::cell::RefCell;

    thread_local! {
        static LINES: RefCell<Vec<Line>> = const { RefCell::new(Vec::new()) };
    }

    /// Crate version as 0xMMmmpp — lets the page check what it loaded.
    #[no_mangle]
    pub extern "C" fn thorn_version() -> u32 {
        0x00_01_00
    }

    #[no_mangle]
    pub extern "C" fn thorn_alloc(len: usize) -> *mut u8 {
        Box::into_raw(vec![0u8; len].into_boxed_slice()) as *mut u8
    }

    /// # Safety
    /// `ptr`/`len` must come from one `thorn_alloc(len)` call; the buffer is
    /// freed here. Invalid UTF-8 is replaced, never trusted.
    #[no_mangle]
    pub unsafe extern "C" fn thorn_parse(ptr: *mut u8, len: usize) -> u32 {
        let buf = Box::from_raw(std::ptr::slice_from_raw_parts_mut(ptr, len));
        let lines = parse(&String::from_utf8_lossy(&buf));
        let n = lines.len() as u32;
        LINES.with(|l| *l.borrow_mut() = lines);
        n
    }

    #[no_mangle]
    pub extern "C" fn thorn_start_ms(i: u32) -> u32 {
        LINES.with(|l| l.borrow().get(i as usize).map_or(u32::MAX, |x| x.start_ms))
    }

    #[no_mangle]
    pub extern "C" fn thorn_text_ptr(i: u32) -> *const u8 {
        LINES.with(|l| l.borrow().get(i as usize).map_or(std::ptr::null(), |x| x.text.as_ptr()))
    }

    #[no_mangle]
    pub extern "C" fn thorn_text_len(i: u32) -> u32 {
        LINES.with(|l| l.borrow().get(i as usize).map_or(0, |x| x.text.len() as u32))
    }

    #[no_mangle]
    pub extern "C" fn thorn_line_at(ms: u32) -> i32 {
        LINES.with(|l| line_at(&l.borrow(), ms).map_or(-1, |i| i as i32))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn stamps() {
        assert_eq!(parse_stamp("00:00"), Some(0));
        assert_eq!(parse_stamp("01:02.3"), Some(62_300));
        assert_eq!(parse_stamp("01:02.34"), Some(62_340));
        assert_eq!(parse_stamp("01:02.345"), Some(62_345));
        assert_eq!(parse_stamp("01:02:34"), Some(62_340));
        assert_eq!(parse_stamp("123:00.00"), Some(7_380_000));
        for bad in ["", "ar:Artist", "1:60", "a:01", "01:2x", "01:02.", "01:02.3456", ":01", "01:"] {
            assert_eq!(parse_stamp(bad), None, "{bad:?} must not parse");
        }
    }

    #[test]
    fn parses_sorts_and_expands_repeated_lines() {
        let src = "\u{feff}[ti:Song]\r\n[ar:Someone]\r\n[00:12.00][01:30.50]Chorus\r\n[00:05.10] Verse one \r\nnot a lyric\r\n[00:20]Bridge [live]\r\n";
        let l = parse(src);
        let got: Vec<(u32, &str)> = l.iter().map(|x| (x.start_ms, x.text.as_str())).collect();
        assert_eq!(got, vec![(5_100, "Verse one"), (12_000, "Chorus"), (20_000, "Bridge [live]"), (90_500, "Chorus")]);
    }

    #[test]
    fn offset_shifts_and_clamps() {
        let l = parse("[offset:+500]\n[00:00.20]a\n[00:02.00]b\n");
        assert_eq!(l.iter().map(|x| x.start_ms).collect::<Vec<_>>(), vec![0, 1_500]);
        let l = parse("[offset:-250]\n[00:01.00]a\n");
        assert_eq!(l[0].start_ms, 1_250);
    }

    #[test]
    fn line_at_boundaries() {
        let l = parse("[00:01.00]a\n[00:03.00]b\n[00:03.00]b2\n[00:07.00]c\n");
        assert_eq!(line_at(&l, 0), None);
        assert_eq!(line_at(&l, 999), None);
        assert_eq!(line_at(&l, 1_000), Some(0));
        assert_eq!(line_at(&l, 2_999), Some(0));
        assert_eq!(line_at(&l, 3_000), Some(2), "ties: the later line in file order wins");
        assert_eq!(line_at(&l, u32::MAX), Some(3));
        assert_eq!(line_at(&[], 5), None);
    }

    #[test]
    fn empty_and_garbage_input_is_empty_not_a_panic() {
        assert!(parse("").is_empty());
        assert!(parse("[[[]]]\n[00:xx]\n]]\n[").is_empty());
    }

    #[test]
    fn abi_round_trip() {
        let src = "[00:02.00]二\n[00:01.00]one\n";
        unsafe {
            let p = abi::thorn_alloc(src.len());
            std::ptr::copy_nonoverlapping(src.as_ptr(), p, src.len());
            assert_eq!(abi::thorn_parse(p, src.len()), 2);
        }
        assert_eq!(abi::thorn_start_ms(0), 1_000);
        assert_eq!(abi::thorn_line_at(1_500), 0);
        assert_eq!(abi::thorn_line_at(500), -1);
        let text = unsafe { std::slice::from_raw_parts(abi::thorn_text_ptr(1), abi::thorn_text_len(1) as usize) };
        assert_eq!(std::str::from_utf8(text).unwrap(), "二");
        assert_eq!(abi::thorn_start_ms(9), u32::MAX);
        assert_eq!(abi::thorn_version(), 0x000100);
    }
}
