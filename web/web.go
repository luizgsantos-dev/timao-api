// Package web reúne os arquivos do front-end servidos pela API.
package web

import (
	"embed"
	"net/http"
)

//go:embed index.html estilos.css inicio.js fonts
var arquivos embed.FS

// Handler serve a página e os arquivos estáticos embutidos.
func Handler() http.Handler {
	return http.StripPrefix("/app", http.FileServerFS(arquivos))
}
