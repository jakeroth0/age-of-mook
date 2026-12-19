#![cfg_attr(windows, windows_subsystem = "windows")]
mod draw;
#[cfg(windows)]
mod platform;
mod sim;
mod sound;
mod ui;
use draw::Canvas;
use ui::App;

fn main() {
    let mut app = App::new();
    let mut canvas = Canvas::new();
    if std::env::args().any(|a| a == "--check") {
        app.review_armies(&mut canvas);
        canvas.save("armies.ppm");
        app.render(&mut canvas);
        canvas.save("clans.ppm");
        app.key(13);
        for _ in 0..55 {
            app.update(0.05);
        }
        app.render(&mut canvas);
        canvas.save("town.ppm");
        app.key(86);
        app.render(&mut canvas);
        canvas.save("workers.ppm");
        app.key(112);
        app.render(&mut canvas);
        canvas.save("dev.ppm");
        return;
    }
    #[cfg(windows)]
    platform::run(app, canvas);
    #[cfg(not(windows))]
    eprintln!("Run --check for headless previews, or build for x86_64-pc-windows-gnu.");
}
