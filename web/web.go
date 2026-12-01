// Package web reúne os arquivos do front-end servidos pela API.
package web

import (
	"bytes"
	"embed"
	"html/template"
	"net/http"
)

//go:embed layout.html index.html partidas.html titulos.html estilos.css comum.js inicio.js partidas.js titulos.js fonts
var arquivos embed.FS

// Handler serve os arquivos estáticos embutidos.
func Handler() http.Handler {
	return http.StripPrefix("/app", http.FileServerFS(arquivos))
}

// Pagina renderiza o conteúdo da página no cabeçalho e rodapé comuns.
func Pagina(arquivo, nome, titulo string) http.HandlerFunc {
	modelo := template.Must(template.ParseFS(arquivos, "layout.html", arquivo))
	dados := struct{ Nome, Titulo string }{nome, titulo}
	return func(w http.ResponseWriter, r *http.Request) {
		var corpo bytes.Buffer
		if err := modelo.ExecuteTemplate(&corpo, "layout.html", dados); err != nil {
			http.Error(w, "Não foi possível abrir a página.", http.StatusInternalServerError)
			return
		}
		w.Header().Set("Content-Type", "text/html; charset=utf-8")
		corpo.WriteTo(w)
	}
}
