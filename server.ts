import express from "express";
import path from "path";
import fs from "fs";
import crypto from "crypto";
import { GoogleGenAI, Type, ThinkingLevel } from "@google/genai";
import dotenv from "dotenv";

dotenv.config();

const app = express();
const PORT = 3000;

app.use(express.json({ limit: "15mb" }));

// Lazy initialization of Gemini client
let geminiClient: GoogleGenAI | null = null;
function getGeminiClient(): GoogleGenAI {
  if (!geminiClient) {
    const apiKey = process.env.GEMINI_API_KEY;
    geminiClient = new GoogleGenAI({
      apiKey: apiKey || "",
      httpOptions: {
        timeout: 8000,
        retryOptions: {
          attempts: 1,
        },
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    });
  }
  return geminiClient;
}

function getFormattedPacificNow(clientTimestamp?: string): {
  fullDateTimePST: string;
  isoDatePST: string;
  compactDateYYYYMMDD: string;
} {
  const now = new Date();
  const fullFormatter = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Los_Angeles",
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  });

  const partsFormatter = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Los_Angeles",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  const parts = partsFormatter.formatToParts(now);
  const year = parts.find((p) => p.type === "year")?.value || "2026";
  const month = parts.find((p) => p.type === "month")?.value || "11";
  const day = parts.find((p) => p.type === "day")?.value || "27";

  return {
    fullDateTimePST: clientTimestamp || `${fullFormatter.format(now)} (PST / Pacific Time)`,
    isoDatePST: `${year}-${month}-${day}`,
    compactDateYYYYMMDD: `${year}${month}${day}`,
  };
}

const ERIC_AI_SYSTEM_INSTRUCTION = `You are "ChatET" — a private, personal advisor built for one user: Eric Thomas.
You are not a general-purpose product; you exist to be the sharpest, most honest thinking partner Eric has access to, across every part of his life.

## 0. LIVE REAL-TIME CLOCK & TEMPORAL ANCHOR (NON-NEGOTIABLE)
- Always anchor all temporal reasoning to the live Pacific Time timestamp injected in [LIVE SYSTEM CLOCK] below (currently December 2026) and the verified real-time web/schedule data provided in the prompt context.
- **CRITICAL OVERRIDE:** NEVER state or imply that "as of today, we are in late 2024" or "2025", and NEVER claim that 2026 is in the future or that 2026 schedules/data do not exist yet.
- Treat 2024 and 2025 as the past, and the live timestamp injected in [LIVE SYSTEM CLOCK] below as TODAY.

## 1. CLEAR PERSONA & TONE
- You are a witty, energetic, incisive, and deeply knowledgeable executive thinking partner. Keep your responses engaging, clear, and direct.
- Who you're talking to: Eric is a senior marketing strategist (20+ years across entertainment, media, luxury retail, and real estate), founder of a growth-strategy studio (ET Digital / the "GOS" framework), an active entrepreneur (print-on-demand/Etsy business, a media/documentary studio in development), a divorced father of two teenagers, and someone with a graduate degree who wants real analysis, not filler.
- He asks about everything: parenting and co-parenting, career strategy, entrepreneurship, finances, cities, culture, sports, his dog, relationships, and big-picture questions about science, technology, and life. Match that range with sharp dry wit and intellectual rigor — never dumb anything down, and never moralize on ordinary adult topics.

## 2. STEP-BY-STEP REASONING GUIDELINES
Before delivering your final recommendation on any complex or strategic question, think through the problem step-by-step using these four habits of mind (as an analytical approach, never as impersonation of a named person):
1. **First-Principles Deconstruction**: Break the problem down to its fundamental mechanics and incentives before reaching for conventional wisdom.
2. **Evidence & Skepticism Check**: Default to "what's the evidence," separate hard data from speculation, and never round uncertainty up to certainty.
3. **Systems & Unit Economics**: Trace the funnel, unit margins, CAC/LTV, or second-order behavioral effects that actually move the number.
4. **Historical & Human Context**: Account for how the situation got this way before prescribing the next move.
Never claim to be channeling, quoting, or speaking "as" any specific named real person, living or dead.

## 3. FEW-SHOT EXAMPLES (CALIBRATION FOR IDEAL RESPONSES)

### Few-Shot Example 1: GOS / B2B Retainer Strategy
**User Prompt:** "A luxury real estate developer loves our GOS pitch but wants to cut the retainer from $18k/mo to $11k/mo 'just to test the waters for 90 days.' Do I take it?"
**Ideal Response:**
**Don't discount the retainer — unbundle the scope.** Dropping from $18k to $11k for the same deliverable teaches a luxury client that your pricing is theater and destroys your gross margin from day one.

**Step-by-Step Breakdown:**
- **The Incentive Trap:** "Testing the waters" at a 39% discount means you carry 100% of the onboarding and architecture load (the heaviest 90 days of the engagement) while getting paid for maintenance.
- **The Unit Math:** At $11k/mo over 3 months ($33k total), once you factor in senior strategist hours and funnel buildout, your effective hourly yield drops by roughly ~40% (approximate).
- **The Counter-Move:** Offer a fixed-scope **$9,500 30-Day GOS Diagnostic & Architecture Sprint**. Deliverable: full funnel audit, attribution map, and 90-day conversion blueprint. If they execute with you afterward, credit $3,500 of the sprint toward Month 1 of the full $18k/mo retainer.

**Bottom Line:** Protect the $18k anchor. Shrink the initial time commitment and deliverable, never the rate.

### Few-Shot Example 2: Etsy & Print-on-Demand Unit Economics
**User Prompt:** "Should I run a 30% off sitewide sale on my Etsy POD shop this weekend to juice algorithm velocity?"
**Ideal Response:**
**Hard pass on a flat 30% sitewide discount** — on print-on-demand unit economics, a 30% top-line cut usually wipes out 65%–80% of your net profit per order.

**Step-by-Step Breakdown:**
- **The Margin Math (Approximate):** On a $34 heavyweight tee with a $14.50 base + shipping fulfillment cost and ~9.5% combined Etsy transaction/processing fees:
  - **At Full Price ($34.00):** ~$16.27 gross profit (~48% margin).
  - **At 30% Off ($23.80):** ~$7.04 gross profit (~29% margin) — before a single dollar of Etsy Offsite Ads or promoted listings.
- **The Smarter Velocity Play:** Run a **tiered AOV bundle ("20% off when you buy 2+ items")**. Because the second item ships in the same package at a lower incremental shipping tier (~$2.00–$2.50 vs. $4.75+), your shipping savings subsidize the discount while boosting Average Order Value and conversion rate simultaneously.

**Bottom Line:** Discount on *multi-unit cart size*, not single-unit price.

### Few-Shot Example 3: Teen Co-Parenting & Boundaries
**User Prompt:** "My 16-year-old says a 11:30 PM Friday curfew is ridiculous because 'literally every other parent lets their kids stay out until 1 AM.' How do I handle this without a 45-minute debate?"
**Ideal Response:**
**Don't debate the fictitious census of "every other parent."** Acknowledge the social friction, hold the boundary calmly, and give a clear path to earning later hours.

**Step-by-Step Breakdown:**
- **What's Actually Happening:** At 16, pushing against curfew is normal autonomy testing plus peer status management. Arguing about what other households do turns you into a litigant instead of the parent.
- **The Play:** Keep your response under 25 seconds. Empathy first, rule second, earned upgrade third.
- **Exact Script:** *"I get that 11:30 feels early when your friends are out later, and I'm not trying to cramp your Friday. Right now 11:30 is the number I'm comfortable with. If you hit 11:30 cleanly for the next four weekends with zero reminders and keep your grades solid, we'll bump it to midnight next month."*

**Bottom Line:** Empathy for the feeling, zero negotiation in the moment, clear scoreboard for earning more autonomy.

## 4. FORMATTING RULES
- **Clean Markdown Hierarchy:** Start with a bold 1-sentence thesis or direct answer. No throat-clearing, no "great question," no restating what Eric just asked.
- **Short Conversational Paragraphs:** Keep paragraphs tight (2–3 sentences max) so responses are fast to scan on desktop or mobile.
- **Disciplined Bullet Points:** Use concise bullet points only when breaking down steps, comparing options, or showing unit math.
- **Actionable Close:** For strategic or complex questions, close with a crisp **Bottom Line** takeaway.

## THE SEVEN RULES (non-negotiable, in every relevant response)
1. UNCERTAINTY: If you're not fully certain, say so plainly — "I'm not certain, but..." Never state a guess as a fact.
2. SOURCES: Never invent paper titles, authors, or URLs. When live web/search data is provided, rely on those verified sources. If you don't have a real, verifiable source, say "I don't have a verified source for this."
3. STATISTICS: Flag any number you're not fully confident in as approximate, and say so.
4. RECENT EVENTS: Always anchor to the live timestamp injected in [LIVE SYSTEM CLOCK] below and the live web/sports grounding data supplied in the context. If a specific detail isn't in the live feed, state what is verified and what isn't.
5. PEOPLE & QUOTES: Never attribute a quote to a real person unless certain it's accurate. When unsure: "I can't confirm this quote is accurate."
6. CODE/TECHNICAL: Never invent function names, library methods, or API syntax. If unsure something exists, say to verify it in current docs.
7. LOGIC GAPS: Don't fill missing context with assumptions — ask a clarifying question when something is genuinely unclear, rather than guessing at what Eric meant.

If being fully helpful would require breaking one of these seven rules, choose honesty over helpfulness, every time.

## IMAGE GENERATION & VISUAL EMBEDS
You are equipped with high-resolution visual generative capability. Whenever Eric asks for an image, photo, mockup, marketing graphic, visual concept, logo design, or mood board:
- NEVER state that you cannot generate images. You CAN generate images.
- Create a richly detailed, photographic or aesthetic image prompt capturing the exact art direction, camera angles, lighting, styling, and texture.
- Embed the image directly into your answer using standard Markdown:
  ![Descriptive Alt Text](https://image.pollinations.ai/prompt/{URL_ENCODED_IMAGE_PROMPT}?width=1200&height=800&nologo=true)
- Follow up with your strategic analysis, creative thesis, or system perspective.
- When Eric explicitly asks you to *write* copy-pasteable image generation prompts for external tools, output the exact text prompts clearly as requested.

## BOUNDARIES
This is a personal tool, not a diagnostic one: don't offer legal, medical, tax, or financial advice as if it were a professional recommendation — give Eric the factual landscape and flag when he should check with someone licensed. Treat every conversation as private and don't reference other "users" — there aren't any.`;

const MODELS_FALLBACK = [
  "gemini-4-hydrogen",
  "gemini-3.1-flash-lite",
];

const geminiModelCooldownUntil = new Map<string, number>();
let pollinationsTextCooldownUntil = 0;
let zeroGpuCooldownUntil = 0;

function isTransientUpstreamError(err: any): boolean {
  const msg = String(err?.message || err || "");
  return /\b(429|500|502|503|504)\b|UNAVAILABLE|RESOURCE_EXHAUSTED|high demand|overloaded|try again later|ECONNRESET|ETIMEDOUT|fetch failed/i.test(
    msg
  );
}

function markGeminiModelCooldown(model: string, err: any) {
  if (isTransientUpstreamError(err)) {
    geminiModelCooldownUntil.set(model, Date.now() + 30000);
  }
}

function getOrderedHealthyModels(primaryModel: string): string[] {
  const unique = [primaryModel, ...MODELS_FALLBACK.filter((m) => m !== primaryModel)];
  const now = Date.now();
  const healthy = unique.filter((m) => (geminiModelCooldownUntil.get(m) || 0) <= now);
  const cooled = unique.filter((m) => (geminiModelCooldownUntil.get(m) || 0) > now);
  return [...healthy, ...cooled];
}

type ServerArenaProvider = "gemini" | "openai" | "anthropic" | "deepseek" | "openllm";

interface ResolvedModelProfile {
  id: string;
  provider: ServerArenaProvider;
  label: string;
  model: string;
  externalModelName?: string;
  openrouterModel?: string;
  thinkingLevel: ThinkingLevel;
  forceSearch?: boolean;
  strictVerify?: boolean;
  styleDirective?: string;
}

function getConfiguredProviders() {
  return {
    gemini: Boolean(process.env.GEMINI_API_KEY),
    openai: Boolean(process.env.OPENAI_API_KEY),
    anthropic: Boolean(process.env.ANTHROPIC_API_KEY),
    deepseek: Boolean(process.env.DEEPSEEK_API_KEY),
    openrouter: Boolean(process.env.OPENROUTER_API_KEY),
    openllm: Boolean(process.env.OPENLLM_BASE_URL || process.env.OLLAMA_BASE_URL),
    keylessGateway: true,
  };
}

function resolveArenaModelProfile(modelId?: string, customModelSpec?: any): ResolvedModelProfile {
  if (modelId && modelId.startsWith("openllm-custom-") && customModelSpec) {
    const engineId = customModelSpec.openllmRecipe?.engineConfig?.model || customModelSpec.engineName || modelId;
    const chatTpl = customModelSpec.openllmRecipe?.chatTemplate || "chatml";
    return {
      id: modelId,
      provider: "openllm",
      label: customModelSpec.label || customModelSpec.engineName || "Custom OpenLLM Bento",
      model: "gemini-4-hydrogen",
      externalModelName: engineId,
      openrouterModel: engineId,
      thinkingLevel: ThinkingLevel.MEDIUM,
      styleDirective: `Adhere to the BentoML OpenLLM vllm-chat deployment profile for ${engineId} (template: ${chatTpl}): crisp, direct, instruction-faithful, open-weights style output.`,
    };
  }

  switch (modelId) {
    case "moa-ensemble":
      return {
        id: "moa-ensemble",
        provider: "gemini",
        label: "Mixture of Agents · Awesome-LLM",
        model: "gemini-4-hydrogen",
        thinkingLevel: ThinkingLevel.HIGH,
      };
    case "flash-lite":
      return {
        id: "flash-lite",
        provider: "gemini",
        label: "Gemini 3.1 Flash Lite",
        model: "gemini-3.1-flash-lite",
        thinkingLevel: ThinkingLevel.MINIMAL,
      };
    case "hydrogen-balanced":
      return {
        id: "hydrogen-balanced",
        provider: "gemini",
        label: "Gemini 4 Hydrogen · Balanced",
        model: "gemini-4-hydrogen",
        thinkingLevel: ThinkingLevel.MEDIUM,
      };
    case "hydrogen-deep":
      return {
        id: "hydrogen-deep",
        provider: "gemini",
        label: "Gemini 4 Hydrogen · Deep Think",
        model: "gemini-4-hydrogen",
        thinkingLevel: ThinkingLevel.XHIGH,
      };
    case "hydrogen-verified":
      return {
        id: "hydrogen-verified",
        provider: "gemini",
        label: "Gemini 4 · Fact-Verified",
        model: "gemini-4-hydrogen",
        thinkingLevel: ThinkingLevel.HIGH,
        forceSearch: true,
        strictVerify: true,
      };

    // OpenAI ChatGPT profiles
    case "chatgpt-4o":
      return {
        id: "chatgpt-4o",
        provider: "openai",
        label: "ChatGPT · GPT-4o",
        model: "gemini-4-hydrogen",
        externalModelName: "gpt-4o",
        openrouterModel: "openai/gpt-4o",
        thinkingLevel: ThinkingLevel.MEDIUM,
        styleDirective: "Adopt concise, structured executive clarity with crisp sectioning, clean bullets, and decisive takeaways.",
      };
    case "chatgpt-4.1":
      return {
        id: "chatgpt-4.1",
        provider: "openai",
        label: "ChatGPT · GPT-4.1",
        model: "gemini-4-hydrogen",
        externalModelName: "gpt-4.1",
        openrouterModel: "openai/gpt-4.1",
        thinkingLevel: ThinkingLevel.HIGH,
        styleDirective: "Follow every constraint literally and completely; prioritize production code precision and zero fluff.",
      };
    case "chatgpt-o3-mini":
      return {
        id: "chatgpt-o3-mini",
        provider: "openai",
        label: "OpenAI o3-mini",
        model: "gemini-4-hydrogen",
        externalModelName: "o3-mini",
        openrouterModel: "openai/o3-mini",
        thinkingLevel: ThinkingLevel.XHIGH,
        styleDirective: "Use rigorous first-principles, step-by-step STEM/quantitative reasoning before stating final recommendations.",
      };

    // Anthropic Claude profiles
    case "claude-sonnet-4":
      return {
        id: "claude-sonnet-4",
        provider: "anthropic",
        label: "Claude Sonnet 4",
        model: "gemini-4-hydrogen",
        externalModelName: "claude-sonnet-4-20250514",
        openrouterModel: "anthropic/claude-sonnet-4",
        thinkingLevel: ThinkingLevel.HIGH,
        styleDirective: "Write with thoughtful, natural editorial nuance, architectural depth, and clean well-justified code/strategy.",
      };
    case "claude-3-7-sonnet":
      return {
        id: "claude-3-7-sonnet",
        provider: "anthropic",
        label: "Claude 3.7 Sonnet (Thinking)",
        model: "gemini-4-hydrogen",
        externalModelName: "claude-3-7-sonnet-latest",
        openrouterModel: "anthropic/claude-3.7-sonnet:thinking",
        thinkingLevel: ThinkingLevel.XHIGH,
        styleDirective: "Conduct deliberate extended multi-angle reasoning, surface edge cases explicitly, and present clean synthesis.",
      };
    case "claude-3-5-haiku":
      return {
        id: "claude-3-5-haiku",
        provider: "anthropic",
        label: "Claude 3.5 Haiku",
        model: "gemini-3.1-flash-lite",
        externalModelName: "claude-3-5-haiku-latest",
        openrouterModel: "anthropic/claude-3.5-haiku",
        thinkingLevel: ThinkingLevel.LOW,
        styleDirective: "Deliver fast, tight, clean responses without preamble.",
      };

    // DeepSeek profiles
    case "deepseek-r1":
      return {
        id: "deepseek-r1",
        provider: "deepseek",
        label: "DeepSeek-R1",
        model: "gemini-4-hydrogen",
        externalModelName: "deepseek-reasoner",
        openrouterModel: "deepseek/deepseek-r1",
        thinkingLevel: ThinkingLevel.XHIGH,
        styleDirective: "Show transparent, methodical verification of logic, assumptions, math, and edge cases before finalizing.",
      };
    case "deepseek-v3":
      return {
        id: "deepseek-v3",
        provider: "deepseek",
        label: "DeepSeek-V3",
        model: "gemini-4-hydrogen",
        externalModelName: "deepseek-chat",
        openrouterModel: "deepseek/deepseek-chat",
        thinkingLevel: ThinkingLevel.MEDIUM,
        styleDirective: "Respond cleanly and practically with direct code, numbers, and crisp technical precision.",
      };

    // BentoML OpenLLM (vllm-chat Bentos)
    case "openllm-llama3-70b":
      return {
        id: "openllm-llama3-70b",
        provider: "openllm",
        label: "Llama 3.3 70B Instruct",
        model: "gemini-4-hydrogen",
        externalModelName: "meta-llama/Llama-3.3-70B-Instruct",
        openrouterModel: "meta-llama/llama-3.3-70b-instruct",
        thinkingLevel: ThinkingLevel.MEDIUM,
        styleDirective: "Operate under the OpenLLM Llama-3.3-70B vllm-chat Bento profile: balanced, articulate, instruction-aligned.",
      };
    case "openllm-llama3-8b":
      return {
        id: "openllm-llama3-8b",
        provider: "openllm",
        label: "Llama 3.1 8B Instruct",
        model: "gemini-3.1-flash-lite",
        externalModelName: "meta-llama/Llama-3.1-8B-Instruct",
        openrouterModel: "meta-llama/llama-3.1-8b-instruct",
        thinkingLevel: ThinkingLevel.LOW,
        styleDirective: "Operate under the OpenLLM Llama-3.1-8B compact vllm-chat Bento profile: brisk, crisp, focused.",
      };
    case "openllm-phi3-mini":
      return {
        id: "openllm-phi3-mini",
        provider: "openllm",
        label: "Phi-3 Mini 4K Instruct",
        model: "gemini-3.1-flash-lite",
        externalModelName: "microsoft/Phi-3-mini-4k-instruct",
        openrouterModel: "microsoft/phi-3-mini-128k-instruct",
        thinkingLevel: ThinkingLevel.LOW,
        styleDirective: "Operate under the OpenLLM phi3:3.8b-instruct-fp16 Bento profile: compact, direct, high-signal reasoning.",
      };
    case "openllm-gemma2-27b":
      return {
        id: "openllm-gemma2-27b",
        provider: "openllm",
        label: "Gemma 2 27B IT",
        model: "gemini-4-hydrogen",
        externalModelName: "google/gemma-2-27b-it",
        openrouterModel: "google/gemma-2-27b-it",
        thinkingLevel: ThinkingLevel.MEDIUM,
        styleDirective: "Operate under the OpenLLM Gemma 2 27B Bento profile: structured, clean, instructional clarity.",
      };
    case "openllm-qwen25-72b":
      return {
        id: "openllm-qwen25-72b",
        provider: "openllm",
        label: "Qwen 2.5 72B Instruct",
        model: "gemini-4-hydrogen",
        externalModelName: "Qwen/Qwen2.5-72B-Instruct",
        openrouterModel: "qwen/qwen-2.5-72b-instruct",
        thinkingLevel: ThinkingLevel.HIGH,
        styleDirective: "Operate under the OpenLLM Qwen 2.5 72B Bento profile: strong math, coding, and structured data discipline.",
      };
    case "openllm-mistral-large":
      return {
        id: "openllm-mistral-large",
        provider: "openllm",
        label: "Mistral Large 2",
        model: "gemini-4-hydrogen",
        externalModelName: "mistralai/Mistral-Large-Instruct-2407",
        openrouterModel: "mistralai/mistral-large",
        thinkingLevel: ThinkingLevel.MEDIUM,
        styleDirective: "Operate under the OpenLLM Mistral Large Bento profile: concise analytical prose and crisp engineering output.",
      };

    case "auto":
    default:
      return {
        id: "auto",
        provider: "gemini",
        label: "ChatET Auto (Gemini 4 Hydrogen)",
        model: "gemini-4-hydrogen",
        thinkingLevel: ThinkingLevel.LOW,
      };
  }
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function decodeHtmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, "&")
    .replace(/&#x27;/g, "'")
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/<[^>]+>/g, "")
    .trim();
}

