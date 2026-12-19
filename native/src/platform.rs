//! Win32 host for the software renderer. Everything runs on the window thread.
use crate::{
    draw::{H, W},
    App, Canvas,
};
use std::{
    cell::{Cell, RefCell},
    ffi::c_void,
    mem::{size_of, zeroed},
    ptr::{null, null_mut},
    time::{Duration, Instant},
};

type Handle = *mut c_void;

#[repr(C)]
#[derive(Default)]
struct Point {
    x: i32,
    y: i32,
}
#[repr(C)]
#[derive(Default)]
struct Rect {
    left: i32,
    top: i32,
    right: i32,
    bottom: i32,
}
#[repr(C)]
struct WindowClass {
    style: u32,
    proc: unsafe extern "system" fn(Handle, u32, usize, isize) -> isize,
    class_extra: i32,
    window_extra: i32,
    instance: Handle,
    icon: Handle,
    cursor: Handle,
    brush: Handle,
    menu: *const u16,
    name: *const u16,
}
#[repr(C)]
struct Msg {
    hwnd: Handle,
    message: u32,
    wparam: usize,
    lparam: isize,
    time: u32,
    pt: Point,
    private: u32,
}
#[repr(C)]
struct Paint {
    dc: Handle,
    erase: i32,
    rect: Rect,
    restore: i32,
    update: i32,
    reserved: [u8; 32],
}
#[repr(C)]
#[derive(Default)]
struct BitmapHeader {
    size: u32,
    width: i32,
    height: i32,
    planes: u16,
    bits: u16,
    compression: u32,
    image_size: u32,
    x_resolution: i32,
    y_resolution: i32,
    used: u32,
    important: u32,
}
const DIB: BitmapHeader = BitmapHeader {
    size: size_of::<BitmapHeader>() as u32,
    width: W,
    height: -H,
    planes: 1,
    bits: 32,
    compression: 0,
    image_size: 0,
    x_resolution: 0,
    y_resolution: 0,
    used: 0,
    important: 0,
};

#[link(name = "kernel32")]
extern "system" {
    fn GetModuleHandleW(name: *const u16) -> Handle;
}
#[link(name = "user32")]
extern "system" {
    fn SetProcessDPIAware() -> i32;
    fn SystemParametersInfoW(action: u32, param: u32, data: *mut c_void, flags: u32) -> i32;
    fn AdjustWindowRect(rect: *mut Rect, style: u32, menu: i32) -> i32;
    fn LoadCursorW(instance: Handle, name: *const u16) -> Handle;
    fn LoadIconW(instance: Handle, name: *const u16) -> Handle;
    fn RegisterClassW(class: *const WindowClass) -> u16;
    fn CreateWindowExW(
        ex: u32,
        class: *const u16,
        title: *const u16,
        style: u32,
        x: i32,
        y: i32,
        w: i32,
        h: i32,
        parent: Handle,
        menu: Handle,
        instance: Handle,
        param: Handle,
    ) -> Handle;
    fn ShowWindow(hwnd: Handle, cmd: i32) -> i32;
    fn DestroyWindow(hwnd: Handle) -> i32;
    fn GetClientRect(hwnd: Handle, rect: *mut Rect) -> i32;
    fn ScreenToClient(hwnd: Handle, pt: *mut Point) -> i32;
    fn DefWindowProcW(hwnd: Handle, msg: u32, wp: usize, lp: isize) -> isize;
    fn PostQuitMessage(code: i32);
    fn PeekMessageW(msg: *mut Msg, hwnd: Handle, min: u32, max: u32, remove: u32) -> i32;
    fn DispatchMessageW(msg: *const Msg) -> isize;
    fn SetCapture(hwnd: Handle) -> Handle;
    fn GetCapture() -> Handle;
    fn ReleaseCapture() -> i32;
    fn IsIconic(hwnd: Handle) -> i32;
    fn InvalidateRect(hwnd: Handle, rect: *const Rect, erase: i32) -> i32;
    fn UpdateWindow(hwnd: Handle) -> i32;
    fn BeginPaint(hwnd: Handle, paint: *mut Paint) -> Handle;
    fn EndPaint(hwnd: Handle, paint: *const Paint) -> i32;
}
#[link(name = "gdi32")]
extern "system" {
    fn PatBlt(dc: Handle, x: i32, y: i32, w: i32, h: i32, rop: u32) -> i32;
    fn StretchDIBits(
        dc: Handle,
        x: i32,
        y: i32,
        w: i32,
        h: i32,
        sx: i32,
        sy: i32,
        sw: i32,
        sh: i32,
        data: *const u32,
        info: *const BitmapHeader,
        usage: u32,
        rop: u32,
    ) -> i32;
}
#[link(name = "winmm")]
extern "system" {
    fn timeBeginPeriod(ms: u32) -> u32;
    fn timeEndPeriod(ms: u32) -> u32;
}

