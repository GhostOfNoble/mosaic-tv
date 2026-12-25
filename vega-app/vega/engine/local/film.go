package main

import (
	"context"
	"crypto/tls"
	"crypto/x509"
	"errors"
	"fmt"
	"io"
	"net/http"
	"os"
	"strconv"
	"strings"
	"sync"
	"time"
)

// Downloads a film for the shell's file reader. The interface thread only copies
// finished bytes out of here: connections, retries and reading ahead stay on
// other threads, so a slow server can neither hold up the interface nor starve
// the player while the next request travels.

const (
	filmPart    = 1 << 20
	filmKept    = 56 // Parts kept in memory.
	filmAhead   = 32 // Parts fetched ahead of a reader that moves forward.
	filmWorkers = 5
	filmTries   = 6
)

var errFilmGone = errors.New("Film closed")

type filmPiece struct {
	data   []byte
	filled int
	used   int64
	busy   bool
}

type film struct {
	mu      sync.Mutex
	wake    *sync.Cond
	client  *http.Client
	source  string // The address the add-on gave.
	url     string // Where its redirects ended.
	headers map[string]string
	size    int64
	err     error
	ctx     context.Context
	cancel  context.CancelFunc
	pieces  map[int64]*filmPiece
	free    [][]byte
	clock   int64
	want    []int64 // Parts a reader is waiting for or will need next, in order.
	last    int64   // Last part a reader took from.
	fetches int
	retries int
	// Time with at least one download running, for the measured speed.
	active  int
	since   time.Time
	busyFor time.Duration
	loaded  int64
}

var (
	filmMu     sync.Mutex
	films      = map[string]*film{}
	filmNext   int
	filmClient *http.Client
	filmPauses = []time.Duration{300 * time.Millisecond, time.Second, 2 * time.Second, 4 * time.Second, 6 * time.Second}
)

type filmOptions struct {
	URL      string            `json:"url"`
	Headers  map[string]string `json:"headers"`
	CABundle string            `json:"caBundle"`
}

func filmHTTP(bundle string) *http.Client {
	if filmClient != nil {
		return filmClient
	}
	roots, _ := x509.SystemCertPool()
	if roots == nil {
		roots = x509.NewCertPool()
	}
	if bundle != "" {
		if pem, err := os.ReadFile(bundle); err == nil {
			roots.AppendCertsFromPEM(pem)
		}
	}
	filmClient = &http.Client{Transport: &http.Transport{
		Proxy:           http.ProxyFromEnvironment,
		TLSClientConfig: &tls.Config{RootCAs: roots, MinVersion: tls.VersionTLS12},
		// Separate connections: several servers limit the speed of each one.
		TLSNextProto:          map[string]func(string, *tls.Conn) http.RoundTripper{},
		MaxIdleConnsPerHost:   filmWorkers + 1,
		ResponseHeaderTimeout: 15 * time.Second,
		TLSHandshakeTimeout:   10 * time.Second,
		IdleConnTimeout:       60 * time.Second,
		ReadBufferSize:        64 << 10,
	}}
	return filmClient
}

// openFilm answers at once; the size follows in the film's state.
func openFilm(options filmOptions) string {
	filmMu.Lock()
	defer filmMu.Unlock()
	// One film plays at a time.
	for id, old := range films {
		old.close()
		delete(films, id)
	}
	ctx, cancel := context.WithCancel(context.Background())
	f := &film{client: filmHTTP(options.CABundle), source: options.URL, url: options.URL, headers: options.Headers,
		ctx: ctx, cancel: cancel, pieces: map[int64]*filmPiece{}, last: -2}
	f.wake = sync.NewCond(&f.mu)
	filmNext++
	id := strconv.Itoa(filmNext)
	films[id] = f
	go f.start()
	return id
}

func filmByID(id string) *film {
	filmMu.Lock()
	defer filmMu.Unlock()
	return films[id]
}

func closeFilm(id string) {
	filmMu.Lock()
	f := films[id]
	delete(films, id)
	filmMu.Unlock()
	if f != nil {
		f.close()
	}
}