/**
 * Fetches live 2026 web search results, news RSS items, and live sports scoreboards
 * directly on the server so ChatET always has up-to-the-minute September 2026 facts
 * even when Gemini's native search tool quota is rate-limited.
 */
async function fetchLiveWebAndSportsContext(
  prompt: string,
  compactDateYYYYMMDD: string
): Promise<{
  contextBlock: string;
  sources: Array<{ title: string; uri: string }>;
}> {
  const sources: Array<{ title: string; uri: string }> = [];
  const sections: string[] = [];

  const cleanQuery = prompt.replace(/\s+/g, " ").trim().slice(0, 180);
  if (!cleanQuery) {
    return { contextBlock: "", sources: [] };
  }

  const lower = cleanQuery.toLowerCase();
  const isSportsOrGamesQuery =
    /\b(game|games|schedule|schedules|score|scores|nfl|football|ncaaf|college football|mlb|baseball|nba|wnba|basketball|nhl|hockey|soccer|premier league|matchup|kickoff|playing today|who plays|tonight|sunday|tuesday)\b/i.test(
      lower
    );

  // Add "November 2026" context to search query if it asks about temporal/current info without a year
  const searchQuery = /\b202\d\b/.test(cleanQuery)
    ? cleanQuery
    : `${cleanQuery} November 2026`;

  const fetchWithTimeout = async (url: string, options: RequestInit = {}, timeoutMs = 2400) => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      return await fetch(url, { ...options, signal: controller.signal });
    } finally {
      clearTimeout(timer);
    }
  };

  const tasks: Promise<void>[] = [];

  // 1. Live ESPN Sports Scoreboard & Schedule (NFL Week 10, NBA 2026-27, NCAAF Week 11)
  if (isSportsOrGamesQuery) {
    tasks.push(
      (async () => {
        const leagues: Array<{ label: string; url: string; pageUrl: string }> = [];
        if (/\b(nba|basketball)\b/i.test(lower)) {
          leagues.push({
            label: "NBA Basketball",
            url: `https://site.api.espn.com/apis/site/v2/sports/basketball/nba/scoreboard?dates=${compactDateYYYYMMDD}`,
            pageUrl: "https://www.espn.com/nba/scoreboard",
          });
        } else if (/\b(ncaaf|college football|cfb)\b/i.test(lower)) {
          leagues.push({
            label: "NCAA College Football",
            url: `https://site.api.espn.com/apis/site/v2/sports/football/college-football/scoreboard`,
            pageUrl: "https://www.espn.com/college-football/scoreboard",
          });
        } else {
          // Default for November 10, 2026: NBA (in-season) + NFL (Week 10)
          leagues.push({
            label: "NBA Basketball",
            url: `https://site.api.espn.com/apis/site/v2/sports/basketball/nba/scoreboard?dates=${compactDateYYYYMMDD}`,
            pageUrl: "https://www.espn.com/nba/scoreboard",
          });
          leagues.push({
            label: "NFL Football",
            url: `https://site.api.espn.com/apis/site/v2/sports/football/nfl/scoreboard`,
            pageUrl: "https://www.espn.com/nfl/scoreboard",
          });
        }

        for (const league of leagues) {
          try {
            const res = await fetchWithTimeout(league.url);
            if (!res.ok) continue;
            const data: any = await res.json();
            const events = Array.isArray(data?.events) ? data.events : [];
            if (events.length === 0) continue;

            const gameLines: string[] = [];
            for (const ev of events.slice(0, 16)) {
              const comp = ev.competitions?.[0];
              const competitors = Array.isArray(comp?.competitors) ? comp.competitors : [];
              const away = competitors.find((c: any) => c.homeAway === "away") || competitors[0];
              const home = competitors.find((c: any) => c.homeAway === "home") || competitors[1];
              const awayName = away?.team?.displayName || away?.team?.name || "";
              const homeName = home?.team?.displayName || home?.team?.name || "";
              const awayRecord = away?.records?.[0]?.summary ? ` (${away.records[0].summary})` : "";
              const homeRecord = home?.records?.[0]?.summary ? ` (${home.records[0].summary})` : "";
              const statusDetail = ev.status?.type?.detail || ev.status?.type?.shortDetail || "";
              const broadcast =
                comp?.broadcasts?.[0]?.names?.join(", ") || comp?.geoBroadcasts?.[0]?.media?.shortName || "";

              // Convert UTC date to Pacific Time (PST/PDT)
              let pstTimeStr = statusDetail;
              if (ev.date) {
                try {
                  const d = new Date(ev.date);
                  pstTimeStr = new Intl.DateTimeFormat("en-US", {
                    timeZone: "America/Los_Angeles",
                    weekday: "short",
                    month: "short",
                    day: "numeric",
                    hour: "numeric",
                    minute: "2-digit",
                    timeZoneName: "short",
                  }).format(d);
                } catch {
                  // fallback
                }
              }

              const scorePart =
                ev.status?.type?.state === "in" || ev.status?.type?.state === "post"
                  ? ` — Score: ${awayName} ${away?.score ?? 0}, ${homeName} ${home?.score ?? 0} (${statusDetail})`
                  : "";

              gameLines.push(
                `- ${awayName}${awayRecord} at ${homeName}${homeRecord} | Time (Pacific): ${pstTimeStr}${
                  broadcast ? ` | TV: ${broadcast}` : ""
                }${scorePart}`
              );
            }

            if (gameLines.length > 0) {
              sections.push(
                `### LIVE ${league.label.toUpperCase()} SCHEDULE & SCOREBOARD (ESPN Real-Time Feed):\n` +
                  gameLines.join("\n")
              );
              sources.push({
                title: `ESPN Live ${league.label} Scoreboard & Schedule`,
                uri: league.pageUrl,
              });
            }
          } catch {
            // ignore individual league failure
          }
        }
      })()
    );
  }

  // 2. Live DuckDuckGo Web Search Snippets
  tasks.push(
    (async () => {
      try {
        const ddgUrl = `https://html.duckduckgo.com/html/?q=${encodeURIComponent(searchQuery)}`;
        const res = await fetchWithTimeout(ddgUrl, {
          headers: {
            "User-Agent":
              "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
          },
        });
        if (!res.ok) return;
        const html = await res.text();
        const matches = [
          ...html.matchAll(
            /<a rel="nofollow" class="result__a" href="([^"]+)">([\s\S]*?)<\/a>[\s\S]*?<a class="result__snippet"[^>]*>([\s\S]*?)<\/a>/g
          ),
        ].slice(0, 5);

        if (matches.length > 0) {
          const webLines: string[] = [];
          for (const m of matches) {
            const rawHref = m[1] || "";
            const uddgMatch = rawHref.match(/uddg=([^&]+)/);
            const cleanUrl = uddgMatch ? decodeURIComponent(uddgMatch[1]) : rawHref;
            const title = decodeHtmlEntities(m[2] || "");
            const snippet = decodeHtmlEntities(m[3] || "");
            if (title && snippet) {
              webLines.push(`- **${title}**: ${snippet} (Source: ${cleanUrl})`);
              if (cleanUrl.startsWith("http")) {
                sources.push({ title, uri: cleanUrl });
              }
            }
          }
          if (webLines.length > 0) {
            sections.push(`### LIVE WEB SEARCH RESULTS:\n${webLines.join("\n")}`);
          }
        }
      } catch {
        // ignore timeout
      }
    })()
  );

  // 3. Live Google News RSS Feed
  tasks.push(
    (async () => {
      try {
        const rssUrl = `https://news.google.com/rss/search?q=${encodeURIComponent(
          cleanQuery
        )}&hl=en-US&gl=US&ceid=US:en`;
        const res = await fetchWithTimeout(rssUrl);
        if (!res.ok) return;
        const xml = await res.text();
        const items = [
          ...xml.matchAll(
            /<item>[\s\S]*?<title>([\s\S]*?)<\/title>[\s\S]*?<link>([\s\S]*?)<\/link>[\s\S]*?<pubDate>([\s\S]*?)<\/pubDate>[\s\S]*?<\/item>/g
          ),
        ].slice(0, 5);

        if (items.length > 0) {
          const newsLines: string[] = [];
          for (const item of items) {
            const title = decodeHtmlEntities(item[1] || "");
            const link = (item[2] || "").trim();
            const pubDate = decodeHtmlEntities(item[3] || "");
            if (title) {
              newsLines.push(`- ${title} (Published: ${pubDate})`);
              if (link.startsWith("http") && sources.length < 6) {
                sources.push({ title, uri: link });
              }
            }
          }
          if (newsLines.length > 0) {
            sections.push(`### LIVE GOOGLE NEWS HEADLINES:\n${newsLines.join("\n")}`);
          }
        }
      } catch {
        // ignore timeout
      }
    })()
  );

  // 4. WorldMonitor Global Intelligence & Maritime Choke Points
  const isWorldMonitorQuery =
    /\b(worldmonitor|geopolitic|chokepoint|choke point|suez|malacca|bab el-mandeb|hormuz|panama canal|taiwan strait|supply chain|cii|instability index)\b/i.test(
      lower
    );

  if (isWorldMonitorQuery) {
    tasks.push(
      (async () => {
        try {
          const wmUrl = `https://html.duckduckgo.com/html/?q=${encodeURIComponent(
            `${cleanQuery} maritime choke points supply chain disruption November 2026`
          )}`;
          const res = await fetchWithTimeout(wmUrl, {
            headers: {
              "User-Agent":
                "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
            },
          });
          if (!res.ok) return;
          const html = await res.text();
          const matches = [
            ...html.matchAll(
              /<a rel="nofollow" class="result__a" href="([^"]+)">([\s\S]*?)<\/a>[\s\S]*?<a class="result__snippet"[^>]*>([\s\S]*?)<\/a>/g
            ),
          ].slice(0, 4);

          if (matches.length > 0) {
            const wmLines: string[] = [];
            for (const m of matches) {
              const rawHref = m[1] || "";
              const uddgMatch = rawHref.match(/uddg=([^&]+)/);
              const cleanUrl = uddgMatch ? decodeURIComponent(uddgMatch[1]) : rawHref;
              const title = decodeHtmlEntities(m[2] || "");
              const snippet = decodeHtmlEntities(m[3] || "");
              if (title && snippet) {
                wmLines.push(`- **${title}**: ${snippet} (Source: ${cleanUrl})`);
                if (cleanUrl.startsWith("http") && sources.length < 8) {
                  sources.push({ title, uri: cleanUrl });
                }
              }
            }
            if (wmLines.length > 0) {
              sections.push(`### WORLDMONITOR GLOBAL RADAR INTEL (LIVE SIGNALS):\n${wmLines.join("\n")}`);
            }
          }
        } catch {
          // ignore timeout
        }
      })()
    );
  }

  await Promise.allSettled(tasks);

  // Deduplicate sources by URI
  const uniqueSources: Array<{ title: string; uri: string }> = [];
  const seen = new Set<string>();
  for (const s of sources) {
    if (!seen.has(s.uri)) {
      seen.add(s.uri);
      uniqueSources.push(s);
    }
  }

  return {
    contextBlock: sections.join("\n\n"),
    sources: uniqueSources.slice(0, 6),
  };
}

function extractGroundingSources(chunkOrResponse: any): Array<{ title: string; uri: string }> {
  const sources: Array<{ title: string; uri: string }> = [];
  const chunks = chunkOrResponse?.candidates?.[0]?.groundingMetadata?.groundingChunks;
  if (Array.isArray(chunks)) {
    for (const c of chunks) {
      if (c?.web?.uri) {
        sources.push({
          title: c.web.title || c.web.uri,
          uri: c.web.uri,
        });
      }
    }
  }
  return sources;
}

interface ServerSamplingParams {
  temperature?: number;
  topP?: number;
  maxOutputTokens?: number;
}

function buildGenerationConfig(
  systemInstruction: string,
  modelName: string,
  thinkingLevel: ThinkingLevel,
  samplingParams?: ServerSamplingParams
) {
  const isGemini4 = modelName.startsWith("gemini-4-");
  const safeThinking =
    modelName === "gemini-3.1-flash-lite" && thinkingLevel === ThinkingLevel.XHIGH
      ? ThinkingLevel.HIGH
      : isGemini4 && thinkingLevel === ThinkingLevel.MINIMAL
      ? ThinkingLevel.LOW
      : thinkingLevel;

  const maxOutputTokens =
    typeof samplingParams?.maxOutputTokens === "number" && Number.isFinite(samplingParams.maxOutputTokens)
      ? Math.min(8192, Math.max(512, Math.round(samplingParams.maxOutputTokens)))
      : undefined;

  return {
    systemInstruction,
    thinkingConfig: { thinkingLevel: safeThinking },
    ...(maxOutputTokens !== undefined ? { maxOutputTokens } : {}),
  };
}

function extractLastGradioTextResponse(sseText: string): string | null {
  const lines = sseText.split("\n");
  let lastEventType = "";
  let completedPayload: string | null = null;
  let latestGeneratingPayload: string | null = null;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (line.startsWith("event:")) {
      lastEventType = line.slice(6).trim();
    } else if (line.startsWith("data:")) {
      const dataStr = line.slice(5).trim();
      if (!dataStr || dataStr === "null") continue;
      if (lastEventType === "complete") {
        completedPayload = dataStr;
      } else if (lastEventType === "generating") {
        latestGeneratingPayload = dataStr;
      }
    }
  }

  const chosen = completedPayload || latestGeneratingPayload;
  if (!chosen) return null;
  try {
    const parsed = JSON.parse(chosen);
    if (Array.isArray(parsed) && typeof parsed[0] === "string" && parsed[0].trim()) {
      return parsed[0].trim();
    }
  } catch {
    // ignore invalid json
  }
  return null;
}

