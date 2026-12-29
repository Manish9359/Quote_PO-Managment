import { QuotationRecord } from '../api/types';
import { cleanNumeric, formatINR } from './utils';

export interface PriceBenchmark {
  key: string;
  count: number;
  median: number;
  average: number;
  min: number;
  max: number;
  p25: number;
  p75: number;
}

export type AnomalyType = 'overpriced' | 'discounted' | 'fair' | 'insufficient_data';

export interface PriceAnomalyAnalysis {
  type: AnomalyType;
  deviationPercent: number;
  benchmarkMedian: number;
  benchmarkAvg: number;
  minHistorical: number;
  maxHistorical: number;
  sampleSize: number;
  message: string;
  recommendation: string;
}

/**
 * Builds a price benchmark lookup map from quotation records.
 */
export function buildPriceBenchmarks(records: QuotationRecord[]): Map<string, PriceBenchmark> {
  const groups = new Map<string, number[]>();

  records.forEach((r) => {
    const rate = cleanNumeric(r['Unit Rate'] || r.Total);
    if (!rate || rate <= 0) return;

    // Normalizing instrument type key
    const typeKey = (r['Instrument Type'] || '').trim().toLowerCase();
    if (!typeKey) return;

    if (!groups.has(typeKey)) {
      groups.set(typeKey, []);
    }
    groups.get(typeKey)!.push(rate);

    // Also composite key: Instrument + Make
    const make = (r.Make || '').trim().toLowerCase();
    if (make) {
      const compositeKey = `${typeKey}::${make}`;
      if (!groups.has(compositeKey)) {
        groups.set(compositeKey, []);
      }
      groups.get(compositeKey)!.push(rate);
    }
  });

  const benchmarks = new Map<string, PriceBenchmark>();

  groups.forEach((rates, key) => {
    if (rates.length === 0) return;

    rates.sort((a, b) => a - b);
    const count = rates.length;
    const min = rates[0];
    const max = rates[count - 1];
    const sum = rates.reduce((acc, curr) => acc + curr, 0);
    const average = Math.round(sum / count);

    // Median
    const mid = Math.floor(count / 2);
    const median = count % 2 !== 0 ? rates[mid] : Math.round((rates[mid - 1] + rates[mid]) / 2);

    // Quartiles
    const p25 = rates[Math.floor(count * 0.25)];
    const p75 = rates[Math.floor(count * 0.75)];

    benchmarks.set(key, {
      key,
      count,
      median,
      average,
      min,
      max,
      p25,
      p75,
    });
  });

  return benchmarks;
}

/**
 * Analyzes a given quote rate against historical benchmarks to detect anomalies.
 */
export function analyzePriceAnomaly(
  rate: number,
  instrumentType: string,
  make?: string,
  benchmarks?: Map<string, PriceBenchmark>
): PriceAnomalyAnalysis {
  if (!rate || rate <= 0 || !instrumentType || !benchmarks) {
    return {
      type: 'insufficient_data',
      deviationPercent: 0,
      benchmarkMedian: 0,
      benchmarkAvg: 0,
      minHistorical: 0,
      maxHistorical: 0,
      sampleSize: 0,
      message: 'No pricing baseline available',
      recommendation: 'Collect more quotes to establish a statistical pricing baseline.',
    };
  }

  const typeKey = instrumentType.trim().toLowerCase();
  const compositeKey = make ? `${typeKey}::${make.trim().toLowerCase()}` : '';

  const compositeBenchmark = compositeKey ? benchmarks.get(compositeKey) : undefined;
  const benchmark = (compositeBenchmark && compositeBenchmark.count >= 2)
    ? compositeBenchmark
    : benchmarks.get(typeKey);

  if (!benchmark || benchmark.count < 2) {
    return {
      type: 'insufficient_data',
      deviationPercent: 0,
      benchmarkMedian: 0,
      benchmarkAvg: 0,
      minHistorical: 0,
      maxHistorical: 0,
      sampleSize: benchmark?.count || 1,
      message: 'Limited historical data',
      recommendation: 'Only 1 historical quote recorded for this instrument.',
    };
  }

  const median = benchmark.median;
  const deviation = Math.round(((rate - median) / median) * 100);

  if (deviation > 15) {
    return {
      type: 'overpriced',
      deviationPercent: deviation,
      benchmarkMedian: median,
      benchmarkAvg: benchmark.average,
      minHistorical: benchmark.min,
      maxHistorical: benchmark.max,
      sampleSize: benchmark.count,
      message: `+${deviation}% Above Historical Median (${formatINR(median)})`,
      recommendation: `High premium detected. Historical quotes indicate a fair market target of ~${formatINR(
        median
      )}. Request vendor price revision.`,
    };
  }

  if (deviation < -20) {
    return {
      type: 'discounted',
      deviationPercent: deviation,
      benchmarkMedian: median,
      benchmarkAvg: benchmark.average,
      minHistorical: benchmark.min,
      maxHistorical: benchmark.max,
      sampleSize: benchmark.count,
      message: `${deviation}% Deep Discount vs Baseline (${formatINR(median)})`,
      recommendation: `Exceptional rate. Verify whether accessories, mounting hardware, or special warranty inclusions are omitted.`,
    };
  }

  return {
    type: 'fair',
    deviationPercent: deviation,
    benchmarkMedian: median,
    benchmarkAvg: benchmark.average,
    minHistorical: benchmark.min,
    maxHistorical: benchmark.max,
    sampleSize: benchmark.count,
    message: `Fair Market Price (${deviation >= 0 ? `+${deviation}%` : `${deviation}%`})`,
    recommendation: `Price aligns well with historical benchmark median of ${formatINR(median)}.`,
  };
}
