"""
Vector Studio — Instalador Interativo por Hardware
Ajuda o usuário a escolher e instalar apenas os motores adequados ao seu PC.
"""

import argparse
import concurrent.futures
import json
import os
import platform
import shutil
import subprocess
import sys
import time
import urllib.request
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent
BIN_DIR = BASE_DIR / "bin"
MODELS_DIR = BASE_DIR / "models"


def detect_hardware():
    sys_name = platform.system()
    arch = platform.machine()
    gpu_info = "Não detectada automaticamente"

    if sys_name == "Windows":
        try:
            out = subprocess.check_output(
                ["powershell", "-NoProfile", "-Command", "(Get-CimInstance Win32_VideoController).Name -join ', '"],
                text=True,
                stderr=subprocess.DEVNULL,
                timeout=6,
            ).strip()
            if out:
                gpu_info = out
        except Exception:
            pass
    elif sys_name == "Darwin":
        gpu_info = "Apple Silicon (Metal)" if "arm" in arch.lower() else "macOS Intel"
    elif sys_name == "Linux":
        if shutil.which("nvidia-smi"):
            try:
                gpu_info = subprocess.check_output(
                    ["nvidia-smi", "--query-gpu=name,memory.total", "--format=csv,noheader"],
                    text=True,
                    timeout=5,
                ).strip()
            except Exception:
                gpu_info = "NVIDIA GPU"

    return {
        "os": sys_name,
        "arch": arch,
        "gpu": gpu_info,
        "has_cargo": shutil.which("cargo") is not None or (Path.home() / ".cargo" / "bin" / ("cargo.exe" if sys_name == "Windows" else "cargo")).exists(),
        "has_git": shutil.which("git") is not None,
    }


def download_parallel(url: str, dest: Path, workers: int = 8):
    dest.parent.mkdir(parents=True, exist_ok=True)
    tmp = dest.with_suffix(dest.suffix + ".part")

    req = urllib.request.Request(url, method="HEAD")
    with urllib.request.urlopen(req, timeout=30) as r:
        total = int(r.headers["Content-Length"])

    print(f"  Baixando {dest.name} ({total / 1024 / 1024:.1f} MB)...")
    with open(tmp, "wb") as f:
        f.truncate(total)

    chunk_size = 16 * 1024 * 1024
    ranges = [(s, min(s + chunk_size - 1, total - 1)) for s in range(0, total, chunk_size)]
    done_bytes = 0
    t0 = time.time()

    def fetch(rng):
        start, end = rng
        expected = end - start + 1
        for attempt in range(6):
            try:
                r_req = urllib.request.Request(url, headers={"Range": f"bytes={start}-{end}"})
                with urllib.request.urlopen(r_req, timeout=60) as resp:
                    data = resp.read()
                    if len(data) != expected:
                        raise IOError("Short read")
                with open(tmp, "r+b") as f:
                    f.seek(start)
                    f.write(data)
                return expected
            except Exception:
                if attempt == 5:
                    raise
                time.sleep(1.5 * (attempt + 1))

    with concurrent.futures.ThreadPoolExecutor(max_workers=workers) as ex:
        futs = [ex.submit(fetch, rng) for rng in ranges]
        for i, fut in enumerate(concurrent.futures.as_completed(futs), 1):
            done_bytes += fut.result()
            if i % 10 == 0 or i == len(ranges):
                dt = max(0.1, time.time() - t0)
                pct = done_bytes / total * 100
                speed = done_bytes / 1024 / 1024 / dt
                print(f"    {pct:5.1f}% ({done_bytes / 1024 / 1024:.0f}/{total / 1024 / 1024:.0f} MB) — {speed:.1f} MB/s")

    if dest.exists():
        dest.unlink()
    tmp.rename(dest)
    print(f"  Concluído: {dest.name}")


def install_vtracer():
    print("\n[1/3] Instalando VTracer e Pillow (Python)...")
    subprocess.check_call([sys.executable, "-m", "pip", "install", "-r", str(BASE_DIR / "requirements.txt")])
    print("  VTracer instalado com sucesso.")


def install_rustorizer(hw):
    print("\n[2/3] Compilando Rustorizer (dqev/rustorizer)...")
    BIN_DIR.mkdir(parents=True, exist_ok=True)
    exe_name = "rustorizer.exe" if hw["os"] == "Windows" else "rustorizer"
    if (BIN_DIR / exe_name).exists():
        print(f"  {exe_name} já existe em bin/. Pulando compilação.")
        return
    if not hw["has_git"]:
        print("  ERRO: Git não encontrado. Instale o Git e rode novamente.")
        return
    cargo = shutil.which("cargo") or str(Path.home() / ".cargo" / "bin" / ("cargo.exe" if hw["os"] == "Windows" else "cargo"))
    if not Path(cargo).exists() and shutil.which("cargo") is None:
        print("  Rust (cargo) não encontrado. Instale em https://rustup.rs e rode novamente.")
        return

    src_dir = BASE_DIR / "rustorizer-src"
    if not src_dir.exists():
        subprocess.check_call(["git", "clone", "--depth", "1", "https://github.com/dqev/rustorizer.git", str(src_dir)])

    env = os.environ.copy()
    env["PATH"] = str(Path.home() / ".cargo" / "bin") + os.pathsep + env.get("PATH", "")
    subprocess.check_call([cargo, "build", "--release", "--bin", "rustorizer"], cwd=str(src_dir), env=env)
    built = src_dir / "target" / "release" / exe_name
    shutil.copy2(built, BIN_DIR / exe_name)
    print(f"  Rustorizer instalado em {BIN_DIR / exe_name}")


