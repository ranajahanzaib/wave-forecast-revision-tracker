package main

import (
	"compress/gzip"
	"encoding/json"
	"io"
	"math"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestAsOfSelectsLatestEligibleSnapshot(t *testing.T) {
	store := &Store{Forecasts: []map[string]any{
		{"site_id": "site-a", "model_id": "model-a", "target_date_local": "2026-01-03", "snapshot_date": "2026-01-01", "wave_height_max_m": 1.0},
		{"site_id": "site-a", "model_id": "model-a", "target_date_local": "2026-01-03", "snapshot_date": "2026-01-02", "wave_height_max_m": 1.4},
		{"site_id": "site-a", "model_id": "model-a", "target_date_local": "2026-01-03", "snapshot_date": "2026-01-03", "wave_height_max_m": 2.2},
	}}
	request := httptest.NewRequest("GET", "/api/v1/forecasts/as-of?site_id=site-a&target_date=2026-01-03&snapshot_date=2026-01-02", nil)
	recorder := httptest.NewRecorder()
	store.asOf(recorder, request)
	var response struct {
		Data []map[string]any `json:"data"`
	}
	if err := json.Unmarshal(recorder.Body.Bytes(), &response); err != nil {
		t.Fatal(err)
	}
	if len(response.Data) != 1 {
		t.Fatalf("expected one reconstructed forecast, got %d", len(response.Data))
	}
	if got := str(response.Data[0]["snapshot_date"]); got != "2026-01-02" {
		t.Fatalf("as-of selected %s", got)
	}
	if got := number(response.Data[0]["wave_height_max_m"]); got != 1.4 {
		t.Fatalf("as-of value = %v, want 1.4", got)
	}
}

func TestCSVExportIncludesProvenanceColumns(t *testing.T) {
	request := httptest.NewRequest("GET", "/api/v1/forecasts?format=csv", nil)
	recorder := httptest.NewRecorder()
	page(recorder, request, []map[string]any{{"forecast_id": "abc", "source_revision": "commit-a", "wave_height_max_m": 1.25}}, "commit-a")
	if got := recorder.Header().Get("Content-Type"); got != "text/csv; charset=utf-8" {
		t.Fatalf("content type = %q", got)
	}
	if body := recorder.Body.String(); body == "" || body[:12] != "forecast_id," {
		t.Fatalf("unexpected CSV output %q", body)
	}
}

func TestConditionalGzipResponses(t *testing.T) {
	next := http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		_, _ = w.Write([]byte(strings.Repeat("wave forecast record ", 100)))
	})
	handler := withHeaders(next)
	first := httptest.NewRecorder()
	request := httptest.NewRequest("GET", "/api/v1/forecasts", nil)
	request.Header.Set("Accept-Encoding", "gzip")
	handler.ServeHTTP(first, request)
	if first.Code != 200 || first.Header().Get("Content-Encoding") != "gzip" {
		t.Fatalf("expected compressed 200 response, got %d %q", first.Code, first.Header().Get("Content-Encoding"))
	}
	reader, err := gzip.NewReader(first.Body)
	if err != nil {
		t.Fatal(err)
	}
	decoded, err := io.ReadAll(reader)
	if err != nil {
		t.Fatal(err)
	}
	_ = reader.Close()
	if !strings.Contains(string(decoded), "wave forecast record") {
		t.Fatal("compressed response did not decode")
	}
	second := httptest.NewRecorder()
	cached := httptest.NewRequest("GET", "/api/v1/forecasts", nil)
	cached.Header.Set("If-None-Match", first.Header().Get("ETag"))
	handler.ServeHTTP(second, cached)
	if second.Code != 304 {
		t.Fatalf("expected conditional 304, got %d", second.Code)
	}
}

func TestInvalidDateFilterIsRejected(t *testing.T) {
	store := &Store{Summary: map[string]any{"site_ids": []any{"site-a"}, "models": []any{"model-a"}}}
	mux := http.NewServeMux()
	mux.HandleFunc("/api/v1/", store.handle)
	handler := withHeaders(mux)
	response := httptest.NewRecorder()
	handler.ServeHTTP(response, httptest.NewRequest("GET", "/api/v1/forecasts?target_date=tomorrow", nil))
	if response.Code != 400 {
		t.Fatalf("expected invalid query 400, got %d", response.Code)
	}
}

