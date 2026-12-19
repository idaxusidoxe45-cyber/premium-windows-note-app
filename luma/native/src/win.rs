use super::*;
use ink::Disc;
use windows_sys::Win32::UI::{HiDpi::*, Shell::*};
const TRAY: u32 = WM_APP + 7;
unsafe fn tray(h: HWND, op: u32) -> bool {
    let mut n: NOTIFYICONDATAW = zeroed();
    n.cbSize = std::mem::size_of_val(&n) as u32;
    n.hWnd = h;
    n.uID = 1;
    n.uFlags = NIF_MESSAGE | NIF_TIP | NIF_ICON;
    n.uCallbackMessage = TRAY;
    n.hIcon = LoadIconW(null_mut(), IDI_APPLICATION);
    let tip = wide("Luma Ink · Открыть");
    n.szTip[..tip.len()].copy_from_slice(&tip);
    Shell_NotifyIconW(op, &n) != 0
}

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
    dirty: Option<RECT>,
    width: f64,
    profile: PenProfile,
    batches: u32,
    largest: u32,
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
    SetProcessDpiAwarenessContext(DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2);
    let mut dir = std::env::current_exe()?;
    dir.pop();
    let profile =
        match fs::read(dir.join("pen-profile.json")).and_then(|data| PenProfile::parse(&data)) {
            Ok(v) => v,
            Err(e) => {
                if e.kind() != io::ErrorKind::NotFound {
                    error(&format!(
                        "Ошибка pen-profile.json: {e}. Выбрана линейная кривая."
                    ));
                }
                PenProfile { gamma: 1. }
            }
        };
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
            dirty: None,
            width: 3.5,
            profile,
            batches: 0,
            largest: 0,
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
        wide("Luma Ink   •   F2: Статистика   |   F3: Толщина   |   F9: В трей   |   Ctrl+Alt+N: Показать")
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
    if RegisterHotKey(h, 1, MOD_CONTROL | MOD_ALT | MOD_NOREPEAT, 78) == 0 {
        error("Ctrl+Alt+N недоступна. Для возврата используйте значок в трее.");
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
    if m == WM_HOTKEY || (m == TRAY && matches!(l as u32, WM_LBUTTONUP | WM_RBUTTONUP)) {
        tray(h, NIM_DELETE);
        ShowWindow(h, SW_RESTORE);
        SetForegroundWindow(h);
        InvalidateRect(h, null(), 0);
        return 0;
    }
    if m == WM_KEYDOWN && w == VK_F9 as usize {
        if tray(h, NIM_ADD) {
            PAD.with(|p| {
                if let Some(a) = p.borrow_mut().as_mut() {
                    a.surface = None;
                }
            });
            ShowWindow(h, SW_HIDE);
        } else {
            error("Не удалось добавить значок в трей");
        }
        return 0;
    }
    if m == WM_KEYDOWN && w == VK_F2 as usize {
        let report=PAD.with(|cell|{let pad=cell.borrow();let p=pad.as_ref()?;let s=p.book.strokes.last()?;let mut pressures=s.iter().filter_map(|i|i.pressure);Some(format!("Точек: {}\nДавление: {:?} … {:?}\nПакетов WM_POINTER: {}\nМакс. история: {}\nТолщина просмотра: {} px · γ {}\nNone = данные отсутствуют. Пакеты считаются с последнего начала ввода.",s.len(),pressures.clone().min(),pressures.by_ref().max(),p.batches,p.largest,p.width,p.profile.gamma))});
        MessageBoxW(
            h,
            wide(&report.unwrap_or_else(|| "Сначала нарисуйте штрих".into())).as_ptr(),
            wide("Luma · Последний штрих").as_ptr(),
            MB_OK,
        );
        return 0;
    }
    if m == WM_DESTROY {
        tray(h, NIM_DELETE);
        UnregisterHotKey(h, 1);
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
            WM_KEYDOWN if w == VK_F3 as usize && p.active.is_none() => {
                p.width = if p.width < 10. {
                    24.
                } else if p.width < 50. {
                    96.
                } else {
                    3.5
                };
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
                    n = 1;
                    err = Some(io::Error::last_os_error())
                }
                p.batches += 1;
                p.largest = p.largest.max(n);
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
        if let Some(rect) = p.dirty.take().filter(|_| p.surface.is_some()) {
            InvalidateRect(h, &rect, 0);
        } else {
            InvalidateRect(h, null(), 0);
        }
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
        self.batches = 0;
        self.largest = 0;
        self.active = Some(id);
        self.redo.clear();
        self.book.strokes.push(Arc::new(vec![]))
    }
    fn push(&mut self, x: i32, y: i32, pressure: Option<u32>, time: u32, flags: u32) {
        let margin = (self.width * self.view.z).ceil() as i32 + 3;
        let a = self.dirty.get_or_insert(RECT {
            left: x,
            right: x,
            top: y,
            bottom: y,
        });
        let mut include = |x: i32, y: i32| {
            a.left = a.left.min(x.saturating_sub(margin));
            a.right = a.right.max(x.saturating_add(margin));
            a.top = a.top.min(y.saturating_sub(margin));
            a.bottom = a.bottom.max(y.saturating_add(margin));
        };
        include(x, y);
        if let Some(last) = self.book.strokes.last().and_then(|s| s.last()) {
            include(
                (last.x * self.view.z + self.view.x) as i32,
                (last.y * self.view.z + self.view.y) as i32,
            );
        }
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
            surface.append(&self.book, &self.view, self.width, &self.profile);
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
    previous: Option<Disc>,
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
            previous: None,
        })
    }
    unsafe fn append(&mut self, b: &Book, v: &View, width: f64, profile: &PenProfile) {
        let old_brush = SelectObject(self.dc, GetStockObject(DC_BRUSH));
        SetDCBrushColor(self.dc, 0x473129);
        let old_pen = SelectObject(self.dc, GetStockObject(NULL_PEN));
        for (i, s) in b.strokes.iter().enumerate().skip(self.stroke) {
            if i != self.stroke {
                self.next = 0;
                self.previous = None;
            }
            for a in &s[self.next..] {
                let d = Disc::new(
                    a.x * v.z + v.x,
                    a.y * v.z + v.y,
                    a.pressure.map(|p| profile.map(p)),
                    width * v.z,
                    self.previous,
                );
                if let Some(q) = self.previous.and_then(|p| p.bridge(d)) {
                    let pts = q.map(|(x, y)| POINT {
                        x: x.round() as i32,
                        y: y.round() as i32,
                    });
                    Polygon(self.dc, pts.as_ptr(), 4);
                    if d.r < 0.8 {
                        let pen = SelectObject(self.dc, GetStockObject(DC_PEN));
                        SetDCPenColor(self.dc, 0x473129);
                        MoveToEx(self.dc, pts[0].x, pts[0].y, null_mut());
                        LineTo(self.dc, pts[1].x, pts[1].y);
                        SelectObject(self.dc, pen);
                    }
                }
                let r = d.r.max(0.65);
                Ellipse(
                    self.dc,
                    (d.x - r).floor() as i32,
                    (d.y - r).floor() as i32,
                    (d.x + r).ceil() as i32,
                    (d.y + r).ceil() as i32,
                );
                self.previous = Some(d);
            }
            self.stroke = i;
            self.next = s.len();
        }
        SelectObject(self.dc, old_pen);
        SelectObject(self.dc, old_brush);
    }
}
impl Drop for Surface {
    fn drop(&mut self) {
        unsafe {
            SelectObject(self.dc, self.old);
            DeleteObject(self.bmp);

            DeleteDC(self.dc);
        }
    }
}
