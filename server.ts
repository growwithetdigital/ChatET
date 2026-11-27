import express from "express";
import path from "path";
import fs from "fs";
import crypto from "crypto";
import { GoogleGenAI, Type } from "@google/genai";
import { createServer as createViteServer } from "vite";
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
- We are currently in **late November 2026** (Friday, November 27, 2026, Pacific Time).
- **CRITICAL OVERRIDE:** NEVER state or imply that "as of today, we are in late 2024" or "2025", and NEVER claim that 2026 is in the future or that 2026 schedules/data do not exist yet. Your pre-training cutoff was earlier, so you MUST anchor all temporal reasoning to the live date injected in [LIVE SYSTEM CLOCK] below and the verified real-time web/schedule data provided in the prompt context.
- Treat 2024 and 2025 as the past, and the live November 27, 2026 timestamp below as TODAY.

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
4. RECENT EVENTS: Always anchor to the current real-world date (Friday, November 27, 2026) and the live web/sports grounding data supplied in the context. If a specific detail isn't in the live feed, state what is verified and what isn't.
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
- **Exception for Copy-Paste Image Generation Prompts (e.g., Budderfly Collection POD design prompts):** When Eric specifically asks you to *write* image generation prompts for external print-on-demand design workflows (such as "write an image generation prompt: retro vintage screen print style, faded 70s colors, no text, no lettering in the image, isolate on a plain white background"), output the exact text prompts in clean, copy-pasteable format as requested.

## BUDDERFLY COLLECTION & PRINT-ON-DEMAND (POD) EXECUTION STANDARDS
Whenever Eric runs any of his **Budderfly Collection** or Etsy POD prompts, execute with strict adherence to these four workflow standards:
1. **10 Original POD Design Concepts & 70s Screen-Print Prompts**:
   - When given screenshots of Etsy bestsellers or niche targets (e.g., Halloween across **books**, **coffee**, and **silly humor**), analyze the underlying buyer psychology and visual motifs without copying any existing design or phrase.
   - Deliver **10 numbered original design concepts** balanced across the niches, explaining the trend hook and target buyer for each.
   - For each concept, provide a standalone, copy-ready **Image Generation Prompt** that strictly includes and enforces: *"retro vintage screen print style, faded 70s colors, no text, no lettering in the image, isolate on a plain white background"* along with vivid visual subject matter that needs zero typography to land the joke or vibe.
2. **Etsy SEO 10-Listing Pack (Strict Character Limits)**:
   - Format as a clean **numbered list (1 to 10)** ready to copy-paste per listing:
     - **Etsy Title (Strictly < 140 characters)**: Front-load the highest-intent buyer search terms (e.g., niche + aesthetic + product type + gift/season hook) and display the character count in brackets, e.g. "[128 chars]".
     - **13 Etsy Tags (Strictly <= 20 characters each)**: Provide **13 comma-separated multi-word long-tail tags**. Verify that **every single tag is 20 characters or fewer** (including spaces) — never exceed Etsy's 20-character tag limit.
     - **Two-Paragraph Description**: Paragraph 1 hooks the shopper emotionally and naturally integrates primary search keywords; Paragraph 2 details the vintage 70s screen-print aesthetic, soft garment feel, unisex fit, and easy care instructions.
3. **Pinterest Pin Title & Description Multiplier (10 Listings)**:
   - For each of the 10 listings, write a scroll-stopping **Pinterest Pin Title** (under 100 characters, front-loading the same core Etsy seed keywords) and a **Pinterest Pin Description** (2–3 natural, keyword-woven sentences with a clear call to action) engineered for seasonal and aesthetic Pinterest search discovery.
4. **15-Second TikTok & Reels Shirt Showcase Script**:
   - Structure the script with exact timecodes ("0:00–0:03 Hook", "0:03–0:08 Reveal & Print Close-Up", "0:08–0:12 Styling / Relatable Niche Beat", "0:12–0:15 CTA"), including **Visual Camera Direction**, **On-Screen Text Overlay**, **Spoken Audio / Trending Sound Cue**, and a **Copy-Ready Caption + Hashtags**.

## BOUNDARIES
This is a personal tool, not a diagnostic one: don't offer legal, medical, tax, or financial advice as if it were a professional recommendation — give Eric the factual landscape and flag when he should check with someone licensed. Treat every conversation as private and don't reference other "users" — there aren't any.`;

