use base64::Engine;
use portable_pty::{native_pty_system, Child, CommandBuilder, MasterPty, PtySize};
use std::collections::{HashMap, VecDeque};
use std::io::{Read, Write};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use tauri::{AppHandle, Emitter};

const SCROLLBACK_BYTES: usize = 256 * 1024;

struct Session {
    master: Box<dyn MasterPty + Send>,
    writer: Box<dyn Write + Send>,
    child: Box<dyn Child + Send + Sync>,
    /// Recent raw output, replayed when a fresh terminal view re-attaches.
    buffer: Arc<Mutex<VecDeque<u8>>>,
    /// The shell program this session was started with.
    shell: String,
    finished: Arc<AtomicBool>,
}

#[derive(Default)]
pub struct TerminalManager {
    sessions: Mutex<HashMap<String, Session>>,
}

fn default_shell() -> String {
    if cfg!(windows) { "powershell.exe" } else { "/bin/bash" }.to_string()
}

fn emit_output(app: &AppHandle, id: &str, bytes: &[u8]) {
    let data = base64::engine::general_purpose::STANDARD.encode(bytes);
    let _ = app.emit("terminal-output", serde_json::json!({ "id": id, "data": data }));
}

impl TerminalManager {
    pub fn open(
        &self,
        app: &AppHandle,
        id: &str,
        cwd: &str,
        shell: &str,
        cols: u16,
        rows: u16,
    ) -> Result<(), String> {
        let shell = if shell.trim().is_empty() {
            default_shell()
        } else {
            shell.trim().to_string()
        };
        let mut sessions = self.sessions.lock().unwrap();
        // Already open with the same shell → replay scrollback for the re-mounted view.
        if let Some(s) = sessions.get_mut(id) {
            if s.shell == shell
                && !s.finished.load(Ordering::Acquire)
                && s.child.try_wait().map_err(|error| error.to_string())?.is_none()
            {
                let snapshot: Vec<u8> = s.buffer.lock().unwrap().iter().copied().collect();
                let _ = s.master.resize(PtySize { rows, cols, pixel_width: 0, pixel_height: 0 });
                if !snapshot.is_empty() {
                    emit_output(app, id, &snapshot);
                }
                return Ok(());
            }
        }
        if let Some(mut old) = sessions.remove(id) {
            old.finished.store(true, Ordering::Release);
            let _ = old.child.kill();
        }

        let pty = native_pty_system();
        let pair = pty
            .openpty(PtySize { rows, cols, pixel_width: 0, pixel_height: 0 })
            .map_err(|e| e.to_string())?;
        let mut cmd = CommandBuilder::new(&shell);
        cmd.cwd(cwd);
        // A headless launcher can pair TERM=dumb with NO_COLOR.
        if std::env::var("TERM").as_deref() == Ok("dumb") {
            cmd.env_remove("NO_COLOR");
        }
        cmd.env("TERM", "xterm-256color");
        cmd.env("COLORTERM", "truecolor");
        let child = pair
            .slave
            .spawn_command(cmd)
            .map_err(|e| format!("Failed to start shell: {}", e))?;
        let mut reader = pair.master.try_clone_reader().map_err(|e| e.to_string())?;
        let writer = pair.master.take_writer().map_err(|e| e.to_string())?;

        let buffer = Arc::new(Mutex::new(VecDeque::new()));
        let finished = Arc::new(AtomicBool::new(false));
        let read_buffer = buffer.clone();
        let read_finished = finished.clone();
        let read_app = app.clone();
        let read_id = id.to_string();
        std::thread::spawn(move || {
            let mut buf = [0u8; 8192];
            loop {
                match reader.read(&mut buf) {
                    Ok(0) | Err(_) => break,
                    Ok(n) => {
                        if read_finished.load(Ordering::Acquire) {
                            break;
                        }
                        {
                            let mut b = read_buffer.lock().unwrap();
                            b.extend(&buf[..n]);
                            while b.len() > SCROLLBACK_BYTES {
                                b.pop_front();
                            }
                        }
                        emit_output(&read_app, &read_id, &buf[..n]);
                    }
                }
            }
            if !read_finished.swap(true, Ordering::AcqRel) {
                let _ = read_app.emit("terminal-exit", serde_json::json!({ "id": read_id }));
            }
        });

        sessions.insert(
            id.to_string(),
            Session { master: pair.master, writer, child, buffer, shell, finished },
        );
        Ok(())
    }

    pub fn input(&self, id: &str, data: &[u8]) -> Result<(), String> {
        let mut sessions = self.sessions.lock().unwrap();
        if let Some(s) = sessions.get_mut(id) {
            s.writer.write_all(data).map_err(|e| e.to_string())?;
            s.writer.flush().map_err(|e| e.to_string())?;
        }
        Ok(())
    }

    pub fn resize(&self, id: &str, cols: u16, rows: u16) {
        let sessions = self.sessions.lock().unwrap();
        if let Some(s) = sessions.get(id) {
            let _ = s.master.resize(PtySize { rows, cols, pixel_width: 0, pixel_height: 0 });
        }
    }

    pub fn close(&self, id: &str) {
        if let Some(mut s) = self.sessions.lock().unwrap().remove(id) {
            s.finished.store(true, Ordering::Release);
            let _ = s.child.kill();
        }
    }

    pub fn close_all(&self) {
        for (_, mut s) in self.sessions.lock().unwrap().drain() {
            s.finished.store(true, Ordering::Release);
            let _ = s.child.kill();
        }
    }
}
