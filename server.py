import argparse
import atexit
import base64
import http.client
import io
import json
import os
import re
import signal
import subprocess
import sys
import tempfile
import threading
import time
import urllib.parse
import webbrowser
from collections import deque
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

try:
    import vtracer
except ImportError:
    vtracer = None

try:
    from PIL import Image as PilImage
except ImportError:
    PilImage = None

BASE_DIR = Path(__file__).resolve().parent
BIN_DIR = BASE_DIR / "bin"
MODELS_DIR = BASE_DIR / "models"
LLAMA_SERVER_EXE = BIN_DIR / "llama-server.exe"
RUSTORIZER_EXE = BIN_DIR / "rustorizer.exe"
DEFAULT_MODEL = MODELS_DIR / "Unlimited-SVG-BF16.gguf"
if not DEFAULT_MODEL.exists() and (MODELS_DIR / "Unlimited-SVG-Q8_0.gguf").exists():
    DEFAULT_MODEL = MODELS_DIR / "Unlimited-SVG-Q8_0.gguf"
DEFAULT_MMPROJ = MODELS_DIR / "mmproj-Unlimited-SVG-BF16.gguf"
if not DEFAULT_MMPROJ.exists() and (MODELS_DIR / "mmproj-Unlimited-SVG-F16.gguf").exists():
    DEFAULT_MMPROJ = MODELS_DIR / "mmproj-Unlimited-SVG-F16.gguf"

LLAMA_HOST = "127.0.0.1"
LLAMA_PORT = 10000
UI_HOST = "127.0.0.1"
UI_PORT = 7860

llama_proc = None
llama_logs = deque(maxlen=120)
llama_lock = threading.Lock()
llama_config = {
    "model": str(DEFAULT_MODEL),
    "mmproj": str(DEFAULT_MMPROJ),
    "mmproj_offload": False,
    "ctx_size": 32768,
    "n_gpu_layers": 999,
    "flash_attn": "off",
}


def _stream_logs(pipe):
    try:
        for raw_line in iter(pipe.readline, b""):
            line = raw_line.decode("utf-8", errors="replace").rstrip()
            if line:
                with llama_lock:
                    llama_logs.append(line)
                print(f"[llama-server] {line}", flush=True)
    except Exception:
        pass


def start_llama_server(mmproj_offload=False, ctx_size=32768, n_gpu_layers=999, flash_attn="off"):
    global llama_proc
    if not LLAMA_SERVER_EXE.exists():
        raise FileNotFoundError(f"llama-server.exe nao encontrado em {LLAMA_SERVER_EXE}")
    if not DEFAULT_MODEL.exists():
        raise FileNotFoundError(f"Modelo GGUF nao encontrado em {DEFAULT_MODEL}")
    if not DEFAULT_MMPROJ.exists():
        raise FileNotFoundError(f"Projetor mmproj nao encontrado em {DEFAULT_MMPROJ}")

    cmd = [
        str(LLAMA_SERVER_EXE),
        "-m", str(DEFAULT_MODEL),
        "--mmproj", str(DEFAULT_MMPROJ),
        "--host", LLAMA_HOST,
        "--port", str(LLAMA_PORT),
        "--ctx-size", str(ctx_size),
        "--n-gpu-layers", str(n_gpu_layers),
        "--flash-attn", str(flash_attn),
        "--parallel", "1",
        "--jinja",
        "--alias", "Unlimited-SVG",
    ]
    if not mmproj_offload:
        cmd.append("--no-mmproj-offload")

    llama_config.update({
        "mmproj_offload": mmproj_offload,
        "ctx_size": ctx_size,
        "n_gpu_layers": n_gpu_layers,
        "flash_attn": flash_attn,
    })

    print(f"[ui] Iniciando llama-server: {' '.join(cmd)}", flush=True)
    creationflags = subprocess.CREATE_NO_WINDOW if os.name == "nt" and not sys.stdout.isatty() else 0
    llama_proc = subprocess.Popen(
        cmd,
        cwd=str(BIN_DIR),
        stdout=subprocess.PIPE,
        stderr=subprocess.STDOUT,
        creationflags=creationflags,
    )
    t = threading.Thread(target=_stream_logs, args=(llama_proc.stdout,), daemon=True)
    t.start()