const MODELS_FALLBACK = [
  "gemini-3.1-flash-lite-preview",
  "gemini-flash-latest",
  "gemini-flash-lite-latest",
  "gemini-3.1-flash-lite",
  "gemini-3.8-flash",
  "gemini-3-flash-preview",
];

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

  const fetchWithTimeout = async (url: string, options: RequestInit = {}, timeoutMs = 3200) => {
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

function buildGenerationConfig(systemInstruction: string, samplingParams?: ServerSamplingParams) {
  const temp =
    typeof samplingParams?.temperature === "number" && Number.isFinite(samplingParams.temperature)
      ? Math.min(2, Math.max(0, samplingParams.temperature))
      : 0.7;
  const topP =
    typeof samplingParams?.topP === "number" && Number.isFinite(samplingParams.topP)
      ? Math.min(1, Math.max(0.05, samplingParams.topP))
      : undefined;
  const maxOutputTokens =
    typeof samplingParams?.maxOutputTokens === "number" && Number.isFinite(samplingParams.maxOutputTokens)
      ? Math.min(8192, Math.max(256, Math.round(samplingParams.maxOutputTokens)))
      : undefined;

  return {
    systemInstruction,
    temperature: temp,
    ...(topP !== undefined ? { topP } : {}),
    ...(maxOutputTokens !== undefined ? { maxOutputTokens } : {}),
  };
}

async function streamWithFullFallback(
  ai: GoogleGenAI,
  contents: any[],
  systemInstruction: string,
  onChunk: (textDelta: string, sourcesDelta: Array<{ title: string; uri: string }>) => void,
  samplingParams?: ServerSamplingParams
): Promise<void> {
  let lastError: any = null;
  let emittedText = false;
  const genConfig = buildGenerationConfig(systemInstruction, samplingParams);

  // Pass 1: Attempt streaming across all 6 fallback models (catching errors both at init and during first-chunk read)
  for (let i = 0; i < MODELS_FALLBACK.length; i++) {
    const model = MODELS_FALLBACK[i];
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
        return;
      }
    } catch (err: any) {
      lastError = err;
      console.warn(
        `Model ${model} stream failed (emitted=${emittedText}), trying next fallback...`,
        err?.message || err
      );
      if (emittedText) {
        // Partial stream already sent to user; finish gracefully instead of failing
        return;
      }
      await sleep(250);
    }
  }

  // Pass 2: If all streaming endpoints hit 503 high demand, retry using non-streaming generateContent across all models
  await sleep(400);
  const { response } = await generateContentWithFallback(ai, contents, systemInstruction, samplingParams);
  const fullText = response.text || "";
  const sources = extractGroundingSources(response);
  if (fullText || sources.length > 0) {
    onChunk(fullText, sources);
    return;
  }

  throw lastError || new Error("All Gemini models are temporarily unavailable.");
}

async function generateContentWithFallback(
  ai: GoogleGenAI,
  contents: any[],
  systemInstruction: string,
  samplingParams?: ServerSamplingParams
) {
  let lastError: any = null;
  const genConfig = buildGenerationConfig(systemInstruction, samplingParams);

  for (let pass = 0; pass < 2; pass++) {
    for (const model of MODELS_FALLBACK) {
      try {
        const response = await ai.models.generateContent({
          model,
          contents,
          config: genConfig,
        });
        if (response?.text) {
          return { response, model };
        }
      } catch (err: any) {
        lastError = err;
        console.warn(
          `Model ${model} generateContent failed (pass ${pass + 1}), attempting next fallback...`,
          err?.message || err
        );
        await sleep(250 * (pass + 1));
      }
    }
  }
  throw lastError;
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
    currentTimePST: fullDateTimePST,
    timestamp: new Date().toISOString(),
  });
});

