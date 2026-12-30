import { readdir, readFile } from 'fs/promises';
import { join } from 'path';
import { DAY_MS, formatDate, getDateDaysAgo } from '../utils/date.js';
import { log } from '../utils/logging.js';

const SUFFIX = '.management-layer.json';

/** What a published edition says about itself, as far as the next one needs it. */
export interface PastEdition {
  date: string;
  /** The instant its collection window ended; missing in editions published before this was recorded. */
  collectedUntil?: string;
  urls: string[];
}

export interface History {
  /** Where the previous edition stopped collecting, when it says so. */
  collectedUntil?: string;
  /** What the previous editions already published. */
  publishedUrls: Set<string>;
}

export function historyBefore(editions: PastEdition[], date: string): History {
  const earlier = editions
    .filter(edition => edition.date < date)
    .sort((a, b) => b.date.localeCompare(a.date));

  return {
    collectedUntil: earlier[0]?.collectedUntil,
    publishedUrls: new Set(earlier.flatMap(edition => edition.urls)),
  };
}

/**
 * How far back an edition collects. The publishing job starts hours late and
 * never at the same time, so a fixed number of days leaves hours that no
 * edition covers: the window reaches back to where the previous one stopped,
 * within twice the configured days. It is never shorter than those days: what
 * that repeats is left out by `publishedUrls`.
 */
export function lookbackDaysSince(previousUntil: string | undefined, now: Date, defaultDays: number): number {
  const days = (now.getTime() - new Date(previousUntil ?? NaN).getTime()) / DAY_MS;

  return days > defaultDays && days <= 2 * defaultDays ? days : defaultDays;
}

interface PublishedReport {
  date?: string;
  itemsTopArticles?: Array<{ url: string }>;
  itemsTopDiscussions?: Array<{ url: string }>;
  methodology?: { collectedUntil?: string };
}

async function readEdition(path: string): Promise<PastEdition | null> {
  try {
    const report = JSON.parse(await readFile(path, 'utf-8')) as PublishedReport;
    const items = [...(report.itemsTopArticles ?? []), ...(report.itemsTopDiscussions ?? [])];

    return {
      date: report.date ?? '',
      collectedUntil: report.methodology?.collectedUntil,
      urls: items.map(item => item.url),
    };
  } catch (error) {
    log('warn', `Failed to read ${path}:`, error);
    return null;
  }
}

/** The editions that the window of the one for `date` can reach, read from the published data. */
export async function readHistory(date: string, lookbackDays: number): Promise<History> {
  const dataDir = join(process.cwd(), 'public', 'data');
  const earliest = formatDate(getDateDaysAgo(2 * lookbackDays, new Date(`${date}T00:00:00Z`)));

  const files = await readdir(dataDir).catch(() => [] as string[]);
  const inReach = files.filter(file => file.endsWith(SUFFIX) && file >= earliest && file < date);
  const editions = await Promise.all(inReach.map(file => readEdition(join(dataDir, file))));

  return historyBefore(editions.filter((edition): edition is PastEdition => edition !== null), date);
}