def install_ai_weights(quant: str):
    print(f"\n[3/3] Baixando pesos de IA baidu/Unlimited-SVG ({quant})...")
    MODELS_DIR.mkdir(parents=True, exist_ok=True)

    mmproj_url = "https://huggingface.co/Xylolabs/Unlimited-SVG-GGUF/resolve/main/mmproj-Unlimited-SVG-BF16.gguf"
    mmproj_dest = MODELS_DIR / "mmproj-Unlimited-SVG-BF16.gguf"
    if not mmproj_dest.exists():
        download_parallel(mmproj_url, mmproj_dest)
    else:
        print(f"  {mmproj_dest.name} já existe.")

    model_file = "Unlimited-SVG-BF16.gguf" if quant == "BF16" else "Unlimited-SVG-Q8_0.gguf"
    model_url = f"https://huggingface.co/Xylolabs/Unlimited-SVG-GGUF/resolve/main/{model_file}"
    model_dest = MODELS_DIR / model_file
    if not model_dest.exists():
        download_parallel(model_url, model_dest)
    else:
        print(f"  {model_dest.name} já existe.")

    print("\n  Nota sobre o runtime llama.cpp:")
    print("  Coloque os binários do llama.cpp (Vulkan para AMD/Intel, CUDA para NVIDIA ou Metal no Mac) em bin/.")
    print("  Consulte o README.md para aplicar o patch llama.cpp-unlimited-svg.patch (visão nativa 2048x2048).")


def recommend_profile(hw):
    gpu = (hw.get("gpu") or "").lower()
    if any(k in gpu for k in ("rtx 4090", "rtx 4080", "rtx 4070", "rtx 3090", "rtx 3080", "rtx 3060", "rx 6700", "rx 6800", "rx 6900", "rx 7800", "rx 7900", "rx 9070")):
        return "4"
    if any(k in gpu for k in ("nvidia", "geforce", "rtx", "gtx", "radeon", "apple silicon")):
        return "3"
    return "2"


def main():
    parser = argparse.ArgumentParser(description="Vector Studio — Instalador por Hardware (interativo ou automatizado)")
    parser.add_argument("--profile", choices=["1", "2", "3", "4", "auto"], help="Executa sem prompt interativo (1=VTracer, 2=Rustorizer+VTracer, 3=+IA Q8_0, 4=+IA BF16, auto=detectar)")
    parser.add_argument("--check", action="store_true", help="Apenas exibe JSON com hardware detectado e motores instalados")
    args = parser.parse_args()

    hw = detect_hardware()
    exe_ext = ".exe" if hw["os"] == "Windows" else ""
    installed = {
        "vtracer": importlib_available("vtracer"),
        "rustorizer": (BIN_DIR / f"rustorizer{exe_ext}").exists(),
        "llama_server": (BIN_DIR / f"llama-server{exe_ext}").exists(),
        "model_bf16": (MODELS_DIR / "Unlimited-SVG-BF16.gguf").exists(),
        "model_q8": (MODELS_DIR / "Unlimited-SVG-Q8_0.gguf").exists(),
        "mmproj_bf16": (MODELS_DIR / "mmproj-Unlimited-SVG-BF16.gguf").exists(),
    }

    if args.check:
        print(json.dumps({
            "hardware": hw,
            "recommended_profile": recommend_profile(hw),
            "installed": installed,
        }, ensure_ascii=False, indent=2))
        return

    print("=" * 62)
    print("  Vector Studio — Assistente de Instalação por Hardware")
    print("=" * 62)
    print(f"  Sistema : {hw['os']} ({hw['arch']})")
    print(f"  GPU     : {hw['gpu']}")
    print(f"  Rust    : {'Instalado' if hw['has_cargo'] else 'Não encontrado (https://rustup.rs)'}")
    print("-" * 62)

    if args.profile:
        choice = recommend_profile(hw) if args.profile == "auto" else args.profile
        print(f"\nModo automatizado selecionado: Perfil [{choice}]")
    else:
        rec = recommend_profile(hw)
        print("\nEscolha o perfil de instalação ideal para o seu computador:\n")
        print("  [1] Leve (Apenas VTracer)")
        print("      Qualquer PC · sem GPU · ~50 MB · Logos simples e P&B\n")
        print("  [2] Designer Recomendado (Rustorizer + VTracer)")
        print("      Qualquer PC · sem GPU · ~150 MB · Logos, tipografia, gradientes e corte\n")
        print("  [3] Completo com IA Q8_0 (Rustorizer + VTracer + IA)")
        print("      GPU com 6 a 8 GB VRAM (NVIDIA/AMD/Apple Silicon) · ~4,0 GB\n")
        print("  [4] Completo com IA BF16 Lossless (Rustorizer + VTracer + IA Máxima)")
        print("      GPU com 12 GB+ VRAM · ~6,7 GB · Máxima fidelidade\n")
        choice = input(f"Digite o número do perfil [1-4] (recomendado: {rec}): ").strip() or rec
        if choice not in ("1", "2", "3", "4"):
            print("Opção inválida.")
            sys.exit(1)

    install_vtracer()
    if choice in ("2", "3", "4"):
        install_rustorizer(hw)
    if choice == "3":
        install_ai_weights("Q8_0")
    elif choice == "4":
        install_ai_weights("BF16")

    print("\n" + "=" * 62)
    print("  Instalação finalizada!")
    if choice in ("3", "4"):
        print("  Para iniciar tudo: python server.py --manage-llama --open-browser")
    else:
        print("  Para iniciar:      python server.py --open-browser")
    print("=" * 62)


def importlib_available(mod_name: str) -> bool:
    try:
        __import__(mod_name)
        return True
    except ImportError:
        return False


if __name__ == "__main__":
    main()
