
export interface RankingHistory {
  [year: string]: number | null; // null represents not in list (x)
}

export interface SongData {
  id: string;
  artist: string;
  title: string;
  releaseYear: number;
  rankings: RankingHistory;
  // Media is published with the catalog or in an immutable page.
  totalScore?: number;
  mediaPage?: string;
  coverUrl?: string | null;
  previewUrl?: string | null;
  allTimeRank?: number;
  previousAllTimeRank?: number; // Calculated based on score excluding the latest year
}

export interface ChartDataPoint {
  year: string;
  rank: number | null;
}

export interface ITunesResponse {
  results: {
    artworkUrl100: string;
    previewUrl: string;
    artistName: string;
    trackName: string;
  }[];
}
