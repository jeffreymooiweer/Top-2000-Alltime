import { readCache, writeCache } from './cache.js';

export async function handleNews(corsHeaders) {
  const CACHE_KEY = 'news_feed_json';
  const CACHE_TTL = 900; // 15 minutes

  // 1. Try Cache
  const cached = await readCache(CACHE_KEY);
  if (cached) {
    return new Response(JSON.stringify(cached), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json', 'X-Cache': 'HIT' }
    });
  }

  // 2. Fetch RSS
  const FEED_URL = 'https://www.nporadio2.nl/nieuws/rss';
  const response = await fetch(FEED_URL, { signal: AbortSignal.timeout(8000) });
  if (!response.ok) {
    throw new Error('Failed to fetch RSS feed');
  }
  const xml = await response.text();

  // 3. Parse XML (Simple Regex Approach)
  const items = [];
  const itemRegex = /<item>([\s\S]*?)<\/item>/g;
  let match;

  while ((match = itemRegex.exec(xml)) !== null) {
    const itemContent = match[1];
    const getTag = (tag) => {
      const regex = new RegExp(`<${tag}.*?>([\\s\\S]*?)<\/${tag}>`);
      const m = itemContent.match(regex);
      return m ? m[1].replace(/<!\[CDATA\[(.*?)\]\]>/g, '$1').trim() : '';
    };

    const title = getTag('title');
    const link = getTag('link');
    const description = getTag('description').replace(/<[^>]*>?/gm, ''); // Strip HTML
    const category = getTag('category');
    const pubDate = getTag('pubDate');

    // Image extraction
    let imageUrl = null;

    // 1. Try enclosure
    const enclosureMatch = itemContent.match(/<enclosure[\s\S]*?url="([^"]+)"/);
    if (enclosureMatch) {
        imageUrl = enclosureMatch[1];
    } else {
        // 2. Try media:content
        const mediaMatch = itemContent.match(/<media:content[\s\S]*?url="([^"]+)"/);
        if (mediaMatch) {
            imageUrl = mediaMatch[1];
        } else {
            // 3. Try img tag in description (before stripping)
            const rawDescription = getTag('description');
            const imgMatch = rawDescription.match(/<img[\s\S]*?src="([^"]+)"/);
            if (imgMatch) imageUrl = imgMatch[1];
        }
    }

    // Filter logic (Top 2000 related)
    const fullText = `${title} ${description} ${category}`.toLowerCase();
    if (fullText.includes('top 2000') || fullText.includes('top2000')) {
       items.push({
        title,
        link,
        description: description.substring(0, 200) + '...',
        pubDate,
        imageUrl
      });
    }
  }

  const result = items.slice(0, 3); // Limit to 3

  // 4. Store in Cache
  await writeCache(CACHE_KEY, result, CACHE_TTL);

  return new Response(JSON.stringify(result), {
    headers: { ...corsHeaders, 'Content-Type': 'application/json', 'X-Cache': 'MISS' }
  });
}

export async function handleAnalyze(artist, title, env, corsHeaders) {
  if (!env.GROQ_API_KEY) {
    return new Response(JSON.stringify({ error: 'Groq API key not configured' }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' }
    });
  }

  const GROQ_API_URL = "https://api.groq.com/openai/v1/chat/completions";
  const GROQ_MODEL = "openai/gpt-oss-20b";

  const prompt =
    `Explain why "${title}" by "${artist}" is popular in the Top 2000. ` +
    `Focus on emotion, nostalgia, singing along or the song's historical significance. ` +
    `Include a specific fact about the song if you know one.`;

  try {
    const response = await fetch(GROQ_API_URL, {
      method: "POST",
      signal: AbortSignal.timeout(15000),
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${env.GROQ_API_KEY}`,
      },
      body: JSON.stringify({
        model: GROQ_MODEL,
        messages: [
          {
            role: "system",
            content:
              "You are a Dutch music journalist. Write one enthusiastic Dutch paragraph of 45 to 65 words, with a maximum of 80. Use plain text without Markdown or a heading.",
          },
          {
            role: "user",
            content: prompt,
          },
        ],
        temperature: 0.8,
        reasoning_effort: "low",
        include_reasoning: false,
        max_completion_tokens: 512,
      }),
    });

    if (!response.ok) {
      throw new Error(`Groq API error: ${response.status}`);
    }

    const data = await response.json();
    const choice = data.choices?.[0];
    const text = choice?.message?.content?.trim();
    if (!text || choice.finish_reason === "length") {
      throw new Error("Groq returned an incomplete song explanation");
    }

    return new Response(JSON.stringify({ text }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' }
    });

  } catch (error) {
    return new Response(JSON.stringify({ error: error.message }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
    });
  }
}

export async function handleYouTubeSearch(artist, title, env, corsHeaders) {
  if (!env.YOUTUBE_API_KEY) {
    return new Response(JSON.stringify({ error: 'YouTube API key not configured' }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' }
    });
  }

  // Changed cache key to invalidate old non-channel-restricted results
  const cacheKey = `youtube-v2:${artist.toLowerCase()}:${title.toLowerCase()}`.replace(/\s+/g, '-');

  // 1. Try Cache
  const cached = await readCache(cacheKey);
  if (cached) {
    return new Response(JSON.stringify(cached), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json', 'X-Cache': 'HIT' }
    });
  }

  // 2. Get Channel ID (Cached)
  let channelId = await readCache('channel_id:Top2000agogo');
  if (!channelId) {
     try {
       const channelUrl = `https://www.googleapis.com/youtube/v3/channels?part=id&forHandle=Top2000agogo&key=${env.YOUTUBE_API_KEY}`;
       const channelResp = await fetch(channelUrl, { signal: AbortSignal.timeout(5000) });
       const channelData = await channelResp.json();
       channelId = channelData.items?.[0]?.id;

       if (channelId) {
         await writeCache('channel_id:Top2000agogo', channelId, 30 * 86400);
       }
     } catch (e) {
       console.error('Failed to fetch channel ID:', e);
     }
  }

  // 3. Fetch from YouTube API
  const q = `${artist} ${title}`;
  let url = `https://www.googleapis.com/youtube/v3/search?part=snippet&q=${encodeURIComponent(q)}&type=video&maxResults=1&key=${env.YOUTUBE_API_KEY}`;

  if (channelId) {
    url += `&channelId=${channelId}`;
  } else {
    // Fallback if channel ID fetch failed
    url = `https://www.googleapis.com/youtube/v3/search?part=snippet&q=${encodeURIComponent(q + ' Top 2000 a gogo')}&type=video&maxResults=1&key=${env.YOUTUBE_API_KEY}`;
  }

  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(8000) });
    if (!response.ok) {
        throw new Error(`YouTube API error: ${response.status}`);
    }

    const data = await response.json();
    const item = data.items?.[0];

    if (!item) {
        return new Response('Not Found', { status: 404, headers: corsHeaders });
    }

    const result = {
        videoId: item.id.videoId,
        title: item.snippet.title,
        thumbnail: item.snippet.thumbnails?.high?.url || item.snippet.thumbnails?.default?.url
    };

    // 4. Store in Cache (30 days)
    await writeCache(cacheKey, result, 30 * 86400);

    return new Response(JSON.stringify(result), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json', 'X-Cache': 'MISS' }
    });

  } catch (err) {
      return new Response(JSON.stringify({ error: err.message }), {
          status: 500,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      });
  }
}
