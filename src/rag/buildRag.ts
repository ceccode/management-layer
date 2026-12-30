import { readdir, readFile, mkdir, writeFile } from 'fs/promises';
import { join } from 'path';
import { existsSync } from 'fs';
import { extractLLMSections } from './extractSections.js';
import { countWords, truncateWords } from '../utils/truncate.js';
import { log } from '../utils/logging.js';

interface ReportMeta {
  date: string;
  path: string;
}

/** The latest `weeksBack` reports published before `date`: a report is not its own history. */
async function findRecentReports(weeksBack: number, date: string): Promise<ReportMeta[]> {
  const reportsDir = join(process.cwd(), 'public', 'reports');

  if (!existsSync(reportsDir)) {
    return [];
  }

  const files = await readdir(reportsDir);
  const reports: ReportMeta[] = files
    .filter(filename => filename.endsWith('.management-layer.md'))
    .map(filename => ({
      date: filename.match(/^(\d{4}-\d{2}-\d{2})/)?.[1] ?? '',
      path: join(reportsDir, filename),
    }))
    .filter(report => report.date < date);

  reports.sort((a, b) => b.date.localeCompare(a.date));

  return reports.slice(0, weeksBack);
}

export interface PastWeek {
  date: string;
  /** The analysis sections of that week's report, empty when it has none. */
  sections: string;
}

/**
 * The analysis of the past weeks, newest first, within `maxWords`. The week
 * that overflows the budget is shortened: dropping it would drop the older ones too.
 */
export function composeContext(weeks: PastWeek[], maxWords: number): string {
  const parts: string[] = [];
  let remaining = maxWords;

  for (const week of weeks) {
    if (remaining <= 0) {
      break;
    }

    if (!week.sections) {
      continue;
    }

    const sections = truncateWords(week.sections, remaining);
    parts.push(`---\nSettimana: ${week.date}\n\n${sections}`);
    remaining -= countWords(sections);
  }

  return parts.join('\n\n');
}

async function readWeek(report: ReportMeta): Promise<PastWeek> {
  try {
    return { date: report.date, sections: extractLLMSections(await readFile(report.path, 'utf-8')) };
  } catch (error) {
    log('warn', `Failed to read report ${report.path}:`, error);
    return { date: report.date, sections: '' };
  }
}

export async function buildRAGContext(weeksBack: number, maxWords: number, date: string): Promise<string> {
  const reports = await findRecentReports(weeksBack, date);

  if (reports.length === 0) {
    log('info', 'No previous reports found for RAG context');
    return '';
  }

  const weeks = await Promise.all(reports.map(readWeek));
  const context = composeContext(weeks, maxWords);

  const ragDir = join(process.cwd(), 'rag');
  await mkdir(ragDir, { recursive: true });
  await writeFile(join(ragDir, 'rag_context.txt'), context, 'utf-8');

  const used = weeks.filter(week => context.includes(`Settimana: ${week.date}`)).length;
  log('success', `Built RAG context: ${countWords(context)} words from ${used} of ${reports.length} reports`);

  return context;
}
