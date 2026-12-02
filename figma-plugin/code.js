// Vector Studio Local — Figma Plugin Main Thread (Sandbox)
figma.showUI(__html__, { width: 320, height: 476, themeColors: true });

function getSelectedNode() {
  const sel = figma.currentPage.selection;
  if (!sel || sel.length === 0) return null;
  return sel[0];
}

function sendSelectionInfo() {
  const node = getSelectedNode();
  if (!node) {
    figma.ui.postMessage({ type: "selection", hasSelection: false });
    return;
  }
  figma.ui.postMessage({
    type: "selection",
    hasSelection: true,
    name: node.name || "Camada",
    width: Math.round(node.width || 0),
    height: Math.round(node.height || 0),
    nodeType: node.type,
  });
}

figma.on("selectionchange", sendSelectionInfo);
sendSelectionInfo();

figma.ui.onmessage = async (msg) => {
  if (msg.type === "get-selection") {
    sendSelectionInfo();
    return;
  }

  if (msg.type === "export-selection") {
    const node = getSelectedNode();
    if (!node) {
      figma.ui.postMessage({ type: "error", message: "Selecione uma imagem ou frame no canvas." });
      return;
    }
    try {
      const maxDim = Math.max(node.width || 1, node.height || 1);
      const scale = maxDim < 1200 ? 2 : 1;
      const bytes = await node.exportAsync({
        format: "PNG",
        constraint: { type: "SCALE", value: scale },
      });
      figma.ui.postMessage({
        type: "exported-png",
        bytes,
        name: node.name || "vetor",
        width: node.width || 256,
        height: node.height || 256,
      });
    } catch (err) {
      figma.ui.postMessage({
        type: "error",
        message: "Não foi possível exportar a camada selecionada: " + String(err),
      });
    }
    return;
  }

  if (msg.type === "insert-svg") {
    try {
      const svgNode = figma.createNodeFromSvg(msg.svg);
      const orig = getSelectedNode();
      const baseName = (msg.name || "vetor").replace(/\s*\(Vetor\)$/i, "");
      svgNode.name = `${baseName} (Vetor)`;

      if (orig && "x" in orig && "y" in orig) {
        // Resize proportionally to match original node dimensions
        if (orig.width > 0 && orig.height > 0 && svgNode.width > 0 && svgNode.height > 0) {
          const sx = orig.width / svgNode.width;
          const sy = orig.height / svgNode.height;
          const scale = Math.min(sx, sy);
          svgNode.resize(Math.max(1, svgNode.width * scale), Math.max(1, svgNode.height * scale));
        }

        if (orig.parent && "appendChild" in orig.parent) {
          orig.parent.appendChild(svgNode);
        }

        if (msg.replaceOriginal) {
          svgNode.x = orig.x;
          svgNode.y = orig.y;
          orig.remove();
        } else {
          svgNode.x = orig.x + orig.width + 32;
          svgNode.y = orig.y;
        }
      }

      figma.currentPage.selection = [svgNode];
      figma.viewport.scrollAndZoomIntoView([svgNode]);
      figma.notify("Vetor inserido no canvas!");
      figma.ui.postMessage({ type: "insert-done" });
    } catch (err) {
      figma.ui.postMessage({
        type: "error",
        message: "Erro ao inserir SVG no Figma: " + String(err),
      });
    }
  }
};