func (f *film) close() {
	f.cancel()
	f.mu.Lock()
	if f.err == nil {
		f.err = errFilmGone
	}
	f.pieces, f.free, f.want = map[int64]*filmPiece{}, nil, nil
	f.wake.Broadcast()
	f.mu.Unlock()
}

func (f *film) fail(err error) {
	f.mu.Lock()
	if f.err == nil {
		f.err = err
	}
	f.wake.Broadcast()
	f.mu.Unlock()
}

func (f *film) start() {
	piece := &filmPiece{data: make([]byte, filmPart), busy: true}
	f.mu.Lock()
	if f.err != nil {
		f.mu.Unlock()
		return
	}
	f.pieces[0] = piece
	f.mu.Unlock()
	// The first part also tells the size.
	if err := f.fetch(0, piece); err != nil {
		f.fail(err)
		return
	}
	for i := 0; i < filmWorkers; i++ {
		go f.work()
	}
}

func (f *film) work() {
	f.mu.Lock()
	defer f.mu.Unlock()
	for f.err == nil {
		index := int64(-1)
		for _, wanted := range f.want {
			if f.pieces[wanted] == nil {
				index = wanted
				break
			}
		}
		if index < 0 {
			f.wake.Wait()
			continue
		}
		piece := f.room()
		if piece == nil {
			f.wake.Wait()
			continue
		}
		f.pieces[index] = piece
		f.mu.Unlock()
		err := f.fetch(index, piece)
		f.mu.Lock()
		if err != nil && f.err == nil {
			f.err = err
			f.wake.Broadcast()
		}
	}
}

// room gives an empty part, taking the oldest one nobody wants when memory is full.
func (f *film) room() *filmPiece {
	f.clock++
	if len(f.pieces) < filmKept {
		return &filmPiece{data: make([]byte, filmPart), busy: true, used: f.clock}
	}
	wanted := make(map[int64]bool, len(f.want))
	for _, index := range f.want {
		wanted[index] = true
	}
	oldest := int64(-1)
	for index, piece := range f.pieces {
		if !piece.busy && !wanted[index] && (oldest < 0 || piece.used < f.pieces[oldest].used) {
			oldest = index
		}
	}
	if oldest < 0 {
		return nil
	}
	piece := f.pieces[oldest]
	delete(f.pieces, oldest)
	return &filmPiece{data: piece.data, busy: true, used: f.clock}
}

type filmStatus int

func (s filmStatus) Error() string { return "HTTP " + strconv.Itoa(int(s)) }

func (f *film) fetch(index int64, piece *filmPiece) error {
	for try := 0; ; try++ {
		err := f.download(index, piece)
		f.mu.Lock()
		if err == nil {
			piece.busy = false
			f.fetches++
			f.wake.Broadcast()
			f.mu.Unlock()
			return nil
		}
		if f.ctx.Err() != nil {
			f.mu.Unlock()
			return errFilmGone
		}
		var status filmStatus
		final := false
		if errors.As(err, &status) {
			final = status < 500 && status != 429 && status != 408
			// A link that ran out: ask the add-on for a new one.
			if final && status >= 400 && f.url != f.source {
				f.url = f.source
				final = false
			}
		}
		f.retries++
		f.mu.Unlock()
		if final || try+1 >= filmTries {
			return err
		}
		select {
		case <-time.After(filmPauses[min(try, len(filmPauses)-1)]):
		case <-f.ctx.Done():
			return errFilmGone
		}
	}
}

