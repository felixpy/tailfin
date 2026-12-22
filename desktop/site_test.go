package main

import (
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"testing/fstest"
	"time"
)

func testSite(t *testing.T, windows *windowTracker, client *http.Client) http.Handler {
	t.Helper()
	root := fstest.MapFS{
		"index.html":          {Data: []byte("<head><link rel=\"stylesheet\"></head><body>Tailfin</body>")},
		"assets/worker.js":    {Data: []byte("self.postMessage(1)")},
		"assets/decoder.wasm": {Data: []byte("wasm")},
		"assets/SR22T.glb":    {Data: []byte("glTF…")},
		"licenses.txt":        {Data: []byte("License")},
	}
	site, err := newSite(root, desktop{"0.1.0-beta.1", "darwin-arm64"}, windows, client)
	if err != nil {
		t.Fatal(err)
	}
	return site
}

func request(method, path string) *http.Request {
	r := httptest.NewRequest(method, origin+path, nil)
	r.Header.Set("Sec-Fetch-Site", "same-origin")
	return r
}

func TestEmbeddedSite(t *testing.T) {
	site := testSite(t, nil, nil)
	for _, target := range []string{"/", "/index.html", "/?flight=sample"} {
		w := httptest.NewRecorder()
		site.ServeHTTP(w, request("GET", target))
		page := w.Body.String()
		bootstrap, _, found := strings.Cut(page, `<link rel="stylesheet">`)
		if w.Code != 200 || !found ||
			!strings.Contains(bootstrap, `window.__TAILFIN_DESKTOP__={"version":"0.1.0-beta.1","platform":"darwin-arm64"}`) ||
			!strings.Contains(bootstrap, `new EventSource('/_tailfin/session')`) {
			t.Errorf("%s unexpected desktop HTML: %s", target, page)
		}
	}

	for file, kind := range map[string]string{"assets/worker.js": "text/javascript", "assets/decoder.wasm": "application/wasm", "licenses.txt": "text/plain"} {
		w := httptest.NewRecorder()
		site.ServeHTTP(w, request("HEAD", "/"+file))
		if w.Code != 200 || w.Body.Len() != 0 || !strings.HasPrefix(w.Header().Get("Content-Type"), kind) || w.Header().Get("Cache-Control") != "no-store" {
			t.Errorf("unexpected HEAD %s: %d %v", file, w.Code, w.Header())
		}
	}
	r := request("GET", "/assets/SR22T.glb")
	r.Header.Set("Range", "bytes=0-3")
	w := httptest.NewRecorder()
	site.ServeHTTP(w, r)
	if w.Code != 206 || w.Body.String() != "glTF" {
		t.Fatalf("model range response: %d %q", w.Code, w.Body.String())
	}
}

func TestLocalAccessOnly(t *testing.T) {
	site := testSite(t, nil, nil)
	for _, tc := range []struct {
		method, path, authority, source, requestOrigin string
		status                                         int
	}{
		{"GET", "/", host, "none", "", 200},
		{"GET", "/assets/", host, "same-origin", "", 404},
		{"GET", "/assets/../index.html", host, "same-origin", "", 404},
		{"GET", "/missing", host, "same-origin", "", 404},
		{"GET", "/", "other.example", "same-origin", "", 404},
		{"POST", "/", host, "same-origin", "", 405},
		{"GET", "/_tailfin/session", host, "same-site", "", 404},
		{"GET", "/_tailfin/updates", host, "cross-site", "", 404},
		{"GET", "/_tailfin/updates", host, "same-origin", "https://other.example", 404},
		{"GET", "/_tailfin/updates", host, "none", "", 404},
		{"GET", "/_tailfin/updates", host, "", "", 404},
		{"HEAD", "/_tailfin/session", host, "same-origin", "", 404},
	} {
		r := request(tc.method, tc.path)
		r.Host = tc.authority
		r.Header.Set("Sec-Fetch-Site", tc.source)
		r.Header.Set("Origin", tc.requestOrigin)
		w := httptest.NewRecorder()
		site.ServeHTTP(w, r)
		if w.Code != tc.status {
			t.Errorf("%+v: got %d", tc, w.Code)
		}
	}
}

type streamRecorder struct {
	*httptest.ResponseRecorder
	ready chan struct{}
}

func (s *streamRecorder) Flush() {
	s.ResponseRecorder.Flush()
	select {
	case <-s.ready:
	default:
		close(s.ready)
	}
}

func connect(t *testing.T, site http.Handler) func() {
	t.Helper()
	ctx, cancel := context.WithCancel(t.Context())
	t.Cleanup(cancel)
	r := request("GET", "/_tailfin/session").WithContext(ctx)
	w := &streamRecorder{httptest.NewRecorder(), make(chan struct{})}
	done := make(chan struct{})
	go func() {
		defer close(done)
		site.ServeHTTP(w, r)
	}()
	select {
	case <-w.ready:
	case <-done:
		t.Fatalf("session ended prematurely: %d", w.Code)
	case <-time.After(3 * time.Second):
		t.Fatal("session did not start")
	}
	return func() {
		cancel()
		select {
		case <-done:
			if w.Header().Get("Content-Type") != "text/event-stream" || !strings.HasPrefix(w.Body.String(), ": alive\n\n") {
				t.Fatal("missing keepalive")
			}
		case <-time.After(3 * time.Second):
			t.Fatal("session did not disconnect")
		}
	}
}

func TestWindowLifetime(t *testing.T) {
	windows := &windowTracker{}
	site := testSite(t, windows, nil)
	deadline := time.Now().Add(time.Minute)
	if done, err := windows.finished(time.Now(), deadline); done || err != nil {
		t.Fatal("did not wait for the first window")
	}
	if done, err := windows.finished(deadline.Add(time.Second), deadline); !done || err == nil {
		t.Fatal("missing browser startup timeout")
	}

	first, second := connect(t, site), connect(t, site)
	first()
	if done, _ := windows.finished(deadline.Add(time.Hour), deadline); done {
		t.Fatal("exited with another window open")
	}
	second()
	if done, _ := windows.finished(time.Now(), deadline); done {
		t.Fatal("no refresh grace period")
	}
	reopened := connect(t, site)
	if done, _ := windows.finished(deadline.Add(time.Hour), deadline); done {
		t.Fatal("ignored reconnected window")
	}
	reopened()
	if done, err := windows.finished(time.Now().Add(10*time.Second), deadline); !done || err != nil {
		t.Fatal("did not exit after the last window closed")
	}
}
