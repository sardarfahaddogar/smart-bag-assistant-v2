import { Share } from 'react-native';
import * as Print from 'expo-print';
import { AiAnalysis, PhotoEntry } from '../types';
import { buildAnalysisPrompt, MonthReportData, renderReportHtml } from '../logic/report';
import { analyzeMonth, AnalysisImage } from './gemini';
import { loadPhotoData } from './photos';

const MAX_PAIRS = 6;

async function collectImages(data: MonthReportData): Promise<{ images: Record<string, string>; labeled: AnalysisImage[] }> {
  const images: Record<string, string> = {};
  const labeled: AnalysisImage[] = [];
  for (const pair of data.pairs.slice(0, MAX_PAIRS)) {
    for (const [tag, ph] of [['BEFORE', pair.before], ['AFTER', pair.after]] as Array<[string, PhotoEntry | undefined]>) {
      if (!ph) continue;
      const b64 = await loadPhotoData(ph.id);
      if (!b64) continue;
      images[ph.id] = b64;
      labeled.push({ label: `${pair.pose} — ${tag} (${ph.date})`, mimeType: 'image/jpeg', data: b64 });
    }
  }
  return { images, labeled };
}

/** Runs the Gemini analysis for the month (numbers + photos). */
export async function runAnalysis(data: MonthReportData, model?: string, includePhotos = true): Promise<AiAnalysis> {
  const { labeled } = includePhotos ? await collectImages(data) : { labeled: [] as AnalysisImage[] };
  return analyzeMonth(buildAnalysisPrompt(data, labeled.map((l) => l.label)), labeled, model);
}

/** Renders the PDF and opens the iOS share sheet (Save to Files, AirDrop, WhatsApp…). Returns the file uri. */
export async function exportPdf(data: MonthReportData, analysis: AiAnalysis | null): Promise<string> {
  const { images } = await collectImages(data);
  const { uri } = await Print.printToFileAsync({ html: renderReportHtml(data, analysis, images) });
  await Share.share({ url: uri, title: `Progress report ${data.monthLabel}` });
  return uri;
}