def stop_llama_server():
    global llama_proc
    proc = llama_proc
    llama_proc = None
    if proc is not None and proc.poll() is None:
        print("[ui] Encerrando llama-server...", flush=True)
        try:
            proc.terminate()
            proc.wait(timeout=5)
        except Exception:
            try:
                proc.kill()
            except Exception:
                pass


def check_llama_health():
    conn = None
    try:
        conn = http.client.HTTPConnection(LLAMA_HOST, LLAMA_PORT, timeout=2.0)
        conn.request("GET", "/health")
        resp = conn.getresponse()
        body = resp.read().decode("utf-8", errors="replace")
        data = {}
        try:
            data = json.loads(body)
        except Exception:
            data = {"raw": body}
        return resp.status, data
    except Exception as e:
        return 503, {"status": "offline", "error": str(e)}
    finally:
        if conn:
            try:
                conn.close()
            except Exception:
                pass


class StudioHandler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, format, *args):
        # Keep console output clean; only log errors or non-status requests
        path = self.path or ""
        if path.startswith("/api/status"):
            return
        sys.stdout.write(f"[ui] {self.address_string()} - {format % args}\n")
        sys.stdout.flush()

    def _send_cors_headers(self):
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type, Accept")

    def do_OPTIONS(self):
        self.send_response(204)
        self._send_cors_headers()
        self.send_header("Content-Length", "0")
        self.end_headers()

    def _send_json(self, status_code, payload):
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status_code)
        self._send_cors_headers()
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def _serve_index(self):
        index_path = BASE_DIR / "index.html"
        if not index_path.exists():
            self._send_json(404, {"error": "index.html nao encontrado"})
            return
        content = index_path.read_bytes()
        self.send_response(200)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.send_header("Content-Length", str(len(content)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(content)

    STATIC_DIR = BASE_DIR / "static"
    MIME_TYPES = {
        ".css": "text/css; charset=utf-8",
        ".js": "application/javascript; charset=utf-8",
        ".svg": "image/svg+xml; charset=utf-8",
        ".png": "image/png",
        ".ico": "image/x-icon",
    }

    def _serve_static(self, rel_path):
        try:
            target = (self.STATIC_DIR / rel_path).resolve()
            if not str(target).startswith(str(self.STATIC_DIR.resolve())) or not target.is_file():
                self._send_json(404, {"error": "Arquivo estatico nao encontrado"})
                return
            content = target.read_bytes()
            ctype = self.MIME_TYPES.get(target.suffix.lower(), "application/octet-stream")
            self.send_response(200)
            self.send_header("Content-Type", ctype)
            self.send_header("Content-Length", str(len(content)))
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            self.wfile.write(content)
        except Exception as e:
            self._send_json(500, {"error": str(e)})

    def do_GET(self):
        parsed = urllib.parse.urlparse(self.path)
        if parsed.path in ("/", "/index.html"):
            self._serve_index()
            return

        if parsed.path.startswith("/static/"):
            self._serve_static(parsed.path[len("/static/"):])
            return

        if parsed.path == "/api/status":
            code, health = check_llama_health()
            proc_running = llama_proc is not None and llama_proc.poll() is None
            proc_exit = None if llama_proc is None else llama_proc.poll()
            with llama_lock:
                recent_logs = list(llama_logs)[-25:]
            ready = code == 200 and health.get("status") == "ok"
            loading = code == 503 and health.get("error", {}).get("type") == "unavailable_error" if isinstance(health.get("error"), dict) else (code == 503 and "loading" in json.dumps(health).lower())
            self._send_json(200, {
                "ready": ready,
                "loading": loading,
                "http_status": code,
                "health": health,
                "managed_process_running": proc_running,
                "managed_process_exit_code": proc_exit,
                "model": DEFAULT_MODEL.name,
                "mmproj": DEFAULT_MMPROJ.name,
                "vtracer_available": vtracer is not None,
                "rustorizer_available": RUSTORIZER_EXE.exists(),
                "llama_url": f"http://{LLAMA_HOST}:{LLAMA_PORT}",
                "logs": recent_logs,
            })
            return

        if parsed.path in ("/v1/models", "/props", "/health"):
            self._proxy_request("GET")
            return

        self._send_json(404, {"error": "Rota nao encontrada"})

    def do_POST(self):
        parsed = urllib.parse.urlparse(self.path)
        if parsed.path == "/api/rustorizer":
            self._handle_rustorizer()
            return
        if parsed.path == "/api/vtracer":
            self._handle_vtracer()
            return
        if parsed.path.startswith("/v1/"):
            self._proxy_request("POST")
            return
        self._send_json(404, {"error": "Rota nao encontrada"})

    def _handle_rustorizer(self):
        if not RUSTORIZER_EXE.exists():
            self._send_json(500, {"error": f"rustorizer.exe nao encontrado em {RUSTORIZER_EXE}"})
            return
        try:
            content_length = int(self.headers.get("Content-Length", "0"))
            raw_body = self.rfile.read(content_length)
            data = json.loads(raw_body.decode("utf-8"))
            image_data_url = data.get("image", "")
            if "," not in image_data_url:
                self._send_json(400, {"error": "Imagem base64 invalida"})
                return
            img_bytes = base64.b64decode(image_data_url.split(",", 1)[1])

            preset = data.get("preset", "clipart")
            if preset not in ("clipart", "gradient", "photo", "line"):
                preset = "clipart"
            algorithm = data.get("algorithm", "overlap")
            if algorithm not in ("overlap", "no-overlap"):
                algorithm = "overlap"
            remove_bg = bool(data.get("remove_background", False))

            with tempfile.TemporaryDirectory() as tmpdir:
                in_path = Path(tmpdir) / "input.png"
                out_path = Path(tmpdir) / "output.svg"
                in_path.write_bytes(img_bytes)

                cmd = [
                    str(RUSTORIZER_EXE),
                    str(in_path),
                    str(out_path),
                    "--preset", preset,
                    "--algorithm", algorithm,
                ]
                if remove_bg:
                    cmd.append("--remove-background")

                t0 = time.perf_counter()
                creationflags = subprocess.CREATE_NO_WINDOW if os.name == "nt" else 0
                proc = subprocess.run(
                    cmd,
                    capture_output=True,
                    text=True,
                    timeout=180,
                    creationflags=creationflags,
                )
                elapsed_ms = round((time.perf_counter() - t0) * 1000.0, 1)

                if proc.returncode != 0 or not out_path.exists():
                    err = (proc.stderr or proc.stdout or f"exit code {proc.returncode}").strip()
                    self._send_json(500, {"error": f"Rustorizer falhou: {err}"})
                    return

                svg = out_path.read_text(encoding="utf-8", errors="replace")

            if "viewBox=" not in svg[:400]:
                m_w = re.search(r'\bwidth="(\d+(?:\.\d+)?)"', svg[:400])
                m_h = re.search(r'\bheight="(\d+(?:\.\d+)?)"', svg[:400])
                if m_w and m_h:
                    vb = f' viewBox="0 0 {m_w.group(1)} {m_h.group(1)}"'
                    svg = re.sub(r'(<svg\b[^>]*)(>)', rf'\1{vb}\2', svg, count=1)

            self._send_json(200, {
                "svg": svg,
                "elapsed_ms": elapsed_ms,
                "bytes": len(svg.encode("utf-8")),
            })
        except Exception as e:
            self._send_json(500, {"error": f"Erro no Rustorizer: {e}"})

    def _handle_vtracer(self):
        if vtracer is None:
            self._send_json(500, {"error": "Biblioteca vtracer nao instalada. Rode: pip install vtracer"})
            return
        try:
            content_length = int(self.headers.get("Content-Length", "0"))
            raw_body = self.rfile.read(content_length)
            data = json.loads(raw_body.decode("utf-8"))
            image_data_url = data.get("image", "")
            if "," not in image_data_url:
                self._send_json(400, {"error": "Imagem base64 invalida"})
                return
            img_bytes = base64.b64decode(image_data_url.split(",", 1)[1])

            preset = data.get("preset", "logo")
            clean_edges = bool(data.get("clean_edges", preset in ("logo", "bw")))

            # Optional 2x supersampling + anti-aliasing halo cleanup for razor-sharp logos
            if PilImage is not None and clean_edges:
                with PilImage.open(io.BytesIO(img_bytes)) as im:
                    im = im.convert("RGBA")
                    max_side = max(im.size)
                    if max_side < 2000:
                        scale = min(2.0, 2400.0 / max_side)
                        im = im.resize(
                            (max(1, int(round(im.width * scale))), max(1, int(round(im.height * scale)))),
                            PilImage.Resampling.BICUBIC,
                        )
                    r, g, b, a = im.split()
                    extrema = a.getextrema()
                    if extrema and extrema[0] < 250:
                        # Snap semi-transparent anti-aliased edge pixels to eliminate fringe slivers
                        a = a.point(lambda p: 255 if p >= 128 else 0)
                        im = PilImage.merge("RGBA", (r, g, b, a))
                    buf = io.BytesIO()
                    im.save(buf, format="PNG")
                    img_bytes = buf.getvalue()

            if preset == "bw":
                cfg = vtracer.Config.bw()
                cfg.max_iterations = 15
                cfg.path_precision = 3
            elif preset == "photo":
                cfg = vtracer.Config.photo()
                cfg.max_iterations = 12
                cfg.path_precision = 2
            elif preset == "poster":
                cfg = vtracer.Config.poster()
                cfg.max_iterations = 15
                cfg.path_precision = 3
            else:
                # High-precision logo & typography preset (smooth curves, zero AA fringe)
                cfg = vtracer.Config()
                cfg.mode = "spline"
                cfg.hierarchical = "stacked"
                cfg.filter_speckle = 4
                cfg.color_precision = 6
                cfg.layer_difference = 28
                cfg.corner_threshold = 60
                cfg.length_threshold = 4.0
                cfg.max_iterations = 15
                cfg.splice_threshold = 45
                cfg.path_precision = 3

            # Allow optional fine overrides from UI
            if "filter_speckle" in data:
                cfg.filter_speckle = int(data["filter_speckle"])
            if "color_precision" in data:
                cfg.color_precision = int(data["color_precision"])
            if "corner_threshold" in data:
                cfg.corner_threshold = int(data["corner_threshold"])
            if "hierarchical" in data and data["hierarchical"] in ("stacked", "cutout"):
                cfg.hierarchical = data["hierarchical"]
            if "mode" in data and data["mode"] in ("spline", "polygon", "pixel"):
                cfg.mode = data["mode"]

            t0 = time.perf_counter()
            svg = vtracer.convert_bytes(img_bytes, cfg)
            elapsed_ms = round((time.perf_counter() - t0) * 1000.0, 1)

            # Ensure viewBox exists so SVG scales cleanly everywhere
            if "viewBox=" not in svg[:300]:
                m_w = re.search(r'\bwidth="(\d+(?:\.\d+)?)"', svg[:300])
                m_h = re.search(r'\bheight="(\d+(?:\.\d+)?)"', svg[:300])
                if m_w and m_h:
                    vb = f' viewBox="0 0 {m_w.group(1)} {m_h.group(1)}"'
                    svg = re.sub(r'(<svg\b[^>]*)(>)', rf'\1{vb}\2', svg, count=1)

            self._send_json(200, {
                "svg": svg,
                "elapsed_ms": elapsed_ms,
                "bytes": len(svg.encode("utf-8")),
            })
        except Exception as e:
            self._send_json(500, {"error": f"Erro no VTracer: {e}"})

    def _proxy_request(self, method):
        content_length = int(self.headers.get("Content-Length", "0"))
        body = self.rfile.read(content_length) if content_length > 0 else None

        upstream = None
        try:
            upstream = http.client.HTTPConnection(LLAMA_HOST, LLAMA_PORT, timeout=1800)
            headers = {
                "Content-Type": self.headers.get("Content-Type", "application/json"),
                "Accept": self.headers.get("Accept", "*/*"),
            }
            if body is not None:
                headers["Content-Length"] = str(len(body))
            upstream.request(method, self.path, body=body, headers=headers)
            resp = upstream.getresponse()

            content_type = resp.getheader("Content-Type", "application/octet-stream")
            is_sse = "text/event-stream" in content_type.lower()

            self.send_response(resp.status)
            self._send_cors_headers()
            self.send_header("Content-Type", content_type)
            self.send_header("Cache-Control", "no-cache")
            if is_sse:
                self.send_header("Connection", "close")
                self.send_header("X-Accel-Buffering", "no")
                self.end_headers()
                while True:
                    line = resp.readline()
                    if not line:
                        break
                    try:
                        self.wfile.write(line)
                        self.wfile.flush()
                    except (BrokenPipeError, ConnectionAbortedError, ConnectionResetError):
                        break
                self.close_connection = True
            else:
                data = resp.read()
                self.send_header("Content-Length", str(len(data)))
                self.end_headers()
                self.wfile.write(data)
        except (BrokenPipeError, ConnectionAbortedError, ConnectionResetError):
            pass
        except Exception as e:
            try:
                self._send_json(502, {"error": f"Falha ao comunicar com llama-server: {e}"})
            except Exception:
                pass
        finally:
            if upstream:
                try:
                    upstream.close()
                except Exception:
                    pass


def main():
    global LLAMA_PORT, UI_PORT
    parser = argparse.ArgumentParser(description="Unlimited-SVG Local Studio")
    parser.add_argument("--port", type=int, default=UI_PORT, help="Porta da interface web (padrao: 7860)")
    parser.add_argument("--llama-port", type=int, default=LLAMA_PORT, help="Porta do llama-server (padrao: 10000)")
    parser.add_argument("--manage-llama", action="store_true", help="Iniciar e gerenciar llama-server.exe automaticamente")
    parser.add_argument("--mmproj-offload", action="store_true", help="Tentar rodar mmproj na GPU tambem")
    parser.add_argument("--ctx-size", type=int, default=32768, help="Tamanho do contexto (padrao: 32768)")
    parser.add_argument("--open-browser", action="store_true", help="Abrir o navegador automaticamente")
    args = parser.parse_args()

    UI_PORT = args.port
    LLAMA_PORT = args.llama_port

    if args.manage_llama:
        atexit.register(stop_llama_server)
        signal.signal(signal.SIGINT, lambda *_: (stop_llama_server(), sys.exit(0)))
        signal.signal(signal.SIGTERM, lambda *_: (stop_llama_server(), sys.exit(0)))
        try:
            start_llama_server(mmproj_offload=args.mmproj_offload, ctx_size=args.ctx_size)
        except FileNotFoundError as e:
            print(f"[ui] Aviso: {e}", flush=True)
            print("[ui] Iniciando em modo somente VTracer (sem pesos de IA locais).", flush=True)

    server = ThreadingHTTPServer((UI_HOST, UI_PORT), StudioHandler)
    url = f"http://{UI_HOST}:{UI_PORT}"
    print(f"[ui] Unlimited-SVG Studio rodando em {url}", flush=True)

    if args.open_browser:
        threading.Timer(1.2, lambda: webbrowser.open(url)).start()

    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()
        stop_llama_server()


if __name__ == "__main__":
    main()
