package main

import (
	"errors"
	"strings"
)

// statementParts recognizes the boundaries of one SQL statement, not its grammar.
// The database still decides whether the statement is valid. Only unquoted words
// influence policy; comments are omitted from the simple preview matcher.
type statementParts struct {
	text, withoutComments, op               string
	words                                   map[string]bool
	markers                                 []string
	unsupportedBind                         bool
	outerWhere, outerSelect, outerReturning bool
	start, end, delimiter                   int // Byte offsets into the input.
}

var errNoStatement = errors.New("enter one SQL statement beginning with a supported command")

func scanStatement(engine, sql string) (statementParts, error) {
	if strings.ContainsRune(sql, 0) {
		return statementParts{}, errors.New("SQL contains a NUL character")
	}
	return scanSQL(engine, sql, false)
}

// Cursor lookup uses the same lexer as execution, but stops at the first
// separator and refuses unbalanced parentheses rather than guessing a range.
func scanSQL(engine, sql string, firstOnly bool) (statementParts, error) {
	p := statementParts{words: make(map[string]bool), delimiter: -1}
	mysql := engine == "mysql" || engine == "mariadb"
	var plain strings.Builder
	start, end, depth := -1, 0, 0
	terminated, replaceWord := false, false
	oracleReturn, oracleInto := false, false
scan:
	for i := 0; i < len(sql); {
		from := i
		c := sql[i]
		tail := sql[i:]
		switch {
		case sqlSpace(c):
			plain.WriteByte(c)
			i++
			continue
		case mysql && c == '#' || strings.HasPrefix(tail, "--") && (!mysql || len(tail) > 2 && (tail[2] <= ' ' || tail[2] == 127)):
			plain.WriteByte(' ')
			if j := strings.IndexAny(tail, "\r\n"); j >= 0 {
				i += j
				continue
			}
			i = len(sql)
			continue
		case strings.HasPrefix(tail, "/*"):
			if mysql && (strings.HasPrefix(tail, "/*!") || strings.HasPrefix(strings.ToUpper(tail[:min(4, len(tail))]), "/*M!")) {
				return p, errors.New("executable SQL comments are unsupported")
			}
			j, err := blockCommentEnd(tail, engine == "postgres")
			if err != nil {
				return p, err
			}
			plain.WriteByte(' ')
			i += j
			continue
		case terminated || c == ';' && start == -1 && !firstOnly:
			return p, errors.New("use one SQL statement")
		case c == ';' && start == -1:
			// A stray separator is an empty statement, not a boundary to guess at.
			i++
			continue
		case c == ';':
			if firstOnly {
				if depth != 0 {
					return p, errors.New("ambiguous SQL statement boundary")
				}
				p.delimiter = i
				break scan
			}
			terminated = true
			i++
			continue
		}
		// Scalar REPLACE is followed by an opening parenthesis, ignoring trivia.
		// A statement beginning with REPLACE is still rejected by its command.
		if replaceWord && c != '(' {
			p.words["REPLACE"] = true
		}
		replaceWord = false
		// Oracle also accepts RETURN and allows both spellings in identifiers.
		// In a standalone DML statement the output target after INTO is a bind.
		if oracleInto && c == ':' {
			p.outerReturning = true
		}
		oracleInto = false
		first := start == -1
		if first {
			start = i
		}
		j, err := sqlQuoteEnd(engine, tail)
		if err != nil {
			return p, err
		}
		if j != 0 {
			i += j
		} else if n, supported := bindMarker(engine, tail); n != 0 {
			i += n
			p.unsupportedBind = p.unsupportedBind || !supported
			if supported && len(p.markers) <= maxParameterOccurrences {
				p.markers = append(p.markers, sql[from:i])
			}
		} else if sqlWord(c, engine) {
			i++
			for i < len(sql) && sqlWord(sql[i], engine) {
				i++
			}
			word := strings.ToUpper(sql[from:i])
			if first {
				p.op = word
			}
			if word == "REPLACE" && !first {
				replaceWord = true
			} else {
				p.words[word] = true
			}
			p.outerWhere = p.outerWhere || depth == 0 && word == "WHERE"
			p.outerSelect = p.outerSelect || depth == 0 && word == "SELECT"
			if depth == 0 {
				switch engine {
				case "oracle":
					oracleReturn = oracleReturn || word == "RETURNING" || word == "RETURN"
					oracleInto = oracleReturn && word == "INTO"
				case "mysql":
					// RETURNING is an ordinary identifier. MySQL itself rejects the clause.
				default:
					p.outerReturning = p.outerReturning || word == "RETURNING"
				}
			}
		} else {
			i++
			if c == '(' {
				depth++
			} else if c == ')' {
				depth--
				if firstOnly && depth < 0 {
					return p, errors.New("ambiguous SQL statement boundary")
				}
			}
		}
		plain.WriteString(sql[from:i])
		end = i
	}
	if replaceWord {
		p.words["REPLACE"] = true
	}
	if p.op == "" {
		return p, errNoStatement
	}
	if firstOnly && depth != 0 {
		return p, errors.New("ambiguous SQL statement boundary")
	}
	p.start, p.end = start, end
	p.text = sql[start:end]
	p.withoutComments = strings.TrimSpace(plain.String())
	return p, nil
}