// WM_PAINT can run inside Windows' own modal move/resize loop. Keep the current
// frame accessible to that thread without holding a raw pointer into the game.
thread_local! {
    static GAME: RefCell<Option<Box<(App,Canvas)>>> = const { RefCell::new(None) };
    static WHEEL: Cell<i32> = const { Cell::new(0) };
}

fn with_game(f: impl FnOnce(&mut App, &mut Canvas)) {
    GAME.with(|game| {
        if let Ok(mut slot) = game.try_borrow_mut() {
            if let Some((app, canvas)) = slot.as_deref_mut() {
                f(app, canvas);
            }
        }
    });
}

fn fit(w: i32, h: i32) -> (i32, i32) {
    (w.min(h * W / H).max(1), h.min(w * H / W).max(1))
}

struct Viewport {
    w: i32,
    h: i32,
    x: i32,
    y: i32,
    total_w: i32,
    total_h: i32,
}
impl Viewport {
    fn new(total_w: i32, total_h: i32) -> Self {
        let (w, h) = fit(total_w, total_h);
        Self {
            w,
            h,
            x: (total_w - w) / 2,
            y: (total_h - h) / 2,
            total_w,
            total_h,
        }
    }
    fn for_window(hwnd: Handle) -> Self {
        let mut r = Rect::default();
        unsafe {
            GetClientRect(hwnd, &mut r);
        }
        Self::new(r.right, r.bottom)
    }
    fn map(&self, pt: Point) -> (i32, i32) {
        (
            ((pt.x - self.x) * W).div_euclid(self.w),
            ((pt.y - self.y) * H).div_euclid(self.h),
        )
    }
    unsafe fn paint(&self, dc: Handle, canvas: &Canvas) {
        const BLACKNESS: u32 = 0x42;
        const SRCCOPY: u32 = 0xcc0020;
        let (x, y, w, h) = (self.x, self.y, self.w, self.h);
        if w < self.total_w {
            PatBlt(dc, 0, 0, x, h, BLACKNESS);
            PatBlt(dc, x + w, 0, self.total_w - x - w, h, BLACKNESS);
        }
        if h < self.total_h {
            PatBlt(dc, 0, 0, w, y, BLACKNESS);
            PatBlt(dc, 0, y + h, w, self.total_h - y - h, BLACKNESS);
        }
        debug_assert_eq!(canvas.pixels.len(), (W * H) as usize);
        StretchDIBits(
            dc,
            x,
            y,
            w,
            h,
            0,
            0,
            W,
            H,
            canvas.pixels.as_ptr(),
            &DIB,
            0,
            SRCCOPY,
        );
    }
}

const WM_DESTROY: u32 = 2;
const WM_KILLFOCUS: u32 = 8;
const WM_PAINT: u32 = 15;
const WM_QUIT: u32 = 18;
const WM_KEYDOWN: u32 = 0x100;
const WM_KEYUP: u32 = 0x101;
const WM_SYSKEYUP: u32 = 0x105;
const WM_MOUSEMOVE: u32 = 0x200;
const WM_LBUTTONDOWN: u32 = 0x201;
const WM_LBUTTONUP: u32 = 0x202;
const WM_RBUTTONDOWN: u32 = 0x204;
const WM_MOUSEWHEEL: u32 = 0x20a;

unsafe extern "system" fn window_proc(hwnd: Handle, msg: u32, wp: usize, lp: isize) -> isize {
    match msg {
        WM_DESTROY => PostQuitMessage(0),
        WM_PAINT => {
            let mut paint: Paint = zeroed();
            let dc = BeginPaint(hwnd, &mut paint);
            let view = Viewport::for_window(hwnd);
            if !dc.is_null() {
                with_game(|_, canvas| view.paint(dc, canvas));
            }
            EndPaint(hwnd, &paint);
        }
        WM_KILLFOCUS => {
            if GetCapture() == hwnd {
                ReleaseCapture();
            }
            WHEEL.set(0);
            with_game(|app, _| app.inactive());
        }
        WM_KEYDOWN if wp < 256 => with_game(|app, _| {
            let first = !app.held[wp] && (lp & (1 << 30)) == 0;
            app.held[wp] = true;
            if first {
                app.key(wp);
            }
        }),
        WM_KEYUP | WM_SYSKEYUP if wp < 256 => {
            with_game(|app, _| app.held[wp] = false);
            if msg == WM_SYSKEYUP {
                return DefWindowProcW(hwnd, msg, wp, lp);
            }
        }
        WM_MOUSEMOVE | WM_LBUTTONDOWN | WM_RBUTTONDOWN | WM_LBUTTONUP | WM_MOUSEWHEEL => {
            // Wheel messages carry screen coordinates. Both axes are signed
            // because a captured drag can leave the window on either side.
            let mut pt = Point {
                x: lp as i16 as i32,
                y: (lp >> 16) as i16 as i32,
            };
            if msg == WM_MOUSEWHEEL {
                ScreenToClient(hwnd, &mut pt);
            }
            let (x, y) = Viewport::for_window(hwnd).map(pt);
            let inside = (0..W).contains(&x) && (0..H).contains(&y);
            let captured = GetCapture() == hwnd;
            if inside && msg == WM_LBUTTONDOWN {
                SetCapture(hwnd);
            }
            with_game(|app, _| {
                if inside || captured {
                    app.mouse(x.clamp(0, W - 1), y.clamp(0, H - 1));
                } else {
                    app.mouse(-1, -1);
                }
                match msg {
                    WM_LBUTTONDOWN | WM_RBUTTONDOWN if inside => app.down(msg == WM_RBUTTONDOWN),
                    WM_LBUTTONUP => app.up(),
                    WM_MOUSEWHEEL if inside => {
                        let delta = WHEEL.get() + (wp >> 16) as i16 as i32;
                        WHEEL.set(delta % 120);
                        for _ in 0..delta.abs() / 120 {
                            app.wheel(delta > 0);
                        }
                    }
                    _ => {}
                }
            });
            if msg == WM_LBUTTONUP && captured {
                ReleaseCapture();
            }
        }
        // The default procedure handles WM_CLOSE, Alt+F4, resizing and system menus.
        _ => return DefWindowProcW(hwnd, msg, wp, lp),
    }
    0
}

