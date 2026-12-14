import { useEffect, useRef, useState } from "react";

// Crop and rotate a photo. Shown for each photo you pick before it's uploaded, and by
// "Edit…" in the big-photo window for one already added (see App.jsx).
// The crop box is kept in the image's own pixels; the screen shows it scaled down.
// Rotating redraws the image turned 90°, so the crop always works on what you see.
// onDone(blob) saves the result (the crop, or the whole possibly-rotated photo); onDone(null) skips it.

const MAX_SIDE = 2000; // bigger crops are scaled down to this, to keep files a sensible size
const MIN_SIDE = 20; // smallest crop box, in image pixels

// The largest centred box that fits, square or the whole image.
function fullBox(w, h, square) {
  if (!square) return { x: 0, y: 0, w, h };
  const s = Math.min(w, h);
  return { x: (w - s) / 2, y: (h - s) / 2, w: s, h: s };
}

// The image drawn on a canvas turned 90° (dir 1 = clockwise, -1 = anticlockwise).
function rotated(image, dir, type) {
  const canvas = document.createElement("canvas");
  canvas.width = image.naturalHeight;
  canvas.height = image.naturalWidth;
  const ctx = canvas.getContext("2d");
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate((dir * Math.PI) / 2);
  ctx.drawImage(image, -image.naturalWidth / 2, -image.naturalHeight / 2);
  return new Promise((resolve) => canvas.toBlob(resolve, type, 0.92));
}

export default function Cropper({ file, title = "Crop the photo", n, total, onDone }) {
  const dialog = useRef(null);
  const img = useRef(null);
  // Keep jpg, png and webp as they were; an edited gif becomes a png.
  const type = ["image/jpeg", "image/png", "image/webp"].includes(file.type) ? file.type : "image/png";
  const [src, setSrc] = useState(file); // the photo as it is now: the file, or a rotated copy
  const [url, setUrl] = useState(null);
  const [size, setSize] = useState(null); // the image's own { w, h }
  const [scale, setScale] = useState(1); // screen pixels per image pixel
  const [square, setSquare] = useState(true);
  const [box, setBox] = useState(null); // { x, y, w, h } in image pixels

  useEffect(() => { setSrc(file); }, [file]);
  useEffect(() => {
    const u = URL.createObjectURL(src);
    setUrl(u);
    setSize(null);
    setBox(null);
    dialog.current.open || dialog.current.showModal();
    return () => URL.revokeObjectURL(u);
  }, [src]);

  async function rotate(dir) {
    if (size) setSrc(await rotated(img.current, dir, type));
  }

  function onLoad() {
    const { naturalWidth: w, naturalHeight: h } = img.current;
    setSize({ w, h });
    setScale(img.current.clientWidth / w);
    setBox(fullBox(w, h, square));
  }

  function toggleSquare(on) {
    setSquare(on);
    if (on && box) { // shrink to a square around the box's centre
      const s = Math.min(box.w, box.h);
      setBox({ x: box.x + (box.w - s) / 2, y: box.y + (box.h - s) / 2, w: s, h: s });
    }
  }

  // Drag the box to move it, or a corner to resize it (the opposite corner stays put).
  function startDrag(e, corner) {
    e.preventDefault();
    e.stopPropagation();
    const start = { x: e.clientX, y: e.clientY, box };
    const move = (ev) => {
      const dx = (ev.clientX - start.x) / scale;
      const dy = (ev.clientY - start.y) / scale;
      const b = start.box;
      if (!corner) {
        setBox({ ...b, x: Math.min(Math.max(b.x + dx, 0), size.w - b.w), y: Math.min(Math.max(b.y + dy, 0), size.h - b.h) });
        return;
      }
      const left = corner.includes("w"), top = corner.includes("n");
      const ax = left ? b.x + b.w : b.x; // the corner that stays put
      const ay = top ? b.y + b.h : b.y;
      const roomX = left ? ax : size.w - ax; // how far the box can grow each way
      const roomY = top ? ay : size.h - ay;
      let w = Math.min(Math.max((left ? -1 : 1) * (dx) + b.w, MIN_SIDE), roomX);
      let h = Math.min(Math.max((top ? -1 : 1) * (dy) + b.h, MIN_SIDE), roomY);
      if (square) w = h = Math.min(Math.max(w, h), roomX, roomY);
      setBox({ x: left ? ax - w : ax, y: top ? ay - h : ay, w, h });
    };
    const up = () => { removeEventListener("pointermove", move); removeEventListener("pointerup", up); };
    addEventListener("pointermove", move);
    addEventListener("pointerup", up);
  }

  function useCrop() {
    const k = Math.min(1, MAX_SIDE / Math.max(box.w, box.h));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(box.w * k);
    canvas.height = Math.round(box.h * k);
    canvas.getContext("2d").drawImage(img.current, box.x, box.y, box.w, box.h, 0, 0, canvas.width, canvas.height);
    canvas.toBlob((blob) => finish(blob), type, 0.92);
  }

  function finish(result) {
    dialog.current.close();
    onDone(result);
  }

  const px = (v) => `${v * scale}px`;

  return (
    <dialog
      id="crop"
      ref={dialog}
      onCancel={(e) => { e.preventDefault(); finish(null); }} // Esc skips this photo
      onKeyDown={(e) => { if (e.key === "Enter" && box && e.target.tagName !== "BUTTON") { e.preventDefault(); useCrop(); } }}
    >
      <h1>{title}{total > 1 && ` (${n} of ${total})`}</h1>
      <div className="crop-area">
        {url && <img ref={img} src={url} alt="" onLoad={onLoad} draggable={false} />}
        {box && (
          <div className="crop-box" style={{ left: px(box.x), top: px(box.y), width: px(box.w), height: px(box.h) }} onPointerDown={(e) => startDrag(e, null)}>
            {["nw", "ne", "sw", "se"].map((c) => (
              <span key={c} className={`crop-handle ${c}`} onPointerDown={(e) => startDrag(e, c)} />
            ))}
          </div>
        )}
      </div>
      <p className="crop-buttons">
        <button title="Rotate anticlockwise" disabled={!size} onClick={() => rotate(-1)}>↺</button>
        <button title="Rotate clockwise" disabled={!size} onClick={() => rotate(1)}>↻</button>
        <label><input type="checkbox" checked={square} onChange={(e) => toggleSquare(e.target.checked)} /> Square</label>
        {size && box && <span className="count">{Math.round(box.w)} × {Math.round(box.h)}</span>}
        <button autoFocus disabled={!box} onClick={useCrop} title="Enter">Use cropped</button>
        <button onClick={() => finish(src)}>Use whole photo</button>
        <button onClick={() => finish(null)} title="Esc">Skip</button>
      </p>
    </dialog>
  );
}
