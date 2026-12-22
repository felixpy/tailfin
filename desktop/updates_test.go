package main

import (
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func stable(version string) manifest {
	files := map[string]asset{}
	for platform, name := range desktopFiles {
		files[platform] = asset{name, 42, strings.Repeat("f", 64)}
	}
	return manifest{version, files}
}

func TestVersionComparison(t *testing.T) {
	for _, test := range []struct{ running, latest, want string }{
		{"0.9.0", "0.10.0", "available"},
		{"1.0.0", "0.9.1", "current"},
		{"1.0.0", "1.0.1", "available"},
		{"1.0.0", "1.0.0", "current"},
		{"1.0.0-beta.3", "1.0.0", "available"},
		{"1.0.0-beta.3", "0.9.9", "current"},
	} {
		build := desktop{test.running, "windows-amd64"}
		result, err := build.compare(stable(test.latest))
		if err != nil || result != (update{test.want, test.latest}) {
			t.Errorf("%+v: %+v, %v", test, result, err)
		}
	}
	for _, version := range []string{"", "1", "1.2", "01.0.0", "1.0.0-beta.0", "1.0.0-beta.01", "1.2.3-rc.1", "1.0.0\n", "9007199254740992.0.0", "1.0.0-beta.9007199254740992"} {
		if _, err := parseVersion(version); err == nil {
			t.Errorf("accepted invalid version %q", version)
		}
	}
}

func TestManifestValidation(t *testing.T) {
	build := desktop{"0.1.0", "darwin-amd64"}
	if _, err := build.compare(stable("0.2.0-beta.1")); err == nil {
		t.Fatal("accepted beta in stable channel")
	}
	for _, a := range []asset{
		{},
		{"other.dmg", 1, strings.Repeat("a", 64)},
		{"Tailfin-macOS-x64.dmg", 0, strings.Repeat("a", 64)},
		{"Tailfin-macOS-x64.dmg", 42, "bad checksum"},
	} {
		release := stable("0.2.0")
		release.Platforms[build.Platform] = a
		if _, err := build.compare(release); err == nil {
			t.Errorf("accepted invalid asset %+v", a)
		}
	}
}

type transport func(*http.Request) (*http.Response, error)

func (f transport) RoundTrip(r *http.Request) (*http.Response, error) { return f(r) }

func TestManualUpdateCheck(t *testing.T) {
	data, err := json.Marshal(stable("0.2.0"))
	if err != nil {
		t.Fatal(err)
	}
	for _, tc := range []struct {
		upstream int
		body     string
		status   int
	}{
		{200, string(data), 200},
		{404, string(data), 503},
		{200, "{", 503},
		{200, string(data) + strings.Repeat(" ", maxManifestSize), 503},
		{0, "", 503},
	} {
		client := updateClient()
		requests := 0
		client.Transport = transport(func(r *http.Request) (*http.Response, error) {
			requests++
			if r.Method != "GET" || r.URL.String() != latestManifest {
				t.Fatalf("unexpected request %s %s", r.Method, r.URL)
			}
			if tc.upstream == 0 {
				return nil, errors.New("offline")
			}
			return &http.Response{StatusCode: tc.upstream, Body: io.NopCloser(strings.NewReader(tc.body))}, nil
		})
		site := testSite(t, nil, client)
		site.ServeHTTP(httptest.NewRecorder(), request("GET", "/"))
		if requests != 0 {
			t.Fatal("startup checked for updates")
		}
		w := httptest.NewRecorder()
		site.ServeHTTP(w, request("GET", "/_tailfin/updates?url=invalid"))
		if w.Code != tc.status || requests != 1 {
			t.Fatalf("got %d with %d upstream requests", w.Code, requests)
		}
		if tc.status == 200 && strings.TrimSpace(w.Body.String()) != `{"status":"available","version":"0.2.0"}` {
			t.Errorf("unexpected result: %s", w.Body)
		}
	}
}

func TestUpdateRedirectPolicy(t *testing.T) {
	client := updateClient()
	for url, allowed := range map[string]bool{
		"https://github.com/felixpy/tailfin/releases/download/v1.0.0/latest.json": true,
		"https://release-assets.githubusercontent.com/file":                       true,
		"http://github.com/file":                                                  false,
		"https://github.com:444/file":                                             false,
		"https://other.example/file":                                              false,
		"https://user@github.com/file":                                            false,
	} {
		req := httptest.NewRequest("GET", url, nil)
		err := client.CheckRedirect(req, nil)
		if (err == nil) != allowed {
			t.Errorf("redirect %s unexpectedly returned %v", url, err)
		}
	}
}
