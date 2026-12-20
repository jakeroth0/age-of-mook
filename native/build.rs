use std::{env, fs, io, path::PathBuf, process::Command};

fn main() {
    println!("cargo:rerun-if-changed=Cargo.toml");
    println!("cargo:rerun-if-changed=app.rc");
    println!("cargo:rerun-if-changed=assets/app.ico");
    println!("cargo:rerun-if-env-changed=WINDRES");
    println!("cargo:rerun-if-env-changed=RC");
    // One immutable atlas in the executable, separate source files per army.
    let out = PathBuf::from(env::var_os("OUT_DIR").unwrap());
    let mut atlas = Vec::new();
    for name in [
        "header",
        "mooks",
        "burd",
        "mooch",
        "salmon",
        "husky",
        "josh",
        "davis",
        "scenery",
        "portraits",
        "valley",
        "currency",
        "land",
        "civic",
        "farms",
        "mills",
        "quake",
        "relic",
    ] {
        let path = format!("assets/atlas/{name}.bin");
        println!("cargo:rerun-if-changed={path}");
        atlas.extend_from_slice(&fs::read(&path).unwrap_or_else(|e| panic!("{path}: {e}")));
    }
    fs::write(out.join("atlas.bin"), atlas).expect("Unable to assemble the sprite atlas");

    if env::var("CARGO_CFG_TARGET_OS").as_deref() != Ok("windows") {
        return;
    }

    let major = env!("CARGO_PKG_VERSION_MAJOR");
    let minor = env!("CARGO_PKG_VERSION_MINOR");
    let patch = env!("CARGO_PKG_VERSION_PATCH");
    let version = env!("CARGO_PKG_VERSION");
    let flags = if env::var("PROFILE").as_deref() == Ok("debug") {
        1
    } else {
        0
    };
    fs::write(
        out.join("app-version.h"),
        format!(
            "#define AOM_VERSION {major},{minor},{patch},0\n\
             #define AOM_FILE_VERSION \"{major}.{minor}.{patch}.0\"\n\
             #define AOM_PRODUCT_VERSION \"{version}\"\n\
             #define AOM_FLAGS {flags}\n"
        ),
    )
    .expect("Unable to write the Windows resource header");

    let msvc = env::var("CARGO_CFG_TARGET_ENV").as_deref() == Ok("msvc");
    let object = out.join(if msvc { "app.res" } else { "app.o" });
    let result = if msvc {
        Command::new(env::var_os("RC").unwrap_or_else(|| "rc.exe".into()))
            .args(["/nologo", "/i"])
            .arg(&out)
            .arg("/fo")
            .arg(&object)
            .arg("app.rc")
            .status()
    } else {
        // MinGW installations may expose either prefixed or plain tool names.
        let compile = |tool: &std::ffi::OsStr| {
            Command::new(tool)
                .arg("-I")
                .arg(&out)
                .args(["-i", "app.rc", "-O", "coff", "-o"])
                .arg(&object)
                .status()
        };
        if let Some(tool) = env::var_os("WINDRES") {
            compile(&tool)
        } else {
            let target = env::var("TARGET").unwrap();
            let arch = target.split('-').next().unwrap();
            match compile(format!("{arch}-w64-mingw32-windres").as_ref()) {
                Err(err) if err.kind() == io::ErrorKind::NotFound => compile("windres".as_ref()),
                result => result,
            }
        }
    };
    match result {
        Ok(status) if status.success() => println!("cargo:rustc-link-arg={}", object.display()),
        Err(err) if msvc && err.kind()==io::ErrorKind::NotFound && env::var_os("RC").is_none() =>
            println!("cargo:warning=rc.exe not found. Run in a Visual Studio Developer Prompt to embed the Windows icon and version."),
        Err(err) => panic!("Could not start the Windows resource compiler (windres or rc.exe): {err}"),
        Ok(status) => panic!("Windows resource compilation failed with {status}"),
    }
}
