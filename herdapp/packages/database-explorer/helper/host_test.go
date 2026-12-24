package main

import (
	"context"
	"strings"
	"testing"
	"time"
)

func TestHostOfDefaultsAndStripsBrackets(t *testing.T) {
	for _, tc := range []struct {
		host string
		want string
	}{
		{"", "127.0.0.1"},
		{"  ", "127.0.0.1"},
		{" 10.0.0.5 ", "10.0.0.5"},
		{"[::1]", "::1"},
		{"db.internal", "db.internal"},
	} {
		if got := hostOf(Connection{Host: tc.host}); got != tc.want {
			t.Errorf("hostOf(%q) = %q, want %q", tc.host, got, tc.want)
		}
	}
}

func TestValidHostAcceptsNamesAndIPsAndRefusesAddressesWithMore(t *testing.T) {
	for _, host := range []string{"127.0.0.1", "10.0.0.5", "::1", "2001:db8::1", "db.internal", "db-1_proxy"} {
		if !validHost(host) {
			t.Errorf("validHost(%q) = false, want true", host)
		}
	}
	for _, host := range []string{"", "db:1521", "http://db", "db/path", "db name", "db@host", "[::1]", "a" + strings.Repeat("b", 255)} {
		if validHost(host) {
			t.Errorf("validHost(%q) = true, want false", host)
		}
	}
}

func TestADialUsesTheEnteredHost(t *testing.T) {
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	// Port 1 on another loopback address is not listening: the dial fails at once,
	// naming the address from the connection and not this computer.
	_, err := execute(ctx, Request{Action: "test", Conn: Connection{
		Engine: "postgres", Database: "shop", User: "app", Host: "127.0.0.2", Port: 1,
	}})
	if err == nil || !strings.Contains(err.Error(), "dial tcp 127.0.0.2:1") {
		t.Fatalf("test connection error = %v, want a dial to the entered host", err)
	}
	_, err = execute(ctx, Request{Action: "test", Conn: Connection{
		Engine: "postgres", Database: "shop", User: "app", Host: "db:5432", Port: 5432,
	}})
	if err == nil || err.Error() != "invalid server address" {
		t.Fatalf("test connection with a host:port pair error = %v, want invalid server address", err)
	}
}
