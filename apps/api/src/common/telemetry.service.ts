import { Injectable } from '@nestjs/common';

@Injectable()
export class TelemetryService {
  private queueDepth = 0;
  private queueFailures = 0;
  private queueCompletions = 0;
  private totalDocumentsProcessed = 0;
  private scraperFailures = 0;
  private aiTokenUsage = 0;
  private aiCostEstimate = 0.0;

  private durations: Record<string, { sum: number; count: number }> = {
    scraper: { sum: 0, count: 0 },
    extraction: { sum: 0, count: 0 },
    ocr: { sum: 0, count: 0 },
    ai_analysis: { sum: 0, count: 0 },
    obligation_extraction: { sum: 0, count: 0 },
    impact_mapping: { sum: 0, count: 0 },
  };

  private apiLatencies: Record<string, { sum: number; count: number }> = {};

  recordQueueDepth(depth: number) {
    this.queueDepth = depth;
  }

  incrementQueueFailures() {
    this.queueFailures++;
  }

  incrementQueueCompletions() {
    this.queueCompletions++;
  }

  incrementScraperFailures() {
    this.scraperFailures++;
  }

  recordAiUsage(tokens: number, costUsd: number) {
    this.aiTokenUsage += tokens;
    this.aiCostEstimate += costUsd;
  }

  recordDuration(
    type:
      | 'scraper'
      | 'extraction'
      | 'ocr'
      | 'ai_analysis'
      | 'obligation_extraction'
      | 'impact_mapping',
    durationMs: number,
  ) {
    if (!this.durations[type]) {
      this.durations[type] = { sum: 0, count: 0 };
    }
    this.durations[type].sum += durationMs;
    this.durations[type].count += 1;
    if (type === 'extraction') {
      this.totalDocumentsProcessed += 1;
    }
  }

  recordApiLatency(path: string, durationMs: number) {
    if (!this.apiLatencies[path]) {
      this.apiLatencies[path] = { sum: 0, count: 0 };
    }
    this.apiLatencies[path].sum += durationMs;
    this.apiLatencies[path].count += 1;
  }

  getMetricsResponse(): string {
    const memory = process.memoryUsage();
    const uptime = process.uptime();
    const cpu = process.cpuUsage();

    let prometheusText = '';

    prometheusText += `# HELP process_cpu_user_usage_seconds Total user CPU time spent in seconds
# TYPE process_cpu_user_usage_seconds counter
process_cpu_user_usage_seconds ${cpu.user / 1000000}

# HELP process_cpu_system_usage_seconds Total system CPU time spent in seconds
# TYPE process_cpu_system_usage_seconds counter
process_cpu_system_usage_seconds ${cpu.system / 1000000}

# HELP process_memory_rss_bytes Resident set size in bytes
# TYPE process_memory_rss_bytes gauge
process_memory_rss_bytes ${memory.rss}

# HELP process_memory_heap_used_bytes Heap memory used in bytes
# TYPE process_memory_heap_used_bytes gauge
process_memory_heap_used_bytes ${memory.heapUsed}

# HELP process_memory_heap_total_bytes Heap memory total size in bytes
# TYPE process_memory_heap_total_bytes gauge
process_memory_heap_total_bytes ${memory.heapTotal}

# HELP process_uptime_seconds Process uptime in seconds
# TYPE process_uptime_seconds counter
process_uptime_seconds ${uptime}

`;

    prometheusText += `# HELP queue_depth Current number of waiting/active background jobs
# TYPE queue_depth gauge
queue_depth ${this.queueDepth}

# HELP queue_failures_total Total count of failed background jobs
# TYPE queue_failures_total counter
queue_failures_total ${this.queueFailures}

# HELP queue_completions_total Total count of completed background jobs
# TYPE queue_completions_total counter
queue_completions_total ${this.queueCompletions}

# HELP scraper_failures_total Total count of failed regulation scraping actions
# TYPE scraper_failures_total counter
scraper_failures_total ${this.scraperFailures}

# HELP ai_token_usage_total Total number of AI prompt tokens consumed
# TYPE ai_token_usage_total counter
ai_token_usage_total ${this.aiTokenUsage}

# HELP ai_cost_estimate_usd Estimated dollar cost of AI calls executed in USD
# TYPE ai_cost_estimate_usd counter
ai_cost_estimate_usd ${this.aiCostEstimate}

`;

    for (const [key, val] of Object.entries(this.durations)) {
      const avg = val.count > 0 ? val.sum / val.count : 0;
      prometheusText += `# HELP duration_${key}_seconds_sum Sum of processing duration for ${key} in seconds
# TYPE duration_${key}_seconds_sum counter
duration_${key}_seconds_sum ${val.sum / 1000}

# HELP duration_${key}_seconds_count Count of processed items for ${key}
# TYPE duration_${key}_seconds_count counter
duration_${key}_seconds_count ${val.count}

# HELP duration_${key}_seconds_avg Average processing duration for ${key} in seconds
# TYPE duration_${key}_seconds_avg gauge
duration_${key}_seconds_avg ${avg / 1000}

`;
    }

    prometheusText += `# HELP document_processing_throughput_total Total documents successfully processed through extraction
# TYPE document_processing_throughput_total counter
document_processing_throughput_total ${this.totalDocumentsProcessed}

`;

    prometheusText += `# HELP http_request_duration_seconds HTTP request latencies in seconds
# TYPE http_request_duration_seconds summary
`;
    for (const [path, val] of Object.entries(this.apiLatencies)) {
      const avg = val.count > 0 ? val.sum / val.count : 0;
      const safePath = path.replace(/[^a-zA-Z0-9_/]/g, '_');
      prometheusText += `http_request_duration_seconds_sum{path="${safePath}"} ${val.sum / 1000}
http_request_duration_seconds_count{path="${safePath}"} ${val.count}
http_request_duration_seconds_avg{path="${safePath}"} ${avg / 1000}
`;
    }

    return prometheusText;
  }
}