unsafe fn create_window() -> Handle {
    const OVERLAPPED_WINDOW: u32 = 0x00cf0000;
    const SPI_GETWORKAREA: u32 = 0x30;
    SetProcessDPIAware();
    let title: Vec<u16> = "Age of Mook\0".encode_utf16().collect();
    let instance = GetModuleHandleW(null());
    let class = WindowClass {
        style: 3, // Redraw the whole frame for either horizontal or vertical resizing.
        proc: window_proc,
        class_extra: 0,
        window_extra: 0,
        instance,
        icon: LoadIconW(instance, 1 as *const u16),
        cursor: LoadCursorW(null_mut(), 32512 as *const u16),
        brush: null_mut(),
        menu: null(),
        name: title.as_ptr(),
    };
    assert_ne!(
        RegisterClassW(&class),
        0,
        "RegisterClassW: {}",
        std::io::Error::last_os_error()
    );
    let mut work = Rect::default();
    assert_ne!(
        SystemParametersInfoW(SPI_GETWORKAREA, 0, (&mut work as *mut Rect).cast(), 0),
        0
    );
    let mut frame = Rect::default();
    assert_ne!(AdjustWindowRect(&mut frame, OVERLAPPED_WINDOW, 0), 0);
    let (fw, fh) = (frame.right - frame.left, frame.bottom - frame.top);
    let (aw, ah) = (work.right - work.left, work.bottom - work.top);
    let (cw, ch) = fit((aw - fw).min(W), (ah - fh).min(H));
    let (w, h) = (cw + fw, ch + fh);
    let hwnd = CreateWindowExW(
        0,
        title.as_ptr(),
        title.as_ptr(),
        OVERLAPPED_WINDOW,
        work.left + (aw - w) / 2,
        work.top + (ah - h) / 2,
        w,
        h,
        null_mut(),
        null_mut(),
        instance,
        null_mut(),
    );
    assert!(
        !hwnd.is_null(),
        "CreateWindowExW: {}",
        std::io::Error::last_os_error()
    );
    hwnd
}

pub fn run(app: App, canvas: Canvas) {
    const STEP: Duration = Duration::from_nanos(1_000_000_000 / 60);
    let smoke = std::env::args_os().any(|a| a == "--smoke");
    let mut frames = 0u32;
    unsafe {
        let hwnd = create_window();
        GAME.replace(Some(Box::new((app, canvas))));
        ShowWindow(hwnd, 5);
        let precise = timeBeginPeriod(1) == 0;
        let mut last = Instant::now();
        let mut next = last;
        let mut msg: Msg = zeroed();
        'running: loop {
            while PeekMessageW(&mut msg, null_mut(), 0, 0, 1) != 0 {
                if msg.message == WM_QUIT {
                    break 'running;
                }
                DispatchMessageW(&msg);
            }
            let now = Instant::now();
            let dt = (now - last).as_secs_f32().min(0.1);
            last = now;
            if smoke || IsIconic(hwnd) == 0 {
                with_game(|app, canvas| {
                    app.update(dt);
                    app.render(canvas);
                });
                InvalidateRect(hwnd, null(), 0);
                UpdateWindow(hwnd);
                if smoke {
                    frames += 1;
                    if frames == 120 {
                        DestroyWindow(hwnd);
                        continue;
                    }
                }
            }
            next += STEP;
            if next < now {
                next = now + STEP;
            }
            std::thread::sleep(next.saturating_duration_since(Instant::now()));
        }
        if precise {
            timeEndPeriod(1);
        }
        GAME.take();
    }
}
