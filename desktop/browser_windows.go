package main

import (
	"os"
	"path/filepath"
	"syscall"
	"unsafe"
)

func browserPaths() []string {
	roots := []string{os.Getenv("ProgramFiles"), os.Getenv("ProgramFiles(x86)"), os.Getenv("LOCALAPPDATA")}
	return installations(roots, []string{
		`Google\Chrome\Application\chrome.exe`,
		`Microsoft\Edge\Application\msedge.exe`,
	})
}

func showError(msg string) {
	root := os.Getenv("SystemRoot")
	if !localRoot(root) {
		return
	}
	text, err := syscall.UTF16PtrFromString(msg)
	if err != nil {
		return
	}
	title, _ := syscall.UTF16PtrFromString("Tailfin")
	dialog := syscall.NewLazyDLL(filepath.Join(root, "System32", "user32.dll")).NewProc("MessageBoxW")
	const mbIconError = 0x10
	if dialog.Find() == nil {
		dialog.Call(0, uintptr(unsafe.Pointer(text)), uintptr(unsafe.Pointer(title)), mbIconError)
	}
}