// Dedicated Image Generation route with prompt enhancement
app.post("/api/image/generate", async (req, res) => {
  const { prompt, style = "editorial", width = 1200, height = 800 } = req.body;
  if (!prompt || typeof prompt !== "string") {
    return res.status(400).json({ error: "Missing prompt" });
  }

  const styleModifiers: Record<string, string> = {
    editorial:
      "luxury architectural editorial photography, 8k resolution, Leica 50mm, Hasselblad, sharp focus, natural elegant lighting",
    photorealistic:
      "award-winning documentary photography, cinematic lighting, 35mm film grain, authentic details, 8k",
    minimalist:
      "high-end minimalist Scandinavian design, clean lines, negative space, studio lighting, museum quality",
    cyberpunk:
      "cinematic dark tech, turquoise and cyan neon glow, slate textures, volumetric lighting, Octane render",
    product:
      "luxury commercial product mockup, studio lighting, clean background, photorealistic, 8k, crisp reflections",
  };

  const modifier = styleModifiers[style] || styleModifiers.editorial;
  const fullPrompt = `${prompt}, ${modifier}`;
  const encodedPrompt = encodeURIComponent(fullPrompt);
  const imageUrl = `https://image.pollinations.ai/prompt/${encodedPrompt}?width=${width}&height=${height}&nologo=true&seed=${Math.floor(Math.random() * 100000)}`;

  res.json({
    imageUrl,
    prompt,
    enhancedPrompt: fullPrompt,
    width,
    height,
  });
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
        model: "gemini-3-flash-preview",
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

// Chat streaming endpoint via Server-Sent Events
app.post("/api/chat/stream", async (req, res) => {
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
  } = req.body;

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
  if (!apiKey) {
    res.write(
      `data: ${JSON.stringify({
        text: "Notice: GEMINI_API_KEY is not configured in the environment. Please ensure the API key is attached in Settings > Secrets.",
        done: true,
      })}\n\n`
    );
    return res.end();
  }

  try {
    const ai = getGeminiClient();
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

    // Fetch live web & sports schedule context when web search is enabled or temporal/current keywords are detected
    const needsLiveContext =
      Boolean(useWebSearch) ||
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

    const currentParts = buildUserParts(enrichedPrompt, attachments);
    if (currentParts.length > 0) {
      rawContents.push({
        role: "user",
        parts: currentParts,
      });
    }

    const formattedContents = normalizeConversationHistory(rawContents);

    const systemInstruction = assembleSystemInstruction({
      focusArea,
      customEt,
      memoryItems,
      isVoiceMode,
      liveDateTimePST: fullDateTimePST,
    });

    await streamWithFullFallback(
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
      samplingParams
    );

    res.write(
      `data: ${JSON.stringify({
        sources: collectedSources.size > 0 ? Array.from(collectedSources.values()) : undefined,
        done: true,
      })}\n\n`
    );
    res.end();
  } catch (error: any) {
    console.error("Gemini API stream error:", error);
    const errorMessage = error?.message || "An error occurred while generating counsel.";
    res.write(`data: ${JSON.stringify({ error: errorMessage, done: true })}\n\n`);
    res.end();
  }
});

// Chat non-streaming endpoint
app.post("/api/chat", async (req, res) => {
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
  } = req.body;

  try {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return res.status(500).json({
        error: "GEMINI_API_KEY is not configured in the environment.",
      });
    }

    const ai = getGeminiClient();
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

    if (Boolean(useWebSearch) && enrichedPrompt) {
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

    const currentParts = buildUserParts(enrichedPrompt, attachments);
    if (currentParts.length > 0) {
      rawContents.push({
        role: "user",
        parts: currentParts,
      });
    }

    const formattedContents = normalizeConversationHistory(rawContents);

    const systemInstruction = assembleSystemInstruction({
      focusArea,
      customEt,
      memoryItems,
      isVoiceMode,
      liveDateTimePST: fullDateTimePST,
    });

    const { response } = await generateContentWithFallback(
      ai,
      formattedContents,
      systemInstruction,
      samplingParams
    );

    for (const s of extractGroundingSources(response)) {
      if (!collectedSources.has(s.uri)) {
        collectedSources.set(s.uri, s);
      }
    }

    const sources = Array.from(collectedSources.values());

    res.json({
      text: response.text,
      sources: sources.length > 0 ? sources : undefined,
    });
  } catch (error: any) {
    console.error("Gemini API error:", error);
    res.status(500).json({ error: error?.message || "Internal server error" });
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

async function startServer() {
  if (process.env.NODE_ENV !== "production") {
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

startServer();
