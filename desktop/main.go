//go:build bundled

package main

import (
	"embed"
	"flag"
	"io/fs"
	"log"
	"runtime"
)

//go:embed all:dist
var game embed.FS

var version string

func main() {
	serveOnly := flag.Bool("serve-only", false, "Serve the game on loopback without opening a browser or exiting on idle")
	flag.Parse()
	root, err := fs.Sub(game, "dist")
	if err == nil {
		err = launch(root, desktop{version, runtime.GOOS + "-" + runtime.GOARCH}, *serveOnly)
	}
	if err != nil {
		if !*serveOnly {
			showError(err.Error())
		}
		log.Fatal(err)
	}
}
