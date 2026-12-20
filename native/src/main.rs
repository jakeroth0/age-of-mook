#![cfg_attr(windows, windows_subsystem = "windows")]
mod cards;
mod deeds;
mod draw;
mod paths;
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
    let mut args = std::env::args().skip(1);
    if let Some(flag) = args.next().filter(|a| a == "--capture" || a == "--still") {
        let shot = args.next().unwrap_or_default();
        let still = (flag == "--still").then(|| {
            args.next()
                .and_then(|n| n.parse().ok())
                .unwrap_or(usize::MAX)
        });
        if let Err(error) = app.capture(&mut canvas, &shot, still) {
            if error.kind() != std::io::ErrorKind::BrokenPipe {
                eprintln!("Recording failed: {error}");
                std::process::exit(2);
            }
        }
        return;
    }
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
        app.review_tree(&mut canvas);
        app.key(86);
        app.render(&mut canvas);
        canvas.save("workers.ppm");
        app.key(55);
        app.render(&mut canvas);
        canvas.save("defense.ppm");
        app.key(27);
        app.key(113);
        app.render(&mut canvas);
        canvas.save("guide.ppm");
        app.key(27);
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
