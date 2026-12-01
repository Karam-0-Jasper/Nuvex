// Small preview pictures made on the phone, so nobody downloads a 2 GB video just to see what it is.
const MAX = 360;

function toJpeg(source, w, h) {
  const scale = Math.min(1, MAX / Math.max(w, h));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(w * scale));
  canvas.height = Math.max(1, Math.round(h * scale));
  canvas.getContext("2d").drawImage(source, 0, 0, canvas.width, canvas.height);
  const url = canvas.toDataURL("image/jpeg", 0.7);
  return url.startsWith("data:image/jpeg") && url.length < 190000 ? url : null;
}

function videoFrame(file) {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const v = document.createElement("video");
    const done = (result) => { clearTimeout(timer); URL.revokeObjectURL(url); v.removeAttribute("src"); v.load(); resolve(result); };
    const timer = setTimeout(() => done(null), 8000);
    v.muted = true;
    v.playsInline = true;
    v.preload = "metadata";
    v.onloadedmetadata = () => { v.currentTime = Math.min(1, (v.duration || 2) / 2); };
    v.onseeked = () => { try { done(toJpeg(v, v.videoWidth, v.videoHeight)); } catch { done(null); } };
    v.onerror = () => done(null);
    v.src = url;
  });
}

/** Returns a small JPEG data URL, or null if this phone can't read the file (e.g. some RAW or HEVC files). */
export async function makeThumb(file) {
  try {
    if (file.type.startsWith("image/")) {
      const bmp = await createImageBitmap(file);
      const out = toJpeg(bmp, bmp.width, bmp.height);
      bmp.close?.();
      return out;
    }
    if (file.type.startsWith("video/")) return await videoFrame(file);
  } catch { /* no preview is fine */ }
  return null;
}
