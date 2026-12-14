import { BaseFetcher } from "./base";
import { FetcherResult, FetcherPlatformData, FetcherError, PLATFORM_CONFIGS_TYPED } from "../fetcher.types";

interface HackerRankBadge {
  badge_category?: string;
  category_name?: string | null;
  badge_name?: string;
  badge_type?: string;
  solved?: number;
  total_challenges?: number;
  stars?: number;
  total_stars?: number;
  url?: string;
}

interface HackerRankBadgesResponse {
  status?: boolean;
  models?: HackerRankBadge[];
}

/** Newest solved challenges; the endpoint ignores `offset` and caps at 20. */
interface HackerRankRecentChallenge {
  name: string;
  ch_slug: string;
  created_at: string;
  con_slug?: string;
  url: string;
}

interface HackerRankRecentChallengesResponse {
  models?: HackerRankRecentChallenge[];
}

/** Domain-specific glyphs so star tracks are distinguishable at a glance. */
const DOMAIN_ICONS: Record<string, string> = {
  cpp: "⚙️",
  java: "☕",
  c: "🔧",
  python: "🐍",
  sql: "🗄️",
  "problem-solving": "🧩",
  ruby: "💎",
  javascript: "🟨",
  "10-days-of-javascript": "🟨",
  "30-days-of-code": "🗓️",
  "10-days-of-statistics": "📊",
  go: "🐹",
  rust: "🦀",
  linux: "🐧",
  shell: "🐚",
};

/**
 * The old /rest/hackers/{handle}/reputation API was shut down (404 for every
 * handle). The profile page still embeds all reputation data as URL-encoded
 * JSON inside a large inline <script> payload.
 */
function extractDecodedPayload(html: string): string | null {
  const scripts = html.match(/<script[^>]*>[\s\S]*?<\/script>/g) || [];
  const big = scripts.find((s) => s.length > 100000 && s.includes("%7B"));
  if (!big) return null;
  const raw = big.replace(/<\/?script[^>]*>/g, "");
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

function extractBadges(payload: string): HackerRankBadge[] {
  const objects = payload.match(/\{[^{}]*badge_category[^{}]*\}/g) || [];
  const badges: HackerRankBadge[] = [];
  for (const o of objects) {
    try {
      badges.push(JSON.parse(o) as HackerRankBadge);
    } catch {
      /* skip unparseable fragment */
    }
  }
  return badges;
}

interface BadgeArtwork {
  /** Domain slug from the icon file, e.g. "problem-solving". */
  slug: string;
  /** Medal colour tier: bronze | silver | gold. */
  level: string;
  /** Title printed on the medal. */
  title: string;
  /** Flat domain icon (svg) served by hrcdn. */
  iconUrl: string;
  /** Complete, sanitized hexagon medal markup. */
  svg: string;
}

/** Finds the whole `<svg class="hexagon">…</svg>` element, counting nested svgs. */
function extractHexagon(block: string): string | null {
  const start = block.search(/<svg\b[^>]*class="hexagon"/);
  if (start < 0) return null;
  const re = /<svg\b|<\/svg>/g;
  re.lastIndex = start;
  let depth = 0;
  let match: RegExpExecArray | null;
  while ((match = re.exec(block))) {
    if (match[0] === "</svg>") {
      depth -= 1;
      if (depth === 0) return block.slice(start, re.lastIndex);
    } else {
      depth += 1;
    }
  }
  return null;
}

/**
 * Strips anything executable from HackerRank's medal markup and namespaces its
 * gradient ids so several medals can live in the same document.
 */
function sanitizeMedalSvg(svg: string, prefix: string): string {
  let out = svg
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, "")
    .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/javascript:/gi, "")
    .replace(/xlink:href=/g, "href=")
    // HackerRank positions the title with text-anchor:middle from its
    // stylesheet; inline the rule (plus its font/fill) or the title sits
    // left-aligned in the medal.
    .replace(
      /<text class="badge-title"/g,
      '<text class="badge-title" fill="#39424e" text-anchor="middle" font-family="AvenirNext-Medium, \'Segoe UI\', Ubuntu, \'Helvetica Neue\', Helvetica, Arial, sans-serif" font-weight="600"'
    )
    .replace(/<path class="star"/g, '<path class="star" fill="#39424e"');

  out = out.replace(/id="([^"]+)"/g, (_m, id: string) => `id="${prefix}-${id}"`);
  out = out.replace(/url\(#([^)]+)\)/g, (_m, id: string) => `url(#${prefix}-${id})`);
  return out.replace(/^<svg\b/, '<svg xmlns="http://www.w3.org/2000/svg"');
}

/** Reads the earned medals out of the profile's "Badges" `<section>`. */
function extractBadgeArtwork(html: string): Map<string, BadgeArtwork> {
  const artworks = new Map<string, BadgeArtwork>();
  const start = html.indexOf('class="hacker-badges-v2"');
  if (start < 0) return artworks;
  const end = html.indexOf("</section>", start);
  const section = html.slice(start, end < 0 ? undefined : end);

  for (const block of section.split('<div class="hacker-badge">').slice(1)) {
    const iconUrl = block.match(/<image[^>]*?(?:xlink:)?href="([^"]+)"/)?.[1];
    const slug = iconUrl?.match(/\/([a-z0-9-]+)-[0-9a-f]{6,}\.svg$/)?.[1];
    const hexagon = extractHexagon(block);
    if (!slug || !iconUrl || !hexagon) continue;
    const level = block.match(/ui-badge level-([a-z]+)/)?.[1] || "";
    const rawTitle = block.match(/<text class="badge-title"[^>]*>([^<]*)<\/text>/)?.[1] || "";
    artworks.set(slug, {
      slug,
      level,
      title: decodeEntities(rawTitle).trim(),
      iconUrl,
      svg: sanitizeMedalSvg(hexagon, `hr-${slug}`),
    });
  }
  return artworks;
}