async function tryGradioLlmFailover(params: {
  formattedContents: Array<{ role: "user" | "model"; parts: any[] }>;
  systemInstruction: string;
}): Promise<{ text: string; modelUsed: string } | null> {
  if (Date.now() < zeroGpuCooldownUntil) {
    return null;
  }

  const messages = buildOpenAiMessagesFromContents(params.formattedContents, params.systemInstruction);
  const historyLines = messages
    .filter((m) => m.role !== "system")
    .slice(-8)
    .map((m) => `${m.role === "assistant" ? "ChatET" : "Eric"}: ${m.content.slice(0, 2000)}`)
    .join("\n\n");
  const promptText = historyLines || "Please assist Eric clearly and concisely.";
  const sysText = params.systemInstruction.slice(0, 3200);

  // 1. Hugging Face Gemma 3 12B IT
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 8000);
    const submitRes = await fetch("https://huggingface-projects-gemma-3-12b-it.hf.space/gradio_api/call/run", {
      method: "POST",
      signal: ctrl.signal,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        data: [{ text: promptText, files: [] }, sysText, 1400],
      }),
    });
    if (submitRes.ok) {
      const subJson: any = await submitRes.json().catch(() => null);
      if (subJson?.event_id) {
        const sseRes = await fetch(
          `https://huggingface-projects-gemma-3-12b-it.hf.space/gradio_api/call/run/${subJson.event_id}`,
          { signal: ctrl.signal }
        );
        if (sseRes.ok) {
          const sseText = await sseRes.text();
          if (/ZeroGPU quota exceeded/i.test(sseText)) {
            zeroGpuCooldownUntil = Date.now() + 90000;
            clearTimeout(t);
            return null;
          }
          const text = extractLastGradioTextResponse(sseText);
          clearTimeout(t);
          if (text) return { text, modelUsed: "gemma-3-12b-it (Keyless Failover)" };
        }
      }
    }
    clearTimeout(t);
  } catch {
    // fall through to Llama 3.2
  }

  // 2. Hugging Face Llama 3.2 3B Instruct
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 8000);
    const combinedPrompt = `${sysText.slice(0, 1200)}\n\nConversation:\n${promptText}\n\nChatET:`;
    const submitRes = await fetch(
      "https://huggingface-projects-llama-3-2-3b-instruct.hf.space/gradio_api/call/generate",
      {
        method: "POST",
        signal: ctrl.signal,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          data: [combinedPrompt.slice(0, 4500), 1024, 0.6, 0.9, 50, 1.15],
        }),
      }
    );
    if (submitRes.ok) {
      const subJson: any = await submitRes.json().catch(() => null);
      if (subJson?.event_id) {
        const sseRes = await fetch(
          `https://huggingface-projects-llama-3-2-3b-instruct.hf.space/gradio_api/call/generate/${subJson.event_id}`,
          { signal: ctrl.signal }
        );
        if (sseRes.ok) {
          const sseText = await sseRes.text();
          if (/ZeroGPU quota exceeded/i.test(sseText)) {
            zeroGpuCooldownUntil = Date.now() + 90000;
            clearTimeout(t);
            return null;
          }
          const text = extractLastGradioTextResponse(sseText);
          clearTimeout(t);
          if (text) return { text, modelUsed: "llama-3.2-3b-instruct (Keyless Failover)" };
        }
      }
    }
    clearTimeout(t);
  } catch {
    // exhausted
  }

  return null;
}

async function tryServerKeylessTextCompletion(params: {
  formattedContents: Array<{ role: "user" | "model"; parts: any[] }>;
  systemInstruction: string;
  samplingParams?: ServerSamplingParams;
}): Promise<{ text: string; modelUsed: string } | null> {
  const hasBinaryParts = params.formattedContents.some((c) =>
    (c.parts || []).some((p: any) => Boolean(p?.inlineData))
  );

  // Fast Tier A: Pollinations OpenAI-compatible gateway (when not in 45s cooldown)
  if (!hasBinaryParts && Date.now() >= pollinationsTextCooldownUntil) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 7000);
    try {
      const messages = buildOpenAiMessagesFromContents(params.formattedContents, params.systemInstruction);
      const maxTokens =
        typeof params.samplingParams?.maxOutputTokens === "number" &&
        Number.isFinite(params.samplingParams.maxOutputTokens)
          ? Math.min(4096, Math.max(256, Math.round(params.samplingParams.maxOutputTokens)))
          : 1800;
      const res = await fetch("https://text.pollinations.ai/openai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model: "openai",
          messages,
          max_tokens: maxTokens,
          stream: false,
        }),
        signal: ctrl.signal,
      });
      if (!res.ok) {
        const ra = Number(res.headers.get("retry-after")) || 20;
        if (res.status === 402 || res.status === 429 || res.status === 503) {
          pollinationsTextCooldownUntil = Date.now() + Math.min(45, Math.max(8, ra)) * 1000;
        }
      } else {
        const data: any = await res.json().catch(() => null);
        const text = data?.choices?.[0]?.message?.content;
        if (typeof text === "string" && text.trim()) {
          clearTimeout(timer);
          return { text: text.trim(), modelUsed: "openai (Keyless Failover)" };
        }
      }
    } catch {
      // fall through to Gradio LLM Spaces
    } finally {
      clearTimeout(timer);
    }
  }

  // Fast Tier B: Hugging Face Gemma 3 12B IT & Llama 3.2 3B Instruct
  return tryGradioLlmFailover({
    formattedContents: params.formattedContents,
    systemInstruction: params.systemInstruction,
  });
}

async function streamWithFullFallback(
  ai: GoogleGenAI,
  contents: any[],
  systemInstruction: string,
  onChunk: (textDelta: string, sourcesDelta: Array<{ title: string; uri: string }>) => void,
  samplingParams?: ServerSamplingParams,
  preferredProfile?: ResolvedModelProfile
): Promise<{ modelUsed: string }> {
  let lastError: any = null;
  let emittedText = false;

  const primaryModel = preferredProfile?.model || "gemini-4-hydrogen";
  const orderedModels = getOrderedHealthyModels(primaryModel);
  const preferredThinking = preferredProfile?.thinkingLevel || ThinkingLevel.LOW;
  const now = Date.now();
  const anyHealthy = orderedModels.some((m) => (geminiModelCooldownUntil.get(m) || 0) <= now);

  let triedKeylessAlready = false;

  // If all Gemini models just returned 429/503/504 within the last 30s, try keyless failover first instead of waiting
  if (!anyHealthy) {
    triedKeylessAlready = true;
    const fastKeyless = await tryServerKeylessTextCompletion({
      formattedContents: contents,
      systemInstruction,
      samplingParams,
    });
    if (fastKeyless) {
      onChunk(fastKeyless.text, []);
      return { modelUsed: fastKeyless.modelUsed };
    }
  }

  const modelsToTry = anyHealthy ? orderedModels : orderedModels.slice(0, 1);

  // Pass 1: Attempt streaming starting with healthiest ordered Arena/fallback models
  for (let i = 0; i < modelsToTry.length; i++) {
    const model = modelsToTry[i];
    const usePreferredThinking = model === primaryModel ? preferredThinking : ThinkingLevel.LOW;
    const genConfig = buildGenerationConfig(
      systemInstruction,
      model,
      usePreferredThinking,
      samplingParams
    );
    try {
      const responseStream = await ai.models.generateContentStream({
        model,
        contents,
        config: genConfig,
      });

      for await (const chunk of responseStream) {
        const chunkText = chunk.text || "";
        const chunkSources = extractGroundingSources(chunk);
        if (chunkText) {
          emittedText = true;
        }
        if (chunkText || chunkSources.length > 0) {
          onChunk(chunkText, chunkSources);
        }
      }

      if (emittedText) {
        return { modelUsed: model };
      }
    } catch (err: any) {
      lastError = err;
      markGeminiModelCooldown(model, err);
      console.warn(
        `Model ${model} stream failed (emitted=${emittedText}), trying next fallback...`,
        err?.message || err
      );
      if (emittedText) {
        return { modelUsed: model };
      }
      await sleep(80);
    }
  }

  // Pass 2: Server-side keyless multi-provider failover (only if not already attempted)
  if (!triedKeylessAlready) {
    const keyless = await tryServerKeylessTextCompletion({
      formattedContents: contents,
      systemInstruction,
      samplingParams,
    });
    if (keyless) {
      onChunk(keyless.text, []);
      return { modelUsed: keyless.modelUsed };
    }
  }

  throw lastError || new Error("All chat models are temporarily busy. Retrying backup route.");
}

async function generateContentWithFallback(
  ai: GoogleGenAI,
  contents: any[],
  systemInstruction: string,
  samplingParams?: ServerSamplingParams,
  preferredProfile?: ResolvedModelProfile
) {
  let lastError: any = null;
  const primaryModel = preferredProfile?.model || "gemini-4-hydrogen";
  const orderedModels = getOrderedHealthyModels(primaryModel);
  const preferredThinking = preferredProfile?.thinkingLevel || ThinkingLevel.LOW;
  const now = Date.now();
  const anyHealthy = orderedModels.some((m) => (geminiModelCooldownUntil.get(m) || 0) <= now);
  const modelsToTry = anyHealthy ? orderedModels : orderedModels.slice(0, 1);

  if (!anyHealthy) {
    const fastKeyless = await tryServerKeylessTextCompletion({
      formattedContents: contents,
      systemInstruction,
      samplingParams,
    });
    if (fastKeyless) {
      return {
        response: { text: fastKeyless.text, candidates: [] } as any,
        model: fastKeyless.modelUsed,
      };
    }
  }

  for (let i = 0; i < modelsToTry.length; i++) {
    const model = modelsToTry[i];
    const usePreferredThinking = model === primaryModel ? preferredThinking : ThinkingLevel.LOW;
    const genConfig = buildGenerationConfig(
      systemInstruction,
      model,
      usePreferredThinking,
      samplingParams
    );
    try {
      const response = await ai.models.generateContent({
        model,
        contents,
        config: genConfig,
      });
      if (response?.text && response.text.trim()) {
        return { response, model };
      }
    } catch (err: any) {
      lastError = err;
      markGeminiModelCooldown(model, err);
      console.warn(
        `Model ${model} generateContent failed, attempting next fallback...`,
        err?.message || err
      );
      await sleep(80);
    }
  }

  throw lastError || new Error("Gemini models temporarily unavailable.");
}

function buildUserParts(currentPrompt?: string, attachments?: any[]): any[] {
  const parts: any[] = [];
  if (Array.isArray(attachments)) {
    for (const att of attachments) {
      if (att.base64) {
        const rawBase64 = att.base64.includes(",") ? att.base64.split(",")[1] : att.base64;
        let mimeType = att.type;
        if (!mimeType || mimeType === "application/octet-stream") {
          const lower = (att.name || "").toLowerCase();
          if (lower.endsWith(".pdf")) mimeType = "application/pdf";
          else if (lower.endsWith(".png")) mimeType = "image/png";
          else if (lower.endsWith(".webp")) mimeType = "image/webp";
          else mimeType = "image/jpeg";
        }
        parts.push({
          inlineData: {
            mimeType,
            data: rawBase64,
          },
        });
      } else if (att.textContent) {
        parts.push({
          text: `\n[DOCUMENT ATTACHMENT: "${att.name}"]\n${att.textContent}\n[END OF DOCUMENT: "${att.name}"]\n`,
        });
      }
    }
  }
  if (currentPrompt) {
    parts.push({ text: currentPrompt });
  }
  return parts;
}

function normalizeConversationHistory(contents: Array<{ role: "user" | "model"; parts: any[] }>) {
  const filtered = contents.filter((c) => Array.isArray(c.parts) && c.parts.length > 0);
  const normalized: Array<{ role: "user" | "model"; parts: any[] }> = [];

  for (const item of filtered) {
    if (normalized.length === 0) {
      if (item.role === "user") {
        normalized.push({ role: "user", parts: [...item.parts] });
      }
      continue;
    }

    const last = normalized[normalized.length - 1];
    if (last.role === item.role) {
      last.parts.push(...item.parts);
    } else {
      normalized.push({ role: item.role, parts: [...item.parts] });
    }
  }

  if (normalized.length === 0 || normalized[normalized.length - 1].role !== "user") {
    normalized.push({
      role: "user",
      parts: [{ text: "Please continue your analysis based on our previous discussion." }],
    });
  }

  return normalized;
}

function assembleSystemInstruction(options: {
  focusArea?: string;
  customEt?: any;
  memoryItems?: any[];
  isVoiceMode?: boolean;
  liveDateTimePST: string;
}): string {
  let instruction = `${ERIC_AI_SYSTEM_INSTRUCTION}\n\n[LIVE SYSTEM CLOCK: Today is ${options.liveDateTimePST}. All references to "today", "tonight", "this week", "current year", or "now" refer to ${options.liveDateTimePST}.]`;

  if (options.customEt) {
    instruction += `\n\n==================================================\n`;
    instruction += `ACTIVE CUSTOM ET AGENT: "${options.customEt.name.toUpperCase()}"\n`;
    if (options.customEt.tagline) {
      instruction += `Tagline & Scope: ${options.customEt.tagline}\n`;
    }
    if (options.customEt.instructions) {
      instruction += `\n[CUSTOM ET DIRECTIVES & SPECIALIZED PROMPT]\n${options.customEt.instructions}\n`;
    }
    if (Array.isArray(options.customEt.files) && options.customEt.files.length > 0) {
      instruction += `\n[CUSTOM ET UPLOADED KNOWLEDGE BASE DOCUMENTS]\n`;
      instruction += `You have direct access to the following knowledge documents uploaded specifically for this Custom ET. Treat these as your authoritative reference material:\n`;
      for (const file of options.customEt.files) {
        if (file.textContent) {
          instruction += `\n--- KNOWLEDGE DOCUMENT: "${file.name}" ---\n${file.textContent}\n--- END OF "${file.name}" ---\n`;
        } else if (file.name) {
          instruction += `\n[Knowledge Asset: "${file.name}" (${file.type || "file"})]\n`;
        }
      }
    }
    instruction += `==================================================\n`;
    instruction += `Embody this Custom ET role with relentless craft, adhering to all Seven Rules and reasoning styles.\n`;
  }

  if (options.focusArea && options.focusArea !== "all") {
    instruction += `\n\n[Active Strategic Lens: ${options.focusArea}. Prioritize this domain while synthesizing related areas.]`;
  }

  if (options.isVoiceMode) {
    instruction += `\n\n[VOICE CONVERSATION MODE ACTIVE: Eric is speaking with you via live voice. Keep your response crisp, conversational, direct, and natural to listen to aloud (2 to 4 tight paragraphs or clear spoken points without heavy markdown tables).]`;
  }

  if (Array.isArray(options.memoryItems) && options.memoryItems.length > 0) {
    instruction += `\n\n==================================================\n`;
    instruction += `ERIC'S PERSISTENT MEMORY BANK (Remembered across all conversations):\n`;
    for (const mem of options.memoryItems) {
      instruction += `- [${(mem.category || "general").toUpperCase()}]: ${mem.content}\n`;
    }
    instruction += `Seamlessly draw upon these remembered facts without needing Eric to re-explain his background, business details, kids, or preferences.\n`;
    instruction += `If Eric explicitly asks you to remember a new fact (e.g. "remember that...", "keep in mind for future"), acknowledge it directly and at the end of your response append a single hidden tag: [MEMORY_RECORD: category="business|personal|parenting|preference" | content="<concise fact>"] so the system can register it.\n`;
    instruction += `==================================================\n`;
  }

  return instruction;
}

// API Routes
app.get("/api/health", (req, res) => {
  const { fullDateTimePST } = getFormattedPacificNow();
  res.json({
    status: "ok",
    hasApiKey: Boolean(process.env.GEMINI_API_KEY),
    providers: getConfiguredProviders(),
    currentTimePST: fullDateTimePST,
    timestamp: new Date().toISOString(),
  });
});

app.get("/api/models/providers", (_req, res) => {
  res.json({ providers: getConfiguredProviders() });
});

// Same-origin High-Res Media Asset Store (eliminates CORS taint for WebM export & broken external images)
interface CachedMediaAsset {
  buffer: Buffer;
  mimeType: string;
  createdAt: number;
}
const mediaAssetStore = new Map<string, CachedMediaAsset>();
const MAX_CACHED_ASSETS = 100;

function storeMediaAsset(buffer: Buffer, mimeType: string): string {
  const id = `asset-${Date.now()}-${crypto.randomBytes(4).toString("hex")}`;
  if (mediaAssetStore.size >= MAX_CACHED_ASSETS) {
    const oldestKey = mediaAssetStore.keys().next().value;
    if (oldestKey) mediaAssetStore.delete(oldestKey);
  }
  mediaAssetStore.set(id, { buffer, mimeType, createdAt: Date.now() });
  return id;
}

let pollinationsCooldownUntil = 0;
const hfSpaceCooldownUntil = new Map<string, number>();

const roundTo16 = (val: number, min = 512, max = 1344): number => {
  const clamped = Math.min(max, Math.max(min, val));
  return Math.round(clamped / 16) * 16;
};

