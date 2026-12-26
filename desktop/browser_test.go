package main

import (
	"errors"
	"os"
	"path/filepath"
	"runtime"
	"slices"
	"strings"
	"testing"
)

func TestInstallationOrder(t *testing.T) {
	dir := t.TempDir()
	system, user := filepath.Join(dir, "System"), filepath.Join(dir, "User")
	roots := []string{"", ".", "Downloads", `\\`, `\\network\share`, system, user}
	paths := installations(roots, []string{"chrome", "edge"})
	want := []string{
		filepath.Join(system, "chrome"), filepath.Join(user, "chrome"),
		filepath.Join(system, "edge"), filepath.Join(user, "edge"),
	}
	if !slices.Equal(paths, want) {
		t.Fatalf("browser candidates = %q, want %q", paths, want)
	}
	if err := installedBrowser("firefox", []string{"", ".", "Downloads"}, "firefox").open(origin); !errors.Is(err, os.ErrNotExist) {
		t.Fatalf("expected to skip relative paths: %v", err)
	}
}

func TestBrowserOrder(t *testing.T) {
	want := []string{"chrome", "edge", "firefox", "default"}
	switch runtime.GOOS {
	case "darwin":
		want = []string{"chrome", "edge", "safari", "firefox", "default"}
	case "windows":
	default:
		want = []string{"chrome", "edge", "chromium", "firefox", "default"}
	}
	var got []string
	for _, b := range browserOptions() {
		got = append(got, b.name)
	}
	if !slices.Equal(got, want) {
		t.Errorf("browser order %v, want %v", got, want)
	}
	if choices := browserChoices(browserOptions()); choices != "auto, "+strings.Join(want, ", ") {
		t.Errorf("unexpected browser help: %s", choices)
	}
}

func TestBrowserArguments(t *testing.T) {
	url := origin + "/"
	for _, name := range []string{"chrome", "edge", "chromium"} {
		if got := browserArgs(name, url); !slices.Equal(got, []string{"--app=" + url}) {
			t.Errorf("%s args %v", name, got)
		}
	}
	if got := browserArgs("firefox", url); !slices.Equal(got, []string{"-new-window", url}) {
		t.Errorf("firefox args %v", got)
	}
}

func TestBrowserSelection(t *testing.T) {
	for _, tc := range []struct {
		choice, available, attempts string
		wantError                   bool
	}{
		{"auto", "chrome", "chrome", false},
		{"auto", "edge", "chrome edge", false},
		{"auto", "safari", "chrome edge safari", false},
		{"auto", "firefox", "chrome edge safari firefox", false},
		{"auto", "default", "chrome edge safari firefox default", false},
		{"auto", "", "chrome edge safari firefox default", true},
		{"Safari", "safari", "safari", false},
		{"firefox", "firefox", "firefox", false},
		{"default", "default", "default", false},
		{"firefox", "default", "firefox", true},
		{"default", "chrome", "default", true},
		{"", "default", "", true},
		{"/tmp/browser", "default", "", true},
	} {
		t.Run(tc.choice+"-"+tc.available, func(t *testing.T) {
			var attempts []string
			var options []browser
			for _, name := range []string{"chrome", "edge", "safari", "firefox", "default"} {
				options = append(options, browser{name, func(url string) error {
					if url != "http://127.0.0.1:37269/" {
						t.Errorf("unexpected URL %s", url)
					}
					attempts = append(attempts, name)
					if name == tc.available {
						return nil
					}
					return os.ErrNotExist
				}})
			}
			err := openWindow(tc.choice, options)
			if (err != nil) != tc.wantError || strings.Join(attempts, " ") != tc.attempts {
				t.Errorf("attempted %v, error %v", attempts, err)
			}
		})
	}
}
