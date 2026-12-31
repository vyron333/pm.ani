use std::io::{BufRead, BufReader, Write};
use std::net::{TcpListener, TcpStream};
use std::sync::atomic::{AtomicBool, Ordering};
use std::thread;
use tauri::Emitter;

static OAUTH_CALLBACK_STARTED: AtomicBool = AtomicBool::new(false);

#[tauri::command]
fn start_oauth_callback_server(app: tauri::AppHandle) -> Result<(), String> {
    if OAUTH_CALLBACK_STARTED.load(Ordering::SeqCst) {
        return Ok(());
    }
    let listener = TcpListener::bind("127.0.0.1:1421").map_err(|error| {
        format!("Could not listen on 127.0.0.1:1421: {error}. Close any other app using that port and retry.")
    })?;
    if OAUTH_CALLBACK_STARTED.swap(true, Ordering::SeqCst) {
        return Ok(());
    }
    thread::spawn(move || {
        for incoming in listener.incoming() {
            match incoming {
                Ok(stream) => handle_oauth_request(stream, &app),
                Err(error) => eprintln!("OAuth callback listener error: {error}"),
            }
        }
        OAUTH_CALLBACK_STARTED.store(false, Ordering::SeqCst);
    });
    Ok(())
}

fn handle_oauth_request(stream: TcpStream, app: &tauri::AppHandle) {
    let mut reader = BufReader::new(stream);
    let mut request_line = String::new();
    if reader.read_line(&mut request_line).is_err() || request_line.is_empty() {
        return;
    }
    let target = request_line.split_whitespace().nth(1).unwrap_or("/").to_string();
    let mut header = String::new();
    loop {
        header.clear();
        if reader.read_line(&mut header).is_err() || header == "\r\n" || header == "\n" || header.is_empty() {
            break;
        }
    }

    let response_body = if target.starts_with("/anilist/callback") {
        r#"<!doctype html><html><head><meta charset="utf-8"><title>pm.ani OAuth</title></head><body style="font:16px system-ui;background:#101114;color:#eee;padding:3rem"><h2>Returning to pm.ani…</h2><p>You can return to the app after this page confirms the connection.</p><script>const params=new URLSearchParams(location.hash.replace(/^#/,''));if(params.has('access_token')){fetch('/complete?provider=anilist&'+params.toString()).then(()=>{document.querySelector('h2').textContent='AniList connected';document.querySelector('p').textContent='You can close this tab and return to pm.ani.'}).catch(()=>{document.querySelector('p').textContent='Could not return to pm.ani. Please retry.'})}else{document.querySelector('p').textContent='No access token was returned. Check the AniList redirect URI.'}</script></body></html>"#.to_string()
    } else {
        r#"<!doctype html><html><head><meta charset="utf-8"><title>pm.ani OAuth</title></head><body style="font:16px system-ui;background:#101114;color:#eee;padding:3rem"><h2>Returning to pm.ani…</h2><p>You can close this tab and return to the app.</p></body></html>"#.to_string()
    };

    if target.starts_with("/callback?") {
        let _ = app.emit("oauth-callback", serde_json::json!({ "url": target }));
    } else if target.starts_with("/complete?") {
        let _ = app.emit("oauth-callback", serde_json::json!({ "url": target }));
    }

    let response = format!(
        "HTTP/1.1 200 OK\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: {}\r\nConnection: close\r\nCache-Control: no-store\r\n\r\n{}",
        response_body.len(), response_body
    );
    let _ = reader.get_mut().write_all(response.as_bytes());
    let _ = reader.get_mut().flush();
}

#[tauri::command]
fn greet(name: &str) -> String {
    format!("Hello, {}! You've been greeted from Rust!", name)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_drpc::init())
        .plugin(tauri_plugin_http::init())
        .invoke_handler(tauri::generate_handler![greet, start_oauth_callback_server])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
