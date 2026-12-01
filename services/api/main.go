package main

import (
	"bytes"
	"compress/gzip"
	"crypto/sha256"
	"encoding/csv"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"log/slog"
	"math"
	"net/http"
	"os"
	"path/filepath"
	"sort"
	"strconv"
	"strings"
	"time"
)

type Store struct {
	Forecasts []map[string]any
	Revisions []map[string]any
	Summary   map[string]any
	Quality   map[string]any
}

func readJSON[T any](path string) T {
	var value T
	b, err := os.ReadFile(path)
	if err != nil {
		panic(err)
	}
	if err := json.Unmarshal(b, &value); err != nil {
		panic(err)
	}
	return value
}

func number(v any) float64 { n, _ := v.(float64); return n }
func str(v any) string     { s, _ := v.(string); return s }

func main() {
	root := os.Getenv("WAVETRACE_ROOT")
	if root == "" {
		root = filepath.Clean("../..")
	}
	data := filepath.Join(root, "data", "processed")
	store := &Store{
		Forecasts: readJSON[[]map[string]any](filepath.Join(data, "forecasts.json")),
		Revisions: readJSON[[]map[string]any](filepath.Join(data, "revisions.json")),
		Summary:   readJSON[map[string]any](filepath.Join(data, "summary.json")),
		Quality:   readJSON[map[string]any](filepath.Join(data, "quality_report.json")),
	}
	mux := http.NewServeMux()
	mux.HandleFunc("/api/v1/", store.handle)
	mux.HandleFunc("/healthz", func(w http.ResponseWriter, _ *http.Request) { writeJSON(w, 200, map[string]any{"status": "ok"}) })
	addr := os.Getenv("API_ADDR")
	if addr == "" {
		addr = ":8080"
	}
	server := &http.Server{Addr: addr, Handler: withHeaders(mux), ReadHeaderTimeout: 5 * time.Second, ReadTimeout: 15 * time.Second, WriteTimeout: 30 * time.Second, IdleTimeout: 60 * time.Second}
	slog.Info("WaveTrace API listening", "addr", addr, "forecast_records", len(store.Forecasts))
	if err := server.ListenAndServe(); err != nil && err != http.ErrServerClosed {
		slog.Error("server failed", "error", err)
		os.Exit(1)
	}
}

type responseBuffer struct {
	header http.Header
	body   bytes.Buffer
	status int
}

func (b *responseBuffer) Header() http.Header { return b.header }
func (b *responseBuffer) WriteHeader(status int) {
	if b.status == 0 {
		b.status = status
	}
}
func (b *responseBuffer) Write(p []byte) (int, error) {
	if b.status == 0 {
		b.status = http.StatusOK
	}
	return b.body.Write(p)
}

func withHeaders(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodGet && r.Method != http.MethodOptions {
			writeJSON(w, 405, map[string]string{"error": "method_not_allowed"})
			return
		}
		capture := &responseBuffer{header: make(http.Header)}
		if r.Method == http.MethodOptions {
			capture.WriteHeader(http.StatusNoContent)
		} else {
			next.ServeHTTP(capture, r)
		}
		body := capture.body.Bytes()
		digest := sha256.Sum256(body)
		etag := "\"" + hex.EncodeToString(digest[:]) + "\""
		for key, values := range capture.header {
			for _, value := range values {
				w.Header().Add(key, value)
			}
		}
		w.Header().Set("Access-Control-Allow-Origin", "*")
		w.Header().Set("Access-Control-Allow-Headers", "Content-Type, If-None-Match")
		w.Header().Set("Access-Control-Allow-Methods", "GET, OPTIONS")
		w.Header().Set("Cache-Control", "public, max-age=30, stale-while-revalidate=120")
		w.Header().Set("ETag", etag)
		if r.Header.Get("If-None-Match") == etag {
			w.WriteHeader(http.StatusNotModified)
			return
		}
		status := capture.status
		if status == 0 {
			status = http.StatusOK
		}
		acceptsGzip := strings.Contains(r.Header.Get("Accept-Encoding"), "gzip") && len(body) > 512
		if acceptsGzip {
			var compressed bytes.Buffer
			g := gzip.NewWriter(&compressed)
			if _, err := g.Write(body); err == nil {
				_ = g.Close()
				body = compressed.Bytes()
				w.Header().Set("Content-Encoding", "gzip")
				w.Header().Add("Vary", "Accept-Encoding")
			}
		}
		w.Header().Set("Content-Length", strconv.Itoa(len(body)))
		w.WriteHeader(status)
		_, _ = w.Write(body)
	})
}

