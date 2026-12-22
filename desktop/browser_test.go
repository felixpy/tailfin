package main

import (
	"path/filepath"
	"slices"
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
	for _, path := range browserPaths() {
		if !localRoot(path) {
			t.Errorf("nonlocal browser path %q", path)
		}
	}
}
