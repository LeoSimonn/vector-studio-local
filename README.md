# Vector Studio — Vetorização Local para Designers

<p align="center">
  <img src="./static/icon.svg" alt="Vector Studio Icon" width="96" />
</p>

Aplicação web **100% local, gratuita e open source** para converter PNG, JPG e WebP em arquivos **SVG editáveis**, reunindo **3 motores complementares** em uma interface limpa e direta:

- **Rustorizer** ([dqev/rustorizer](https://github.com/dqev/rustorizer)) — motor determinístico em Rust com limpeza de anti-aliasing via Markov Random Field (MRF), zero frestas entre cores, detecção de gradientes SVG reais e remoção de fundo opcional. Ideal para **logos, tipografia, ícones e artes com degradê**.
- **Unlimited-SVG (IA · `baidu/Unlimited-SVG`)** — modelo multimodal (visão nativa 2048×2048) rodando localmente via `llama.cpp` (Vulkan / CUDA / Metal). Ideal para **ilustrações, cenas naturais e SVGs com camadas semânticas nomeadas**.
- **VTracer** ([visioncortex/vtracer](https://github.com/visioncortex/vtracer)) — vetorização ultrarrápida com limpeza 2× de bordas e modo binário P&B para **silhuetas, carimbos e corte laser**.

---

## Demonstração e Capturas de Tela

### Fluxo completo na versão Web (Rustorizer, Contorno, Zoom e Comparador)

![Tutorial Vector Studio Web](./docs/media/tutorial-web-studio.gif)

*(Versão em vídeo MP4: [tutorial-web-studio.mp4](./docs/media/tutorial-web-studio.mp4))*

| Estúdio Lado a Lado (Logo Transparente) | Modo Contorno (Wireframe) + Zoom |
| :---: | :---: |
| ![Estúdio Lado a Lado](./docs/media/01-studio-rustorizer-logo.png) | ![Modo Contorno e Zoom](./docs/media/02-studio-wireframe-zoom.png) |

| Comparador Slider com Zoom (Gradiente Real) | Guia Integrado & Assistente de Hardware |
| :---: | :---: |
| ![Comparador Slider](./docs/media/03-studio-compare-gradient.png) | ![Guia e Casos de Uso](./docs/media/04-guide-use-cases.png) |

---

## Instalar automaticamente com IA (recomendado para designers)

Este repositório é **AI-friendly** ([AGENTS.md](./AGENTS.md), [CLAUDE.md](./CLAUDE.md), [llms.txt](./llms.txt) e `setup.py --check/--profile`). Se você usa **Cursor, Claude Code, Antigravity, Codex, Windsurf ou Copilot**, basta copiar e colar este prompt:

```text
Instale e configure o projeto https://github.com/LeoSimonn/vector-studio-local na minha máquina seguindo exatamente o arquivo AGENTS.md. Detecte meu hardware, escolha e instale os motores ideais para o meu computador, valide que tudo está funcionando e abra a interface local para eu usar.
```

---

## Qual perfil instalar para o seu computador?

Você **não precisa instalar tudo** — escolha o perfil que combina com o seu hardware:

| Perfil | Motores incluídos | Hardware necessário | Espaço em disco | Recomendado para |
|---|---|---|---|---|
| **[1] Leve** | VTracer | Qualquer PC/Mac (sem GPU) | ~50 MB | Testes rápidos, silhuetas e P&B |
| **[2] Designer (Recomendado s/ GPU)** | **Rustorizer + VTracer** | Qualquer PC/Mac (sem GPU) | ~150 MB | Logos, tipografia, ícones, gradientes e corte |
| **[3] Completo (IA Q8_0)** | Rustorizer + VTracer + IA `Q8_0` | GPU **6–8 GB VRAM** (NVIDIA, AMD ou Apple Silicon 16 GB) | ~4,0 GB | Tudo acima + ilustrações e fotos por IA |
| **[4] Completo (IA BF16 Máxima)** | Rustorizer + VTracer + IA `BF16` | GPU **12 GB+ VRAM** (ex.: RX 6700 XT, RTX 3060/4070+, Mac 24 GB+) | ~6,7 GB | Máxima fidelidade sem quantização |

---

## Instalação Guiada (1 comando)

O repositório inclui um **instalador interativo** que detecta seu sistema/GPU e permite escolher qual dos 4 perfis acima deseja instalar:

### Windows
1. Clone ou baixe este repositório.
2. Dê duplo clique em **`instalar.bat`** (ou rode `python setup.py` no terminal) e escolha o perfil `[1–4]`.
3. Depois, dê duplo clique em **`iniciar.bat`** e acesse **http://127.0.0.1:7860**.

### macOS / Linux
```bash
git clone https://github.com/LeoSimonn/vector-studio-local.git
cd vector-studio-local
python3 setup.py
python3 server.py --manage-llama --open-browser
```

*(Mesmo se você escolher os perfis `[1]` ou `[2]` sem os pesos da IA, a interface funciona perfeitamente e você pode ver dentro da aba **Guia e Casos de Uso** um assistente interativo para adicionar outros motores depois.)*

### Nota sobre o runtime da IA (Perfis 3 e 4)
Para o motor **Unlimited-SVG (IA)** rodar na sua GPU, coloque os binários do **`llama.cpp`** na pasta `bin/`:
- **AMD / Intel (Windows/Linux):** build **Vulkan** em [ggml-org/llama.cpp/releases](https://github.com/ggml-org/llama.cpp/releases).
- **NVIDIA:** build **CUDA**.
- **macOS Apple Silicon:** build **Metal** (`brew install llama.cpp` ou release oficial).
- Para usar a visão nativa **2048×2048 sem tiling** (`mmproj-Unlimited-SVG-BF16.gguf`), compile o alvo `mtmd` com o patch `llama.cpp-unlimited-svg.patch` incluso neste repositório.

---

## Recursos da Interface

- **Três motores no mesmo estúdio** com histórico unificado para comparar resultados com 1 clique.
- **Zoom (até 800%) + Pan sincronizado** nas abas **Lado a Lado**, **Comparar (Slider)** e **Inspecionar**.
- **Copiar direto para o Figma:** botão **Copiar p/ Figma** (`Ctrl+V` direto no canvas).
- **Modo Contorno (Wireframe):** inspecione todos os paths e curvas (estilo `Ctrl+Y` do Illustrator) antes de exportar.
- **Dark Mode padrão** (com alternância para modo claro), atalhos de teclado e aba **Guia e Casos de Uso** com 6 exemplos interativos.

---

## Plugins para Figma (2 versões incluídas)

### 1. Plugin 100% Offline em WebAssembly — Pronto para Figma Community ([`figma-plugin-standalone/`](./figma-plugin-standalone))
- **Não precisa de servidor nem de internet** (`allowedDomains: ["none"]`) — o motor **Rustorizer** completo roda embutido em WebAssembly dentro do próprio Figma (535 KB).
- Funciona no **Figma Desktop e Figma Web** e pode ser publicado **publicamente na Figma Community**.
- **Como testar / publicar:** no Figma Desktop, vá em **Plugins → Development → Import plugin from manifest...** e selecione `figma-plugin-standalone/manifest.json`. Para publicar na loja, clique nos `...` do plugin → **Publish...**

### 2. Plugin Local Completo com IA ([`figma-plugin/`](./figma-plugin))
- Conecta em `http://localhost:7860` para usar todos os **3 motores** (**Rustorizer**, **IA BF16 `baidu/Unlimited-SVG`** e **VTracer**) direto do Figma Desktop.
- Importe `figma-plugin/manifest.json` via **Plugins → Development → Import plugin from manifest...** com o servidor local (`iniciar.bat`) rodando.

---

## Direitos Autorais e Licenças

Este projeto é distribuído sob a **Licença MIT** ([LICENSE](./LICENSE)).

Todos os motores integrados também utilizam licenças permissivas (**MIT**). Os avisos completos de copyright, links oficiais e termos de cada projeto de terceiros estão documentados em **[THIRD_PARTY_LICENSES.md](./THIRD_PARTY_LICENSES.md)**:

- [dqev/rustorizer](https://github.com/dqev/rustorizer) — MIT License
- [baidu/Unlimited-SVG](https://huggingface.co/baidu/Unlimited-SVG) — MIT License
- [Xylolabs/Unlimited-SVG-GGUF](https://huggingface.co/Xylolabs/Unlimited-SVG-GGUF) (`llama.cpp-unlimited-svg.patch` e pesos GGUF) — MIT License
- [visioncortex/vtracer](https://github.com/visioncortex/vtracer) — MIT License
- [ggml-org/llama.cpp](https://github.com/ggml-org/llama.cpp) — MIT License
- [Pillow](https://github.com/python-pillow/Pillow) — MIT-CMU License