func writeJSON(w http.ResponseWriter, status int, value any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(value)
}

func (s *Store) handle(w http.ResponseWriter, r *http.Request) {
	if !s.validateQuery(w, r) {
		return
	}
	parts := strings.Split(strings.Trim(strings.TrimPrefix(r.URL.Path, "/api/v1/"), "/"), "/")
	switch strings.Join(parts, "/") {
	case "health":
		writeJSON(w, 200, map[string]any{"status": "ok", "service": "wavetrace-api"})
	case "ready":
		writeJSON(w, 200, map[string]any{"status": "ready", "dataset_release": s.Summary["dataset_release"], "records": len(s.Forecasts)})
	case "dataset":
		writeJSON(w, 200, s.Summary)
	case "coverage":
		writeJSON(w, 200, map[string]any{"dataset_release": s.Summary["dataset_release"], "sites": s.Summary["site_ids"], "models": s.Summary["models"], "snapshots": s.Summary["snapshots"], "target_dates": s.Summary["target_dates"], "forecast_records": len(s.Forecasts), "revision_records": len(s.Revisions), "observations": s.Summary["observation_verification"]})
	case "sites":
		s.sites(w, r)
	case "sites/metrics":
		s.siteMetrics(w, r)
	case "models":
		writeJSON(w, 200, map[string]any{"models": s.Summary["models"], "dataset_release": s.Summary["dataset_release"]})
	case "snapshots":
		writeJSON(w, 200, map[string]any{"snapshots": s.Summary["snapshots"], "target_dates": s.Summary["target_dates"]})
	case "forecasts":
		s.forecasts(w, r)
	case "forecasts/history":
		s.history(w, r)
	case "forecasts/as-of":
		s.asOf(w, r)
	case "revisions", "revisions/matrix":
		s.revisions(w, r)
	case "revisions/events":
		s.events(w, r)
	case "stability":
		s.stability(w, r)
	case "lead-time":
		s.leadTime(w, r)
	case "disagreement", "disagreement/pairwise":
		writeJSON(w, 200, map[string]any{"available": false, "reason": "This release contains one operational model, so inter-model disagreement is not estimable.", "eligible_models": s.Summary["models"], "eligible_records": 0})
	case "thresholds/analysis":
		s.threshold(w, r)
	case "observations/stations", "observations/coverage", "verification/availability", "verification/metrics", "verification/matches":
		writeJSON(w, 200, map[string]any{"available": false, "matched_samples": 0, "reason": "No independent wave observation source is included in this release. Import compatible observations to calculate verification metrics.", "dataset_release": s.Summary["dataset_release"]})
	case "data-quality":
		writeJSON(w, 200, s.Quality)
	case "methodology":
		writeJSON(w, 200, map[string]any{"lead_time": "Target date minus snapshot date in calendar days.", "revision": "Current snapshot value minus previous available snapshot value; direction uses shortest signed circular difference.", "reconstruction": "Snapshot-date based; source publication timestamps are not provided.", "verification": "Requires a separate independent observation source.", "source_type": "operational_forecast"})
	case "exports":
		writeJSON(w, 200, map[string]any{"formats": []string{"json", "csv"}, "endpoint": "/api/v1/forecasts?format=csv"})
	default:
		if len(parts) == 2 && parts[0] == "sites" {
			s.site(w, r, parts[1])
			return
		}
		writeJSON(w, 404, map[string]string{"error": "not_found", "path": r.URL.Path})
	}
}

