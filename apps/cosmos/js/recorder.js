/**
 * =========================================================================
 * SANDBOX CÓSMICO MULTIESCALA · GRABADOR DE VIDEO MP4 DEL TOUR CÓSMICO
 * (window.COSMOS_RECORDER)
 * - Captura el lienzo 3D + subtítulos documentales + audio espacial WebAudio
 * - Prioriza MP4 nativo (H.264 / AAC) con respaldo automático a WebM
 * - Recorte proporcional "cover" a 1280×720 o 1920×1080 sin deformar
 * =========================================================================
 */
window.COSMOS_RECORDER = (function () {
  'use strict';

  let mediaRecorder = null;
  let recCanvas = null;
  let recCtx = null;
  let combinedStream = null;
  let videoStream = null;
  let chunks = [];
  let active = false;
  let startedAt = 0;
  let currentFormat = null;
  let onCompleteCb = null;

  const CANDIDATES_AUDIO = [
    'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
    'video/mp4;codecs=avc1.4D401F,mp4a.40.2',
    'video/mp4;codecs=avc1.640028,mp4a.40.2',
    'video/mp4',
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm',
  ];

  const CANDIDATES_SILENT = [
    'video/mp4;codecs=avc1.42E01E',
    'video/mp4;codecs=avc1.4D401F',
    'video/mp4;codecs=h264',
    'video/mp4',
    'video/webm;codecs=vp9',
    'video/webm;codecs=vp8',
    'video/webm',
  ];

  function isSupported() {
    const hasMR = typeof window.MediaRecorder === 'function';
    const hasCS = typeof HTMLCanvasElement !== 'undefined'
      && HTMLCanvasElement.prototype
      && typeof HTMLCanvasElement.prototype.captureStream === 'function';
    return Boolean(hasMR && hasCS);
  }

  function detectBestFormat(includeAudio) {
    const list = includeAudio ? CANDIDATES_AUDIO : CANDIDATES_SILENT;
    if (typeof window.MediaRecorder !== 'function') {
      return { mimeType: '', ext: 'mp4', isMp4: false, label: 'No compatible en este navegador' };
    }
    const isType = typeof window.MediaRecorder.isTypeSupported === 'function'
      ? (m) => { try { return window.MediaRecorder.isTypeSupported(m); } catch (_) { return false; } }
      : () => false;

    for (let i = 0; i < list.length; i += 1) {
      const mime = list[i];
      if (isType(mime)) {
        const isMp4 = mime.indexOf('video/mp4') === 0;
        return {
          mimeType: mime,
          ext: isMp4 ? 'mp4' : 'webm',
          isMp4,
          label: isMp4
            ? 'MP4 nativo (H.264' + (includeAudio ? ' + AAC' : '') + ')'
            : 'WebM de respaldo (este navegador no expone codificador MP4 nativo)',
        };
      }
    }
    return {
      mimeType: '',
      ext: 'webm',
      isMp4: false,
      label: 'Formato automático del navegador (respaldo WebM)',
    };
  }

  function buildFilename(ext) {
    const d = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    const stamp = `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}`;
    return `sandbox-cosmico-tour-${stamp}.${ext || 'mp4'}`;
  }

  function cleanupStreams() {
    if (videoStream) {
      try { videoStream.getTracks().forEach((t) => { try { t.stop(); } catch (_) {} }); } catch (_) {}
      videoStream = null;
    }
    combinedStream = null;
    recCanvas = null;
    recCtx = null;
  }

  function start(opts) {
    if (active) return { ok: false, error: 'Ya hay una grabación en curso.' };
    if (!isSupported()) {
      return { ok: false, error: 'Tu navegador no soporta MediaRecorder / captureStream.' };
    }
    const cfg = opts || {};
    const width = Math.max(320, Math.round(cfg.width || 1280));
    const height = Math.max(180, Math.round(cfg.height || 720));
    const fps = Math.max(15, Math.min(60, Math.round(cfg.fps || 30)));
    const bitrate = Math.max(1000000, Math.round(cfg.bitrate || (width >= 1920 ? 8500000 : 5500000)));
    const wantAudio = Boolean(cfg.includeAudio);

    recCanvas = document.createElement('canvas');
    recCanvas.width = width;
    recCanvas.height = height;
    recCtx = recCanvas.getContext('2d', { alpha: false });
    if (!recCtx) {
      cleanupStreams();
      return { ok: false, error: 'No se pudo inicializar el lienzo de captura.' };
    }
    recCtx.fillStyle = '#03060f';
    recCtx.fillRect(0, 0, width, height);

    try {
      videoStream = recCanvas.captureStream(fps);
    } catch (err) {
      cleanupStreams();
      return { ok: false, error: 'Error al iniciar captureStream: ' + (err && err.message ? err.message : err) };
    }

    let audioTracks = [];
    if (wantAudio && typeof cfg.getAudioStream === 'function') {
      try {
        const aStream = cfg.getAudioStream();
        if (aStream && typeof aStream.getAudioTracks === 'function') {
          audioTracks = aStream.getAudioTracks().filter(Boolean);
        }
      } catch (_) {}
    }

    const withAudio = audioTracks.length > 0;
    const tries = [];
    if (withAudio) {
      CANDIDATES_AUDIO.forEach((m) => tries.push({ mime: m, useAudio: true }));
      tries.push({ mime: '', useAudio: true });
    }
    CANDIDATES_SILENT.forEach((m) => tries.push({ mime: m, useAudio: false }));
    tries.push({ mime: '', useAudio: false });

    const isType = typeof window.MediaRecorder.isTypeSupported === 'function'
      ? (m) => { try { return window.MediaRecorder.isTypeSupported(m); } catch (_) { return false; } }
      : () => false;

    let chosen = null;
    for (let i = 0; i < tries.length; i += 1) {
      const cand = tries[i];
      if (cand.mime && !isType(cand.mime)) continue;
      const tracks = cand.useAudio
        ? videoStream.getVideoTracks().concat(audioTracks)
        : videoStream.getVideoTracks();
      const stream = new MediaStream(tracks);
      const mrOpts = { videoBitsPerSecond: bitrate };
      if (cand.useAudio) mrOpts.audioBitsPerSecond = 128000;
      if (cand.mime) mrOpts.mimeType = cand.mime;
      try {
        const mr = new window.MediaRecorder(stream, mrOpts);
        mediaRecorder = mr;
        combinedStream = stream;
        chosen = cand;
        break;
      } catch (_) {}
    }

    if (!mediaRecorder || !chosen) {
      cleanupStreams();
      return { ok: false, error: 'Ningún códec de video compatible pudo iniciarse.' };
    }

    const actualMime = mediaRecorder.mimeType || chosen.mime || 'video/webm';
    const isMp4 = actualMime.indexOf('video/mp4') === 0;
    currentFormat = { mimeType: actualMime, ext: isMp4 ? 'mp4' : 'webm', isMp4, hasAudio: chosen.useAudio };
    chunks = [];
    onCompleteCb = typeof cfg.onComplete === 'function' ? cfg.onComplete : null;
    startedAt = performance.now();
    active = true;

    mediaRecorder.ondataavailable = (ev) => {
      if (ev && ev.data && ev.data.size > 0) chunks.push(ev.data);
    };

    mediaRecorder.onstop = () => {
      const durationSec = Math.max(0.1, (performance.now() - startedAt) / 1000);
      const fmt = currentFormat || { mimeType: 'video/webm', ext: 'webm', isMp4: false };
      const blob = new Blob(chunks, { type: fmt.mimeType || (fmt.isMp4 ? 'video/mp4' : 'video/webm') });
      const filename = buildFilename(fmt.ext);
      const cb = onCompleteCb;
      active = false;
      mediaRecorder = null;
      onCompleteCb = null;
      chunks = [];
      cleanupStreams();

      if (blob.size > 0 && typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => { try { URL.revokeObjectURL(url); } catch (_) {} }, 15000);
      }

      if (cb) {
        cb({
          blob,
          ext: fmt.ext,
          isMp4: fmt.isMp4,
          mimeType: fmt.mimeType,
          hasAudio: Boolean(fmt.hasAudio),
          filename,
          sizeBytes: blob.size,
          durationSec,
        });
      }
    };

    try {
      mediaRecorder.start(250);
    } catch (err) {
      active = false;
      mediaRecorder = null;
      cleanupStreams();
      return { ok: false, error: 'No se pudo iniciar MediaRecorder: ' + (err && err.message ? err.message : err) };
    }

    return {
      ok: true,
      ext: currentFormat.ext,
      isMp4: currentFormat.isMp4,
      mimeType: currentFormat.mimeType,
      hasAudio: currentFormat.hasAudio,
    };
  }

  function drawRoundedRect(g, x, y, w, h, r) {
    const rad = Math.min(r, w / 2, h / 2);
    g.beginPath();
    g.moveTo(x + rad, y);
    g.lineTo(x + w - rad, y);
    g.quadraticCurveTo(x + w, y, x + w, y + rad);
    g.lineTo(x + w, y + h - rad);
    g.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
    g.lineTo(x + rad, y + h);
    g.quadraticCurveTo(x, y + h, x, y + h - rad);
    g.lineTo(x, y + rad);
    g.quadraticCurveTo(x, y, x + rad, y);
    g.closePath();
  }

  function captureFrame(glCanvas, overlay) {
    if (!active || !recCtx || !recCanvas || !glCanvas) return false;
    const dstW = recCanvas.width;
    const dstH = recCanvas.height;
    const g = recCtx;

    g.fillStyle = '#03060f';
    g.fillRect(0, 0, dstW, dstH);

    const srcW = glCanvas.width || glCanvas.clientWidth || dstW;
    const srcH = glCanvas.height || glCanvas.clientHeight || dstH;
    if (srcW > 0 && srcH > 0) {
      const srcRatio = srcW / srcH;
      const dstRatio = dstW / dstH;
      let sx = 0; let sy = 0; let sw = srcW; let sh = srcH;
      if (srcRatio > dstRatio) {
        sw = srcH * dstRatio;
        sx = (srcW - sw) * 0.5;
      } else {
        sh = srcW / dstRatio;
        sy = (srcH - sh) * 0.5;
      }
      g.drawImage(glCanvas, sx, sy, sw, sh, 0, 0, dstW, dstH);
    }

    if (overlay) {
      const s = dstH / 720;
      const pad = Math.round(24 * s);

      // Etiqueta sutil superior derecha
      const brandText = 'Sandbox Cósmico · RDev × Gemini Hub';
      g.save();
      g.font = `700 ${Math.round(14 * s)}px Inter, system-ui, sans-serif`;
      const bw = g.measureText(brandText).width + 26 * s;
      const bh = 30 * s;
      const bx = dstW - pad - bw;
      const by = pad;
      drawRoundedRect(g, bx, by, bw, bh, bh / 2);
      g.fillStyle = 'rgba(5, 9, 20, 0.70)';
      g.fill();
      g.strokeStyle = 'rgba(56, 189, 248, 0.38)';
      g.lineWidth = Math.max(1, s);
      g.stroke();
      g.fillStyle = 'rgba(224, 242, 254, 0.92)';
      g.textBaseline = 'middle';
      g.fillText(brandText, bx + 13 * s, by + bh * 0.5 + 0.5 * s);
      g.restore();

      // Tarjeta documental inferior izquierda
      const cw = Math.round(430 * s);
      const ch = Math.round(108 * s);
      const cx = pad;
      const cy = dstH - pad - ch;
      g.save();
      drawRoundedRect(g, cx, cy, cw, ch, 16 * s);
      g.fillStyle = 'rgba(6, 10, 22, 0.78)';
      g.fill();
      g.strokeStyle = 'rgba(125, 211, 252, 0.34)';
      g.lineWidth = Math.max(1, 1.2 * s);
      g.stroke();

      // Punto de color de la escala
      g.beginPath();
      g.arc(cx + 22 * s, cy + 28 * s, 6 * s, 0, Math.PI * 2);
      g.fillStyle = overlay.color || '#38bdf8';
      g.fill();

      // Título
      g.textBaseline = 'middle';
      g.font = `800 ${Math.round(19 * s)}px Inter, system-ui, sans-serif`;
      g.fillStyle = '#f8fafc';
      const title = `Escala ${overlay.indexLabel || ''} · ${overlay.name || ''}`.trim();
      g.fillText(title, cx + 36 * s, cy + 28 * s, cw - 52 * s);

      // Subtítulo
      g.font = `500 ${Math.round(13 * s)}px Inter, system-ui, sans-serif`;
      g.fillStyle = 'rgba(203, 213, 225, 0.92)';
      g.fillText(overlay.subtitle || '', cx + 18 * s, cy + 52 * s, cw - 36 * s);

      // Telemetría
      g.font = `700 ${Math.round(12.5 * s)}px Inter, system-ui, sans-serif`;
      g.fillStyle = 'rgba(125, 211, 252, 0.95)';
      const stats = `Diámetro: ${overlay.diameter || ''}   ·   Luz: ${overlay.lightTime || ''}`;
      g.fillText(stats, cx + 18 * s, cy + 76 * s, cw - 36 * s);

      // Barra de progreso
      const px = cx + 18 * s;
      const py = cy + ch - 14 * s;
      const pw = cw - 36 * s;
      const ph = 4 * s;
      const prog = Math.max(0, Math.min(1, Number(overlay.progress) || 0));
      drawRoundedRect(g, px, py, pw, ph, ph / 2);
      g.fillStyle = 'rgba(148, 163, 184, 0.25)';
      g.fill();
      if (prog > 0.002) {
        const grad = g.createLinearGradient(px, 0, px + pw, 0);
        grad.addColorStop(0, '#38bdf8');
        grad.addColorStop(0.55, '#a78bfa');
        grad.addColorStop(1, '#f472b6');
        drawRoundedRect(g, px, py, Math.max(ph, pw * prog), ph, ph / 2);
        g.fillStyle = grad;
        g.fill();
      }
      g.restore();
    }
    return true;
  }

  function stop() {
    if (!active || !mediaRecorder) return false;
    try {
      if (mediaRecorder.state !== 'inactive') mediaRecorder.stop();
      return true;
    } catch (_) {
      active = false;
      mediaRecorder = null;
      cleanupStreams();
      return false;
    }
  }

  function isRecording() {
    return active;
  }

  function getElapsedSec() {
    if (!active) return 0;
    return Math.max(0, (performance.now() - startedAt) / 1000);
  }

  return {
    isSupported,
    detectBestFormat,
    start,
    captureFrame,
    stop,
    isRecording,
    getElapsedSec,
  };
})();