// A caret must belong to one supported statement. Do not reinterpret statements
// inside an unsupported block or a script which changes its delimiter. Earlier
// statements are classified for boundaries only; no database is opened here.
func statementAt(engine, draft string, caret int) (string, error) {
	if len(draft) > 128*1024 || strings.ContainsRune(draft, 0) {
		return "", errors.New("select the exact SQL to run in this draft")
	}
	pos, ok := utf16ByteOffset(draft, caret)
	if !ok {
		return "", errors.New("invalid SQL caret offset")
	}
	none := errors.New("place the caret inside a SQL statement, or select the SQL to run")
	unsafe := errors.New("could not determine a supported current statement; select the exact SQL to run")
	for offset, n := 0, 0; offset < len(draft) && n < 256; n++ {
		p, err := scanSQL(engine, draft[offset:], true)
		if errors.Is(err, errNoStatement) {
			// Only trivia is left, and the caret is in it: there is no statement to name.
			return "", none
		}
		if err != nil {
			return "", err
		}
		if _, err := classifyParts(Request{Action: "run", Conn: Connection{Engine: engine}}, p); err != nil ||
			p.op == "WITH" && (!p.outerSelect || p.words["FUNCTION"] || p.words["PROCEDURE"]) {
			return "", unsafe
		}
		local := pos - offset
		if local >= p.start && (local <= p.end || local == p.delimiter ||
			p.delimiter >= 0 && pos == len(draft) && local == p.delimiter+1) {
			return p.text, nil
		}
		if p.delimiter < 0 || local < p.delimiter {
			return "", none
		}
		offset += p.delimiter + 1
	}
	// The caret follows more statements than this lookup will classify.
	return "", unsafe
}

// Herdr counts UTF-16 code units; the Go lexer uses byte offsets. A caret in the
// middle of a surrogate pair does not name a position in the UTF-8 draft.
func utf16ByteOffset(text string, offset int) (int, bool) {
	units := 0
	for i, r := range text {
		if units == offset {
			return i, true
		}
		units++
		if r > 0xffff {
			units++
		}
		if units > offset {
			return 0, false
		}
	}
	return len(text), units == offset
}

func sqlSpace(c byte) bool {
	return c == ' ' || c >= '\t' && c <= '\r'
}

func sqlLetter(c byte) bool {
	return c >= 'a' && c <= 'z' || c >= 'A' && c <= 'Z' || c == '_' || c >= 128
}

func sqlWord(c byte, engine string) bool {
	return sqlLetter(c) || c >= '0' && c <= '9' || c == '$' || c == '#' && engine == "oracle"
}

func blockCommentEnd(sql string, nested bool) (int, error) {
	depth := 1
	for i := 2; i+1 < len(sql); i++ {
		switch sql[i : i+2] {
		case "/*":
			if nested {
				depth++
				i++
			}
		case "*/":
			depth--
			if depth == 0 {
				return i + 2, nil
			}
			i++
		}
	}
	return 0, errors.New("unterminated SQL comment")
}

// A return of zero means the token is not quoted. Database-specific forms
// are recognized only at token boundaries. Escape modes that depend on a
// server setting are rejected rather than guessing where a literal ends.
func sqlQuoteEnd(engine, s string) (int, error) {
	const unterminated = "unterminated SQL literal or identifier"
	if engine == "postgres" && s[0] == '$' {
		j := 1
		if j < len(s) && sqlLetter(s[j]) {
			for j < len(s) && s[j] != '$' && sqlWord(s[j], engine) {
				j++
			}
		}
		if j < len(s) && s[j] == '$' {
			marker := s[:j+1]
			if end := strings.Index(s[j+1:], marker); end >= 0 {
				return j + 1 + end + len(marker), nil
			}
			return 0, errors.New(unterminated)
		}
	}
	if engine == "oracle" {
		opener := 0
		if len(s) >= 2 && strings.EqualFold(s[:2], "q'") {
			opener = 2
		} else if len(s) >= 3 && strings.EqualFold(s[:3], "nq'") {
			opener = 3
		}
		if opener != 0 {
			if opener >= len(s) || sqlSpace(s[opener]) || s[opener] >= 128 {
				return 0, errors.New("unsupported Oracle quote delimiter")
			}
			closer := s[opener]
			if closing, paired := map[byte]byte{'[': ']', '{': '}', '(': ')', '<': '>'}[closer]; paired {
				closer = closing
			}
			if end := strings.Index(s[opener+1:], string([]byte{closer, '\''})); end >= 0 {
				return opener + 1 + end + 2, nil
			}
			return 0, errors.New(unterminated)
		}
	}
	mysql := engine == "mysql" || engine == "mariadb"
	if engine == "sqlite" && s[0] == '[' {
		if j := strings.IndexByte(s, ']'); j >= 0 {
			return j + 1, nil
		}
		return 0, errors.New(unterminated)
	}
	offset := 0
	if engine == "postgres" && len(s) > 1 && (s[0] == 'E' || s[0] == 'e') && s[1] == '\'' {
		offset = 1
	}
	delim := s[offset]
	if delim != '\'' && delim != '"' && !(delim == '`' && (mysql || engine == "sqlite")) {
		return 0, nil
	}
	for i := offset + 1; i < len(s); i++ {
		if s[i] == '\\' {
			if offset != 0 {
				i++
				continue
			}
			if mysql || engine == "postgres" && delim == '\'' {
				return 0, errors.New("ambiguous backslash in SQL literal or identifier")
			}
		}
		if s[i] == delim {
			if i+1 < len(s) && s[i+1] == delim {
				i++
				continue
			}
			return i + 1, nil
		}
	}
	return 0, errors.New(unterminated)
}
