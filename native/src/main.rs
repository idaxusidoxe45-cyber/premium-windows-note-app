#![cfg_attr(windows, windows_subsystem = "windows")]
#![cfg_attr(not(windows), allow(dead_code))]
use serde::{Deserialize, Serialize};
use std::{fs, io, path::Path};
use std::{io::Write, sync::Arc};
#[derive(Serialize, Deserialize, Debug, PartialEq, Clone, Copy)]
struct Point {
    x: f64,
    y: f64,
    pressure: Option<u32>,
    time: u32,
    flags: u32,
}
#[derive(Serialize, Deserialize, Clone, Default)]
struct Book {
    strokes: Vec<Arc<Vec<Point>>>,
}
impl Book {
    fn load(p: &Path) -> io::Result<Self> {
        match fs::read(p) {
            Ok(data) => Ok(serde_json::from_slice(&data)?),
            Err(e) if e.kind() == io::ErrorKind::NotFound => Ok(Self::default()),
            Err(e) => Err(e),
        }
    }
    fn save(&self, p: &Path) -> io::Result<()> {
        let tmp = p.with_extension("tmp");
        let file = fs::File::create(&tmp)?;
        let mut output = io::BufWriter::new(&file);
        serde_json::to_writer(&mut output, self)?;
        output.flush()?;
        drop(output);
        file.sync_all()?;
        drop(file);
        fs::rename(tmp, p)
    }
}
struct View {
    x: f64,
    y: f64,
    z: f64,
}
impl View {
    fn world(&self, x: f64, y: f64) -> (f64, f64) {
        ((x - self.x) / self.z, (y - self.y) / self.z)
    }
    fn zoom(&mut self, x: f64, y: f64, f: f64) {
        let (a, b) = self.world(x, y);
        self.z = (self.z * f).clamp(0.05, 32.);
        self.x = x - a * self.z;
        self.y = y - b * self.z;
    }
}
#[cfg(windows)]
mod win;
#[cfg(windows)]
fn main() {
    unsafe {
        if let Err(e) = win::run() {
            win::error(&e.to_string())
        }
    }
}
#[cfg(not(windows))]
fn main() {
    eprintln!("Windows only")
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn anchor() {
        let mut v = View {
            x: 25.,
            y: -70.,
            z: 1.,
        };
        let a = v.world(72., 9.);
        v.zoom(72., 9., 1.25);
        assert_eq!(a, v.world(72., 9.));
    }
    #[test]
    fn persistence() -> io::Result<()> {
        let path = std::env::temp_dir().join(format!("luma-{}.json", std::process::id()));
        let mut b = Book::default();
        b.save(&path)?;
        b.strokes.push(Arc::new(vec![Point {
            x: 0.5,
            y: -5.,
            time: 13,
            flags: 1,
            pressure: Some(400),
        }]));
        b.save(&path)?;
        assert_eq!(b.strokes, Book::load(&path)?.strokes);
        fs::write(&path, b"{")?;
        assert!(Book::load(&path).is_err());
        fs::remove_file(path)
    }
}
