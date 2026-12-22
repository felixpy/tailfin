package main

import (
	"os"
	"os/exec"
	"path/filepath"
)

func browserPaths() []string {
	roots := []string{"/Applications"}
	if home, err := os.UserHomeDir(); err == nil {
		roots = append(roots, filepath.Join(home, "Applications"))
	}
	return installations(roots, []string{
		"Google Chrome.app/Contents/MacOS/Google Chrome",
		"Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
	})
}

func showError(msg string) {
	const script = `on run args
display alert "Tailfin" message (item 1 of args) as warning
end run`
	_ = exec.Command("/usr/bin/osascript", "-e", script, msg).Run()
}
