use super::*;
use std::{
    cell::RefCell,
    mem::zeroed,
    os::windows::fs::OpenOptionsExt,
    ptr::{null, null_mut},
    sync::mpsc,
};
use windows_sys::Win32::{
    Foundation::*,
    Graphics::Gdi::*,
    System::LibraryLoader::GetModuleHandleW,
    UI::{
        Input::{KeyboardAndMouse::*, Pointer::*},
        WindowsAndMessaging::*,
    },
};
struct Pad {
    book: Book,
    writer: mpsc::Sender<Book>,
    surface: Option<Surface>,
    view: View,
    active: Option<u32>,
    pan: Option<(i32, i32)>,
    redo: Vec<Arc<Vec<Point>>>,
}
thread_local! {static PAD:RefCell<Option<Pad>>=const{RefCell::new(None)};}
fn wide(s: &str) -> Vec<u16> {
    s.encode_utf16().chain([0]).collect()
}
pub unsafe fn error(s: &str) {
    MessageBoxW(
        null_mut(),
        wide(s).as_ptr(),
        wide("Luma Ink").as_ptr(),
        MB_ICONERROR,
    );
}
pub unsafe fn run() -> io::Result<()> {
    let mut dir = std::env::current_exe()?;
    dir.pop();
    dir.push("data");
    fs::create_dir_all(&dir)?;
    let file = dir.join("ink.json");
    let _lock = fs::OpenOptions::new()
        .create(true)
        .truncate(false)
        .write(true)
        .share_mode(0)
        .open(dir.join("ink.lock"))?;
    let book = Book::load(&file)?;
    if file.exists() {
        book.save(&dir.join("previous.json"))?;
    }
    let (writer, rx) = mpsc::channel::<Book>();
    let worker = std::thread::Builder::new()
        .name("luma-writer".into())
        .spawn(move || {
            while let Ok(mut snapshot) = rx.recv() {
                for newer in rx.try_iter() {
                    snapshot = newer
                }
                if let Err(e) = snapshot.save(&file) {
                    error(&format!("Ошибка автосохранения: {e}"))
                }
            }
        })?;
    PAD.with(|p| {
        *p.borrow_mut() = Some(Pad {
            writer,
            surface: None,
            book,
            view: View {
                x: 0.,
                y: 0.,
                z: 1.,
            },
            active: None,
            pan: None,
            redo: vec![],
        })
    });
    let name = wide("LumaInk");
    let instance = GetModuleHandleW(null());
    let wc = WNDCLASSW {
        hInstance: instance,
        lpszClassName: name.as_ptr(),
        lpfnWndProc: Some(proc),
        hCursor: LoadCursorW(null_mut(), IDC_CROSS),
        ..zeroed()
    };
    if RegisterClassW(&wc) == 0 {
        return Err(io::Error::last_os_error());
    }
    let h = CreateWindowExW(
        0,
        name.as_ptr(),
        wide("Luma Ink  •  Pen / Mouse   |   Wheel: Zoom   |   Middle: Pan   |   Ctrl+Z / Y")
            .as_ptr(),
        WS_OVERLAPPEDWINDOW | WS_VISIBLE,
        CW_USEDEFAULT,
        CW_USEDEFAULT,
        1100,
        780,
        null_mut(),
        null_mut(),
        instance,
        null(),
    );
    if h.is_null() {
        return Err(io::Error::last_os_error());
    }
    let mut msg = zeroed();
    loop {
        match GetMessageW(&mut msg, null_mut(), 0, 0) {
            0 => {
                PAD.with(|c| {
                    c.borrow_mut().take();
                });
                return worker
                    .join()
                    .map_err(|_| io::Error::other("Сбой потока записи"));
            }
            -1 => return Err(io::Error::last_os_error()),
            _ => {
                TranslateMessage(&msg);
                DispatchMessageW(&msg);
            }
        }
    }
}
unsafe extern "system" fn proc(h: HWND, m: u32, w: WPARAM, l: LPARAM) -> LRESULT {
    if m == WM_DESTROY {
        PostQuitMessage(0);
        return 0;
    }
    let mut err = None;
    let handled = PAD.with(|cell| {
        let Ok(mut guard) = cell.try_borrow_mut() else {
            return false;
        };
        let Some(p) = guard.as_mut() else {
            return false;
        };
        let (x, y) = (l as i16 as i32, (l >> 16) as i16 as i32);
        let mut save = false;
        match m {
            WM_SIZE if w == SIZE_MINIMIZED as usize => {
                p.surface = None;
                return false;
            }
            WM_PAINT => {
                p.paint(h);
                return true;
            }
            WM_MOUSEWHEEL => {
                let mut a = POINT { x, y };
                ScreenToClient(h, &mut a);
                p.view.zoom(
                    a.x as f64,
                    a.y as f64,
                    1.15f64.powf((w >> 16) as i16 as f64 / 120.),
                );
            }
            WM_MBUTTONDOWN => {
                SetCapture(h);
                p.pan = Some((x, y))
            }
            WM_MBUTTONUP => {
                p.pan = None;
                ReleaseCapture();
            }
            WM_MOUSEMOVE if p.pan.is_some() => {
                if let Some((a, b)) = p.pan.replace((x, y)) {
                    p.view.x += (x - a) as f64;
                    p.view.y += (y - b) as f64;
                }
            }
            WM_KEYDOWN if GetKeyState(VK_CONTROL as i32) < 0 && p.active.is_none() => {
                match w {
                    90 => {
                        if let Some(s) = p.book.strokes.pop() {
                            p.redo.push(s)
                        }
                    }
                    89 => {
                        if let Some(s) = p.redo.pop() {
                            p.book.strokes.push(s)
                        }
                    }
                    _ => return false,
                }
                save = true;
            }
            WM_POINTERDOWN | WM_POINTERUPDATE | WM_POINTERUP => {
                let id = w as u16 as u32;
                let mut latest: POINTER_PEN_INFO = zeroed();
                if GetPointerPenInfo(id, &mut latest) == 0 {
                    return false;
                }
                if m == WM_POINTERDOWN {
                    p.begin(id)
                }
                if p.active != Some(id) {
                    return true;
                }
                let mut n = latest.pointerInfo.historyCount.max(1);
                let mut history = vec![latest; n as usize];
                if n > 1 && GetPointerPenInfoHistory(id, &mut n, history.as_mut_ptr()) == 0 {
                    history.truncate(1);
                    err = Some(io::Error::last_os_error())
                }
                for i in history.iter().take(n as usize).rev() {
                    let mut a = i.pointerInfo.ptPixelLocation;
                    ScreenToClient(h, &mut a);
                    p.push(
                        a.x,
                        a.y,
                        (i.penMask & PEN_MASK_PRESSURE != 0).then_some(i.pressure),
                        i.pointerInfo.dwTime,
                        i.penFlags,
                    );
                }
                if m == WM_POINTERUP {
                    p.active = None;
                    save = true
                }
            }
            WM_LBUTTONDOWN | WM_MOUSEMOVE | WM_LBUTTONUP => {
                if GetMessageExtraInfo() & 0xffffff00 == 0xff515700 {
                    return true;
                }
                if m == WM_LBUTTONDOWN {
                    SetCapture(h);
                    p.begin(0)
                }
                if p.active != Some(0) {
                    return false;
                }
                p.push(x, y, None, GetMessageTime() as u32, 0);
                if m == WM_LBUTTONUP {
                    ReleaseCapture();
                    p.active = None;
                    save = true
                }
            }
            WM_CAPTURECHANGED | WM_POINTERCAPTURECHANGED => {
                p.pan = None;
                save = p.active.take().is_some()
            }
            _ => return false,
        }
        if save && p.writer.send(p.book.clone()).is_err() {
            err = Some(io::Error::other("Поток записи недоступен"))
        }
        if matches!(m, WM_KEYDOWN | WM_MOUSEWHEEL) || p.pan.is_some() {
            p.surface = None;
        }
        InvalidateRect(h, null(), 0);
        true
    });
    if let Some(e) = err {
        error(&e.to_string())
    }
    if handled {
        0
    } else {
        DefWindowProcW(h, m, w, l)
    }
}
impl Pad {
    fn begin(&mut self, id: u32) {
        self.active = Some(id);
        self.redo.clear();
        self.book.strokes.push(Arc::new(vec![]))
    }
    fn push(&mut self, x: i32, y: i32, pressure: Option<u32>, time: u32, flags: u32) {
        let (x, y) = self.view.world(x as f64, y as f64);
        if let Some(s) = self.book.strokes.last_mut() {
            Arc::make_mut(s).push(Point {
                x,
                y,
                time,
                pressure,
                flags,
            })
        }
    }
    unsafe fn paint(&mut self, h: HWND) {
        let mut ps = zeroed();
        let dc = BeginPaint(h, &mut ps);
        let mut r = zeroed();
        GetClientRect(h, &mut r);
        if self
            .surface
            .as_ref()
            .is_none_or(|s| s.w != r.right || s.h != r.bottom)
        {
            self.surface = Surface::new(dc, &r)
        }
        if let Some(surface) = self.surface.as_mut() {
            surface.append(&self.book, &self.view);
            let a = ps.rcPaint;
            BitBlt(
                dc,
                a.left,
                a.top,
                a.right - a.left,
                a.bottom - a.top,
                surface.dc,
                a.left,
                a.top,
                SRCCOPY,
            );
        } else {
            FillRect(dc, &r, GetStockObject(WHITE_BRUSH) as _);
        }
        EndPaint(h, &ps);
    }
}
// Only one viewport bitmap. The cursor tracks the next unseen sample.
struct Surface {
    dc: HDC,
    bmp: HBITMAP,
    old: HGDIOBJ,
    w: i32,
    h: i32,
    stroke: usize,
    next: usize,
    pens: std::collections::HashMap<i32, HPEN>,
}
impl Surface {
    unsafe fn new(dc: HDC, r: &RECT) -> Option<Self> {
        if r.right <= 0 || r.bottom <= 0 {
            return None;
        }
        let back = CreateCompatibleDC(dc);
        if back.is_null() {
            return None;
        }
        let bmp = CreateCompatibleBitmap(dc, r.right, r.bottom);
        if bmp.is_null() {
            DeleteDC(back);
            return None;
        }
        let old = SelectObject(back, bmp);
        if old.is_null() {
            DeleteObject(bmp);
            DeleteDC(back);
            return None;
        }
        FillRect(back, r, GetStockObject(WHITE_BRUSH) as _);
        Some(Self {
            dc: back,
            bmp,
            old,
            w: r.right,
            h: r.bottom,
            stroke: 0,
            next: 0,
            pens: Default::default(),
        })
    }
    unsafe fn append(&mut self, b: &Book, v: &View) {
        let screen = |a: &Point| ((a.x * v.z + v.x) as i32, (a.y * v.z + v.y) as i32);
        for (i, s) in b.strokes.iter().enumerate().skip(self.stroke) {
            let start = if i == self.stroke { self.next } else { 0 };
            for j in start..s.len() {
                let a = &s[j];
                let (x, y) = screen(a);
                let (u, t) = if j > 0 {
                    screen(&s[j - 1])
                } else {
                    (x.saturating_sub(1), y)
                };
                let width = ((1. + a.pressure.unwrap_or(450).min(1024) as f64 / 180.) * v.z)
                    .round()
                    .max(1.) as i32;
                if x.max(u) < -width
                    || x.min(u) > self.w + width
                    || y.max(t) < -width
                    || y.min(t) > self.h + width
                {
                    continue;
                }
                let pen = *self
                    .pens
                    .entry(width)
                    .or_insert_with(|| CreatePen(PS_SOLID, width, 0x473129));
                let old = SelectObject(self.dc, pen);
                MoveToEx(self.dc, u, t, null_mut());
                LineTo(self.dc, x, y);
                SelectObject(self.dc, old);
            }
            self.stroke = i;
            self.next = s.len();
        }
    }
}
impl Drop for Surface {
    fn drop(&mut self) {
        unsafe {
            SelectObject(self.dc, self.old);
            DeleteObject(self.bmp);
            for pen in self.pens.values() {
                DeleteObject(*pen);
            }
            DeleteDC(self.dc);
        }
    }
}
