use std::io::{BufRead, BufReader, Write};
use std::net::{TcpListener, TcpStream};
use std::sync::atomic::{AtomicBool, Ordering};
use std::thread;
use std::time::Duration;
use tauri::{Emitter, Manager};

const APP_PORT: u16 = 1420;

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
        r#"<!doctype html><html><head><meta charset="utf-8"><title>ani.pm OAuth</title></head><body style="font:16px system-ui;background:#101114;color:#eee;padding:3rem"><h2>Returning to ani.pm…</h2><p>You can return to the app after this page confirms the connection.</p><script>const params=new URLSearchParams(location.hash.replace(/^#/,''));if(params.has('access_token')){fetch('/complete?provider=anilist&'+params.toString()).then(()=>{document.querySelector('h2').textContent='AniList connected';document.querySelector('p').textContent='You can close this tab and return to ani.pm.'}).catch(()=>{document.querySelector('p').textContent='Could not return to ani.pm. Please retry.'})}else{document.querySelector('p').textContent='No access token was returned. Check the AniList redirect URI.'}</script></body></html>"#.to_string()
    } else {
        r#"<!doctype html><html><head><meta charset="utf-8"><title>ani.pm OAuth</title></head><body style="font:16px system-ui;background:#101114;color:#eee;padding:3rem"><h2>Returning to ani.pm…</h2><p>You can close this tab and return to the app.</p></body></html>"#.to_string()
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

// Sign-in window: reads the token from AniList's redirect, so nothing is pasted.
#[tauri::command]
async fn anilist_login(app: tauri::AppHandle, url: String) -> Result<(), String> {
    let url = url.parse().map_err(|_| "Bad sign-in address".to_string())?;
    if let Some(window) = app.get_webview_window("anilist-login") {
        return window.set_focus().map_err(|e| e.to_string());
    }
    let handle = app.clone();
    tauri::WebviewWindowBuilder::new(&app, "anilist-login", tauri::WebviewUrl::External(url))
        .title("Connect your account")
        .incognito(true) // each profile signs in with its own account
        .inner_size(520.0, 720.0)
        .on_navigation(move |next| {
            // MyAnimeList returns a code to the local callback address.
            if next.host_str() == Some("localhost") && next.path() == "/callback" {
                let _ = handle.emit("oauth-callback", serde_json::json!({ "url": format!("/callback?{}", next.query().unwrap_or("")) }));
                if let Some(window) = handle.get_webview_window("anilist-login") {
                    let _ = window.close();
                }
                return false;
            }
            let Some(data) = next.fragment().filter(|f| f.contains("access_token=")) else { return true };
            let _ = handle.emit("oauth-callback", serde_json::json!({ "url": format!("/complete?provider=anilist&{data}") }));
            if let Some(window) = handle.get_webview_window("anilist-login") {
                let _ = window.close();
            }
            false
        })
        .build()
        .map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
fn save_backup(app: tauri::AppHandle, contents: String) -> Result<String, String> {
    let stamp = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map_err(|e| e.to_string())?.as_secs();
    let path = app.path().download_dir().map_err(|e| e.to_string())?.join(format!("ani-pm-backup-{stamp}.json"));
    std::fs::write(&path, contents).map_err(|e| e.to_string())?;
    Ok(path.display().to_string())
}

#[tauri::command]
async fn anipm_login(identifier: String, password: String) -> Result<(), String> {
    if identifier.trim().is_empty() || password.is_empty() {
        return Err("Enter your ANI.PM email and password.".to_string());
    }

    let client = tauri_plugin_http::reqwest::Client::builder()
        .redirect(tauri_plugin_http::reqwest::redirect::Policy::none())
        .cookie_store(false)
        .timeout(Duration::from_secs(20))
        .build()
        .map_err(|_| "Could not prepare a secure ANI.PM connection.".to_string())?;
    let body = serde_json::to_vec(&serde_json::json!({
        "identifier": identifier.trim(),
        "password": password,
    }))
    .map_err(|_| "Could not prepare the ANI.PM sign-in request.".to_string())?;
    let response = client
        .post("https://anipm.pk/api/auth/login")
        .header("Accept", "application/json")
        .header("Content-Type", "application/json")
        .body(body)
        .send()
        .await
        .map_err(|_| "Could not reach ANI.PM securely. Check your connection and try again.".to_string())?;

    if !response.status().is_success() {
        return Err(format!("ANI.PM sign-in failed ({})", response.status().as_u16()));
    }

    let response_body = response
        .bytes()
        .await
        .map_err(|_| "ANI.PM returned an invalid sign-in response.".to_string())?;
    let payload: serde_json::Value = serde_json::from_slice(&response_body)
        .map_err(|_| "ANI.PM returned an invalid sign-in response.".to_string())?;
    if payload.get("user").and_then(serde_json::Value::as_object).is_none() {
        return Err("ANI.PM did not confirm the account.".to_string());
    }

    Ok(())
}

#[tauri::command]
fn greet(name: &str) -> String {
    format!("Hello, {}! You've been greeted from Rust!", name)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_localhost::Builder::new(APP_PORT).build())
        .setup(|app| {
            // Video embeds reject the tauri:// page address, so release builds load from localhost, as dev does.
            if !cfg!(debug_assertions) {
                if let Some(window) = app.get_webview_window("main") {
                    window.navigate(format!("http://localhost:{APP_PORT}").parse()?)?;
                }
            }
            Ok(())
        })
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_drpc::init())
        .plugin(tauri_plugin_http::init())
        .invoke_handler(tauri::generate_handler![greet, start_oauth_callback_server, anilist_login, anipm_login, save_backup])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
