"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import type { Scene } from "./Agents";
import { FFmpeg } from "@ffmpeg/ffmpeg";
import { fetchFile, toBlobURL } from "@ffmpeg/util";

const FFMPEG_CORE = "https://unpkg.com/@ffmpeg/core@0.12.6/dist/umd";

export type RenderProgress = {
  phase: "idle" | "preparing" | "rendering-frames" | "encoding" | "done" | "error";
  message?: string;
  percent?: number;
};

function createOffscreenCanvas(width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

function drawSceneFrame(ctx: CanvasRenderingContext2D, width: number, height: number, scene: Scene, t: number, sceneIndex: number) {
  // Background gradient animation
  const g = ctx.createLinearGradient(0, 0, width, height);
  const [c1, c2] = scene.bgGradient ?? ["#111827", "#1f2937"]; // slates
  // Animate hue shift subtly using time 't'
  g.addColorStop(0, c1);
  g.addColorStop(1, c2);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, width, height);

  // Gentle zoom on text container
  const zoom = 1 + 0.02 * Math.sin(t * 2 * Math.PI);
  ctx.save();
  ctx.translate(width / 2, height / 2);
  ctx.scale(zoom, zoom);

  // Card-like container
  const cardWidth = Math.min(900, width * 0.82);
  const cardHeight = Math.min(1200, height * 0.68);
  const radius = 36;
  ctx.fillStyle = "rgba(255,255,255,0.1)";
  roundRect(ctx, -cardWidth/2, -cardHeight/2, cardWidth, cardHeight, radius);
  ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.15)";
  ctx.lineWidth = 2;
  ctx.stroke();

  // Emoji bounce
  const emoji = scene.emoji ?? "?";
  ctx.font = "bold 120px Inter, system-ui, -apple-system, Segoe UI, Roboto";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const bounce = Math.sin(t * 4 * Math.PI) * 10;
  ctx.fillText(emoji, 0, -cardHeight/2 + 120 + bounce);

  // Text wrapping
  const maxTextWidth = cardWidth * 0.85;
  const lines = wrapText(ctx, scene.text, maxTextWidth, "bold 64px Inter, system-ui, -apple-system, Segoe UI, Roboto");

  ctx.fillStyle = "white";
  let y = -cardHeight/2 + 240;
  for (const line of lines) {
    ctx.font = line.font;
    ctx.fillText(line.text, 0, y);
    y += line.lineHeight;
  }

  // Footer tag
  ctx.font = "500 28px Inter, system-ui, -apple-system, Segoe UI, Roboto";
  ctx.fillStyle = "rgba(255,255,255,0.8)";
  ctx.fillText(`Scene ${sceneIndex+1}`, 0, cardHeight/2 - 40);

  ctx.restore();
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function wrapText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, font: string) {
  // Return an array of { text, font, lineHeight }
  const words = text.split(/\s+/);
  const lines: Array<{ text: string; font: string; lineHeight: number }> = [];
  let current = "";
  const baseFontSize = 64;
  const lineHeight = 80;
  ctx.font = font;
  for (const w of words) {
    const test = current.length ? current + " " + w : w;
    const metrics = ctx.measureText(test);
    if (metrics.width > maxWidth && current) {
      lines.push({ text: current, font, lineHeight });
      current = w;
    } else {
      current = test;
    }
  }
  if (current) lines.push({ text: current, font, lineHeight });
  // If too many lines, reduce font size slightly
  if (lines.length > 5) {
    const smallFont = "bold 56px Inter, system-ui, -apple-system, Segoe UI, Roboto";
    return lines.map(l => ({ ...l, font: smallFont, lineHeight: 70 }));
  }
  return lines;
}

