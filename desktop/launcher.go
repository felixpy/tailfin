package main

import (
	"errors"
	"fmt"
	"io/fs"
	"net"
	"net/http"
	"sync"
	"time"
)

// Changing the origin hides the player's browser-local album and preferences.
const host = "127.0.0.1:37269"
const origin = "http://" + host

type desktop struct {
	Version  string `json:"version"`
	Platform string `json:"platform"`
}

func launch(root fs.FS, build desktop, serveOnly bool) error {
	windows := &windowTracker{}
	site, err := newSite(root, build, windows, updateClient())
	if err != nil {
		return err
	}
	listener, err := net.Listen("tcp4", host)
	if err != nil {
		return fmt.Errorf("Tailfin couldn't open its local port. Close any other Tailfin window, wait ten seconds and try again.\n\n%w", err)
	}
	defer listener.Close()

	server := &http.Server{Handler: site, ReadHeaderTimeout: 5 * time.Second, IdleTimeout: 30 * time.Second}
	if serveOnly {
		fmt.Println(origin + "/")
		return server.Serve(listener)
	}
	if err := openWindow(origin + "/"); err != nil {
		return err
	}
	defer server.Close()
	ended := make(chan error, 1)
	go func() { ended <- server.Serve(listener) }()
	timeout := time.Now().Add(time.Minute)
	ticker := time.NewTicker(time.Second)
	defer ticker.Stop()
	for {
		select {
		case err := <-ended:
			return err
		case now := <-ticker.C:
			if done, err := windows.finished(now, timeout); done {
				return err
			}
		}
	}
}

// A window can be handed off to a running browser. Its event stream, unlike
// the process ID, follows the lifetime of the page through that handoff.
type windowTracker struct {
	mu        sync.Mutex
	count     int
	lastClose time.Time
}

func (windows *windowTracker) finished(now, timeout time.Time) (bool, error) {
	windows.mu.Lock()
	defer windows.mu.Unlock()
	if windows.count > 0 {
		return false, nil
	}
	if !windows.lastClose.IsZero() {
		// Leave time for a reload or an EventSource reconnect.
		return now.Sub(windows.lastClose) >= 8*time.Second, nil
	}
	if now.After(timeout) {
		return true, errors.New("Tailfin didn't connect to the browser. Check that Chrome or Edge can open local pages, then try again.")
	}
	return false, nil
}

func (windows *windowTracker) session(w http.ResponseWriter, r *http.Request) {
	windows.mu.Lock()
	windows.count++
	windows.mu.Unlock()
	defer func() {
		windows.mu.Lock()
		windows.count--
		windows.lastClose = time.Now()
		windows.mu.Unlock()
	}()

	w.Header().Set("Content-Type", "text/event-stream")
	stream := http.NewResponseController(w)
	pulse := time.NewTicker(10 * time.Second)
	defer pulse.Stop()
	for {
		if _, err := fmt.Fprint(w, ": alive\n\n"); err != nil {
			return
		}
		if err := stream.Flush(); err != nil {
			return
		}
		select {
		case <-r.Context().Done():
			return
		case <-pulse.C:
		}
	}
}