func (f *film) download(index int64, piece *filmPiece) error {
	f.mu.Lock()
	address, size, from := f.url, f.size, piece.filled
	if f.active == 0 {
		f.since = time.Now()
	}
	f.active++
	f.mu.Unlock()
	defer func() {
		f.mu.Lock()
		f.active--
		if f.active == 0 {
			f.busyFor += time.Since(f.since)
		}
		f.mu.Unlock()
	}()
	start := index*filmPart + int64(from)
	end := (index + 1) * filmPart
	if size > 0 {
		end = min(end, size)
	}
	if start >= end {
		return nil
	}
	ctx, cancel := context.WithCancel(f.ctx)
	defer cancel()
	request, err := http.NewRequestWithContext(ctx, http.MethodGet, address, nil)
	if err != nil {
		return err
	}
	request.Header.Set("User-Agent", "Mozilla/5.0")
	for name, value := range f.headers {
		if strings.EqualFold(name, "host") {
			request.Host = value
			continue
		}
		request.Header.Set(name, value)
	}
	request.Header.Set("Accept-Encoding", "identity")
	request.Header.Set("Range", fmt.Sprintf("bytes=%d-%d", start, end-1))
	response, err := f.client.Do(request)
	if err != nil {
		return err
	}
	defer response.Body.Close()
	if response.StatusCode != http.StatusPartialContent {
		return filmStatus(response.StatusCode)
	}
	f.mu.Lock()
	f.url = response.Request.URL.String()
	f.mu.Unlock()
	if size == 0 {
		_, total, _ := strings.Cut(response.Header.Get("Content-Range"), "/")
		size, _ = strconv.ParseInt(total, 10, 64)
		if size <= 0 {
			return filmStatus(http.StatusOK)
		}
		f.mu.Lock()
		f.size = size
		f.mu.Unlock()
		end = min(end, size)
	}
	// A connection that stops sending is dropped and tried again.
	quiet := time.AfterFunc(10*time.Second, cancel)
	defer quiet.Stop()
	for start < end {
		limit := min(int(end-index*filmPart), from+64<<10)
		n, err := response.Body.Read(piece.data[from:limit])
		if n > 0 {
			quiet.Reset(10 * time.Second)
			from += n
			start += int64(n)
			f.mu.Lock()
			piece.filled = from
			f.loaded += int64(n)
			f.mu.Unlock()
		}
		if err != nil && start < end {
			if err == io.EOF {
				err = io.ErrUnexpectedEOF
			}
			return err
		}
	}
	return nil
}

// read copies a range into out once all of it is here. Otherwise it puts the
// range first in line and returns false. It never waits.
func (f *film) read(start int64, length int, out []byte) bool {
	f.mu.Lock()
	defer f.mu.Unlock()
	if f.size == 0 || f.err != nil || start < 0 || length <= 0 || start+int64(length) > f.size {
		return false
	}
	first, last := start/filmPart, (start+int64(length)-1)/filmPart
	// Films are read forwards, with a jump now and then to look something up.
	ahead := int64(1)
	if first >= f.last-1 && first <= f.last+2 {
		ahead = filmAhead
	}
	want := make([]int64, 0, last-first+1+ahead)
	for index := first; index <= last+ahead && index*filmPart < f.size; index++ {
		want = append(want, index)
	}
	f.want = want
	f.clock++
	ready := true
	for index := first; index <= last; index++ {
		piece := f.pieces[index]
		if piece != nil {
			piece.used = f.clock
		}
		ready = ready && piece != nil && index*filmPart+int64(piece.filled) >= min((index+1)*filmPart, start+int64(length))
	}
	f.wake.Broadcast()
	if !ready || out == nil {
		return ready
	}
	f.last = last
	for index, at := first, 0; index <= last; index++ {
		from := max(0, start-index*filmPart)
		at += copy(out[at:length], f.pieces[index].data[from:f.pieces[index].filled])
	}
	return true
}

type filmState struct {
	Size    int64  `json:"size"`
	Error   string `json:"error,omitempty"`
	Speed   int64  `json:"speed"` // Bits a second while downloading.
	Loaded  int64  `json:"loaded"`
	Retries int    `json:"retries"`
}

func (f *film) state() filmState {
	f.mu.Lock()
	defer f.mu.Unlock()
	state := filmState{Size: f.size, Loaded: f.loaded, Retries: f.retries}
	busy := f.busyFor
	if f.active > 0 {
		busy += time.Since(f.since)
	}
	if busy > 0 {
		state.Speed = int64(float64(f.loaded*8) / busy.Seconds())
	}
	if f.err != nil {
		var status filmStatus
		if errors.As(f.err, &status) || f.err == errFilmGone {
			state.Error = f.err.Error()
		} else {
			// Go's own message holds the address.
			state.Error = "Network request failed"
		}
	}
	return state
}
