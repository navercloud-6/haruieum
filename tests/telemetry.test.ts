import assert from 'node:assert/strict';
import test from 'node:test';
import { resolveOtelConfig, startTelemetry } from '../lib/adapters/telemetry';

test('OTLP 엔드포인트가 없으면 텔레메트리를 비활성화한다', () => {
  assert.equal(resolveOtelConfig({}), null);
  assert.equal(resolveOtelConfig({ OTEL_EXPORTER_OTLP_ENDPOINT: '   ' }), null);
  assert.equal(startTelemetry({}), null);
});

test('OTLP 엔드포인트가 있으면 기본 서비스명과 옵트인 메트릭 설정을 반환한다', () => {
  assert.deepEqual(
    resolveOtelConfig({
      OTEL_EXPORTER_OTLP_ENDPOINT: 'http://127.0.0.1:5080/api/default',
    }),
    {
      serviceName: 'siheung-tourpass',
      metricsEnabled: false,
    },
  );
  assert.deepEqual(
    resolveOtelConfig({
      OTEL_EXPORTER_OTLP_ENDPOINT: 'http://127.0.0.1:5080/api/default',
      OTEL_SERVICE_NAME: 'tourpass-prod',
      OTEL_METRICS_EXPORT_ENABLED: 'true',
    }),
    {
      serviceName: 'tourpass-prod',
      metricsEnabled: true,
    },
  );
});