func TestHarbourMapMetricsUseArchivedForecastsAndCutoff(t *testing.T) {
	store := &Store{
		Summary: map[string]any{"site_ids": []any{"site-a"}},
		Forecasts: []map[string]any{
			{"site_id": "site-a", "site_name": "A Harbour", "latitude": 6.0, "longitude": 80.0, "model_id": "model-a", "target_date_local": "2026-01-03", "snapshot_date": "2026-01-01", "lead_days": 2.0, "wave_height_max_m": 1.4},
			{"site_id": "site-a", "site_name": "A Harbour", "latitude": 6.0, "longitude": 80.0, "model_id": "model-a", "target_date_local": "2026-01-03", "snapshot_date": "2026-01-02", "lead_days": 1.0, "wave_height_max_m": 1.6},
			{"site_id": "site-a", "site_name": "A Harbour", "latitude": 6.0, "longitude": 80.0, "model_id": "model-a", "target_date_local": "2026-01-03", "snapshot_date": "2026-01-03", "lead_days": 0.0, "wave_height_max_m": 2.0},
		},
		Revisions: []map[string]any{
			{"site_id": "site-a", "model_id": "model-a", "target_date_local": "2026-01-03", "variable": "wave_height_max_m", "current_snapshot_date": "2026-01-02", "absolute_revision": 0.2},
			{"site_id": "site-a", "model_id": "model-a", "target_date_local": "2026-01-03", "variable": "wave_height_max_m", "current_snapshot_date": "2026-01-03", "absolute_revision": 0.4},
		},
	}
	request := httptest.NewRequest("GET", "/api/v1/sites/metrics?metric=wave_height_max_m&target_date=2026-01-03&snapshot_date=2026-01-02", nil)
	recorder := httptest.NewRecorder()
	store.siteMetrics(recorder, request)
	var response struct {
		Data []map[string]any `json:"data"`
	}
	if err := json.Unmarshal(recorder.Body.Bytes(), &response); err != nil {
		t.Fatal(err)
	}
	if len(response.Data) != 1 || number(response.Data[0]["value"]) != 1.6 {
		t.Fatalf("as-of map metric = %#v, want site-a at 1.6 m", response.Data)
	}
	request = httptest.NewRequest("GET", "/api/v1/sites/metrics?metric=mean_absolute_revision&target_date=2026-01-03&snapshot_date=2026-01-02", nil)
	recorder = httptest.NewRecorder()
	store.siteMetrics(recorder, request)
	if err := json.Unmarshal(recorder.Body.Bytes(), &response); err != nil {
		t.Fatal(err)
	}
	if got := number(response.Data[0]["value"]); math.Abs(got-0.2) > 1e-9 {
		t.Fatalf("cutoff revision mean = %v, want 0.2", got)
	}
}

func TestHarbourMapThresholdCrossingsAreCountedBySite(t *testing.T) {
	store := &Store{
		Summary: map[string]any{"site_ids": []any{"site-a"}},
		Forecasts: []map[string]any{
			{"site_id": "site-a", "site_name": "A Harbour", "latitude": 6.0, "longitude": 80.0, "model_id": "model-a", "target_date_local": "2026-01-03", "snapshot_date": "2026-01-01", "lead_days": 2.0, "wave_height_max_m": 1.4},
			{"site_id": "site-a", "site_name": "A Harbour", "latitude": 6.0, "longitude": 80.0, "model_id": "model-a", "target_date_local": "2026-01-03", "snapshot_date": "2026-01-02", "lead_days": 1.0, "wave_height_max_m": 1.6},
		},
	}
	request := httptest.NewRequest("GET", "/api/v1/sites/metrics?metric=threshold_crossings", nil)
	recorder := httptest.NewRecorder()
	store.siteMetrics(recorder, request)
	var response struct {
		Data      []map[string]any `json:"data"`
		Threshold float64          `json:"threshold"`
	}
	if err := json.Unmarshal(recorder.Body.Bytes(), &response); err != nil {
		t.Fatal(err)
	}
	if len(response.Data) != 1 || number(response.Data[0]["value"]) != 1 {
		t.Fatalf("threshold crossing map metric = %#v, want one crossing", response.Data)
	}
	if response.Threshold != 1.5 {
		t.Fatalf("default threshold = %v, want 1.5", response.Threshold)
	}
}
