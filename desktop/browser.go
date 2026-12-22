package main

import (
	"errors"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
)

func openWindow(url string) error {
	for _, path := range browserPaths() {
		cmd := exec.Command(path, "--app="+url)
		if err := cmd.Start(); err == nil {
			// Chrome can hand off to an existing process, or keep running for other tabs.
			// Reap the child without tying the app window's lifetime to its PID.
			go cmd.Wait()
			return nil
		}
	}
	return errors.New("Tailfin couldn't open Google Chrome or Microsoft Edge. Install either browser in its usual location and try again.")
}

func localRoot(root string) bool {
	// Never execute from the working directory or a Windows network share.
	return filepath.IsAbs(root) && (runtime.GOOS != "windows" || !os.IsPathSeparator(root[0]))
}

func installations(roots, binaries []string) []string {
	var paths []string
	for _, binary := range binaries {
		for _, root := range roots {
			if localRoot(root) {
				paths = append(paths, filepath.Join(root, binary))
			}
		}
	}
	return paths
}
