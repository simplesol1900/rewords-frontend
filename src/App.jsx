import React, { useState, useEffect } from "react";

const API_BASE = (import.meta.env.VITE_API_URL || "http://localhost:8000").replace(/\/$/, "");

export default function App() {
  const [imageId, setImageId] = useState(null);
  const [originalSrc, setOriginalSrc] = useState(null);
  const [previewSrc, setPreviewSrc] = useState(null);
  const [showOriginal, setShowOriginal] = useState(false);
  const [dimensions, setDimensions] = useState({ width: 0, height: 0 });
  const [blocks, setBlocks] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [zoom, setZoom] = useState(1);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [exportFmt, setExportFmt] = useState("PNG");
  const [isDragging, setIsDragging] = useState(false);

  const processFile = (file) => {
    if (!file) return;
    setErrorMsg("");
    setLoading(true);
    setUploadProgress(0);

    const formData = new FormData();
    formData.append("file", file);

    const xhr = new XMLHttpRequest();
    xhr.open("POST", `${API_BASE}/api/detect`);

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) {
        setUploadProgress(Math.round((event.loaded / event.total) * 100));
      }
    };

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          const data = JSON.parse(xhr.responseText);
          setImageId(data.image_id);
          setOriginalSrc(data.image_base64);
          setPreviewSrc(data.image_base64);
          setDimensions({ width: data.width, height: data.height });
          setBlocks(data.blocks || []);
          setSelectedId(data.blocks?.[0]?.id || null);
        } catch {
          setErrorMsg("Invalid server response. Make sure Colab backend is running.");
        }
      } else {
        setErrorMsg(`Backend error (${xhr.status}): Check that your Colab server URL is active.`);
      }
      setLoading(false);
    };

    xhr.onerror = () => {
      setErrorMsg(`Cannot reach backend at ${API_BASE}. Check Colab tunnel URL & CORS.`);
      setLoading(false);
    };

    xhr.send(formData);
  };

  useEffect(() => {
    const preventDefaults = (e) => {
      e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener("dragover", preventDefaults);
    window.addEventListener("drop", preventDefaults);
    return () => {
      window.removeEventListener("dragover", preventDefaults);
      window.removeEventListener("drop", preventDefaults);
    };
  }, []);

  useEffect(() => {
    const handleParentMessage = async (event) => {
      if (event.data?.type === "LOAD_IMAGE_URL" && event.data.url) {
        const response = await fetch(event.data.url);
        const blob = await response.blob();
        const file = new File([blob], "site-image.png", { type: blob.type });
        processFile(file);
      }
    };
    window.addEventListener("message", handleParentMessage);
    return () => window.removeEventListener("message", handleParentMessage);
  }, []);

  const handleSaveToSite = () => {
    if (!previewSrc) return;
    window.parent.postMessage(
      {
        type: "REWORDS_IMAGE_SAVED",
        imageBase64: previewSrc,
        format: exportFmt,
      },
      "*"
    );
  };

  const handleRotateImage = async () => {
    if (!imageId) return;
    setLoading(true);
    setErrorMsg("");
    try {
      const res = await fetch(`${API_BASE}/api/rotate/${imageId}?degrees=90`, {
        method: "POST",
      });
      const data = await res.json();
      setOriginalSrc(data.image_base64);
      setPreviewSrc(data.image_base64);
      setDimensions({ width: data.width, height: data.height });
      setBlocks(data.blocks || []);
    } catch {
      setErrorMsg("Rotation failed. Check backend connection.");
    }
    setLoading(false);
  };

  const updateBlock = (id, patch) => {
    setBlocks((prev) => prev.map((b) => (b.id === id ? { ...b, ...patch } : b)));
  };

  const updateStyle = (id, stylePatch) => {
    setBlocks((prev) =>
      prev.map((b) => (b.id === id ? { ...b, style: { ...b.style, ...stylePatch } } : b))
    );
  };

  const handleGenerate = async () => {
    setLoading(true);
    setErrorMsg("");
    try {
      const res = await fetch(`${API_BASE}/api/render`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ image_id: imageId, blocks, export_format: exportFmt }),
      });
      const data = await res.json();
      setPreviewSrc(data.image_base64);
      setShowOriginal(false);
    } catch {
      setErrorMsg("Render failed. Check backend connection.");
    }
    setLoading(false);
  };

  const selectedBlock = blocks.find((b) => b.id === selectedId);
  const filteredBlocks = blocks.filter(
    (b) =>
      b.original_text.toLowerCase().includes(searchQuery.toLowerCase()) ||
      b.edited_text.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div
      onDragEnter={(e) => {
        e.preventDefault();
        setIsDragging(true);
      }}
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setIsDragging(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setIsDragging(false);
        const file = e.dataTransfer?.files?.[0];
        if (file) processFile(file);
      }}
      className="flex h-screen bg-slate-950 text-slate-100 font-sans select-none"
    >
      <aside className="w-80 border-r border-slate-800 flex flex-col bg-slate-900">
        <div className="p-4 border-b border-slate-800 flex justify-between items-center">
          <span className="font-bold text-lg tracking-tight text-indigo-400">Rewords Studio</span>
          <label className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-500 rounded text-xs cursor-pointer font-semibold">
            + New Image
            <input
              type="file"
              accept=".jpg,.jpeg,.png,.webp"
              onChange={(e) => processFile(e.target.files?.[0])}
              className="hidden"
            />
          </label>
        </div>

        <div className="p-3 border-b border-slate-800">
          <input
            type="text"
            placeholder="Filter detected text..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full bg-slate-950 border border-slate-800 rounded px-3 py-1.5 text-xs focus:outline-none focus:border-indigo-500"
          />
        </div>

        <div className="flex-1 overflow-y-auto p-3 space-y-2">
          {filteredBlocks.map((b) => {
            const isModified = b.edited_text !== b.original_text;
            return (
              <div
                key={b.id}
                onClick={() => setSelectedId(b.id)}
                className={`p-3 rounded-lg border cursor-pointer transition ${
                  selectedId === b.id
                    ? "border-indigo-500 bg-slate-800"
                    : "border-slate-800 bg-slate-900/50 hover:border-slate-700"
                }`}
              >
                <div className="text-[11px] text-slate-400 mb-1 flex justify-between items-center">
                  <span className="truncate max-w-[180px]">"{b.original_text}"</span>
                  {isModified ? (
                    <span className="px-1.5 py-0.5 bg-emerald-500/20 text-emerald-400 rounded text-[10px]">
                      Edited
                    </span>
                  ) : (
                    <span>{Math.round(b.confidence * 100)}%</span>
                  )}
                </div>
                <textarea
                  rows={1}
                  value={b.edited_text}
                  onChange={(e) => updateBlock(b.id, { edited_text: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-700 rounded px-2.5 py-1.5 text-sm focus:outline-none focus:border-indigo-500 resize-none"
                />
              </div>
            );
          })}
        </div>
      </aside>

      <main className="flex-1 flex flex-col overflow-hidden">
        <header className="h-14 border-b border-slate-800 px-5 flex items-center justify-between bg-slate-900/60">
          <div className="flex items-center gap-2">
            <button onClick={() => setZoom((z) => Math.max(0.2, z - 0.15))} className="px-2.5 py-1 bg-slate-800 rounded text-sm">-</button>
            <span className="text-xs w-12 text-center font-mono">{Math.round(zoom * 100)}%</span>
            <button onClick={() => setZoom((z) => Math.min(3, z + 0.15))} className="px-2.5 py-1 bg-slate-800 rounded text-sm">+</button>
            <button onClick={handleRotateImage} disabled={!imageId} className="ml-2 px-3 py-1 bg-slate-800 hover:bg-slate-700 disabled:opacity-40 rounded text-xs">
              Rotate 90°
            </button>
            {previewSrc && (
              <button
                onMouseDown={() => setShowOriginal(true)}
                onMouseUp={() => setShowOriginal(false)}
                onMouseLeave={() => setShowOriginal(false)}
                className="px-3 py-1 bg-slate-800 hover:bg-slate-700 rounded text-xs"
              >
                Hold to Compare
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handleGenerate}
              disabled={!imageId || loading}
              className="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 rounded text-xs font-semibold"
            >
              {loading ? `Processing (${uploadProgress}%)...` : "Generate Edited Image"}
            </button>

            {previewSrc && (
              <>
                <div className="flex items-center bg-slate-800 rounded overflow-hidden">
                  <select
                    value={exportFmt}
                    onChange={(e) => setExportFmt(e.target.value)}
                    className="bg-slate-800 text-xs px-2 py-1.5 border-r border-slate-700 focus:outline-none"
                  >
                    <option value="PNG">PNG</option>
                    <option value="WEBP">WEBP</option>
                    <option value="JPG">JPG</option>
                  </select>
                  <a
                    href={previewSrc}
                    download={`rewords-output.${exportFmt.toLowerCase()}`}
                    className="px-3 py-1.5 hover:bg-slate-700 text-xs font-semibold"
                  >
                    Download
                  </a>
                </div>
                <button
                  onClick={handleSaveToSite}
                  className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-500 rounded text-xs font-semibold"
                >
                  Save to Site
                </button>
              </>
            )}
          </div>
        </header>

        {errorMsg && (
          <div className="bg-red-950/90 border-b border-red-700 px-4 py-2 text-xs text-red-200 flex justify-between items-center">
            <span>{errorMsg}</span>
            <button onClick={() => setErrorMsg("")} className="text-red-400 hover:text-white ml-4">✕</button>
          </div>
        )}

        <div
          className={`flex-1 overflow-auto flex items-center justify-center p-8 transition ${
            isDragging ? "bg-indigo-950/40 border-2 border-dashed border-indigo-400" : "bg-slate-950"
          }`}
        >
          {previewSrc ? (
            <div
              className="relative shadow-2xl"
              style={{ width: dimensions.width * zoom, height: dimensions.height * zoom }}
            >
              <img
                src={showOriginal ? originalSrc : previewSrc}
                alt="Editor Canvas"
                className="w-full h-full object-contain pointer-events-none"
              />
              {!showOriginal &&
                blocks.map((b) => (
                  <div
                    key={b.id}
                    onClick={() => setSelectedId(b.id)}
                    style={{
                      left: b.x * zoom,
                      top: b.y * zoom,
                      width: b.width * zoom,
                      height: b.height * zoom,
                      transform: `rotate(${b.angle}deg)`,
                    }}
                    className={`absolute border-2 cursor-pointer transition ${
                      selectedId === b.id
                        ? "border-indigo-400 bg-indigo-500/20"
                        : "border-emerald-400/40 hover:border-emerald-400"
                    }`}
                  />
                ))}
            </div>
          ) : (
            <div className="text-center max-w-md p-10 border-2 border-dashed border-slate-800 rounded-2xl">
              <p className="text-slate-300 font-medium mb-2 pointer-events-none">
                {loading ? `Uploading & Scanning Image (${uploadProgress}%)...` : "Drag & Drop an image here"}
              </p>
              <p className="text-xs text-slate-500 mb-4 pointer-events-none">
                Supports full-resolution JPG, JPEG, PNG, and WEBP
              </p>
              <label className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 rounded-lg text-sm font-medium cursor-pointer inline-block">
                {loading ? "Processing..." : "Browse Files"}
                <input
                  type="file"
                  accept=".jpg,.jpeg,.png,.webp"
                  onChange={(e) => processFile(e.target.files?.[0])}
                  className="hidden"
                />
              </label>
            </div>
          )}
        </div>
      </main>

      <aside className="w-80 border-l border-slate-800 p-4 bg-slate-900 overflow-y-auto space-y-4">
        <h2 className="font-semibold text-xs uppercase tracking-wider text-slate-400">Style & Typography</h2>
        {selectedBlock ? (
          <>
            <div>
              <label className="text-xs text-slate-400 block mb-1">Matched Font</label>
              <select
                value={selectedBlock.style.font_family}
                onChange={(e) => updateStyle(selectedBlock.id, { font_family: e.target.value })}
                className="w-full bg-slate-950 border border-slate-700 rounded p-2 text-xs"
              >
                <option value="Roboto-Regular.ttf">Roboto Regular</option>
                <option value="Roboto-Bold.ttf">Roboto Bold</option>
                <option value="LiberationSans-Regular.ttf">Liberation Sans Regular</option>
                <option value="LiberationSans-Bold.ttf">Liberation Sans Bold</option>
                <option value="DejaVuSans.ttf">DejaVu Sans</option>
                <option value="DejaVuSerif.ttf">DejaVu Serif</option>
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-xs text-slate-400 block mb-1">Size (px)</label>
                <input
                  type="number"
                  value={selectedBlock.style.font_size}
                  onChange={(e) => updateStyle(selectedBlock.id, { font_size: Number(e.target.value) })}
                  className="w-full bg-slate-950 border border-slate-700 rounded p-1.5 text-xs"
                />
              </div>
              <div>
                <label className="text-xs text-slate-400 block mb-1">Text Color</label>
                <input
                  type="color"
                  value={selectedBlock.style.color}
                  onChange={(e) => updateStyle(selectedBlock.id, { color: e.target.value })}
                  className="w-full h-8 bg-slate-950 border border-slate-700 rounded cursor-pointer"
                />
              </div>
            </div>

            <div>
              <label className="text-xs text-slate-400 block mb-1">Alignment</label>
              <div className="grid grid-cols-3 gap-1">
                {["left", "center", "right"].map((al) => (
                  <button
                    key={al}
                    onClick={() => updateStyle(selectedBlock.id, { align: al })}
                    className={`py-1 rounded text-xs capitalize ${
                      selectedBlock.style.align === al ? "bg-indigo-600" : "bg-slate-800"
                    }`}
                  >
                    {al}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-xs text-slate-400 block mb-1">Letter Spacing</label>
                <input
                  type="number"
                  value={selectedBlock.style.letter_spacing}
                  onChange={(e) => updateStyle(selectedBlock.id, { letter_spacing: Number(e.target.value) })}
                  className="w-full bg-slate-950 border border-slate-700 rounded p-1.5 text-xs"
                />
              </div>
              <div>
                <label className="text-xs text-slate-400 block mb-1">Line Height</label>
                <input
                  type="number"
                  step="0.1"
                  value={selectedBlock.style.line_spacing || 1.2}
                  onChange={(e) => updateStyle(selectedBlock.id, { line_spacing: Number(e.target.value) })}
                  className="w-full bg-slate-950 border border-slate-700 rounded p-1.5 text-xs"
                />
              </div>
            </div>

            <div>
              <label className="text-xs text-slate-400 block mb-1">
                Rotation ({selectedBlock.angle}°)
              </label>
              <input
                type="range"
                min="-45"
                max="45"
                step="0.5"
                value={selectedBlock.angle}
                onChange={(e) => updateBlock(selectedBlock.id, { angle: Number(e.target.value) })}
                className="w-full"
              />
            </div>

            <div>
              <label className="text-xs text-slate-400 block mb-1">
                Opacity ({Math.round((selectedBlock.style.opacity ?? 1) * 100)}%)
              </label>
              <input
                type="range"
                min="0.1"
                max="1"
                step="0.05"
                value={selectedBlock.style.opacity ?? 1}
                onChange={(e) => updateStyle(selectedBlock.id, { opacity: Number(e.target.value) })}
                className="w-full"
              />
            </div>

            <div className="pt-2 border-t border-slate-800 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs text-slate-400">Text Outline (px)</span>
                <input
                  type="number"
                  min="0"
                  max="10"
                  value={selectedBlock.style.outline_width || 0}
                  onChange={(e) => updateStyle(selectedBlock.id, { outline_width: Number(e.target.value) })}
                  className="w-16 bg-slate-950 border border-slate-700 rounded p-1 text-xs"
                />
              </div>
              <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={!!selectedBlock.style.shadow}
                  onChange={(e) => updateStyle(selectedBlock.id, { shadow: e.target.checked })}
                />
                Enable Drop Shadow
              </label>
            </div>
          </>
        ) : (
          <p className="text-xs text-slate-500">Click any text box on the canvas or sidebar to edit styles.</p>
        )}
      </aside>
    </div>
  );
}