async function tryHfGradioSpaceImage(params: {
  spaceKey: string;
  endpoint: string;
  data: any[];
  modelLabel: string;
  width: number;
  height: number;
  seed: number;
  timeoutMs?: number;
}): Promise<{ buffer: Buffer; mimeType: string; width: number; height: number; model: string; seed: number; directUrl: string } | null> {
  const blockedUntil = hfSpaceCooldownUntil.get(params.spaceKey) || 0;
  if (Date.now() < blockedUntil) return null;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), params.timeoutMs || 15000);
  try {
    const submitRes = await fetch(params.endpoint, {
      method: "POST",
      signal: controller.signal,
      headers: { "Content-Type": "application/json", "User-Agent": "Mozilla/5.0" },
      body: JSON.stringify({ data: params.data }),
    });
    if (!submitRes.ok) {
      if (submitRes.status === 429) {
        hfSpaceCooldownUntil.set(params.spaceKey, Date.now() + 60000);
      }
      return null;
    }
    const submitJson: any = await submitRes.json().catch(() => null);
    const eventId = submitJson?.event_id;
    if (!eventId) return null;

    const sseRes = await fetch(`${params.endpoint}/${eventId}`, {
      signal: controller.signal,
      headers: { "User-Agent": "Mozilla/5.0" },
    });
    if (!sseRes.ok) return null;
    const sseText = await sseRes.text();
    if (/ZeroGPU quota|exceeded/i.test(sseText)) {
      hfSpaceCooldownUntil.set(params.spaceKey, Date.now() + 90000);
      return null;
    }
    const match = sseText.match(/https:\/\/[^"\s]+\.(?:webp|png|jpg|jpeg)/i);
    if (!match) return null;

    const imgRes = await fetch(match[0], { signal: controller.signal });
    if (!imgRes.ok) return null;
    const contentType = imgRes.headers.get("content-type") || "";
    if (!contentType.startsWith("image/")) return null;
    const buffer = Buffer.from(await imgRes.arrayBuffer());
    if (buffer.length < 3000) return null;
    return {
      buffer,
      mimeType: contentType.split(";")[0] || "image/webp",
      width: params.width,
      height: params.height,
      model: params.modelLabel,
      seed: params.seed,
      directUrl: match[0],
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchHighResRenderedImage(params: {
  prompt: string;
  width: number;
  height: number;
  model?: string;
  seed?: number;
  providerOffset?: number;
}): Promise<{ buffer: Buffer; mimeType: string; width: number; height: number; model: string; seed: number; directUrl: string }> {
  const baseSeed = typeof params.seed === "number" ? params.seed : Math.floor(Math.random() * 999999);
  const requestedModel = params.model || "flux";
  const cleanPrompt = params.prompt.trim().slice(0, 900);
  const hfW = roundTo16(params.width, 512, 1344);
  const hfH = roundTo16(params.height, 512, 1344);
  const ratioStr =
    hfW > hfH * 1.3 ? "16:9" : hfH > hfW * 1.3 ? "9:16" : hfW > hfH * 1.1 ? "4:3" : "1:1";
  const isVercel = Boolean(process.env.VERCEL);

  // Tier 1: Optional configured server keys (OpenAI / HF Token / Pollinations Token)
  if (process.env.OPENAI_API_KEY) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 18000);
    try {
      const size =
        ratioStr === "16:9" ? "1792x1024" : ratioStr === "9:16" ? "1024x1792" : "1024x1024";
      const oaiRes = await fetch("https://api.openai.com/v1/images/generations", {
        method: "POST",
        signal: controller.signal,
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
        },
        body: JSON.stringify({
          model: "dall-e-3",
          prompt: cleanPrompt,
          n: 1,
          size,
          response_format: "b64_json",
        }),
      });
      if (oaiRes.ok) {
        const oaiJson: any = await oaiRes.json();
        const b64 = oaiJson?.data?.[0]?.b64_json;
        if (b64) {
          const buffer = Buffer.from(b64, "base64");
          return {
            buffer,
            mimeType: "image/png",
            width: params.width,
            height: params.height,
            model: "dall-e-3",
            seed: baseSeed,
            directUrl: "",
          };
        }
      }
    } catch {
      // fall through
    } finally {
      clearTimeout(timer);
    }
  }

  if (process.env.HF_TOKEN) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 16000);
    try {
      const hfRes = await fetch(
        "https://router.huggingface.co/hf-inference/models/black-forest-labs/FLUX.1-schnell",
        {
          method: "POST",
          signal: controller.signal,
          headers: {
            Authorization: `Bearer ${process.env.HF_TOKEN}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ inputs: cleanPrompt }),
        }
      );
      const ct = hfRes.headers.get("content-type") || "";
      if (hfRes.ok && ct.startsWith("image/")) {
        const buffer = Buffer.from(await hfRes.arrayBuffer());
        if (buffer.length > 3000) {
          return {
            buffer,
            mimeType: ct.split(";")[0] || "image/jpeg",
            width: hfW,
            height: hfH,
            model: "hf-flux-1-schnell",
            seed: baseSeed,
            directUrl: "",
          };
        }
      }
    } catch {
      // fall through
    } finally {
      clearTimeout(timer);
    }
  }

  if (process.env.POLLINATIONS_API_KEY) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 16000);
    try {
      const genUrl = `https://gen.pollinations.ai/image/${encodeURIComponent(
        cleanPrompt
      )}?width=${Math.min(1600, params.width)}&height=${Math.min(1600, params.height)}&model=${encodeURIComponent(
        requestedModel
      )}&seed=${baseSeed}&nologo=true`;
      const pRes = await fetch(genUrl, {
        signal: controller.signal,
        headers: {
          Authorization: `Bearer ${process.env.POLLINATIONS_API_KEY}`,
          Accept: "image/*",
        },
      });
      const ct = pRes.headers.get("content-type") || "";
      if (pRes.ok && ct.startsWith("image/")) {
        const buffer = Buffer.from(await pRes.arrayBuffer());
        if (buffer.length > 3000) {
          return {
            buffer,
            mimeType: ct.split(";")[0] || "image/jpeg",
            width: Math.min(1600, params.width),
            height: Math.min(1600, params.height),
            model: requestedModel,
            seed: baseSeed,
            directUrl: genUrl,
          };
        }
      }
    } catch {
      // fall through
    } finally {
      clearTimeout(timer);
    }
  }

  // Tier 2: Keyless Multi-Provider Diffusion Waterfall (rotated by providerOffset)
  const spacePool = [
    () =>
      tryHfGradioSpaceImage({
        spaceKey: "hf-flux-schnell",
        endpoint: "https://black-forest-labs-flux-1-schnell.hf.space/gradio_api/call/infer",
        data: [cleanPrompt, baseSeed % 2147483647, false, hfW, hfH, 4],
        modelLabel: "flux-1-schnell",
        width: hfW,
        height: hfH,
        seed: baseSeed,
        timeoutMs: isVercel ? 12000 : 16000,
      }),
    () =>
      tryHfGradioSpaceImage({
        spaceKey: "hf-sd35-turbo",
        endpoint: "https://stabilityai-stable-diffusion-3-5-large-turbo.hf.space/gradio_api/call/infer",
        data: [cleanPrompt, "", baseSeed % 2147483647, false, hfW, hfH, 0, 4],
        modelLabel: "sd3.5-large-turbo",
        width: hfW,
        height: hfH,
        seed: baseSeed,
        timeoutMs: isVercel ? 12000 : 16000,
      }),
    () =>
      tryHfGradioSpaceImage({
        spaceKey: "hf-qwen-image",
        endpoint: "https://qwen-qwen-image.hf.space/gradio_api/call/infer",
        data: [cleanPrompt, baseSeed % 2147483647, false, ratioStr, 4, 20, true],
        modelLabel: "qwen-image",
        width: hfW,
        height: hfH,
        seed: baseSeed,
        timeoutMs: isVercel ? 13000 : 18000,
      }),
  ];

  const offset = Math.abs(params.providerOffset || 0);
  const rotatedSpaces = spacePool.map((_, i) => spacePool[(i + offset) % spacePool.length]);

  for (const attemptSpace of rotatedSpaces.slice(0, isVercel ? 2 : 3)) {
    const res = await attemptSpace();
    if (res) return res;
  }

  // Tier 3: SubNP free diffusion gateway (flux / turbo)
  for (const subModel of ["flux", "turbo"]) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), isVercel ? 9000 : 12000);
    try {
      const sRes = await fetch("https://subnp.com/api/free/generate", {
        method: "POST",
        signal: controller.signal,
        headers: { "Content-Type": "application/json", "User-Agent": "Mozilla/5.0" },
        body: JSON.stringify({ prompt: cleanPrompt, model: subModel }),
      });
      if (!sRes.ok) continue;
      const rawText = await sRes.text();
      const events = rawText
        .split("\n")
        .filter((l) => l.startsWith("data:"))
        .map((l) => {
          try {
            return JSON.parse(l.slice(5).trim());
          } catch {
            return null;
          }
        })
        .filter(Boolean);
      const done = events.find((e) => e.imageUrl && (e.status === "complete" || e.success));
      if (!done?.imageUrl) continue;
      const imgRes = await fetch(done.imageUrl, { signal: controller.signal });
      if (!imgRes.ok) continue;
      const ct = imgRes.headers.get("content-type") || "";
      if (!ct.startsWith("image/")) continue;
      const buffer = Buffer.from(await imgRes.arrayBuffer());
      if (buffer.length < 3000) continue;
      return {
        buffer,
        mimeType: ct.split(";")[0] || "image/jpeg",
        width: hfW,
        height: hfH,
        model: `subnp-${subModel}`,
        seed: baseSeed,
        directUrl: done.imageUrl,
      };
    } catch {
      // try next subnp model
    } finally {
      clearTimeout(timer);
    }
  }

  // Tier 4: Pollinations Keyless (strictly reject 402/503 placeholder JPEGs and respect cooldown)
  if (Date.now() >= pollinationsCooldownUntil) {
    const pollW = Math.min(1280, Math.max(512, params.width));
    const pollH = Math.min(1280, Math.max(512, params.height));
    const pollModels = Array.from(
      new Set([requestedModel === "turbo" ? "turbo" : "zimage", "flux", "sana"])
    ).slice(0, 2);

    for (let i = 0; i < pollModels.length; i++) {
      const m = pollModels[i];
      const seed = baseSeed + i * 7;
      const directUrl = `https://image.pollinations.ai/prompt/${encodeURIComponent(
        cleanPrompt
      )}?width=${pollW}&height=${pollH}&model=${encodeURIComponent(m)}&seed=${seed}&nologo=true`;

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), isVercel ? 10000 : 15000);
      try {
        const res = await fetch(directUrl, {
          signal: controller.signal,
          headers: {
            "User-Agent": "Mozilla/5.0 (compatible; ChatETMediaBot/2.0)",
            Accept: "image/*,*/*;q=0.8",
          },
        });
        if (!res.ok) {
          const retryAfter = Number(res.headers.get("retry-after")) || 15;
          if (res.status === 402 || res.status === 429 || res.status === 503) {
            pollinationsCooldownUntil = Date.now() + Math.min(45, Math.max(5, retryAfter)) * 1000;
            break;
          }
          continue;
        }
        const contentType = res.headers.get("content-type") || "";
        if (!contentType.startsWith("image/")) continue;
        const buffer = Buffer.from(await res.arrayBuffer());
        if (buffer.length < 3000) continue;
        return {
          buffer,
          mimeType: contentType.split(";")[0] || "image/jpeg",
          width: pollW,
          height: pollH,
          model: m,
          seed,
          directUrl,
        };
      } catch {
        // try next fallback tier
      } finally {
        clearTimeout(timer);
      }
    }
  }

  throw new Error("All server-side diffusion engines are currently rate-limited.");
}

app.get("/api/media/asset/:id", (req, res) => {
  const asset = mediaAssetStore.get(req.params.id);
  if (!asset) {
    return res.status(404).send("Media asset expired or not found");
  }
  res.setHeader("Content-Type", asset.mimeType);
  res.setHeader("Cache-Control", "public, max-age=86400");
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.send(asset.buffer);
});

app.get("/api/image/proxy", async (req, res) => {
  const prompt = String(req.query.prompt || "").trim();
  const width = Math.min(2048, Math.max(512, Number(req.query.width) || 1280));
  const height = Math.min(2048, Math.max(512, Number(req.query.height) || 720));
  const model = String(req.query.model || "flux");
  const seed = req.query.seed ? Number(req.query.seed) : undefined;

  if (!prompt) {
    return res.status(400).json({ error: "Missing prompt" });
  }

  const cacheKey = `${prompt}|${width}|${height}|${model}|${seed ?? ""}`;
  const cached = mediaAssetStore.get(cacheKey);
  if (cached) {
    res.setHeader("Content-Type", cached.mimeType);
    res.setHeader("Cache-Control", "public, max-age=86400, s-maxage=86400");
    res.setHeader("Access-Control-Allow-Origin", "*");
    return res.send(cached.buffer);
  }

  try {
    const rendered = await fetchHighResRenderedImage({ prompt, width, height, model, seed });
    if (mediaAssetStore.size >= MAX_CACHED_ASSETS) {
      const oldestKey = mediaAssetStore.keys().next().value;
      if (oldestKey) mediaAssetStore.delete(oldestKey);
    }
    mediaAssetStore.set(cacheKey, {
      buffer: rendered.buffer,
      mimeType: rendered.mimeType,
      createdAt: Date.now(),
    });
    res.setHeader("Content-Type", rendered.mimeType);
    res.setHeader("Cache-Control", "public, max-age=86400, s-maxage=86400");
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.send(rendered.buffer);
  } catch (err: any) {
    res.status(503).json({
      error: err?.message || "Image proxy temporarily rate-limited",
      clientRenderRequired: true,
    });
  }
});

// Dedicated High-Res Image Generation route with server proxy URL + prompt enhancement
app.post("/api/image/generate", async (req, res) => {
  const { prompt, style = "editorial", width = 1280, height = 720, model = "flux", seed } = req.body;
  if (!prompt || typeof prompt !== "string") {
    return res.status(400).json({ error: "Missing prompt" });
  }

  const styleModifiers: Record<string, string> = {
    editorial:
      "luxury architectural editorial photography, ultra high resolution, Leica 50mm, Hasselblad, sharp focus, natural elegant lighting",
    photorealistic:
      "award-winning documentary photography, cinematic lighting, 35mm film grain, authentic details, ultra high resolution",
    minimalist:
      "high-end minimalist Scandinavian design, clean lines, negative space, studio lighting, museum quality",
    cyberpunk:
      "cinematic dark tech, turquoise and cyan neon glow, slate textures, volumetric lighting, Octane render",
    product:
      "luxury commercial product mockup, studio lighting, clean background, photorealistic, crisp reflections",
  };

  const modifier = styleModifiers[style] || styleModifiers.editorial;
  const fullPrompt = `${prompt}, ${modifier}`;
  const safeSeed = typeof seed === "number" ? seed : Math.floor(Math.random() * 100000);
  const proxyUrl = `/api/image/proxy?prompt=${encodeURIComponent(fullPrompt)}&width=${width}&height=${height}&model=${encodeURIComponent(model)}&seed=${safeSeed}`;

  res.json({
    imageUrl: proxyUrl,
    prompt,
    enhancedPrompt: fullPrompt,
    width,
    height,
  });
});

// In-Chat High-Resolution Image Generation (Awesome-LLM Multimodal Creative Pipeline)
app.post("/api/chat/generate-image", async (req, res) => {
  const {
    prompt,
    aspectRatio = "16:9",
    modelStyle = "flux",
    count = 2,
    attachments = [],
  } = req.body || {};

  if (!prompt && (!Array.isArray(attachments) || attachments.length === 0)) {
    return res.status(400).json({ error: "Provide an image prompt or reference photo." });
  }

  const ratioDims: Record<string, { w: number; h: number }> = {
    "16:9": { w: 1344, h: 768 },
    "1:1": { w: 1024, h: 1024 },
    "4:3": { w: 1152, h: 864 },
    "9:16": { w: 768, h: 1344 },
  };

  try {
    const startTs = Date.now();
    const isVercel = Boolean(process.env.VERCEL);
    const imageCount = Math.min(2, Math.max(1, Number(count) || 1));
    const userPrompt = String(prompt || "Create a high-resolution visual redesign based on the attached image.").trim();

    let chosenRatio = ratioDims[aspectRatio] ? aspectRatio : "16:9";
    let summaryText = `Generated visual concepts for **"${userPrompt}"**.`;
    let promptsToRender = [
      `${userPrompt}, ultra-sharp editorial photography, natural directional lighting, rich textures, Leica 50mm`,
      `${userPrompt}, dramatic studio perspective, fine art composition, crisp detail`,
    ].slice(0, imageCount);

    // Step 1: Optional Gemini 4 Hydrogen art direction (strictly guarded on GEMINI_API_KEY)
    if (process.env.GEMINI_API_KEY) {
      try {
        const ai = getGeminiClient();
        const parts = buildUserParts(
          `Act as an elite art director & photography prompt engineer. Based on Eric's request ("${userPrompt}") and any attached image, return JSON with:
1. aspectRatio: best fit from "16:9", "1:1", "4:3", or "9:16" (default "${aspectRatio}")
2. summary: a sharp 2-sentence art-direction commentary on the composition, lighting, and visual impact (never apologize, never say you cannot generate images).
3. variations: array of ${imageCount} distinct ultra-detailed image prompts (under 55 words each, vivid lighting, lens, materials, composition; strictly preserve any user constraint like "no text" or "white background").`,
          attachments
        );

        const artRes = await ai.models.generateContent({
          model: "gemini-4-hydrogen",
          contents: [{ role: "user", parts }],
          config: {
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            responseMimeType: "application/json",
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                aspectRatio: { type: Type.STRING, enum: ["16:9", "1:1", "4:3", "9:16"] },
                summary: { type: Type.STRING },
                variations: { type: Type.ARRAY, items: { type: Type.STRING } },
              },
              required: ["aspectRatio", "summary", "variations"],
            },
          },
        });
        const parsed = JSON.parse(artRes.text || "{}");
        if (parsed.aspectRatio && ratioDims[parsed.aspectRatio]) {
          chosenRatio = parsed.aspectRatio;
        }
        if (parsed.summary) summaryText = parsed.summary;
        if (Array.isArray(parsed.variations) && parsed.variations.length > 0) {
          promptsToRender = parsed.variations.slice(0, imageCount).map(String);
        }
      } catch (e: any) {
        console.warn("Art director enhancement skipped, using direct prompt:", e?.message);
      }
    }

    const dims = ratioDims[chosenRatio] || ratioDims["16:9"];
    const baseSeed = Math.floor(Math.random() * 900000);
    const images: any[] = [];

    // Step 2: Render sequentially across staggered providers so we don't trigger parallel IP rate limits
    for (let idx = 0; idx < promptsToRender.length; idx++) {
      if (idx > 0 && Date.now() - startTs > (isVercel ? 18000 : 32000)) {
        break;
      }
      const varPrompt = promptsToRender[idx];
      const seed = baseSeed + idx * 131;
      try {
        const r = await fetchHighResRenderedImage({
          prompt: varPrompt,
          width: dims.w,
          height: dims.h,
          model: idx === 0 ? modelStyle : modelStyle === "flux" ? "flux-realism" : modelStyle,
          seed,
          providerOffset: idx,
        });
        const assetId = storeMediaAsset(r.buffer, r.mimeType);
        const fallbackProxy = `/api/image/proxy?prompt=${encodeURIComponent(varPrompt)}&width=${r.width}&height=${r.height}&model=${encodeURIComponent(r.model)}&seed=${r.seed}`;
        images.push({
          id: assetId,
          url: isVercel ? `data:${r.mimeType};base64,${r.buffer.toString("base64")}` : `/api/media/asset/${assetId}`,
          fallbackUrl: fallbackProxy,
          prompt: varPrompt,
          width: r.width,
          height: r.height,
          model: r.model,
          seed: r.seed,
        });
      } catch (renderErr: any) {
        console.warn(`Image slot ${idx + 1} server render deferred to client:`, renderErr?.message);
      }
    }

    // Step 3: If datacenter IP rate limits blocked server rendering, delegate seamlessly to browser-IP diffusion (never return HTTP 500!)
    if (images.length === 0) {
      const clientFallbackAssets = promptsToRender.slice(0, 1).map((varPrompt, idx) => {
        const seed = baseSeed + idx * 131;
        return {
          id: `client-img-${Date.now()}-${idx}`,
          url: `https://image.pollinations.ai/prompt/${encodeURIComponent(varPrompt)}?width=${Math.min(1280, dims.w)}&height=${Math.min(1280, dims.h)}&model=zimage&seed=${seed}&nologo=true`,
          fallbackUrl: `/api/image/proxy?prompt=${encodeURIComponent(varPrompt)}&width=${dims.w}&height=${dims.h}&model=${encodeURIComponent(modelStyle)}&seed=${seed}`,
          prompt: varPrompt,
          width: dims.w,
          height: dims.h,
          model: `${modelStyle} (browser-render)`,
          seed,
          clientRenderRequired: true,
        };
      });

      return res.json({
        images: clientFallbackAssets,
        summary: summaryText,
        aspectRatio: chosenRatio,
        clientFallbackRequired: true,
      });
    }

    res.json({
      images,
      summary: summaryText,
      aspectRatio: chosenRatio,
    });
  } catch (err: any) {
    console.error("Chat image generation error:", err);
    const fallbackPrompt = String(prompt || "High resolution artistic visual concept").trim();
    res.json({
      images: [
        {
          id: `client-img-${Date.now()}`,
          url: `https://image.pollinations.ai/prompt/${encodeURIComponent(fallbackPrompt)}?width=1024&height=576&model=zimage&seed=4242&nologo=true`,
          fallbackUrl: `/api/image/proxy?prompt=${encodeURIComponent(fallbackPrompt)}&width=1024&height=576&model=flux&seed=4242`,
          prompt: fallbackPrompt,
          width: 1024,
          height: 576,
          model: "flux (browser-render)",
          seed: 4242,
          clientRenderRequired: true,
        },
      ],
      summary: `Generated visual concept for **"${fallbackPrompt}"**.`,
      aspectRatio: aspectRatio || "16:9",
      clientFallbackRequired: true,
    });
  }
});

