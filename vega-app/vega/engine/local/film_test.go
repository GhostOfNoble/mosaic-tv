package main

import (
	"bytes"
	"math/rand/v2"
	"net/http"
	"net/http/httptest"
	"sync/atomic"
	"testing"
	"time"
)

func filmBytes(size int) []byte {
	data := make([]byte, size)
	source := rand.NewPCG(1, 2)
	for i := range data {
		data[i] = byte(source.Uint64())
	}
	return data
}

func readFilm(t *testing.T, id string, start int64, length int) []byte {
	t.Helper()
	out := make([]byte, length)
	for end := time.Now().Add(20 * time.Second); time.Now().Before(end); time.Sleep(time.Millisecond) {
		f := filmByID(id)
		if f.read(start, length, out) {
			return out
		}
		if state := f.state(); state.Error != "" {
			t.Fatal(state.Error)
		}
	}
	t.Fatal("no answer")
	return nil
}

func TestFilmSurvivesFaultsRedirectsAndJumps(t *testing.T) {
	data := filmBytes(90 * filmPart / 2)
	var asked atomic.Int32
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch n := asked.Add(1); {
		case r.URL.Path == "/film":
			http.Redirect(w, r, "/cdn", http.StatusFound)
		case n%7 == 0:
			w.WriteHeader(http.StatusServiceUnavailable)
		case n%11 == 0:
			w.WriteHeader(http.StatusForbidden) // A link that ran out.
		case n%5 == 0:
			w.Header().Set("Content-Range", "bytes 0-0/1")
			w.Header().Set("Content-Length", "1000000")
			w.WriteHeader(http.StatusPartialContent)
			panic(http.ErrAbortHandler)
		default:
			http.ServeContent(w, r, "", time.Time{}, bytes.NewReader(data))
		}
	}))
	defer server.Close()
	id := openFilm(filmOptions{URL: server.URL + "/film"})
	defer closeFilm(id)
	for _, start := range []int{0, 3*filmPart - 5, len(data) - 4000, 20 * filmPart, 21 * filmPart, 22*filmPart + 9, 1} {
		length := min(4*filmPart, len(data)-start)
		if !bytes.Equal(readFilm(t, id, int64(start), length), data[start:start+length]) {
			t.Fatal("wrong bytes at", start)
		}
	}
	if f := filmByID(id); f.state().Size != int64(len(data)) || len(f.pieces) > filmKept {
		t.Fatal("size or memory", f.state(), len(f.pieces))
	}
}

func TestFilmReportsServersWithoutRanges(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) { w.Write([]byte("all")) }))
	defer server.Close()
	id := openFilm(filmOptions{URL: server.URL})
	defer closeFilm(id)
	for i := 0; i < 2000 && filmByID(id).state().Error == ""; i++ {
		time.Sleep(time.Millisecond)
	}
	if message := filmByID(id).state().Error; message != "HTTP 200" {
		t.Fatal(message)
	}
}