func containsString(values any, wanted string) bool {
	list, ok := values.([]any)
	if !ok {
		return false
	}
	for _, v := range list {
		if fmt.Sprint(v) == wanted {
			return true
		}
	}
	return false
}
func (s *Store) validateQuery(w http.ResponseWriter, r *http.Request) bool {
	q := r.URL.Query()
	bad := func(field, message string) bool {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid_query", "field": field, "message": message})
		return false
	}
	if v := q.Get("site_id"); v != "" && !containsString(s.Summary["site_ids"], v) {
		return bad("site_id", "unknown harbour identifier")
	}
	if v := q.Get("model"); v != "" && !containsString(s.Summary["models"], v) {
		return bad("model", "unknown operational model identifier")
	}
	for _, field := range []string{"target_date", "snapshot_date"} {
		if v := q.Get(field); v != "" {
			if _, err := time.Parse("2006-01-02", v); err != nil {
				return bad(field, "expected an ISO calendar date (YYYY-MM-DD)")
			}
		}
	}
	if v := q.Get("variable"); v != "" {
		allowed := map[string]bool{"wave_height_max_m": true, "wave_period_max_s": true, "wave_direction_dominant_deg": true}
		if !allowed[v] {
			return bad("variable", "unsupported forecast variable")
		}
	}
	if v := q.Get("metric"); v != "" {
		allowed := map[string]bool{"wave_height_max_m": true, "mean_absolute_revision": true, "threshold_crossings": true}
		if !allowed[v] {
			return bad("metric", "unsupported harbour map metric")
		}
	}
	for _, field := range []string{"limit", "offset"} {
		if v := q.Get(field); v != "" {
			n, err := strconv.Atoi(v)
			if err != nil || n < 0 || field == "limit" && n > 1000 {
				return bad(field, "pagination values must be non-negative and limit cannot exceed 1000")
			}
		}
	}
	for _, field := range []string{"threshold", "min_abs_revision"} {
		if v := q.Get(field); v != "" {
			n, err := strconv.ParseFloat(v, 64)
			if err != nil || n < 0 || !isFinite(n) {
				return bad(field, "expected a finite non-negative number")
			}
		}
	}
	if v := q.Get("format"); v != "" && v != "csv" && v != "json" {
		return bad("format", "supported formats are json and csv")
	}
	return true
}
func isFinite(v float64) bool { return !math.IsNaN(v) && !math.IsInf(v, 0) }