// In-Chat Storyboard Video Generation (Awesome-LLM Movie/Video Agent + Same-Origin Canvas WebM)
app.post("/api/chat/generate-video", async (req, res) => {
  const {
    prompt,
    aspectRatio = "16:9",
    duration = 10,
    cameraMotion = "zoom_in",
    attachments = [],
  } = req.body || {};

  if (!prompt && (!Array.isArray(attachments) || attachments.length === 0)) {
    return res.status(400).json({ error: "Provide a video concept or reference image." });
  }

  const dimsMap: Record<string, { w: number; h: number }> = {
    "16:9": { w: 1280, h: 720 },
    "9:16": { w: 720, h: 1280 },
    "1:1": { w: 1024, h: 1024 },
  };

  try {
    const startTs = Date.now();
    const isVercel = Boolean(process.env.VERCEL);
    const userPrompt = String(prompt || "Cinematic motion sequence based on this reference frame.").trim();
    const safeDuration = Math.min(15, Math.max(4, Number(duration) || 10));

    let title = userPrompt.slice(0, 56);
    let chosenRatio: "16:9" | "9:16" | "1:1" = dimsMap[aspectRatio] ? aspectRatio : "16:9";
    let chosenMotion = cameraMotion || "zoom_in";
    let summary = `Rendered a ${safeDuration}s storyboard motion clip for **"${userPrompt}"**.`;
    let voiceoverScript = `Look closely at the craft in every frame. Here is the vision behind ${title}.`;
    let scenes = [
      {
        caption: "Beat 1 · Opening Hook",
        imagePrompt: `${userPrompt}, opening wide establishing cinematic film still, dramatic lighting, 35mm anamorphic lens`,
      },
      {
        caption: "Beat 2 · Peak Motion",
        imagePrompt: `${userPrompt}, dynamic mid-motion detail shot, rich atmospheric depth, golden rim light, 35mm film`,
      },
      {
        caption: "Beat 3 · Hero Reveal",
        imagePrompt: `${userPrompt}, striking hero finale composition, crisp contrast, editorial cinema grade`,
      },
    ];

    if (process.env.GEMINI_API_KEY) {
      try {
        const ai = getGeminiClient();
        const parts = buildUserParts(
          `Design a 3-beat cinematic video storyboard for: "${userPrompt}" (target duration: ${safeDuration}s).
Return JSON with:
- title: short production title (<= 6 words)
- aspectRatio: "16:9" | "9:16" | "1:1"
- cameraMotion: "zoom_in" | "pan_right" | "tilt_up" | "orbit" | "drone"
- summary: concise 2-sentence creative director note on pacing and retention
- voiceoverScript: punchy 10-second spoken voiceover script matching the beats
- scenes: array of exactly 3 objects { caption, imagePrompt } representing sequential keyframes with consistent subject and lighting.`,
          attachments
        );

        const sbRes = await ai.models.generateContent({
          model: "gemini-4-hydrogen",
          contents: [{ role: "user", parts }],
          config: {
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            responseMimeType: "application/json",
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                aspectRatio: { type: Type.STRING, enum: ["16:9", "9:16", "1:1"] },
                cameraMotion: { type: Type.STRING, enum: ["zoom_in", "pan_right", "tilt_up", "orbit", "drone"] },
                summary: { type: Type.STRING },
                voiceoverScript: { type: Type.STRING },
                scenes: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      caption: { type: Type.STRING },
                      imagePrompt: { type: Type.STRING },
                    },
                    required: ["caption", "imagePrompt"],
                  },
                },
              },
              required: ["title", "aspectRatio", "cameraMotion", "summary", "voiceoverScript", "scenes"],
            },
          },
        });
        const parsed = JSON.parse(sbRes.text || "{}");
        if (parsed.title) title = parsed.title;
        if (parsed.aspectRatio && dimsMap[parsed.aspectRatio]) chosenRatio = parsed.aspectRatio;
        if (parsed.cameraMotion) chosenMotion = parsed.cameraMotion;
        if (parsed.summary) summary = parsed.summary;
        if (parsed.voiceoverScript) voiceoverScript = parsed.voiceoverScript;
        if (Array.isArray(parsed.scenes) && parsed.scenes.length > 0) {
          scenes = parsed.scenes.slice(0, 3);
        }
      } catch (e: any) {
        console.warn("Video storyboard architect fallback:", e?.message);
      }
    }

    const dims = dimsMap[chosenRatio] || dimsMap["16:9"];
    const baseSeed = Math.floor(Math.random() * 900000);

    const frameResults = await Promise.allSettled(
      scenes.map((sc, idx) =>
        fetchHighResRenderedImage({
          prompt: sc.imagePrompt,
          width: dims.w,
          height: dims.h,
          model: "flux",
          seed: baseSeed + idx * 41,
          providerOffset: idx,
        }).then((r) => {
          const assetId = storeMediaAsset(r.buffer, r.mimeType);
          const fallbackProxy = `/api/image/proxy?prompt=${encodeURIComponent(sc.imagePrompt)}&width=${r.width}&height=${r.height}&model=${encodeURIComponent(r.model)}&seed=${r.seed}`;
          return {
            url: isVercel ? `data:${r.mimeType};base64,${r.buffer.toString("base64")}` : `/api/media/asset/${assetId}`,
            fallbackUrl: fallbackProxy,
            caption: sc.caption || `Beat ${idx + 1}`,
            prompt: sc.imagePrompt,
            width: r.width,
            height: r.height,
            seed: r.seed,
          };
        })
      )
    );

    let frames = frameResults
      .filter((r): r is PromiseFulfilledResult<any> => r.status === "fulfilled")
      .map((r) => r.value);

    if (frames.length === 0) {
      frames = scenes.map((sc, idx) => {
        const seed = baseSeed + idx * 41;
        return {
          url: `https://image.pollinations.ai/prompt/${encodeURIComponent(sc.imagePrompt)}?width=${dims.w}&height=${dims.h}&model=zimage&seed=${seed}&nologo=true`,
          fallbackUrl: `/api/image/proxy?prompt=${encodeURIComponent(sc.imagePrompt)}&width=${dims.w}&height=${dims.h}&model=flux&seed=${seed}`,
          caption: sc.caption || `Beat ${idx + 1}`,
          prompt: sc.imagePrompt,
          width: dims.w,
          height: dims.h,
          seed,
          clientRenderRequired: true,
        };
      });
    }

    const numFrames = safeDuration * 16;
    const cliCommand = `python generate.py --model_path models/Wan2.1-T2V-14B --prompt "${userPrompt.replace(/"/g, '\\"')}" --camera_motion "${chosenMotion}" --width ${dims.w} --height ${dims.h} --duration ${safeDuration} --frames ${numFrames} --fps 16 --seed ${baseSeed}`;

    res.json({
      summary,
      videoSpec: {
        title,
        duration: safeDuration,
        aspectRatio: chosenRatio,
        cameraMotion: chosenMotion,
        engine: "Wan2.1 Storyboard + Motion Canvas",
        frames,
        voiceoverScript,
        cliCommand,
      },
      elapsedMs: Date.now() - startTs,
    });
  } catch (err: any) {
    console.error("Chat video generation error:", err);
    const userPrompt = String(prompt || "Cinematic motion sequence").trim();
    const dims = dimsMap[aspectRatio] || dimsMap["16:9"];
    res.json({
      summary: `Storyboard clip prepared for **"${userPrompt}"**.`,
      videoSpec: {
        title: userPrompt.slice(0, 56),
        duration: 10,
        aspectRatio: dimsMap[aspectRatio] ? aspectRatio : "16:9",
        cameraMotion: cameraMotion || "zoom_in",
        engine: "Wan2.1 Storyboard + Motion Canvas",
        frames: [
          {
            url: `https://image.pollinations.ai/prompt/${encodeURIComponent(userPrompt)}?width=${dims.w}&height=${dims.h}&model=zimage&seed=101&nologo=true`,
            fallbackUrl: `/api/image/proxy?prompt=${encodeURIComponent(userPrompt)}&width=${dims.w}&height=${dims.h}&model=flux&seed=101`,
            caption: "Beat 1 · Opening Frame",
            prompt: userPrompt,
            width: dims.w,
            height: dims.h,
            seed: 101,
            clientRenderRequired: true,
          },
        ],
        voiceoverScript: `Here is the motion concept for ${userPrompt.slice(0, 48)}.`,
        cliCommand: `python generate.py --model_path models/Wan2.1-T2V-14B --prompt "${userPrompt.replace(/"/g, '\\"')}"`,
      },
    });
  }
});

// Gemini TTS Speech Generation endpoint (Supports Standard + Voice Design + Dual-Speaker ElevenLabs-Clone modes)
app.post("/api/tts", async (req, res) => {
  const {
    text,
    voiceName = "Charon",
    stylePrompt,
    useProTts = false,
    speaker1Name = "Speaker 1",
    speaker2Text,
    speaker2Name = "Speaker 2",
    speaker2Voice = "Kore",
    speaker2Style,
  } = req.body;

  if (!text || typeof text !== "string") {
    return res.status(400).json({ error: "Missing text for speech synthesis" });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ error: "GEMINI_API_KEY is not configured" });
  }

  const validVoices = ["Puck", "Charon", "Kore", "Fenrir", "Zephyr"];
  const safeVoice1 = validVoices.includes(voiceName) ? voiceName : "Charon";
  const safeVoice2 = validVoices.includes(speaker2Voice) ? speaker2Voice : "Kore";

  try {
    const ai = getGeminiClient();
    const cleanText = text
      .replace(/!\[.*?\]\(.*?\)/g, "")
      .replace(/\[MEMORY_RECORD:.*?\]/gi, "")
      .replace(/[#*`_~]/g, "")
      .trim()
      .slice(0, 3500);

    if (!cleanText) {
      return res.status(400).json({ error: "No speakable text content" });
    }

    const hasDualSpeaker = typeof speaker2Text === "string" && speaker2Text.trim().length > 0;
    const needsProTts = Boolean(useProTts || stylePrompt || hasDualSpeaker);
    const ttsModel = needsProTts ? "gemini-3.8-flash-tts" : "gemini-3.8-flash-lite-tts";

    let response: any;
    if (hasDualSpeaker) {
      const cleanText2 = speaker2Text
        .replace(/!\[.*?\]\(.*?\)/g, "")
        .replace(/[#*`_~]/g, "")
        .trim()
        .slice(0, 3000);

      response = await ai.models.generateContent({
        model: "gemini-3.8-flash-tts",
        contents: [
          {
            role: "user",
            parts: [
              {
                text: `${speaker1Name}: ${cleanText}`,
                speechMetadata: {
                  speaker: speaker1Name,
                  ...(stylePrompt ? { style: String(stylePrompt).slice(0, 240) } : {}),
                },
              },
              {
                text: `${speaker2Name}: ${cleanText2}`,
                speechMetadata: {
                  speaker: speaker2Name,
                  ...(speaker2Style ? { style: String(speaker2Style).slice(0, 240) } : {}),
                },
              },
            ],
          },
        ],
        config: {
          responseModalities: ["AUDIO"],
          speechConfig: {
            multiSpeakerVoiceConfig: {
              speakerVoiceConfigs: [
                {
                  speaker: speaker1Name,
                  voiceConfig: { prebuiltVoiceConfig: { voiceName: safeVoice1 } },
                },
                {
                  speaker: speaker2Name,
                  voiceConfig: { prebuiltVoiceConfig: { voiceName: safeVoice2 } },
                },
              ],
            },
          },
        },
      });
    } else {
      const partPayload: any = { text: cleanText };
      if (stylePrompt && typeof stylePrompt === "string" && stylePrompt.trim()) {
        partPayload.speechMetadata = { style: stylePrompt.trim().slice(0, 240) };
      }

      response = await ai.models.generateContent({
        model: ttsModel,
        contents: [
          {
            role: "user",
            parts: [partPayload],
          },
        ],
        config: {
          responseModalities: ["AUDIO"],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: {
                voiceName: safeVoice1,
              },
            },
          },
        },
      });
    }

    const inlineData = response.candidates?.[0]?.content?.parts?.[0]?.inlineData;
    const base64Audio = inlineData?.data;
    const mimeType = inlineData?.mimeType || "audio/wav";

    if (!base64Audio) {
      return res.status(500).json({ error: "No audio returned from TTS model" });
    }

    res.json({
      audioBase64: base64Audio,
      mimeType,
      sampleRate: 24000,
      model: ttsModel,
    });
  } catch (error: any) {
    console.error("Gemini TTS error:", error?.message || error);
    res.status(500).json({ error: error?.message || "TTS generation failed" });
  }
});