function generateMusicWav(durationSec: number, sampleRate = 44100): Uint8Array {
  // Simple two-tone chill loop: kick-like thump + soft lead
  const totalSamples = Math.floor(durationSec * sampleRate);
  const numChannels = 1;
  const data = new Float32Array(totalSamples);

  for (let i = 0; i < totalSamples; i++) {
    const t = i / sampleRate;
    // 90 BPM beat: thump every ~0.666s
    const beat = Math.floor(t / (60/90));
    const beatPhase = t % (60/90);
    const thump = Math.exp(-10 * beatPhase) * Math.sin(2 * Math.PI * 60 * t) * 0.3;
    // Soft lead
    const lead = 0.12 * Math.sin(2 * Math.PI * 440 * t * (1 + 0.01*Math.sin(2*Math.PI*0.5*t)));
    // Gentle noise pad
    const noise = (Math.random()*2-1) * 0.01;
    data[i] = Math.max(-1, Math.min(1, thump + lead + noise));
  }

  // Convert to 16-bit PCM WAV
  const byteRate = sampleRate * numChannels * 2;
  const blockAlign = numChannels * 2;
  const dataSize = totalSamples * 2;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  // RIFF header
  writeString(view, 0, "RIFF");
  view.setUint32(4, 36 + dataSize, true);
  writeString(view, 8, "WAVE");
  // fmt chunk
  writeString(view, 12, "fmt ");
  view.setUint32(16, 16, true); // Subchunk1Size
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true); // BitsPerSample
  // data chunk
  writeString(view, 36, "data");
  view.setUint32(40, dataSize, true);

  // PCM data
  let offset = 44;
  for (let i = 0; i < totalSamples; i++) {
    let s = data[i];
    s = Math.max(-1, Math.min(1, s));
    view.setInt16(offset, s * 0x7fff, true);
    offset += 2;
  }

  return new Uint8Array(buffer);
}

function writeString(view: DataView, offset: number, str: string) {
  for (let i = 0; i < str.length; i++) {
    view.setUint8(offset + i, str.charCodeAt(i));
  }
}