func filtered(records []map[string]any, r *http.Request, variable string) []map[string]any {
	q := r.URL.Query()
	out := make([]map[string]any, 0)
	for _, row := range records {
		if q.Get("site_id") != "" && str(row["site_id"]) != q.Get("site_id") {
			continue
		}
		if q.Get("model") != "" && str(row["model_id"]) != q.Get("model") {
			continue
		}
		if q.Get("target_date") != "" && str(row["target_date_local"]) != q.Get("target_date") {
			continue
		}
		if q.Get("snapshot_date") != "" && str(row["snapshot_date"]) != q.Get("snapshot_date") {
			continue
		}
		if variable != "" && str(row["variable"]) != variable {
			continue
		}
		out = append(out, row)
	}
	return out
}
func page(w http.ResponseWriter, r *http.Request, rows []map[string]any, release string) {
	limit, _ := strconv.Atoi(r.URL.Query().Get("limit"))
	if limit <= 0 || limit > 1000 {
		limit = 500
	}
	offset, _ := strconv.Atoi(r.URL.Query().Get("offset"))
	if offset < 0 {
		offset = 0
	}
	total := len(rows)
	if offset > total {
		offset = total
	}
	end := offset + limit
	if end > total {
		end = total
	}
	if r.URL.Query().Get("format") == "csv" {
		writeCSV(w, rows[offset:end])
		return
	}
	writeJSON(w, 200, map[string]any{"data": rows[offset:end], "total": total, "limit": limit, "offset": offset, "dataset_release": release})
}
func writeCSV(w http.ResponseWriter, rows []map[string]any) {
	keys := make([]string, 0)
	for _, row := range rows {
		for key := range row {
			keys = append(keys, key)
		}
	}
	sort.Strings(keys)
	compact := keys[:0]
	for _, key := range keys {
		if len(compact) == 0 || compact[len(compact)-1] != key {
			compact = append(compact, key)
		}
	}
	w.Header().Set("Content-Type", "text/csv; charset=utf-8")
	w.Header().Set("Content-Disposition", "attachment; filename=wavetrace-export.csv")
	w.WriteHeader(http.StatusOK)
	writer := csv.NewWriter(w)
	_ = writer.Write(compact)
	for _, row := range rows {
		record := make([]string, len(compact))
		for i, key := range compact {
			if value, ok := row[key]; ok && value != nil {
				if b, err := json.Marshal(value); err == nil && ((len(b) > 0 && b[0] == '[') || (len(b) > 0 && b[0] == '{')) {
					record[i] = string(b)
				} else {
					record[i] = fmt.Sprint(value)
				}
			}
		}
		_ = writer.Write(record)
	}
	writer.Flush()
}
func (s *Store) forecasts(w http.ResponseWriter, r *http.Request) {
	page(w, r, filtered(s.Forecasts, r, ""), str(s.Summary["dataset_release"]))
}
func (s *Store) revisions(w http.ResponseWriter, r *http.Request) {
	page(w, r, filtered(s.Revisions, r, r.URL.Query().Get("variable")), str(s.Summary["dataset_release"]))
}
func (s *Store) site(w http.ResponseWriter, r *http.Request, id string) {
	rows := filtered(s.Forecasts, withQuery(r, "site_id", id), "")
	if len(rows) == 0 {
		writeJSON(w, 404, map[string]string{"error": "site_not_found"})
		return
	}
	writeJSON(w, 200, map[string]any{"site_id": id, "name": rows[0]["site_name"], "latitude": rows[0]["latitude"], "longitude": rows[0]["longitude"], "models": s.Summary["models"], "records": len(rows), "dataset_release": s.Summary["dataset_release"]})
}
func (s *Store) sites(w http.ResponseWriter, r *http.Request) {
	ids, _ := s.Summary["site_ids"].([]any)
	out := make([]map[string]any, 0)
	for _, id := range ids {
		rows := filtered(s.Forecasts, withQuery(r, "site_id", fmt.Sprint(id)), "")
		if len(rows) > 0 {
			out = append(out, map[string]any{"site_id": id, "name": rows[0]["site_name"], "latitude": rows[0]["latitude"], "longitude": rows[0]["longitude"], "records": len(rows)})
		}
	}
	writeJSON(w, 200, map[string]any{"data": out, "total": len(out)})
}