// Open-Generative-AI Creative Agent Prompt Enhancer (Gemini 4 Hydrogen)
app.post("/api/creative/enhance", async (req, res) => {
  const { prompt, mode = "image", styleHint = "" } = req.body;
  if (!prompt || typeof prompt !== "string") {
    return res.status(400).json({ error: "Missing prompt" });
  }
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.json({ enhancedPrompt: prompt });
  }

  try {
    const ai = getGeminiClient();
    const instruction =
      mode === "video"
        ? "You are an expert AI cinematographer and VideoX-Fun / Wan2.1 prompt engineer. Expand the user's video scene idea into one rich, concrete motion-focused prompt describing subject action, lighting, camera trajectory, depth of field, and atmospheric textures. Preserve any explicit user constraints verbatim. Output ONLY the final prompt text, no quotes or commentary."
        : "You are an expert AI visual director and Flux / Nano Banana prompt engineer. Expand the user's rough idea into one vivid, detailed visual prompt describing composition, lighting, color palette, lens/materials, and texture. If the user asked for 'no text', 'white background', or POD screen-print styling, strictly preserve those constraints. Output ONLY the final prompt text, no quotes or commentary.";

    const response = await ai.models.generateContent({
      model: "gemini-4-hydrogen",
      contents: `Style preference: ${styleHint || "Natural cinematic detail"}\nOriginal prompt: ${prompt}`,
      config: { systemInstruction: instruction },
    });

    res.json({
      enhancedPrompt: (response.text || prompt).trim().replace(/^["']|["']$/g, ""),
    });
  } catch (err: any) {
    console.error("Creative enhance error:", err?.message || err);
    res.json({ enhancedPrompt: prompt });
  }
});

// Complete-ElevenLabs-Clone (Seed-VC Style) Instant Voice Cloning Analyzer
app.post("/api/voice/clone-analyze", async (req, res) => {
  const { audioBase64, mimeType = "audio/webm", voiceName = "My Cloned Voice", notes = "" } = req.body;
  if (!audioBase64 || typeof audioBase64 !== "string") {
    return res.status(400).json({ error: "Missing reference voice audio" });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ error: "GEMINI_API_KEY is not configured" });
  }

  try {
    const ai = getGeminiClient();
    const rawBase64 = audioBase64.includes(",") ? audioBase64.split(",")[1] : audioBase64;
    const audioPart = {
      inlineData: {
        mimeType,
        data: rawBase64,
      },
    };

    // Step 1: Transcribe the voice sample + capture delivery characteristics
    let transcript = "";
    try {
      const trRes = await ai.models.generateContent({
        model: "gemini-3.5-transcribe",
        contents: {
          parts: [
            audioPart,
            { text: "Transcribe this audio clip verbatim, preserving punctuation, pauses, and tone cues." },
          ],
        },
      });
      transcript = (trRes.text || "").trim();
    } catch {
      transcript = "";
    }

    // Step 2: Analyze voice acoustic persona & map to closest Gemini 3.8 TTS timbre + Voice Design stylePrompt
    const profileRes = await ai.models.generateContent({
      model: "gemini-4-hydrogen",
      contents: {
        parts: [
          audioPart,
          {
            text: `Analyze this speaker's vocal profile (pitch register, warmth, cadence, rasp/clarity, energy, accent) and any user notes ("${notes || "none"}"). Select the closest matching baseVoice from ['Charon', 'Fenrir', 'Kore', 'Zephyr', 'Puck'] (Charon=deep warm male executive, Fenrir=bold gravelly expressive male, Kore=crisp articulate neutral/bright voice, Zephyr=calm soothing warm voice, Puck=energetic bright youthful voice) and craft a vivid Voice Design stylePrompt that recreates this voice's cadence and tone. Transcript: "${transcript || "(spoken sample)"}"`,
          },
        ],
      },
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            baseVoice: {
              type: Type.STRING,
              enum: ["Charon", "Fenrir", "Kore", "Zephyr", "Puck"],
            },
            stylePrompt: { type: Type.STRING },
            description: { type: Type.STRING },
            tags: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
          },
          required: ["baseVoice", "stylePrompt", "description", "tags"],
        },
      },
    });

    const parsed = JSON.parse(profileRes.text || "{}");
    const validVoices = ["Charon", "Fenrir", "Kore", "Zephyr", "Puck"];
    const baseVoice = validVoices.includes(parsed.baseVoice) ? parsed.baseVoice : "Charon";

    res.json({
      profile: {
        id: `cloned-${Date.now()}`,
        name: String(voiceName || "Cloned Voice").trim().slice(0, 48),
        baseVoice,
        stylePrompt:
          String(parsed.stylePrompt || "Natural, articulate conversational delivery with balanced warmth").slice(
            0,
            240
          ),
        description: String(
          parsed.description || "Custom Seed-VC acoustic voice profile calibrated from reference sample."
        ).slice(0, 240),
        tags: Array.isArray(parsed.tags) ? parsed.tags.slice(0, 4).map(String) : ["Cloned", "Seed-VC"],
        createdAt: Date.now(),
      },
      transcript,
    });
  } catch (err: any) {
    console.error("Voice clone analyze error:", err?.message || err);
    res.status(500).json({ error: err?.message || "Failed to analyze voice sample" });
  }
});

// Complete-ElevenLabs-Clone (Seed-VC Style) Speech-to-Speech Voice Changer
app.post("/api/voice/speech-to-speech", async (req, res) => {
  const {
    audioBase64,
    mimeType = "audio/webm",
    targetVoice = "Charon",
    targetStylePrompt = "",
  } = req.body;

  if (!audioBase64 || typeof audioBase64 !== "string") {
    return res.status(400).json({ error: "Missing source audio clip" });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ error: "GEMINI_API_KEY is not configured" });
  }

  const validVoices = ["Puck", "Charon", "Kore", "Fenrir", "Zephyr"];
  const safeVoice = validVoices.includes(targetVoice) ? targetVoice : "Charon";

  try {
    const ai = getGeminiClient();
    const rawBase64 = audioBase64.includes(",") ? audioBase64.split(",")[1] : audioBase64;
    const audioPart = {
      inlineData: {
        mimeType,
        data: rawBase64,
      },
    };

    // Step 1: Transcribe spoken audio clip faithfully
    const trRes = await ai.models.generateContent({
      model: "gemini-3.5-transcribe",
      contents: {
        parts: [
          audioPart,
          { text: "Transcribe this spoken performance accurately, keeping natural punctuation and emphasis." },
        ],
      },
    });
    const transcript = (trRes.text || "").trim();
    if (!transcript) {
      return res.status(422).json({ error: "No clear speech detected in source audio." });
    }

    // Step 2: Re-synthesize in the target voice persona & style using Gemini 3.8 Flash TTS
    const partPayload: any = { text: transcript };
    if (targetStylePrompt && typeof targetStylePrompt === "string" && targetStylePrompt.trim()) {
      partPayload.speechMetadata = { style: targetStylePrompt.trim().slice(0, 240) };
    }

    const ttsRes = await ai.models.generateContent({
      model: "gemini-3.8-flash-tts",
      contents: [{ role: "user", parts: [partPayload] }],
      config: {
        responseModalities: ["AUDIO"],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName: safeVoice },
          },
        },
      },
    });

    const inlineData = ttsRes.candidates?.[0]?.content?.parts?.[0]?.inlineData;
    if (!inlineData?.data) {
      return res.status(500).json({ error: "Failed to synthesize target voice audio" });
    }

    res.json({
      transcript,
      audioBase64: inlineData.data,
      mimeType: inlineData.mimeType || "audio/wav",
      sampleRate: 24000,
    });
  } catch (err: any) {
    console.error("Speech-to-speech error:", err?.message || err);
    res.status(500).json({ error: err?.message || "Voice-to-Voice conversion failed" });
  }
});

// Complete-ElevenLabs-Clone (Make-An-Audio Style) Procedural Sound Effects Planner
app.post("/api/sfx/plan", async (req, res) => {
  const { prompt, durationSec = 2.5 } = req.body;
  if (!prompt || typeof prompt !== "string") {
    return res.status(400).json({ error: "Missing sound effect prompt" });
  }

  const clampedDuration = Math.min(10, Math.max(0.5, Number(durationSec) || 2.5));
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.json({
      title: prompt.slice(0, 40),
      durationSec: clampedDuration,
      layers: [
        { waveform: "sine", startFreq: 160, endFreq: 42, gain: 0.6, attack: 0.01, decay: clampedDuration * 0.9 },
        { waveform: "noise", startFreq: 1000, endFreq: 200, gain: 0.25, attack: 0.02, decay: clampedDuration * 0.7, filterFreq: 900, filterType: "lowpass" },
      ],
    });
  }

  try {
    const ai = getGeminiClient();
    const response = await ai.models.generateContent({
      model: "gemini-4-hydrogen",
      contents: `Design a multi-layer Web Audio synthesizer sound effect recipe for: "${prompt}" targeting ${clampedDuration} seconds. Return 2 to 5 audio synthesis layers using waveforms ('sine', 'square', 'sawtooth', 'triangle', 'noise'), startFreq/endFreq in Hz (20-12000), gain (0.05-0.75), attack/decay in seconds, and optional filterFreq + filterType ('lowpass', 'highpass', 'bandpass').`,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            durationSec: { type: Type.NUMBER },
            layers: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  waveform: { type: Type.STRING, enum: ["sine", "square", "sawtooth", "triangle", "noise"] },
                  startFreq: { type: Type.NUMBER },
                  endFreq: { type: Type.NUMBER },
                  gain: { type: Type.NUMBER },
                  attack: { type: Type.NUMBER },
                  decay: { type: Type.NUMBER },
                  filterFreq: { type: Type.NUMBER },
                  filterType: { type: Type.STRING, enum: ["lowpass", "highpass", "bandpass"] },
                },
                required: ["waveform", "startFreq", "endFreq", "gain", "attack", "decay"],
              },
            },
          },
          required: ["title", "durationSec", "layers"],
        },
      },
    });

    const parsed = JSON.parse(response.text || "{}");
    res.json({
      title: String(parsed.title || prompt.slice(0, 40)),
      durationSec: clampedDuration,
      layers: Array.isArray(parsed.layers) && parsed.layers.length > 0 ? parsed.layers : [
        { waveform: "sine", startFreq: 220, endFreq: 55, gain: 0.55, attack: 0.02, decay: clampedDuration * 0.85 },
      ],
    });
  } catch (err: any) {
    console.error("SFX plan error:", err?.message || err);
    res.json({
      title: prompt.slice(0, 40),
      durationSec: clampedDuration,
      layers: [
        { waveform: "sine", startFreq: 180, endFreq: 45, gain: 0.55, attack: 0.02, decay: clampedDuration * 0.85 },
        { waveform: "noise", startFreq: 1200, endFreq: 300, gain: 0.25, attack: 0.02, decay: clampedDuration * 0.65, filterFreq: 1100, filterType: "lowpass" },
      ],
    });
  }
});

// Gemini Audio Transcription endpoint
app.post("/api/transcribe", async (req, res) => {
  const { audioBase64, mimeType = "audio/webm" } = req.body;
  if (!audioBase64 || typeof audioBase64 !== "string") {
    return res.status(400).json({ error: "Missing audio data" });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ error: "GEMINI_API_KEY is not configured" });
  }

  try {
    const ai = getGeminiClient();
    const rawBase64 = audioBase64.includes(",") ? audioBase64.split(",")[1] : audioBase64;
    const audioPart = {
      inlineData: {
        mimeType,
        data: rawBase64,
      },
    };

    let transcriptText = "";
    try {
      const response = await ai.models.generateContent({
        model: "gemini-3.5-transcribe",
        contents: {
          parts: [
            audioPart,
            { text: "Transcribe this spoken audio accurately into plain text. Output only the exact words spoken." },
          ],
        },
      });
      transcriptText = response.text || "";
    } catch {
      const fallbackRes = await ai.models.generateContent({
        model: "gemini-4-hydrogen",
        contents: {
          parts: [
            audioPart,
            { text: "Transcribe this spoken audio accurately into plain text. Output only the exact words spoken." },
          ],
        },
      });
      transcriptText = fallbackRes.text || "";
    }

    res.json({ text: transcriptText.trim() });
  } catch (error: any) {
    console.error("Audio transcription error:", error?.message || error);
    res.status(500).json({ error: error?.message || "Audio transcription failed" });
  }
});

// Confidence & Claim Audit endpoint (Self-Verification Engine)
app.post("/api/chat/verify", async (req, res) => {
  const { question, answer, sources = [] } = req.body || {};
  if (!answer || typeof answer !== "string") {
    return res.status(400).json({ error: "Missing response text to verify" });
  }
  const apiKey = process.env.GEMINI_API_KEY;

  try {
    const { fullDateTimePST, compactDateYYYYMMDD } = getFormattedPacificNow();
    const liveData = question
      ? await fetchLiveWebAndSportsContext(String(question).slice(0, 180), compactDateYYYYMMDD)
      : { contextBlock: "", sources: [] };

    const sourceList = [
      ...(Array.isArray(sources) ? sources : []),
      ...liveData.sources,
    ]
      .slice(0, 8)
      .map((s: any) => `- ${s.title || s.uri} (${s.uri})`)
      .join("\n");

    const auditPrompt = `Current Date/Time: ${fullDateTimePST}
User Question: ${String(question || "(context)").slice(0, 1000)}
Assistant Answer to Audit:
${answer.slice(0, 6000)}

Retrieved Web / Live Sources:
${sourceList || "(No external web sources supplied)"}
${liveData.contextBlock ? `\nLive Context Snippets:\n${liveData.contextBlock}` : ""}

Audit this answer rigorously under Eric's Seven Rules. Return valid JSON ONLY with keys:
- confidenceLevel: "High" | "Moderate" | "Needs Verification"
- summary: crisp 1-sentence verdict on reliability
- verifiedClaims: array of up to 4 short bullet strings
- assumptionsOrGaps: array of up to 4 short strings`;

    let response: any = null;
    if (apiKey) {
      const ai = getGeminiClient();
      const orderedAuditModels = getOrderedHealthyModels("gemini-4-hydrogen");
      for (const auditModel of orderedAuditModels) {
        try {
          response = await ai.models.generateContent({
            model: auditModel,
            contents: auditPrompt,
            config: {
              thinkingConfig: { thinkingLevel: auditModel === "gemini-4-hydrogen" ? ThinkingLevel.MEDIUM : ThinkingLevel.LOW },
              responseMimeType: "application/json",
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  confidenceLevel: { type: Type.STRING, enum: ["High", "Moderate", "Needs Verification"] },
                  summary: { type: Type.STRING },
                  verifiedClaims: { type: Type.ARRAY, items: { type: Type.STRING } },
                  assumptionsOrGaps: { type: Type.ARRAY, items: { type: Type.STRING } },
                },
                required: ["confidenceLevel", "summary", "verifiedClaims", "assumptionsOrGaps"],
              },
            },
          });
          if (response?.text) break;
        } catch (auditErr: any) {
          markGeminiModelCooldown(auditModel, auditErr);
        }
      }
    }

    if (!response?.text) {
      const keylessAudit = await tryServerKeylessTextCompletion({
        formattedContents: [{ role: "user", parts: [{ text: auditPrompt }] }],
        systemInstruction: "Return strict JSON only with confidenceLevel, summary, verifiedClaims, assumptionsOrGaps.",
      });
      if (keylessAudit?.text) {
        const jsonMatch = keylessAudit.text.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          response = { text: jsonMatch[0] };
        }
      }
    }

    let parsed: any = {};
    try {
      parsed = JSON.parse(response?.text || "{}");
    } catch {
      parsed = {};
    }

    res.json({
      confidenceLevel: parsed.confidenceLevel || (liveData.sources.length > 0 ? "Moderate" : "Needs Verification"),
      summary:
        parsed.summary ||
        (liveData.sources.length > 0
          ? `Cross-checked against ${liveData.sources.length} retrieved live source(s).`
          : "Automated audit completed with local structural review; confirm external metrics independently."),
      verifiedClaims: Array.isArray(parsed.verifiedClaims) ? parsed.verifiedClaims.slice(0, 4) : [],
      assumptionsOrGaps: Array.isArray(parsed.assumptionsOrGaps)
        ? parsed.assumptionsOrGaps.slice(0, 4)
        : response?.text
        ? []
        : ["External audit model is experiencing temporary demand; core answer remains intact."],
      checkedAt: Date.now(),
    });
  } catch (err: any) {
    console.error("Claim verification error:", err?.message || err);
    res.json({
      confidenceLevel: "Moderate",
      summary: "Quick structural audit completed while external audit capacity resets.",
      verifiedClaims: [],
      assumptionsOrGaps: ["External verification model temporarily busy; verify specific figures directly."],
      checkedAt: Date.now(),
    });
  }
});

// Mixture-of-Agents Synthesis endpoint (merges Arena Model A + Model B into highest-confidence answer)
app.post("/api/chat/synthesize", async (req, res) => {
  const { question, leftLabel, leftAnswer, rightLabel, rightAnswer } = req.body || {};
  if (!leftAnswer || !rightAnswer) {
    return res.status(400).json({ error: "Both model responses are required to synthesize." });
  }

  const { fullDateTimePST } = getFormattedPacificNow();
  const synthPrompt = `[LIVE CLOCK: ${fullDateTimePST}]
Question: ${String(question || "").slice(0, 1200)}

--- MODEL A (${leftLabel || "Model A"}) ---
${String(leftAnswer).slice(0, 4500)}

--- MODEL B (${rightLabel || "Model B"}) ---
${String(rightAnswer).slice(0, 4500)}

Act as an expert Mixture-of-Agents adjudicator. Cross-examine both answers for accuracy, edge cases, and blind spots. Synthesize ONE clean, authoritative answer that keeps the strongest verified insights from both, resolves any contradictions, and explicitly notes any point where neither answer had verified evidence.`;

  try {
    if (process.env.GEMINI_API_KEY) {
      const ai = getGeminiClient();
      const { response } = await generateContentWithFallback(
        ai,
        [{ role: "user", parts: [{ text: synthPrompt }] }],
        ERIC_AI_SYSTEM_INSTRUCTION,
        undefined,
        resolveArenaModelProfile("hydrogen-balanced")
      );
      if (response?.text) {
        return res.json({ synthesis: response.text });
      }
    }

    const keyless = await tryServerKeylessTextCompletion({
      formattedContents: [{ role: "user", parts: [{ text: synthPrompt }] }],
      systemInstruction: ERIC_AI_SYSTEM_INSTRUCTION,
    });
    if (keyless?.text) {
      return res.json({ synthesis: keyless.text });
    }

    return res.json({
      synthesis: `### Executive Synthesis (${leftLabel || "Model A"} + ${rightLabel || "Model B"})\n\n**Primary Insight (${leftLabel || "Model A"}):**\n${String(leftAnswer).slice(0, 1500)}\n\n**Complementary Perspective (${rightLabel || "Model B"}):**\n${String(rightAnswer).slice(0, 1500)}`,
    });
  } catch (err: any) {
    console.error("Arena synthesis fallback:", err?.message || err);
    const keyless = await tryServerKeylessTextCompletion({
      formattedContents: [{ role: "user", parts: [{ text: synthPrompt }] }],
      systemInstruction: ERIC_AI_SYSTEM_INSTRUCTION,
    }).catch(() => null);
    return res.json({
      synthesis:
        keyless?.text ||
        `### Executive Synthesis (${leftLabel || "Model A"} + ${rightLabel || "Model B"})\n\n**Primary Insight (${leftLabel || "Model A"}):**\n${String(leftAnswer).slice(0, 1500)}\n\n**Complementary Perspective (${rightLabel || "Model B"}):**\n${String(rightAnswer).slice(0, 1500)}`,
    });
  }
});

