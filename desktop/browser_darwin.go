package main

import (
	"os"
	"os/exec"
	"path/filepath"
)

func browserOptions() []browser {
	roots := []string{"/Applications"}
	if home, err := os.UserHomeDir(); err == nil {
		roots = append(roots, filepath.Join(home, "Applications"))
	}
	return []browser{
		installedBrowser("chrome", roots, "Google Chrome.app/Contents/MacOS/Google Chrome"),
		installedBrowser("edge", roots, "Microsoft Edge.app/Contents/MacOS/Microsoft Edge"),
		{"safari", func(url string) error {
			return exec.Command("/usr/bin/open", "-b", "com.apple.Safari", url).Run()
		}},
		installedBrowser("firefox", roots, "Firefox.app/Contents/MacOS/firefox"),
		{"default", func(url string) error { return exec.Command("/usr/bin/open", url).Run() }},
	}
}

func showError(msg string) {
	const script = `on run args
display alert "Tailfin" message (item 1 of args) as warning
end run`
	_ = exec.Command("/usr/bin/osascript", "-e", script, msg).Run()
}