export function useComposer() {
  const [ffmpeg, setFfmpeg] = useState<FFmpeg | null>(null);
  const [progress, setProgress] = useState<RenderProgress>({ phase: "idle" });

  const ensureFfmpeg = useCallback(async () => {
    if (ffmpeg) return ffmpeg;
    setProgress({ phase: "preparing", message: "Loading video engine..." });
    const instance = new FFmpeg();
    instance.on("log", ({ message }) => {
      // Optionally set logs
    });
    instance.on("progress", ({ progress: p }) => {
      setProgress(prev => ({ ...prev, percent: Math.round(p*100) }));
    });
    await instance.load({
      coreURL: await toBlobURL(`${FFMPEG_CORE}/ffmpeg-core.js`, "text/javascript"),
      wasmURL: await toBlobURL(`${FFMPEG_CORE}/ffmpeg-core.wasm`, "application/wasm"),
      workerURL: await toBlobURL(`${FFMPEG_CORE}/ffmpeg-core.worker.js`, "text/javascript"),
    });
    setFfmpeg(instance);
    return instance;
  }, [ffmpeg]);

  const render = useCallback(async (scenes: Scene[]) => {
    const engine = await ensureFfmpeg();
    const width = 1080, height = 1920, fps = 30;

    // Generate frames per scene
    setProgress({ phase: "rendering-frames", message: "Drawing frames...", percent: 0 });
    let frameIndex = 0;
    const totalFrames = scenes.reduce((a, s) => a + s.durationSec * fps, 0);
    const canvas = createOffscreenCanvas(width, height);
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas 2D not supported");

    let produced = 0;
    for (let si = 0; si < scenes.length; si++) {
      const scene = scenes[si];
      const sceneFrames = scene.durationSec * fps;
      for (let f = 0; f < sceneFrames; f++) {
        const t = f / sceneFrames; // 0..1
        drawSceneFrame(ctx, width, height, scene, t, si);
        const blob = await new Promise<Blob | null>(res => canvas.toBlob(res, "image/png"));
        if (!blob) throw new Error("Failed to encode frame");
        const data = new Uint8Array(await blob.arrayBuffer());
        const name = `frame_${String(frameIndex).padStart(5, "0")}.png`;
        await engine.writeFile(name, data);
        frameIndex++;
        produced++;
        if (produced % 10 === 0) setProgress({ phase: "rendering-frames", message: `Frames: ${produced}/${totalFrames}`, percent: Math.round((produced/totalFrames)*100) });
      }
    }

    // Generate background music wav
    const totalSec = scenes.reduce((a, s) => a + s.durationSec, 0);
    const wav = generateMusicWav(totalSec + 0.5);
    await engine.writeFile("music.wav", wav);

    // Encode video
    setProgress({ phase: "encoding", message: "Encoding video...", percent: 0 });

    // Create concat pattern input via image2
    const cmd = [
      "-framerate", String(fps),
      "-pattern_type", "glob",
      "-i", "frame_*.png",
      "-i", "music.wav",
      "-shortest",
      "-vf", `scale=${width}:${height}:flags=lanczos,format=yuv420p`,
      "-c:v", "libx264",
      "-preset", "veryfast",
      "-crf", "23",
      "-pix_fmt", "yuv420p",
      "-c:a", "aac",
      "-b:a", "160k",
      "-movflags", "+faststart",
      "output.mp4",
    ];

    try {
      await engine.exec(cmd);
    } catch (e) {
      // Fallback: try mpeg4 if libx264 not available
      await engine.exec([
        "-framerate", String(fps),
        "-pattern_type", "glob", "-i", "frame_*.png",
        "-i", "music.wav", "-shortest",
        "-vf", `scale=${width}:${height}:flags=lanczos,format=yuv420p`,
        "-c:v", "mpeg4", "-qscale:v", "5",
        "-c:a", "aac", "-b:a", "160k",
        "-movflags", "+faststart",
        "output.mp4",
      ]);
    }

    const data = await engine.readFile("output.mp4");
    const blob = new Blob([data as Uint8Array], { type: "video/mp4" });
    setProgress({ phase: "done", message: "Ready" });
    return blob;
  }, [ensureFfmpeg]);

  return { render, progress };
}

export function ComposerUI({ scenes, disabled }: { scenes: Scene[]; disabled?: boolean }) {
  const { render, progress } = useComposer();
  const [videoURL, setVideoURL] = useState<string | null>(null);
  const [isRendering, setIsRendering] = useState(false);

  const handleRender = useCallback(async () => {
    setIsRendering(true);
    setVideoURL(null);
    try {
      const blob = await render(scenes);
      const url = URL.createObjectURL(blob);
      setVideoURL(url);
    } catch (e: any) {
      alert(e?.message ?? "Failed to render");
    } finally {
      setIsRendering(false);
    }
  }, [render, scenes]);

  return (
    <div className="card p-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <p className="text-sm text-white/70">Step 2</p>
          <h3 className="text-lg font-semibold">Render Video</h3>
        </div>
        <button className="btn btn-primary" onClick={handleRender} disabled={disabled || isRendering}>
          {isRendering ? "Rendering..." : "Render 1080x1920 MP4"}
        </button>
      </div>

      <div className="mt-4 text-sm text-white/70">
        <p>
          {progress.phase === "encoding" && `Encoding: ${progress.percent ?? 0}%`}
          {progress.phase === "rendering-frames" && `${progress.message}`}
          {progress.phase === "preparing" && `${progress.message}`}
        </p>
      </div>

      {videoURL && (
        <div className="mt-6">
          <video src={videoURL} controls playsInline className="w-full rounded-lg border border-white/10" />
          <div className="mt-3 flex gap-3">
            <a download="short.mp4" href={videoURL} className="btn btn-secondary">Download MP4</a>
            <button className="btn btn-secondary" onClick={() => navigator.clipboard.writeText(videoURL)}>Copy URL</button>
          </div>
        </div>
      )}
    </div>
  );
}