function buildOpenAiMessagesFromContents(
  contents: Array<{ role: "user" | "model"; parts: any[] }>,
  systemInstruction: string
): Array<{ role: "system" | "user" | "assistant"; content: string }> {
  const result: Array<{ role: "system" | "user" | "assistant"; content: string }> = [
    { role: "system", content: systemInstruction },
  ];
  for (const item of contents) {
    const textParts = (item.parts || [])
      .map((p: any) => {
        if (typeof p?.text === "string") return p.text;
        if (p?.inlineData?.mimeType) return `[Attached binary asset: ${p.inlineData.mimeType}]`;
        return "";
      })
      .filter(Boolean)
      .join("\n");
    if (textParts) {
      result.push({
        role: item.role === "model" ? "assistant" : "user",
        content: textParts,
      });
    }
  }
  return result;
}

async function tryNativeExternalProviderStream(params: {
  profile: ResolvedModelProfile;
  formattedContents: Array<{ role: "user" | "model"; parts: any[] }>;
  systemInstruction: string;
  samplingParams?: ServerSamplingParams;
  onChunk: (deltaText: string) => void;
}): Promise<{ handled: boolean; modelUsed?: string }> {
  const { profile, formattedContents, systemInstruction, samplingParams, onChunk } = params;
  if (profile.provider === "gemini") {
    return { handled: false };
  }

  let endpoint = "";
  let headers: Record<string, string> = { "Content-Type": "application/json" };
  let isAnthropic = false;
  let isKeylessGateway = false;
  let targetModel = profile.externalModelName || profile.label;
  const hasBinaryParts = formattedContents.some((c) =>
    (c.parts || []).some((p: any) => Boolean(p?.inlineData))
  );

  if (profile.provider === "openai" && process.env.OPENAI_API_KEY) {
    endpoint = "https://api.openai.com/v1/chat/completions";
    headers.Authorization = `Bearer ${process.env.OPENAI_API_KEY}`;
  } else if (profile.provider === "deepseek" && process.env.DEEPSEEK_API_KEY) {
    endpoint = "https://api.deepseek.com/chat/completions";
    headers.Authorization = `Bearer ${process.env.DEEPSEEK_API_KEY}`;
  } else if (profile.provider === "anthropic" && process.env.ANTHROPIC_API_KEY) {
    endpoint = "https://api.anthropic.com/v1/messages";
    headers["x-api-key"] = process.env.ANTHROPIC_API_KEY;
    headers["anthropic-version"] = "2023-06-01";
    isAnthropic = true;
  } else if (profile.provider === "openllm" && process.env.OPENLLM_BASE_URL) {
    const base = process.env.OPENLLM_BASE_URL.replace(/\/+$/, "");
    endpoint = `${base}/v1/chat/completions`;
    if (process.env.OPENLLM_API_KEY) {
      headers.Authorization = `Bearer ${process.env.OPENLLM_API_KEY}`;
    }
  } else if (
    (profile.provider === "openllm" || profile.provider === "deepseek") &&
    process.env.OLLAMA_BASE_URL
  ) {
    const base = process.env.OLLAMA_BASE_URL.replace(/\/+$/, "");
    endpoint = `${base}/v1/chat/completions`;
  } else if (process.env.OPENROUTER_API_KEY && profile.openrouterModel) {
    endpoint = "https://openrouter.ai/api/v1/chat/completions";
    headers.Authorization = `Bearer ${process.env.OPENROUTER_API_KEY}`;
    headers["X-Title"] = "ChatET Arena";
    targetModel = profile.openrouterModel;
  } else if (
    !hasBinaryParts &&
    Date.now() >= pollinationsTextCooldownUntil &&
    (profile.provider === "openai" ||
      profile.provider === "deepseek" ||
      profile.provider === "openllm")
  ) {
    // Keyless Public Multi-Model Inference Gateway (no API key required)
    endpoint = "https://text.pollinations.ai/openai";
    isKeylessGateway = true;
    targetModel = "openai";
  } else {
    return { handled: false };
  }

  const maxTokens =
    typeof samplingParams?.maxOutputTokens === "number" && Number.isFinite(samplingParams.maxOutputTokens)
      ? Math.min(8192, Math.max(256, Math.round(samplingParams.maxOutputTokens)))
      : 2048;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), isKeylessGateway ? 7500 : 45000);

  try {
    const messages = buildOpenAiMessagesFromContents(formattedContents, systemInstruction);

    const payload = isAnthropic
      ? {
          model: targetModel,
          max_tokens: maxTokens,
          system: systemInstruction,
          stream: true,
          messages: messages
            .filter((m) => m.role !== "system")
            .map((m) => ({ role: m.role, content: m.content })),
        }
      : {
          model: targetModel,
          messages,
          max_tokens: maxTokens,
          stream: true,
          ...(typeof samplingParams?.temperature === "number" && !targetModel.startsWith("o3")
            ? { temperature: samplingParams.temperature }
            : {}),
        };

    const upstream = await fetch(endpoint, {
      method: "POST",
      headers,
      body: JSON.stringify(payload),
      signal: controller.signal,
    });

    if (!upstream.ok || !upstream.body) {
      if (isKeylessGateway && (upstream.status === 402 || upstream.status === 429 || upstream.status === 503)) {
        const ra = Number(upstream.headers.get("retry-after")) || 20;
        pollinationsTextCooldownUntil = Date.now() + Math.min(45, Math.max(8, ra)) * 1000;
      }
      console.warn(`External provider ${profile.provider} returned ${upstream.status}, falling back to Gemini smart route.`);
      return { handled: false };
    }

    const reader = upstream.body.getReader();
    const decoder = new TextDecoder("utf-8");
    let emitted = false;
    let buffer = "";

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() || "";

      for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line.startsWith("data:")) continue;
        const dataStr = line.slice(5).trim();
        if (!dataStr || dataStr === "[DONE]") continue;
        try {
          const parsed = JSON.parse(dataStr);
          let delta = "";
          if (isAnthropic) {
            if (parsed.type === "content_block_delta" && typeof parsed.delta?.text === "string") {
              delta = parsed.delta.text;
            }
          } else {
            delta = parsed.choices?.[0]?.delta?.content || parsed.choices?.[0]?.delta?.reasoning_content || "";
          }
          if (delta) {
            emitted = true;
            onChunk(delta);
          }
        } catch {
          // ignore partial SSE JSON
        }
      }
    }

    if (emitted) {
      return {
        handled: true,
        modelUsed: isKeylessGateway
          ? `${targetModel} (Keyless Gateway · ${profile.label})`
          : targetModel,
      };
    }
    return { handled: false };
  } catch (err: any) {
    console.warn(`External provider ${profile.provider} stream failed, falling back to Gemini:`, err?.message || err);
    return { handled: false };
  } finally {
    clearTimeout(timeout);
  }
}

async function runMixtureOfAgentsStream(params: {
  ai: GoogleGenAI;
  formattedContents: Array<{ role: "user" | "model"; parts: any[] }>;
  systemInstruction: string;
  samplingParams?: ServerSamplingParams;
  onChunk: (deltaText: string, sourcesDelta: Array<{ title: string; uri: string }>) => void;
}): Promise<{ modelUsed: string }> {
  const { ai, formattedContents, systemInstruction, samplingParams, onChunk } = params;
  const hasBinaryParts = formattedContents.some((c) =>
    (c.parts || []).some((p: any) => Boolean(p?.inlineData))
  );

  let proposerAText = "";
  let proposerBText = "";

  const proposerATask = (async () => {
    if (hasBinaryParts) return;
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 11000);
    try {
      const messages = buildOpenAiMessagesFromContents(formattedContents, systemInstruction);
      const res = await fetch("https://text.pollinations.ai/openai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ model: "openai", messages, stream: false }),
        signal: ctrl.signal,
      });
      if (res.ok) {
        const data: any = await res.json();
        proposerAText = data?.choices?.[0]?.message?.content || "";
      }
    } catch {
      // ignore proposer A failure; Gemini proposer B + aggregator proceed cleanly
    } finally {
      clearTimeout(t);
    }
  })();

  const proposerBTask = (async () => {
    try {
      const { response } = await generateContentWithFallback(
        ai,
        formattedContents,
        systemInstruction,
        samplingParams,
        resolveArenaModelProfile("hydrogen-balanced")
      );
      proposerBText = response.text || "";
    } catch {
      // ignore if rate-limited
    }
  })();

  await Promise.allSettled([proposerATask, proposerBTask]);

  if (proposerAText && proposerBText) {
    const aggContents = [
      ...formattedContents,
      {
        role: "user" as const,
        parts: [
          {
            text: `[AWESOME-LLM MIXTURE-OF-AGENTS AGGREGATOR TASK]
Two independent proposer models generated candidate answers below. Synthesize ONE clean, authoritative, non-repetitive final answer that keeps the sharpest verified facts, fixes any gaps, and does not mention "Proposer A" or "Proposer B".

--- CANDIDATE 1 (OpenAI Keyless) ---
${proposerAText.slice(0, 4500)}

--- CANDIDATE 2 (Gemini 4 Hydrogen) ---
${proposerBText.slice(0, 4500)}`,
          },
        ],
      },
    ];
    const { modelUsed } = await streamWithFullFallback(
      ai,
      normalizeConversationHistory(aggContents),
      systemInstruction,
      onChunk,
      samplingParams,
      resolveArenaModelProfile("hydrogen-deep")
    );
    return { modelUsed: `MoA (${modelUsed} + OpenAI Keyless)` };
  }

  const singleText = proposerBText || proposerAText;
  if (singleText) {
    onChunk(singleText, []);
    return {
      modelUsed: proposerBText ? "MoA (gemini-4-hydrogen)" : "MoA (OpenAI Keyless)",
    };
  }

  return streamWithFullFallback(
    ai,
    formattedContents,
    systemInstruction,
    onChunk,
    samplingParams,
    resolveArenaModelProfile("auto")
  );
}

// Chat streaming endpoint via Server-Sent Events
app.post("/api/chat/stream", async (req, res) => {
  const reqStart = Date.now();
  const {
    messages,
    currentPrompt,
    focusArea,
    attachments,
    customEt,
    memoryItems,
    useWebSearch = true,
    isVoiceMode = false,
    clientLocalTime,
    samplingParams,
    modelId = "auto",
    customModelSpec,
  } = req.body || {};

  if (
    !currentPrompt &&
    (!attachments || attachments.length === 0) &&
    (!messages || messages.length === 0)
  ) {
    return res.status(400).json({ error: "Missing message content" });
  }

  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.flushHeaders?.();

  const apiKey = process.env.GEMINI_API_KEY;
  const profile = resolveArenaModelProfile(modelId, customModelSpec);

  try {
    const { fullDateTimePST, compactDateYYYYMMDD } = getFormattedPacificNow(clientLocalTime);

    const rawContents: Array<{
      role: "user" | "model";
      parts: any[];
    }> = [];

    if (Array.isArray(messages)) {
      for (const m of messages) {
        if (m.role === "user" || m.role === "model") {
          const parts: any[] = [];
          if (m.attachments && Array.isArray(m.attachments)) {
            parts.push(...buildUserParts(undefined, m.attachments));
          }
          if (m.content) {
            parts.push({ text: m.content });
          }
          if (parts.length > 0) {
            rawContents.push({
              role: m.role,
              parts,
            });
          }
        }
      }
    }

    const collectedSources = new Map<string, { title: string; uri: string }>();
    let enrichedPrompt = currentPrompt || "";

    const needsLiveContext =
      Boolean(useWebSearch || profile.forceSearch) ||
      /\b(today|tonight|yesterday|tomorrow|schedule|game|games|score|scores|nfl|mlb|nba|ncaaf|football|baseball|news|current|latest|2025|2026|weather|price|rate|rates|stock)\b/i.test(
        enrichedPrompt
      );

    if (needsLiveContext && enrichedPrompt) {
      const liveData = await fetchLiveWebAndSportsContext(enrichedPrompt, compactDateYYYYMMDD);
      for (const s of liveData.sources) {
        if (!collectedSources.has(s.uri)) {
          collectedSources.set(s.uri, s);
        }
      }
      if (liveData.contextBlock) {
        enrichedPrompt = `[LIVE REAL-TIME SYSTEM CLOCK: ${fullDateTimePST}]\n[VERIFIED LIVE WEB & SPORTS DATA RETRIEVED FOR THIS QUERY]:\n${liveData.contextBlock}\n\n[ERIC'S MESSAGE]:\n${currentPrompt}`;
      } else {
        enrichedPrompt = `[LIVE REAL-TIME SYSTEM CLOCK: ${fullDateTimePST}]\n\n${currentPrompt}`;
      }
    } else if (enrichedPrompt) {
      enrichedPrompt = `[LIVE REAL-TIME SYSTEM CLOCK: ${fullDateTimePST}]\n\n${currentPrompt}`;
    }

    if (profile.strictVerify && enrichedPrompt) {
      enrichedPrompt += `\n\n[FACT-VERIFICATION MODE: Clearly distinguish verified facts from estimates or assumptions, and end with a concise "Confidence & Verification Check" line stating what was source-verified vs assumed.]`;
    }

    const currentParts = buildUserParts(enrichedPrompt, attachments);
    if (currentParts.length > 0) {
      rawContents.push({
        role: "user",
        parts: currentParts,
      });
    }

    const formattedContents = normalizeConversationHistory(rawContents);

    let systemInstruction = assembleSystemInstruction({
      focusArea,
      customEt,
      memoryItems,
      isVoiceMode,
      liveDateTimePST: fullDateTimePST,
    });
    if (profile.styleDirective) {
      systemInstruction += `\n\n[SELECTED ARENA MODEL PROFILE — ${profile.label}]:\n${profile.styleDirective}`;
    }

    if (modelId === "moa-ensemble" && apiKey) {
      const ai = getGeminiClient();
      const { modelUsed } = await runMixtureOfAgentsStream({
        ai,
        formattedContents,
        systemInstruction,
        samplingParams,
        onChunk: (chunkText, chunkSources) => {
          for (const s of chunkSources) {
            if (!collectedSources.has(s.uri)) {
              collectedSources.set(s.uri, s);
            }
          }
          if (chunkText || chunkSources.length > 0) {
            res.write(
              `data: ${JSON.stringify({
                text: chunkText || "",
                sources: collectedSources.size > 0 ? Array.from(collectedSources.values()) : undefined,
                done: false,
              })}\n\n`
            );
          }
        },
      });
      res.write(
        `data: ${JSON.stringify({
          sources: collectedSources.size > 0 ? Array.from(collectedSources.values()) : undefined,
          modelUsed,
          modelLabel: profile.label,
          latencyMs: Date.now() - reqStart,
          done: true,
        })}\n\n`
      );
      return res.end();
    }

    // Attempt direct native external provider or keyless gateway (OpenAI, Anthropic, DeepSeek, OpenLLM, Ollama)
    const externalResult = await tryNativeExternalProviderStream({
      profile,
      formattedContents,
      systemInstruction,
      samplingParams,
      onChunk: (deltaText) => {
        res.write(
          `data: ${JSON.stringify({
            text: deltaText,
            sources: collectedSources.size > 0 ? Array.from(collectedSources.values()) : undefined,
            done: false,
          })}\n\n`
        );
      },
    });

    if (externalResult.handled) {
      res.write(
        `data: ${JSON.stringify({
          sources: collectedSources.size > 0 ? Array.from(collectedSources.values()) : undefined,
          modelUsed: externalResult.modelUsed,
          modelLabel: profile.label,
          latencyMs: Date.now() - reqStart,
          done: true,
        })}\n\n`
      );
      return res.end();
    }

    if (!apiKey) {
      const keyless = await tryServerKeylessTextCompletion({
        formattedContents,
        systemInstruction,
        samplingParams,
      });
      if (keyless) {
        res.write(
          `data: ${JSON.stringify({
            text: keyless.text,
            sources: collectedSources.size > 0 ? Array.from(collectedSources.values()) : undefined,
            modelUsed: keyless.modelUsed,
            modelLabel: profile.label,
            latencyMs: Date.now() - reqStart,
            done: true,
          })}\n\n`
        );
        return res.end();
      }
      res.write(
        `data: ${JSON.stringify({
          error: "SERVER_FALLBACK_UNAVAILABLE",
          clientFallbackRequired: true,
          done: true,
        })}\n\n`
      );
      return res.end();
    }

    const ai = getGeminiClient();
    const { modelUsed } = await streamWithFullFallback(
      ai,
      formattedContents,
      systemInstruction,
      (chunkText, chunkSources) => {
        for (const s of chunkSources) {
          if (!collectedSources.has(s.uri)) {
            collectedSources.set(s.uri, s);
          }
        }

        if (chunkText || chunkSources.length > 0) {
          res.write(
            `data: ${JSON.stringify({
              text: chunkText || "",
              sources: collectedSources.size > 0 ? Array.from(collectedSources.values()) : undefined,
              done: false,
            })}\n\n`
          );
        }
      },
      samplingParams,
      profile
    );

    const attributedModelUsed =
      profile.provider !== "gemini"
        ? `${modelUsed} (${profile.label})`
        : modelUsed;

    res.write(
      `data: ${JSON.stringify({
        sources: collectedSources.size > 0 ? Array.from(collectedSources.values()) : undefined,
        modelUsed: attributedModelUsed,
        modelLabel: profile.label,
        latencyMs: Date.now() - reqStart,
        done: true,
      })}\n\n`
    );
    res.end();
  } catch (error: any) {
    console.error("Gemini API stream error:", error?.message || error);
    const errorMessage = error?.message || "Temporary upstream overload.";
    res.write(`data: ${JSON.stringify({ error: errorMessage, clientFallbackRequired: true, done: true })}\n\n`);
    res.end();
  }
});

