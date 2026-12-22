//go:build !darwin && !windows

package main

func browserPaths() []string {
	return installations([]string{"/usr/bin", "/opt/bin", "/snap/bin"}, []string{"google-chrome", "microsoft-edge", "chromium"})
}

func showError(string) {}
