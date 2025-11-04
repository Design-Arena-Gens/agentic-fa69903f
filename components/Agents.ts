export type ShortStyle = "bold" | "minimal" | "playful";

export type Scene = {
  id: string;
  text: string;
  durationSec: number;
  emoji?: string;
  bgGradient?: [string, string];
};

export type PipelineResult = {
  title: string;
  hook: string;
  cta: string;
  scenes: Scene[];
  durationTotalSec: number;
};

function pick<T>(arr: T[]): T { return arr[Math.floor(Math.random() * arr.length)]; }

function clamp(n: number, min: number, max: number) { return Math.max(min, Math.min(max, n)); }

export function runAgents(topic: string, targetDurationSec: number, style: ShortStyle): PipelineResult {
  const sanitized = topic.trim();
  const baseEmoji = {
    bold: ["??", "?", "??", "??", "??"],
    minimal: ["??", "?", "?", "??", "??"],
    playful: ["??", "??", "??", "??", "??"],
  }[style];

  const gradients: Array<[string,string]> = [
    ["#22d3ee", "#a78bfa"],
    ["#34d399", "#60a5fa"],
    ["#f472b6", "#f59e0b"],
    ["#f97316", "#ef4444"],
    ["#10b981", "#14b8a6"],
  ];

  const duration = clamp(targetDurationSec, 12, 60);

  const hookTemplates = [
    `The fastest way to get better at ${sanitized} in 30 seconds` ,
    `${sanitized} myths that are slowing you down`,
    `3 tiny ${sanitized} habits with huge impact`,
    `${sanitized}: one pro tip you?ll wish you knew sooner`,
    `Stop doing this in ${sanitized} (do this instead)`
  ];
  const hook = pick(hookTemplates);

  const bullets = [
    `Focus on one micro-skill daily`,
    `Use a simple repeatable template`,
    `Track wins, not time spent`,
    `Batch small reps into a streak`,
    `Steal constraints from pros and practice`,
    `Keep friction near zero with a checklist`,
  ];

  const stepsCount = 3;
  const perScene = Math.floor(duration / (stepsCount + 2));

  const scenes: Scene[] = [];
  scenes.push({ id: "s1", text: hook, durationSec: perScene, emoji: pick(baseEmoji), bgGradient: pick(gradients) });

  for (let i = 0; i < stepsCount; i++) {
    scenes.push({ id: `s${i+2}`, text: bullets[(i + Math.floor(Math.random()*2)) % bullets.length].replace("${sanitized}", sanitized), durationSec: perScene, emoji: pick(baseEmoji), bgGradient: pick(gradients) });
  }

  const ctaTemplates = [
    `Comment \"${sanitized}\" and I?ll DM the checklist`,
    `Save this and do it today`,
    `Follow for more ${sanitized} micro-wins`,
    `Try this for 7 days ? then tell me`,
  ];
  const cta = pick(ctaTemplates);
  scenes.push({ id: `s-last`, text: cta, durationSec: Math.max(3, perScene - 1), emoji: pick(baseEmoji), bgGradient: pick(gradients) });

  const durationTotalSec = scenes.reduce((a,s) => a + s.durationSec, 0);
  const title = `${sanitized} in ${durationTotalSec}s`;

  return { title, hook, cta, scenes, durationTotalSec };
}
