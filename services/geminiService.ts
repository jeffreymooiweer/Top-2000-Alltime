import { API_BASE } from './api';
const getFallbackAnalysis = (artist: string, title: string) => {
    return `"${title}" van ${artist} is een vaste waarde in de Top 2000. Het nummer roept bij veel luisteraars nostalgische gevoelens op en wordt jaarlijks door duizenden mensen gekozen als een van de beste nummers aller tijden.`;
};

export const getSongAnalysis = async (
  artist: string,
  title: string
): Promise<string> => {
  const fallback = getFallbackAnalysis(artist, title);

  try {
    const url = `${API_BASE}/analyze?artist=${encodeURIComponent(artist)}&title=${encodeURIComponent(title)}`;
    const response = await fetch(url);

    if (!response.ok) {
        console.warn(`Analysis API error: ${response.status}`);
        return fallback;
    }

    const data: { text?: string, error?: string } = await response.json();
    
    if (data.error) {
        console.warn("Analysis service returned an error:", data.error);
        return fallback;
    }

    return data.text || fallback;
  } catch (error) {
    console.error("Analysis API error:", error);
    return fallback;
  }
};
