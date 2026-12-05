fn main() {
    println!("cargo:rerun-if-changed=icons/folddeck");
    tauri_build::build()
}
