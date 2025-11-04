"use client";

import { useMemo, useState } from "react";
import { runAgents, type PipelineResult, type ShortStyle } from "@/components/Agents";
import { ComposerUI } from "@/components/Composer";
import clsx from "clsx";

export default function Page() {
  const [topic, setTopic] = useState("Productivity");
  const [duration, setDuration] = useState(20);
  const [style, setStyle] = useState<ShortStyle>("bold");
  const [result, setResult] = useState<PipelineResult | null>(null);

  const canGenerate = topic.trim().length >= 3;

  const handleGenerate = () => {
    const res = runAgents(topic, duration, style);
    setResult(res);
  };

  return (
    <main className="container py-10">
      <header className="mb-8">
        <h1 className="text-3xl font-bold tracking-tight">Agentic Shorts Studio</h1>
        <p className="text-white/70">Create YouTube Shorts using in-browser agents and ffmpeg.wasm ? no server required.</p>
      </header>

      <section className="grid grid-cols-1 gap-6 md:grid-cols-2">
        <div className="card p-6 space-y-4">
          <div>
            <label className="text-sm text-white/70">Topic</label>
            <input className="input mt-1" value={topic} onChange={e => setTopic(e.target.value)} placeholder="e.g., Learning Python, Fitness, Marketing hooks" />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="text-sm text-white/70">Target Duration (sec)</label>
              <input type="number" className="input mt-1" min={12} max={60} value={duration} onChange={e => setDuration(Number(e.target.value))} />
            </div>
            <div>
              <label className="text-sm text-white/70">Style</label>
              <div className="mt-1 flex gap-2">
                {(["bold","minimal","playful"] as ShortStyle[]).map(s => (
                  <button key={s} className={clsx("btn", s===style ? "btn-primary" : "btn-secondary") } onClick={() => setStyle(s)}>
                    {s}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="flex gap-3">
            <button className="btn btn-primary" onClick={handleGenerate} disabled={!canGenerate}>Run Agents</button>
            {result && <button className="btn btn-secondary" onClick={() => setResult(null)}>Reset</button>}
          </div>

          {result && (
            <div className="mt-4">
              <p className="text-sm text-white/70">Step 1</p>
              <h3 className="text-lg font-semibold">Storyboard & Script</h3>
              <div className="mt-3 space-y-2">
                <div className="rounded-lg border border-white/10 bg-white/5 p-3">
                  <div className="text-sm font-semibold">{result.title}</div>
                  <div className="text-xs text-white/70">Total: {result.durationTotalSec}s</div>
                </div>
                {result.scenes.map((s, i) => (
                  <div key={s.id} className="rounded-lg border border-white/10 bg-white/5 p-3">
                    <div className="text-sm font-medium">Scene {i+1} ? {s.durationSec}s</div>
                    <div className="text-white/80">{s.emoji} {s.text}</div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="space-y-6">
          {result ? (
            <ComposerUI scenes={result.scenes} />
          ) : (
            <div className="card p-6 text-white/70">
              <p>Generate a storyboard first to render the video.</p>
            </div>
          )}

          <div className="card p-6">
            <p className="text-sm text-white/70">Notes</p>
            <ul className="mt-2 list-disc pl-6 text-white/80">
              <li>All generation runs locally in your browser.</li>
              <li>Rendering may take 20-60 seconds depending on duration.</li>
              <li>Download MP4 and upload as a YouTube Short.</li>
            </ul>
          </div>
        </div>
      </section>
    </main>
  );
}