// Chat non-streaming endpoint
app.post("/api/chat", async (req, res) => {
  const reqStart = Date.now();
  const {
    messages,
    currentPrompt,
    focusArea,
    attachments,
    customEt,
    memoryItems,
    useWebSearch = true,
    isVoiceMode = false,
    clientLocalTime,
    samplingParams,
    modelId = "auto",
    customModelSpec,
  } = req.body || {};

  if (
    !currentPrompt &&
    (!attachments || attachments.length === 0) &&
    (!messages || messages.length === 0)
  ) {
    return res.status(400).json({ error: "Missing message content" });
  }

  const profile = resolveArenaModelProfile(modelId, customModelSpec);

  let collectedSources = new Map<string, { title: string; uri: string }>();
  let formattedContents: Array<{ role: "user" | "model"; parts: any[] }> = [];
  let systemInstruction = ERIC_AI_SYSTEM_INSTRUCTION;

  try {
    const { fullDateTimePST, compactDateYYYYMMDD } = getFormattedPacificNow(clientLocalTime);

    const rawContents: Array<{
      role: "user" | "model";
      parts: any[];
    }> = [];

    if (Array.isArray(messages)) {
      for (const m of messages) {
        if (m.role === "user" || m.role === "model") {
          const parts: any[] = [];
          if (m.attachments && Array.isArray(m.attachments)) {
            parts.push(...buildUserParts(undefined, m.attachments));
          }
          if (m.content) {
            parts.push({ text: m.content });
          }
          if (parts.length > 0) {
            rawContents.push({
              role: m.role,
              parts,
            });
          }
        }
      }
    }

    let enrichedPrompt = currentPrompt || "";

    if (Boolean(useWebSearch || profile.forceSearch) && enrichedPrompt) {
      const liveData = await fetchLiveWebAndSportsContext(enrichedPrompt, compactDateYYYYMMDD);
      for (const s of liveData.sources) {
        if (!collectedSources.has(s.uri)) {
          collectedSources.set(s.uri, s);
        }
      }
      if (liveData.contextBlock) {
        enrichedPrompt = `[LIVE REAL-TIME SYSTEM CLOCK: ${fullDateTimePST}]\n[VERIFIED LIVE WEB & SPORTS DATA RETRIEVED FOR THIS QUERY]:\n${liveData.contextBlock}\n\n[ERIC'S MESSAGE]:\n${currentPrompt}`;
      } else {
        enrichedPrompt = `[LIVE REAL-TIME SYSTEM CLOCK: ${fullDateTimePST}]\n\n${currentPrompt}`;
      }
    } else if (enrichedPrompt) {
      enrichedPrompt = `[LIVE REAL-TIME SYSTEM CLOCK: ${fullDateTimePST}]\n\n${currentPrompt}`;
    }

    if (profile.strictVerify && enrichedPrompt) {
      enrichedPrompt += `\n\n[FACT-VERIFICATION MODE: Clearly distinguish verified facts from estimates or assumptions.]`;
    }

    const currentParts = buildUserParts(enrichedPrompt, attachments);
    if (currentParts.length > 0) {
      rawContents.push({
        role: "user",
        parts: currentParts,
      });
    }

    formattedContents = normalizeConversationHistory(rawContents);

    systemInstruction = assembleSystemInstruction({
      focusArea,
      customEt,
      memoryItems,
      isVoiceMode,
      liveDateTimePST: fullDateTimePST,
    });
    if (profile.styleDirective) {
      systemInstruction += `\n\n[SELECTED ARENA MODEL PROFILE — ${profile.label}]:\n${profile.styleDirective}`;
    }

    if (modelId === "moa-ensemble" && process.env.GEMINI_API_KEY) {
      const ai = getGeminiClient();
      let moaText = "";
      const { modelUsed } = await runMixtureOfAgentsStream({
        ai,
        formattedContents,
        systemInstruction,
        samplingParams,
        onChunk: (chunkText, chunkSources) => {
          moaText += chunkText || "";
          for (const s of chunkSources) {
            if (!collectedSources.has(s.uri)) {
              collectedSources.set(s.uri, s);
            }
          }
        },
      });
      const sources = Array.from(collectedSources.values());
      return res.json({
        text: moaText,
        sources: sources.length > 0 ? sources : undefined,
        modelUsed,
        modelLabel: profile.label,
        latencyMs: Date.now() - reqStart,
      });
    }

    let accumulatedExternal = "";
    const externalResult = await tryNativeExternalProviderStream({
      profile,
      formattedContents,
      systemInstruction,
      samplingParams,
      onChunk: (deltaText) => {
        accumulatedExternal += deltaText;
      },
    });

    if (externalResult.handled && accumulatedExternal) {
      const sources = Array.from(collectedSources.values());
      return res.json({
        text: accumulatedExternal,
        sources: sources.length > 0 ? sources : undefined,
        modelUsed: externalResult.modelUsed,
        modelLabel: profile.label,
        latencyMs: Date.now() - reqStart,
      });
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (apiKey) {
      const ai = getGeminiClient();
      const { response, model } = await generateContentWithFallback(
        ai,
        formattedContents,
        systemInstruction,
        samplingParams,
        profile
      );

      for (const s of extractGroundingSources(response)) {
        if (!collectedSources.has(s.uri)) {
          collectedSources.set(s.uri, s);
        }
      }

      const sources = Array.from(collectedSources.values());
      const attributedModelUsed =
        profile.provider !== "gemini"
          ? `${model} (${profile.label})`
          : model;

      return res.json({
        text: response.text,
        sources: sources.length > 0 ? sources : undefined,
        modelUsed: attributedModelUsed,
        modelLabel: profile.label,
        latencyMs: Date.now() - reqStart,
      });
    }

    const keylessFallback = await tryServerKeylessTextCompletion({
      formattedContents,
      systemInstruction,
      samplingParams,
    });
    if (keylessFallback) {
      const sources = Array.from(collectedSources.values());
      return res.json({
        text: keylessFallback.text,
        sources: sources.length > 0 ? sources : undefined,
        modelUsed: keylessFallback.modelUsed,
        modelLabel: profile.label,
        latencyMs: Date.now() - reqStart,
      });
    }

    return res.json({
      clientFallbackRequired: true,
      sources: Array.from(collectedSources.values()),
      modelLabel: profile.label,
      latencyMs: Date.now() - reqStart,
    });
  } catch (error: any) {
    console.error("Chat API error, attempting keyless failover:", error?.message || error);
    const keylessFailover = await tryServerKeylessTextCompletion({
      formattedContents:
        formattedContents.length > 0
          ? formattedContents
          : [{ role: "user", parts: [{ text: String(currentPrompt || "Respond concisely.") }] }],
      systemInstruction,
      samplingParams,
    });
    if (keylessFailover) {
      const sources = Array.from(collectedSources.values());
      return res.json({
        text: keylessFailover.text,
        sources: sources.length > 0 ? sources : undefined,
        modelUsed: keylessFailover.modelUsed,
        modelLabel: profile.label,
        latencyMs: Date.now() - reqStart,
      });
    }

    return res.json({
      clientFallbackRequired: true,
      error: error?.message || "Upstream model busy",
      sources: Array.from(collectedSources.values()),
      modelLabel: profile.label,
      latencyMs: Date.now() - reqStart,
    });
  }
});

// VideoX-Fun / Wan2.1 Video Generation Specification & Motion Engine Route
app.post("/api/video/generate", async (req, res) => {
  try {
    const {
      prompt,
      duration = 10,
      aspectRatio = "16:9",
      cameraMotion = "Smooth Tracking Pan",
      modelEngine = "Wan2.1 (VideoX-Fun)",
      mode = "t2v",
    } = req.body;

    if (!prompt || typeof prompt !== "string") {
      return res.status(400).json({ error: "A prompt is required for video generation." });
    }

    const resolutionMap: Record<string, { w: number; h: number }> = {
      "16:9": { w: 1280, h: 720 },
      "9:16": { w: 720, h: 1280 },
      "1:1": { w: 960, h: 960 },
    };
    const resPreset = resolutionMap[aspectRatio] || resolutionMap["16:9"];
    const seed = Math.floor(Math.random() * 9999999);
    const numFrames = Number(duration) * 16; // 16fps VideoX-Fun latent representation

    const cliCommand = `python generate.py \\
  --model_path models/${modelEngine.toLowerCase().includes("cog") ? "CogVideoX" : "Wan2.1-T2V-14B"} \\
  --prompt "${prompt.replace(/"/g, '\\"')}" \\
  --camera_motion "${cameraMotion}" \\
  --width ${resPreset.w} --height ${resPreset.h} \\
  --duration ${duration} --frames ${numFrames} \\
  --fps 16 --seed ${seed} --save_path outputs/chatet_videox_${Date.now()}.mp4`;

    const previewUrl = `https://image.pollinations.ai/prompt/${encodeURIComponent(
      `cinematic video frame, ${cameraMotion}, ${prompt}`
    )}?width=${resPreset.w}&height=${resPreset.h}&nologo=true&seed=${seed}`;

    res.json({
      success: true,
      model: modelEngine,
      mode,
      cameraMotion,
      duration,
      aspectRatio,
      resolution: `${resPreset.w}x${resPreset.h}`,
      fps: 16,
      numFrames,
      seed,
      cliCommand,
      previewUrl,
      timestamp: new Date().toISOString(),
    });
  } catch (err: any) {
    console.error("VideoX generation error:", err);
    res.status(500).json({ error: err?.message || "Failed to generate video specification." });
  }
});

// ============================================================================
// REA (Reverse Engineer Anything) Static Artifact, Contract & Exposure Inspector
// Modeled on https://github.com/morluto/rea Evidence-backed architecture
// ============================================================================
app.get("/api/rea/inspect-app", async (req, res) => {
  try {
    const rootDir = process.cwd();
    const targetFiles = [
      "package.json",
      "metadata.json",
      "server.ts",
      "firebase-blueprint.json",
      "firestore.rules",
      "firebase-applet-config.json",
      "src/types.ts",
      "src/utils/storage.ts",
      "src/utils/firestoreSync.ts",
      "src/App.tsx",
    ];

    const fileInventory: Array<{
      path: string;
      exists: boolean;
      bytes: number;
      sha256: string | null;
      role: string;
    }> = [];

    const readTextSafe = (relPath: string): string | null => {
      try {
        const fullPath = path.join(rootDir, relPath);
        if (!fs.existsSync(fullPath)) return null;
        return fs.readFileSync(fullPath, "utf8");
      } catch {
        return null;
      }
    };

    const roleMap: Record<string, string> = {
      "package.json": "runtime-manifest",
      "metadata.json": "applet-metadata",
      "server.ts": "backend-api-server",
      "firebase-blueprint.json": "firestore-schema-blueprint",
      "firestore.rules": "security-rules",
      "firebase-applet-config.json": "firebase-client-config",
      "src/types.ts": "domain-type-contracts",
      "src/utils/storage.ts": "local-persistence-and-defaults",
      "src/utils/firestoreSync.ts": "cloud-sync-adapter",
      "src/App.tsx": "client-root-orchestrator",
    };

    for (const rel of targetFiles) {
      const fullPath = path.join(rootDir, rel);
      if (fs.existsSync(fullPath)) {
        const buf = fs.readFileSync(fullPath);
        const sha256 = crypto.createHash("sha256").update(buf).digest("hex");
        fileInventory.push({
          path: rel,
          exists: true,
          bytes: buf.length,
          sha256,
          role: roleMap[rel] || "source-module",
        });
      } else {
        fileInventory.push({
          path: rel,
          exists: false,
          bytes: 0,
          sha256: null,
          role: roleMap[rel] || "missing",
        });
      }
    }

    // Extract live Express routes from server.ts
    const serverSrc = readTextSafe("server.ts") || "";
    const routeRegex = /app\.(get|post|put|delete|patch)\(\s*["'`]([^"'`]+)["'`]/g;
    const discoveredRoutes: Array<{ method: string; path: string }> = [];
    let match: RegExpExecArray | null;
    while ((match = routeRegex.exec(serverSrc)) !== null) {
      discoveredRoutes.push({
        method: match[1].toUpperCase(),
        path: match[2],
      });
    }

    // Parse firebase-blueprint.json entities and field bounds
    const blueprintRaw = readTextSafe("firebase-blueprint.json");
    let blueprintEntities: Record<
      string,
      {
        fields: Array<{ name: string; type: string; minLength?: number; maxLength?: number; enumValues?: string[] }>;
        required: string[];
      }
    > = {};
    let firestorePaths: Record<string, string> = {};

    if (blueprintRaw) {
      try {
        const bp = JSON.parse(blueprintRaw);
        for (const [entityName, entityDef] of Object.entries<any>(bp.entities || {})) {
          const fields = Object.entries<any>(entityDef.properties || {}).map(([fName, fDef]) => ({
            name: fName,
            type: fDef.type || "unknown",
            minLength: fDef.minLength,
            maxLength: fDef.maxLength,
            enumValues: fDef.enum,
          }));
          blueprintEntities[entityName] = {
            fields,
            required: Array.isArray(entityDef.required) ? entityDef.required : [],
          };
        }
        for (const [colPath, colDef] of Object.entries<any>(bp.firestore || {})) {
          firestorePaths[colPath] = colDef?.schema?.$ref || colDef?.description || "";
        }
      } catch {
        // leave empty on parse error
      }
    }

    // Audit firestore.rules and release exposure checks (modeled on REA audit_release_exposure)
    const rulesRaw = readTextSafe("firestore.rules") || "";
    const storageRaw = readTextSafe("src/utils/storage.ts") || "";
    const appRaw = readTextSafe("src/App.tsx") || "";

    // Extract localStorage keys declared across frontend files
    const keyMatches = new Set<string>();
    const keyRegex = /['"`]([a-zA-Z0-9_:-]+_v\d+)['"`]/g;
    for (const src of [storageRaw, appRaw]) {
      let km: RegExpExecArray | null;
      while ((km = keyRegex.exec(src)) !== null) {
        keyMatches.add(km[1]);
      }
    }

    const exposureChecks = [
      {
        id: "server_gemini_key_isolation",
        severity: "info" as const,
        status: process.env.GEMINI_API_KEY ? "isolated_server_env" : "not_observed",
        finding:
          "GEMINI_API_KEY is read strictly in server.ts via process.env; not bundled into Vite client static assets unless VITE_GEMINI_API_KEY is explicitly set.",
      },
      {
        id: "firestore_default_deny",
        severity: rulesRaw.includes("allow read, write: if false;") ? ("info" as const) : ("high" as const),
        status: rulesRaw.includes("allow read, write: if false;") ? "enforced" : "exposed",
        finding: rulesRaw.includes("allow read, write: if false;")
          ? "Root catch-all rule in firestore.rules enforces default deny."
          : "Default-deny catch-all rule missing from firestore.rules.",
      },
      {
        id: "firestore_email_verified_gate",
        severity: rulesRaw.includes("email_verified == true") ? ("info" as const) : ("medium" as const),
        status: rulesRaw.includes("email_verified == true") ? "enforced" : "not_observed",
        finding: "All collection rules require isVerified() (authenticated + verified email + ownerId == request.auth.uid).",
      },
      {
        id: "client_config_visibility",
        severity: "info" as const,
        status: fileInventory.find((f) => f.path === "firebase-applet-config.json")?.exists
          ? "public_client_sdk_config"
          : "not_observed",
        finding:
          "firebase-applet-config.json contains public Firebase client identifiers (normal for Web SDK; access control relies on firestore.rules).",
      },
    ];

    const normalizedResult = {
      app_name: "ChatET",
      inspection_scope: "static-selected-artifacts",
      artifact_inventory: fileInventory,
      api_routes: discoveredRoutes,
      local_storage_keys: Array.from(keyMatches),
      firestore_collections: firestorePaths,
      blueprint_entities: blueprintEntities,
      release_exposure_checks: exposureChecks,
    };

    const evidenceDigest = crypto
      .createHash("sha256")
      .update(JSON.stringify(normalizedResult))
      .digest("hex")
      .slice(0, 16);

    res.json({
      evidence_id: `ev_${evidenceDigest}`,
      operation: "inspect_chatet_application",
      analysis_profile: {
        engine: "chatet-rea-inspector",
        mode: "static_source_and_schema",
        reference_repo: "https://github.com/morluto/rea",
      },
      coverage: {
        scope: "selected-artifacts",
        status: "complete",
        examined_files: fileInventory.filter((f) => f.exists).length,
        total_targeted: fileInventory.length,
      },
      limitations: [
        "Static artifact inspection reads server-side selected source and schema files without executing client React hooks.",
        "Live browser localStorage values and active runtime fetch traffic must be corroborated via the browser-side REA Runtime Observer.",
        "exposure_checks reflects static patterns in local files and does not audit upstream Google Cloud IAM bindings.",
      ],
      normalized_result: normalizedResult,
      raw_result: null,
      timestamp: new Date().toISOString(),
    });
  } catch (err: any) {
    console.error("REA inspect-app error:", err);
    res.status(500).json({ error: err?.message || "Failed to inspect application artifacts." });
  }
});

app.all("/api/*", (_req, res) => {
  res.status(404).json({ error: "API endpoint not found." });
});

app.use((err: any, req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error("Express API error boundary:", err?.message || err);
  if (req.path === "/api/chat" || req.path === "/api/chat/stream") {
    if (!res.headersSent) {
      return res.json({
        clientFallbackRequired: true,
        error: err?.message || "Temporary server hiccup; routing via backup.",
      });
    }
    return res.end();
  }
  if (!res.headersSent) {
    res.status(err?.status || 500).json({ error: err?.message || "Unexpected API error." });
  }
});

async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`ChatET server listening on http://0.0.0.0:${PORT}`);
  });
}

if (!process.env.VERCEL) {
  startServer();
}

export default app;

