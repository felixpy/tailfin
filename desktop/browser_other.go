//go:build !darwin && !windows

package main

import "os/exec"

func browserOptions() []browser {
	roots := []string{"/usr/bin", "/opt/bin", "/snap/bin"}
	return []browser{
		installedBrowser("chrome", roots, "google-chrome"),
		installedBrowser("edge", roots, "microsoft-edge"),
		installedBrowser("chromium", roots, "chromium"),
		installedBrowser("firefox", roots, "firefox"),
		{"default", func(url string) error { return exec.Command("/usr/bin/xdg-open", url).Run() }},
	}
}

func showError(string) {}
