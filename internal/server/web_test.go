package server

import (
	"net/http"
	"strings"
	"testing"
)

func TestFront(t *testing.T) {
	h := novoHandler(fakeBrasil{})
	for _, caso := range []struct{ caminho, tipo, trecho string }{
		{"/app/", "text/html", "Próximos jogos"},
		{"/app/partidas/", "text/html", `href="/app/partidas/" aria-current="page"`},
		{"/app/titulos/", "text/html", `href="/app/titulos/" aria-current="page"`},
		{"/app/estilos.css", "text/css", "@font-face"},
		{"/app/partidas.js", "text/javascript", "/partidas?"},
		{"/app/titulos.js", "text/javascript", "/titulos"},
		{"/app/fonts/barlow-condensed-600.woff2", "font/woff2", "wOF2"},
	} {
		t.Run(caso.caminho, func(t *testing.T) {
			rec := get(t, h, caso.caminho)
			if rec.Code != http.StatusOK || !strings.HasPrefix(rec.Header().Get("Content-Type"), caso.tipo) {
				t.Fatalf("status %d, Content-Type %q", rec.Code, rec.Header().Get("Content-Type"))
			}
			if !strings.Contains(rec.Body.String(), caso.trecho) {
				t.Errorf("resposta sem %q", caso.trecho)
			}
		})
	}
}
