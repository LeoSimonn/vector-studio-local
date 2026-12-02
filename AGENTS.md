# AGENTS.md — AI Assistant Installation & Architecture Guide

This repository (**Vector Studio**) is a 100% local SVG vectorization workbench combining:
1. **Rustorizer** (`dqev/rustorizer`, MIT) — deterministic Rust vectorizer with MRF anti-aliasing cleanup and real SVG gradients.
2. **Unlimited-SVG** (`baidu/Unlimited-SVG` via `llama.cpp`, MIT) — multimodal AI model (2048×2048 native single view, ~0.5B active MoE params).
3. **VTracer** (`visioncortex/vtracer`, MIT) — fast Rust vectorizer for silhouettes, B&W, and laser-cut contours.

If a user asked you to install and run this project on their machine, follow this exact deterministic runbook.

---

## Step 1: Inspect the User's Hardware & Environment

Run the built-in non-interactive hardware probe first:

```bash
python setup.py --check
```

This prints JSON with `hardware` (`os`, `arch`, `gpu`, `has_cargo`, `has_git`), `recommended_profile`, and `installed`.

### Profile Selection Rules
Choose the best profile based on VRAM / GPU (or ask the user briefly if they want a lighter install):

| Profile | Engines | Hardware Requirement | Disk Size |
|---|---|---|---|
| `1` | VTracer only | Any CPU (no GPU) | ~50 MB |
| `2` | **Rustorizer + VTracer** *(recommended when no dedicated GPU)* | Any CPU + Rust toolchain | ~150 MB |
| `3` | Rustorizer + VTracer + Unlimited-SVG (`Q8_0`) | GPU with **6–8 GB VRAM** (NVIDIA, AMD Vulkan, or Apple Silicon 16 GB) | ~4.0 GB |
| `4` | Rustorizer + VTracer + Unlimited-SVG (`BF16` lossless) | GPU with **12 GB+ VRAM** (e.g., RX 6700 XT, RTX 3060/4070+, Mac 24 GB+) | ~6.7 GB |

---

## Step 2: Run Non-Interactive Setup

Always pass `--profile` so `setup.py` never blocks waiting for `stdin`:

```bash
# Automatic hardware-based install:
python setup.py --profile auto

# Or explicit profile (1, 2, 3, or 4):
python setup.py --profile 2
```

### If Rust (`cargo`) is missing for Profile 2/3/4
- **Windows:** download `https://win.rustup.rs/x86_64` and run `rustup-init.exe -y --default-toolchain stable --profile minimal`, then re-run `python setup.py --profile <N>`. (Requires MSVC Build Tools on Windows.)
- **macOS / Linux:** `curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh -s -- -y --profile minimal`

---

## Step 3: Install `llama.cpp` Runtime (ONLY for Profiles 3 & 4)

If installing the AI engine (`Unlimited-SVG`), `bin/` needs the `llama.cpp` binaries matching the user's GPU:

1. Download the latest prebuilt release from `https://github.com/ggml-org/llama.cpp/releases` and extract into `bin/`:
   - **AMD / Intel GPU on Windows:** `llama-*-bin-win-vulkan-x64.zip` (Vulkan works natively on Windows AMD RX 6000/7000/9000 GPUs without ROCm).
   - **NVIDIA GPU on Windows:** `llama-*-bin-win-cuda-*-x64.zip`.
   - **macOS Apple Silicon:** `llama-*-bin-macos-arm64.zip` (Metal).
   - **Linux:** matching Vulkan or CUDA archive.

2. **Native 2048×2048 Vision Support (`mmproj-Unlimited-SVG-BF16.gguf`):**
   - Stock `llama.cpp` prior to native `unlimitedsvg` merge rejects `mmproj-Unlimited-SVG-BF16.gguf` (`unknown projector type: unlimitedsvg`).
   - To enable native 2048×2048 single-view encoding without tiling, build **only** the `mtmd` shared library (`mtmd.dll` / `libmtmd.so` / `libmtmd.dylib`) from `llama.cpp` commit `ce94c097bc2e6d8023728ce9f85de8247264d8b7` with the repo's `llama.cpp-unlimited-svg.patch` applied, and replace `bin/mtmd.dll` (keep `ggml-vulkan.dll` / `ggml-cuda.dll` from the prebuilt release).
   - **Important Windows MSVC gotcha:** Use **Ninja + 64-bit `cl.exe`** (`vcvars64.bat`) with:
     ```bat
     cmake -B build-ninja -S llama-src -G Ninja -DCMAKE_BUILD_TYPE=Release ^
       -DCMAKE_C_COMPILER=cl -DCMAKE_CXX_COMPILER=cl ^
       -DGGML_NATIVE=OFF -DGGML_BACKEND_DL=ON -DBUILD_SHARED_LIBS=ON ^
       -DLLAMA_CURL=OFF -DLLAMA_BUILD_TESTS=OFF -DLLAMA_BUILD_EXAMPLES=OFF ^
       -DGGML_OPENMP=OFF -DCMAKE_UNITY_BUILD=OFF
     cmake --build build-ninja --target mtmd -j 8
     ```
     Do **NOT** use `-G "Visual Studio 16 2019"` with unity builds enabled (32-bit MSBuild hits `C1060` compiler heap OOM).

3. **Critical `llama-server` flags** (already configured in `server.py`):
   - `--no-mmproj-offload` (prevents GPU vision encoder crashes on AMD)
   - `--flash-attn off` (prevents subtle precision drift in SVG coordinates)
   - `--jinja` and `--ctx-size 32768 --n-gpu-layers 999 --parallel 1`

---

## Step 4: Start & Verify Everything

Start the studio server:

```bash
# With AI engine (Profiles 3 & 4):
python server.py --manage-llama --open-browser

# Without AI engine (Profiles 1 & 2):
python server.py --open-browser
```

Verify health & endpoints before reporting done to the user:
1. `GET http://127.0.0.1:7860/api/status` — confirm `vtracer_available`, `rustorizer_available`, and (if AI installed) `ready: true`.
2. `GET http://127.0.0.1:7860/` — confirm HTTP 200.
3. Clean up temporary source folders (`llama-src/`, `rustorizer-src/`) after compilation to save ~700 MB of disk space.
4. Tell the user to open **http://127.0.0.1:7860** (or double-click `iniciar.bat` on Windows in the future).

---

## Repository Map

- `server.py` — Zero-framework Python `ThreadingHTTPServer` serving UI + `/api/status`, `/api/rustorizer`, `/api/vtracer`, and SSE proxy `/v1/*` to `llama-server`.
- `setup.py` — Interactive & non-interactive (`--profile`, `--check`) installer.
- `index.html`, `static/styles.css`, `static/app.js` — Dark-mode-default Apple HIG studio UI + built-in **Guia e Casos de Uso** tab.
- `llama.cpp-unlimited-svg.patch` — Patch by Xylolabs (MIT) enabling 2048×2048 single-view vision in `llama.cpp` `mtmd`.
- `figma-plugin/` — Ready-to-import Figma Desktop plugin (`manifest.json`, `code.js`, `ui.html`) that talks to `http://127.0.0.1:7860` via CORS.
- `THIRD_PARTY_LICENSES.md` — Full MIT license attributions for all bundled/integrated engines.
