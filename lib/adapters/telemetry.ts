import { OTLPMetricExporter } from '@opentelemetry/exporter-metrics-otlp-http';
import { OTLPTraceExporter } from '@opentelemetry/exporter-trace-otlp-http';
import { resourceFromAttributes } from '@opentelemetry/resources';
import { PeriodicExportingMetricReader } from '@opentelemetry/sdk-metrics';
import { NodeSDK } from '@opentelemetry/sdk-node';
import { ATTR_SERVICE_NAME } from '@opentelemetry/semantic-conventions';

export interface OtelConfig {
  serviceName: string;
  metricsEnabled: boolean;
}

export function resolveOtelConfig(
  env: Record<string, string | undefined>,
): OtelConfig | null {
  const endpoint =
    env.OTEL_EXPORTER_OTLP_TRACES_ENDPOINT?.trim() ||
    env.OTEL_EXPORTER_OTLP_ENDPOINT?.trim();
  if (!endpoint) return null;

  return {
    serviceName: env.OTEL_SERVICE_NAME?.trim() || 'siheung-tourpass',
    metricsEnabled:
      env.OTEL_METRICS_EXPORT_ENABLED?.trim().toLowerCase() === 'true',
  };
}

const globalTelemetry = globalThis as typeof globalThis & {
  tourpassOtelSdk?: NodeSDK;
};

export function startTelemetry(
  env: Record<string, string | undefined> = process.env,
): NodeSDK | null {
  if (globalTelemetry.tourpassOtelSdk) {
    return globalTelemetry.tourpassOtelSdk;
  }

  const config = resolveOtelConfig(env);
  if (!config) return null;

  const sdk = new NodeSDK({
    resource: resourceFromAttributes({
      [ATTR_SERVICE_NAME]: config.serviceName,
    }),
    traceExporter: new OTLPTraceExporter(),
    ...(config.metricsEnabled
      ? {
          metricReader: new PeriodicExportingMetricReader({
            exporter: new OTLPMetricExporter(),
          }),
        }
      : {}),
  });

  sdk.start();
  globalTelemetry.tourpassOtelSdk = sdk;
  process.once('SIGTERM', () => {
    void sdk.shutdown();
  });
  return sdk;
}