func (s *Store) siteMetrics(w http.ResponseWriter, r *http.Request) {
	metric := r.URL.Query().Get("metric")
	if metric == "" {
		metric = "wave_height_max_m"
	}
	unit := map[string]string{"wave_height_max_m": "m", "mean_absolute_revision": "m", "threshold_crossings": "crossings"}[metric]
	threshold, _ := strconv.ParseFloat(r.URL.Query().Get("threshold"), 64)
	if metric == "threshold_crossings" && r.URL.Query().Get("threshold") == "" {
		threshold = 1.5
	}
	cutoff := r.URL.Query().Get("snapshot_date")
	filteredRequest := withQuery(r, "snapshot_date", "")
	forecasts := filtered(s.Forecasts, filteredRequest, "")
	latest := map[string]map[string]any{}
	for _, row := range forecasts {
		if cutoff != "" && str(row["snapshot_date"]) > cutoff {
			continue
		}
		if number(row["lead_days"]) < 0 {
			continue
		}
		key := str(row["site_id"]) + "|" + str(row["model_id"]) + "|" + str(row["target_date_local"])
		if prior, ok := latest[key]; !ok || str(prior["snapshot_date"]) < str(row["snapshot_date"]) {
			latest[key] = row
		}
	}
	type aggregate struct {
		name                string
		latitude, longitude float64
		sum                 float64
		samples             int
		crossings           int
		records             int
	}
	bySite := map[string]*aggregate{}
	ensure := func(row map[string]any) *aggregate {
		id := str(row["site_id"])
		a := bySite[id]
		if a == nil {
			a = &aggregate{name: str(row["site_name"]), latitude: number(row["latitude"]), longitude: number(row["longitude"])}
			bySite[id] = a
		}
		return a
	}
	for _, row := range forecasts {
		a := ensure(row)
		a.records++
	}
	if metric == "wave_height_max_m" {
		for _, row := range latest {
			if value, ok := row["wave_height_max_m"].(float64); ok {
				a := ensure(row)
				a.sum += value
				a.samples++
			}
		}
	} else if metric == "mean_absolute_revision" {
		revisionRequest := withQuery(r, "snapshot_date", "")
		for _, row := range filtered(s.Revisions, revisionRequest, "wave_height_max_m") {
			if cutoff != "" && str(row["current_snapshot_date"]) > cutoff {
				continue
			}
			a := ensure(row)
			a.sum += number(row["absolute_revision"])
			a.samples++
		}
	} else {
		groups := map[string][]map[string]any{}
		for _, row := range forecasts {
			key := str(row["site_id"]) + "|" + str(row["model_id"]) + "|" + str(row["target_date_local"])
			groups[key] = append(groups[key], row)
		}
		for _, rows := range groups {
			sort.Slice(rows, func(i, j int) bool { return str(rows[i]["snapshot_date"]) < str(rows[j]["snapshot_date"]) })
			for i := 1; i < len(rows); i++ {
				if number(rows[i-1]["lead_days"]) < 0 || number(rows[i]["lead_days"]) < 0 {
					continue
				}
				before, beforeOK := rows[i-1]["wave_height_max_m"].(float64)
				after, afterOK := rows[i]["wave_height_max_m"].(float64)
				if !beforeOK || !afterOK {
					continue
				}
				if before < threshold && after >= threshold || before >= threshold && after < threshold {
					ensure(rows[i]).crossings++
				}
			}
		}
	}
	ids, _ := s.Summary["site_ids"].([]any)
	data := make([]map[string]any, 0, len(bySite))
	for _, rawID := range ids {
		id := fmt.Sprint(rawID)
		a := bySite[id]
		if a == nil {
			continue
		}
		value := float64(a.crossings)
		if metric != "threshold_crossings" {
			value = 0
			if a.samples > 0 {
				value = a.sum / float64(a.samples)
			}
		}
		data = append(data, map[string]any{"site_id": id, "name": a.name, "latitude": a.latitude, "longitude": a.longitude, "value": value, "sample_count": a.samples, "forecast_records": a.records})
	}
	writeJSON(w, 200, map[string]any{"metric": metric, "unit": unit, "threshold": threshold, "snapshot_cutoff": cutoff, "target_date": r.URL.Query().Get("target_date"), "data": data, "dataset_release": s.Summary["dataset_release"]})
}
func withQuery(r *http.Request, key, value string) *http.Request {
	u := *r.URL
	q := u.Query()
	q.Set(key, value)
	u.RawQuery = q.Encode()
	r2 := *r
	r2.URL = &u
	return &r2
}
func (s *Store) history(w http.ResponseWriter, r *http.Request) {
	rows := filtered(s.Forecasts, r, "")
	target := r.URL.Query().Get("target_date")
	if target == "" {
		writeJSON(w, 400, map[string]string{"error": "target_date_required"})
		return
	}
	page(w, r, rows, str(s.Summary["dataset_release"]))
}
func (s *Store) asOf(w http.ResponseWriter, r *http.Request) {
	cutoff := r.URL.Query().Get("snapshot_date")
	if cutoff == "" {
		writeJSON(w, 400, map[string]string{"error": "snapshot_date_required"})
		return
	}
	u := *r.URL
	q := u.Query()
	q.Del("snapshot_date")
	u.RawQuery = q.Encode()
	copy := *r
	copy.URL = &u
	rows := filtered(s.Forecasts, &copy, "")
	latest := map[string]map[string]any{}
	for _, row := range rows {
		if str(row["snapshot_date"]) <= cutoff {
			key := str(row["site_id"]) + "|" + str(row["model_id"]) + "|" + str(row["target_date_local"])
			if previous, ok := latest[key]; !ok || str(previous["snapshot_date"]) < str(row["snapshot_date"]) {
				latest[key] = row
			}
		}
	}
	out := make([]map[string]any, 0, len(latest))
	for _, row := range latest {
		out = append(out, row)
	}
	sort.Slice(out, func(i, j int) bool {
		if str(out[i]["target_date_local"]) == str(out[j]["target_date_local"]) {
			return str(out[i]["site_id"]) < str(out[j]["site_id"])
		}
		return str(out[i]["target_date_local"]) < str(out[j]["target_date_local"])
	})
	page(w, r, out, str(s.Summary["dataset_release"]))
}
func (s *Store) events(w http.ResponseWriter, r *http.Request) {
	rows := filtered(s.Revisions, r, r.URL.Query().Get("variable"))
	min := 0.0
	if v := r.URL.Query().Get("min_abs_revision"); v != "" {
		min, _ = strconv.ParseFloat(v, 64)
	}
	out := rows[:0]
	for _, row := range rows {
		if number(row["absolute_revision"]) >= min {
			out = append(out, row)
		}
	}
	page(w, r, out, str(s.Summary["dataset_release"]))
}
func (s *Store) stability(w http.ResponseWriter, r *http.Request) {
	rows := filtered(s.Revisions, r, "wave_height_max_m")
	mags := make([]float64, 0, len(rows))
	sum := 0.0
	for _, x := range rows {
		v := number(x["absolute_revision"])
		mags = append(mags, v)
		sum += v
	}
	max := 0.0
	for _, x := range mags {
		if x > max {
			max = x
		}
	}
	mean := 0.0
	if len(mags) > 0 {
		mean = sum / float64(len(mags))
	}
	writeJSON(w, 200, map[string]any{"variable": "wave_height_max_m", "unit": "m", "revision_count": len(mags), "mean_absolute_revision": mean, "maximum_absolute_revision": max, "accuracy_available": false, "dataset_release": s.Summary["dataset_release"]})
}
func (s *Store) leadTime(w http.ResponseWriter, r *http.Request) {
	rows := filtered(s.Revisions, r, r.URL.Query().Get("variable"))
	bins := map[int][]float64{}
	for _, x := range rows {
		lead := int(number(x["current_lead_days"]))
		if lead >= 0 {
			bins[lead] = append(bins[lead], number(x["absolute_revision"]))
		}
	}
	out := make([]map[string]any, 0)
	for lead, values := range bins {
		sum := 0.0
		for _, v := range values {
			sum += v
		}
		out = append(out, map[string]any{"current_lead_days": lead, "mean_absolute_revision": sum / float64(len(values)), "sample_count": len(values)})
	}
	writeJSON(w, 200, map[string]any{"data": out, "eligible_revisions": len(rows), "dataset_release": s.Summary["dataset_release"]})
}
func (s *Store) threshold(w http.ResponseWriter, r *http.Request) {
	threshold, _ := strconv.ParseFloat(r.URL.Query().Get("threshold"), 64)
	if threshold == 0 {
		threshold = 1.5
	}
	rows := filtered(s.Forecasts, r, "")
	type point struct {
		date, snapshot string
		value          float64
	}
	groups := map[string][]point{}
	variable := r.URL.Query().Get("variable")
	field := "wave_height_max_m"
	if variable == "wave_period_max_s" {
		field = variable
	}
	for _, x := range rows {
		if v, ok := x[field].(float64); ok {
			key := str(x["site_id"]) + "|" + str(x["target_date_local"]) + "|" + str(x["model_id"])
			groups[key] = append(groups[key], point{str(x["target_date_local"]), str(x["snapshot_date"]), v})
		}
	}
	up, down := 0, 0
	for _, ps := range groups {
		sort.Slice(ps, func(i, j int) bool { return ps[i].snapshot < ps[j].snapshot })
		for i := 1; i < len(ps); i++ {
			a, b := ps[i-1].value, ps[i].value
			if a < threshold && b >= threshold {
				up++
			}
			if a >= threshold && b < threshold {
				down++
			}
		}
	}
	writeJSON(w, 200, map[string]any{"threshold": threshold, "variable": field, "unit": map[string]string{"wave_height_max_m": "m", "wave_period_max_s": "s"}[field], "upward_crossings": up, "downward_crossings": down, "classification": "analytical scenario only; not a safety classification", "dataset_release": s.Summary["dataset_release"]})
}
