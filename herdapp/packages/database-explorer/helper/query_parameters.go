package main

import (
	"errors"
	"fmt"
	"strconv"
	"strings"
)

const maxQueryParameters = 16
const maxParameterOccurrences = 128
const maxParameterText = 4 * 1024

type queryBinding struct {
	Kind, Value string
}

func sqlDigit(c byte) bool   { return c >= '0' && c <= '9' }
func bindLetter(c byte) bool { return c >= 'A' && c <= 'Z' || c >= 'a' && c <= 'z' }

// Called at a token boundary, after skipping comments and dialect quotes. Take
// unsupported native bind forms as a whole too, so they cannot shift supported slots.
func bindMarker(engine, tail string) (size int, supported bool) {
	c := tail[0]
	switch engine {
	case "sqlite", "mysql", "mariadb":
		if c == '?' {
			i := 1
			for engine == "sqlite" && i < len(tail) && sqlDigit(tail[i]) {
				i++
			}
			return i, i == 1
		}
		if engine == "sqlite" && (c == ':' || c == '@' || c == '$') && len(tail) > 1 && sqlWord(tail[1], engine) {
			i := 2
			for i < len(tail) && sqlWord(tail[i], engine) {
				i++
			}
			return i, false
		}
	case "postgres":
		if c == '$' && len(tail) > 1 && sqlDigit(tail[1]) {
			i := 2
			for i < len(tail) && sqlDigit(tail[i]) {
				i++
			}
			return i, tail[1] != '0'
		}
	case "oracle":
		if c == ':' && len(tail) > 1 {
			if tail[1] == '"' {
				return 1, false
			}
			if sqlWord(tail[1], engine) {
				i := 2
				ok := bindLetter(tail[1])
				for i < len(tail) && sqlWord(tail[i], engine) {
					b := tail[i]
					ok = ok && (bindLetter(b) || sqlDigit(b) || b == '_')
					i++
				}
				return i, ok && i <= 129
			}
		}
	}
	return 0, false
}

type queryParameters struct {
	labels []string // One value per entry in the prompt, in display order.
	slots  []int    // Each argument's label index in the driver's argument order.
}

func parameterPlan(engine string, markers []string, unsupported bool) (queryParameters, error) {
	var p queryParameters
	if unsupported {
		switch engine {
		case "sqlite":
			return p, errors.New("use positional ? parameters in SQLite")
		case "oracle":
			return p, errors.New("use named :name parameters in Oracle")
		default:
			return p, errors.New("use PostgreSQL parameters numbered from $1")
		}
	}
	if len(markers) > maxParameterOccurrences {
		return p, errors.New("too many parameter occurrences")
	}
	switch engine {
	case "postgres":
		seen := make(map[int]bool)
		var largest int
		for _, m := range markers {
			n, err := strconv.Atoi(m[1:])
			if err != nil || n < 1 || n > maxQueryParameters {
				return p, errors.New("use parameters from $1 through $16")
			}
			seen[n] = true
			largest = max(largest, n)
		}
		if largest != len(seen) {
			return p, errors.New("number PostgreSQL parameters consecutively from $1")
		}
		for n := 1; n <= largest; n++ {
			p.labels = append(p.labels, "$"+strconv.Itoa(n))
			p.slots = append(p.slots, n-1)
		}
	case "oracle":
		byName := make(map[string]int)
		for _, m := range markers {
			m = strings.ToLower(m)
			n, found := byName[m]
			if !found {
				n = len(p.labels)
				byName[m] = n
				p.labels = append(p.labels, m)
			}
			// Oracle SQL binds positionally on this path. Repeated names reuse
			// the input value, but each occurrence gets its own argument.
			p.slots = append(p.slots, n)
		}
	default:
		for n := range markers {
			p.labels = append(p.labels, "?"+strconv.Itoa(n+1))
			p.slots = append(p.slots, n)
		}
	}
	if len(p.labels) > maxQueryParameters {
		return queryParameters{}, errors.New("use at most 16 input parameters")
	}
	return p, nil
}

func (p queryParameters) bind(input []queryBinding) ([]any, error) {
	if len(p.labels) == 0 || len(input) != len(p.labels) {
		return nil, errors.New("parameter values do not match this SELECT")
	}
	values := make([]any, len(input))
	for i, b := range input {
		if len(b.Value) > maxParameterText {
			return nil, fmt.Errorf("parameter %s exceeds 4 KiB", p.labels[i])
		}
		switch b.Kind {
		case "text":
			values[i] = b.Value
		case "integer":
			n, err := strconv.ParseInt(b.Value, 10, 64)
			if err != nil {
				return nil, fmt.Errorf("parameter %s must be a signed 64-bit integer", p.labels[i])
			}
			values[i] = n
		case "null":
			if b.Value != "" {
				return nil, fmt.Errorf("parameter %s is NULL and cannot carry a value", p.labels[i])
			}
		default:
			return nil, fmt.Errorf("choose Text, Integer or NULL for %s", p.labels[i])
		}
	}
	args := make([]any, len(p.slots))
	for i, n := range p.slots {
		args[i] = values[n]
	}
	return args, nil
}
