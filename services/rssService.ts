import { API_BASE } from './api';

export interface NewsItem {
  title: string;
  link: string;
  description: string;
  pubDate: string;
  imageUrl: string | null;
}

export const fetchNewsFeed = async (): Promise<NewsItem[]> => {
  try {
    const response = await fetch(API_BASE + '/news');
    if (response.ok) {
      return await response.json();
    }
  } catch (error) {
    console.error("Error fetching news feed:", error);
  }
  return [];
};