/** Minimal entity decoding for badge titles. */
function decodeEntities(value: string): string {
  return value
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, " ");
}

/**
 * Certifications are server-rendered in the profile's "Certifications" card:
 * `<a class="certificate-link hacker-certificate" href="/certificates/<id>">`
 * wrapping the name, a "Verified" mark and a skill/role ribbon. HackerRank has
 * no public certificates API, so the profile HTML is the only source. Images
 * live on the downloads CDN and can be derived from the certificate id.
 */
function extractCertifications(
  html: string
): NonNullable<FetcherPlatformData["certifications"]> {
  const pattern =
    /<a[^>]*class="[^"]*hacker-certificate[^"]*"[^>]*href="\/certificates\/([^"?#]+)"[^>]*>([\s\S]*?)<\/a>/g;
  const certifications: NonNullable<FetcherPlatformData["certifications"]> = [];
  const seen = new Set<string>();

  for (const match of html.matchAll(pattern)) {
    const id = match[1].trim();
    const body = match[2];
    if (!id || seen.has(id)) continue;

    const rawName = (body.match(/Certificate:\s*<\/span>\s*([^<]+)</) || [])[1];
    const name = rawName ? decodeEntities(rawName).trim() : "";
    if (!name) continue;

    const tier = (body.match(/certificate_v3-ribbon">([^<]*)</) || [])[1]?.trim();
    seen.add(id);
    certifications.push({
      id: `hackerrank-${id}`,
      name,
      url: `https://www.hackerrank.com/certificates/${id}`,
      imageUrl: `https://downloads.hackerrank.com/certificates/${id}`,
      issuer: "HackerRank",
      ...(tier ? { tier } : {}),
      ...(body.includes("heading-verified") ? { verified: true } : {}),
    });
  }

  return certifications;
}

export class HackerRankFetcher extends BaseFetcher {
  constructor() {
    super(PLATFORM_CONFIGS_TYPED.hackerrank);
  }

  async fetch(handle: string, _userId: string): Promise<FetcherResult<FetcherPlatformData>> {
    const startTime = Date.now();

    try {
      // The profile HTML carries solved counts; the REST endpoint carries the
      // per-domain star badges shown in the profile's "Badges" panel.
      const [result, badgeResult, recentResult] = await Promise.all([
        this.makeRequest<string>({
          method: "GET",
          url: `/profile/${handle}`,
          responseType: "text",
        }, handle),
        this.makeRequest<HackerRankBadgesResponse>({
          method: "GET",
          url: `/rest/hackers/${encodeURIComponent(handle)}/badges`,
          headers: { Accept: "application/json" },
        }, handle),
        // Solved challenges only; this feed has no per-attempt verdicts.
        this.makeRequest<HackerRankRecentChallengesResponse>({
          method: "GET",
          url: `/rest/hackers/${encodeURIComponent(handle)}/recent_challenges?offset=0&limit=20`,
          headers: { Accept: "application/json" },
        }, handle),
      ]);

      if (result.error || !result.data) {
        return {
          data: null,
          error: result.error || createNotFoundError(handle),
          retries: result.retries,
          durationMs: Date.now() - startTime,
        };
      }

      const payload = extractDecodedPayload(result.data);
      if (!payload || !payload.includes(`"username":"${handle}"`)) {
        return {
          data: null,
          error: createNotFoundError(handle),
          retries: result.retries,
          durationMs: Date.now() - startTime,
        };
      }

      const badges = extractBadges(payload);

      // MultiDomain badges are unique cross-domain totals (e.g. Problem
      // Solving); Domain badges are per-language counts that overlap.
      const multiDomainSolved = badges
        .filter((b) => b.badge_category === "HackerBadge::MultiDomain")
        .reduce((sum, b) => sum + (b.solved || 0), 0);
      const maxDomainSolved = badges
        .filter((b) => b.badge_category === "HackerBadge::Domain")
        .reduce((max, b) => Math.max(max, b.solved || 0), 0);
      const totalSolved = multiDomainSolved > 0 ? multiDomainSolved : maxDomainSolved;

      const topics = badges
        .filter(
          (b) =>
            (b.badge_category === "HackerBadge::MultiDomain" ||
              b.badge_category === "HackerBadge::Domain") &&
            (b.solved || 0) > 0 &&
            b.badge_name
        )
        .map((b) => ({ name: b.badge_name as string, count: b.solved || 0 }));

      const levelMatch = payload.match(
        new RegExp(`"username":"${handle}"[\\s\\S]{0,600}?"level":(\\d+)`)
      );
      const level = levelMatch ? parseInt(levelMatch[1], 10) : 0;

      // Only earned star tracks (stars > 0) are shown; a badge is the domain
      // (C++, Java, Problem Solving…) plus its star count. The profile HTML
      // also embeds the exact hexagon medal (tier gradient, domain icon, title
      // and stars) rendered in the "Badges" panel.
      const artwork = extractBadgeArtwork(result.data);
      const profileBadges: NonNullable<FetcherPlatformData["badges"]> = [];
      for (const b of badgeResult.data?.models || []) {
        const stars = b.stars || 0;
        if (stars <= 0 || !b.badge_name) continue;
        const totalStars = b.total_stars || 5;
        const solved = b.solved || 0;
        const totalChallenges = b.total_challenges || 0;
        const art = artwork.get(b.badge_type || "");
        profileBadges.push({
          id: `hackerrank-${b.badge_type || b.badge_name}`,
          name: art?.title || b.badge_name,
          description: [
            `${stars}/${totalStars} stars`,
            totalChallenges > 0 ? `${solved}/${totalChallenges} challenges` : "",
          ]
            .filter(Boolean)
            .join(" · "),
          icon: DOMAIN_ICONS[b.badge_type || ""] || "⭐",
          imageUrl: art?.iconUrl,
          svg: art?.svg,
          tier: art?.level ? `${art.level} medal` : `${stars}-star`,
          stars,
        });
      }
      profileBadges.sort(
        (a, b) => (b.stars || 0) - (a.stars || 0) || a.name.localeCompare(b.name)
      );

      // The profile page is the only source, so a successful fetch is
      // authoritative — an empty list clears certificates the user removed.
      const certifications = extractCertifications(result.data);

      const recentSubmissions: NonNullable<FetcherPlatformData["recentSubmissions"]> = (
        recentResult.data?.models || []
      )
        .filter((challenge) => challenge.ch_slug && challenge.created_at)
        .map((challenge) => ({
          id: `hackerrank-${challenge.ch_slug}`,
          name: challenge.name.trim(),
          url: `https://www.hackerrank.com${challenge.url}`,
          verdict: "Solved",
          submittedAt: new Date(challenge.created_at),
        }))
        .filter((submission) => Number.isFinite(submission.submittedAt.getTime()));

      return {
        data: {
          totalSolved,
          rating: 0,
          maxRating: 0,
          rank: level > 0 ? `Level ${level}` : "",
          globalRank: 0,
          dayStreak: 0,
          bestStreak: 0,
          topics,
          submissions: [],
          // A failed badge request keeps the previously stored stars instead
          // of wiping them on a transient error.
          ...(badgeResult.error ? {} : { badges: profileBadges }),
          certifications,
          // An empty/failed feed must not delete the rows already stored.
          ...(recentSubmissions.length > 0 ? { recentSubmissions } : {}),
        },
        error: null,
        retries: result.retries,
        durationMs: Date.now() - startTime,
      };
    } catch (error) {
      return {
        data: null,
        error: this.handleError(error, handle, "fetch"),
        retries: this.config.maxRetries,
        durationMs: Date.now() - startTime,
      };
    }
  }

  async validateHandle(handle: string): Promise<boolean> {
    try {
      const result = await this.makeRequest<string>({
        method: "GET",
        url: `/profile/${handle}`,
        responseType: "text",
      }, handle);

      if (result.error || !result.data) return false;
      const payload = extractDecodedPayload(result.data);
      return !!payload && payload.includes(`"username":"${handle}"`);
    } catch {
      return false;
    }
  }
}

function createNotFoundError(handle: string): FetcherError {
  return {
    code: "NOT_FOUND",
    message: `HackerRank user not found: ${handle}`,
    platform: "hackerrank",
    handle,
    timestamp: new Date(),
    retryable: false,
  };
}

export const hackerRankFetcher = new HackerRankFetcher();
