# Database Explorer

![A table of books and the Databases panel](images/database-explorer.webp)

## Setup

From a published Herdgate package, install the mod with:

```sh
herdgate mods install database-explorer
```

Herdgate installs the query engine with the mod on Linux, macOS and Windows (x64 and arm64). No separate install, PATH changes, database client, or background process are needed. Install Hide Names for the tab-bar button and Herdgate Settings to manage the feature switch.

If you are developing from a checkout, use Go 1.24+ to run `npm run build:database-explorer` before installing or updating the mod from that checkout.

## Hide Names

With [Hide Names](hide-names.md) on, the panel and pane use matching made-up names for connections, schemas, tables and columns. Every data value, including NULL, appears as `••••••` even when you open it. Row counts, common data types and primary key marks stay visible. The explorer hides connection details, filter text, SQL, history and error details.

You can browse, sort and page through tables. **Copy still puts real values on your clipboard**, including the original column names in CSV and JSON. Show names again to change filters or columns, load or save deferred values, copy DDL, export data, add, edit or forget connections, or run SQL. Hiding names clears an open write confirmation. Requests already sent can still finish.

## Connect

Open **Databases** beside Git, press **Ctrl+Cmd+D**, or choose **Databases** in the command palette. The button and the key close the panel again. The feature must be on in Herdgate Settings → Features to connect: turn it off there only to hide it. Only local spaces are supported. Saved connections are shared across local spaces, so switching spaces keeps them.

- **Open a SQLite file…** opens an existing database file.
- **Add a server…** connects to the host you enter. Choose MySQL, MariaDB, PostgreSQL or Oracle and enter the server's **Host** (an IP address or name; `127.0.0.1` is this computer), database, user, port and optional password. Press Enter in a field to connect. For Oracle, the database is its service name (`ORCL`, `XEPDB1`); the default port is 1521.

The panel lists only connections you add. Click a row to open or fold it; use **Refresh tables** next to **New SQL query** to reload an open connection's table list. If an older tab used automatic credentials, add the server manually and open a new tab on that connection. Any SQL in the older tab is still available to copy.

**Test connection** checks the server and reads its table list without saving anything. **Connect** and **Save** run the same check before changing the saved profile or keyring. If the check fails, correct the form and retry; an existing profile and password stay unchanged.

Click **⋯** on a saved connection, or right-click it, for its menu. **Edit…** opens the server form with its values. Leave the password empty to keep the saved one. **Forget…** asks first, then removes the saved connection and deletes its password from the system store. A SQLite file has only Forget.

Passwords use the system credential store under `herdr-db`. A new password gets its own entry. An interrupted edit leaves the previous password in place. When only the password changes, open and restored tabs on that profile use the new credential and discard any pending write confirmation. If you change the engine, database, user or port, or forget the profile, the old tab does not switch targets. Choose a saved server in the SQL tab to keep its text and reconnect without running it. For a table tab, open the table again from Databases.

The explorer removes unused keyring entries after saving or forgetting a connection. If deletion fails, it retries when the panel next loads. A system password prompt can finish after a timeout. The explorer keeps the entry ID for later cleanup until it confirms deletion. If the password never arrives, that ID can remain on disk indefinitely.

The helper normally removes its private temporary request file before processing it. If the helper fails to start, the explorer tries to clear the file. A crash or failed cleanup can leave SQL or a typed password on disk.

**Filter tables** searches every table of the open connection by name, not only the 100 listed. It ignores case. On PostgreSQL it matches `schema.table`. Oracle lists the current user's own tables and views, by the names it keeps them in (upper case unless quoted). An error in a connection shows under that connection.

## Browse and query

Click a table or view to browse 100 rows at a time. A view has an eye for its icon. The table that the pane is showing is highlighted in the panel's list. The paging shows which rows are on screen and how many the table has, as in `101–200 of 2,340`. The total is counted apart from the page and appears when it is ready. A total reused after sorting or paging is marked **last count**. Execute clears earlier counts in this pane. The next page request counts again if needed. A failed count leaves the total out. Click a sortable heading to sort in the database. The sort is kept by column name: reordering columns does not change it, and removing the column clears it. Sorts saved by older versions are discarded once, without closing the tabs. A failed sort, filter or page request keeps the last good grid. Ordering uses the chosen column, then the primary key when available; otherwise it uses the columns the engine can order (as text on PostgreSQL). Ties can still move between pages, and each page is a separate read, so concurrent changes can shift rows. **Filter** matches SQL `LIKE` patterns across searchable columns. On Oracle it searches only the start of a CLOB and skips unsupported types such as BLOB; if no column is searchable, no rows match. Press Enter to apply the filter. **Structure**, **Indexes** and **Relations** also have page arrows. **Structure** includes SQLite generated columns. **Indexes** shows SQLite key columns, direction and the available definition, including a partial index's `WHERE` clause. **Relations** groups composite foreign keys, shows both incoming and outgoing references visible to the account, and lists referential actions where supported. Open a relation's cell and choose **Open related table** to navigate without running SQL.

For a more precise filter, click the funnel in a column heading or open a cell and choose **Filter by value**. Add up to five rules, combined with **AND** and the regular text filter. Text columns support equality and literal **Contains**; number and date columns support equality and bounds; every column supports NULL checks. Enter dates as `YYYY-MM-DD` and timestamps as `YYYY-MM-DD HH:MM:SS` (a date alone means midnight). For SQLite dates, **Filter by value** matches the exact stored text, including `T` versus a space. Manual timestamp rules compare local ISO text to the second, accepting either separator without converting time zones. Use **Exact text** when the stored spelling or fractional seconds matter. Column rules apply to rows, totals and matching-row exports. They are not saved between app restarts.

Use **Columns…** to choose what the database returns to the grid. Omitted columns can still be used for sorting and filters; the explorer may also fetch primary-key fields in the background so it can locate a cell later. Those key fields do not appear in page copies. The pane remembers the selection per connection, schema and table, even if you close the database tab or restart Herdr. If a remembered column was removed or renamed, the explorer names it instead of silently reading all columns. Reopen **Columns…** to choose from the updated schema.

The headings stay in place while the rows scroll. Each shows the column's type, and **PK** on a primary key column of a table. A column is as wide as its heading and the values of the page need, up to a limit, so long text is cut in the grid. Numbers are right-aligned.

Select a cell to inspect text, JSON or serialized PHP arrays and scalar values in a strip under the grid. Click it again, or close the strip, to dismiss it. Binary cells show their byte count; **Copy Base64** copies a lossless representation of the bytes. CSV prefixes binary values with `base64:` and possible spreadsheet formulas with an apostrophe. JSON preserves binary values as `{ "encoding": "base64", "data": "…", "bytes": 3 }` objects.

A table page defers cells above 64 KiB or beyond its 512 KiB inline value budget. The other cells stay visible. Open the cell and click **Load value** to fetch it again (up to 1 MiB encoded). When the row has a usable primary key, only that column is read for that key, even if new rows have shifted the page. Without a usable key, the explorer uses the old row position. If it cannot confirm the value is unchanged, refresh the page. Long values show a preview; copying gets the full loaded value. Page CSV/JSON is unavailable when the page contains deferred values, to avoid copying incomplete data. For a binary or deferred cell with a usable primary key, **Save current value…** reads that column again and saves it to a folder you choose: raw bytes in a `.bin` file or text in `.txt`, up to 64 MiB. This saves the value **at the time of the read**, not the old preview. If the row no longer matches the grid filters or the value is now NULL, refresh the page. Saving never falls back to a row number.

- **Copy DDL** in **Structure** copies the table or view definition, without executing it. PostgreSQL reconstructs definitions for ordinary tables and views: it is not a schema dump and does not include standalone indexes, triggers, grants or dependent objects. Oracle and MySQL/MariaDB may require permission to read the object's definition.
- **Export…** in **Data** saves **All rows** or **Matching rows** to a folder you choose. With a column selection, choose **Visible columns** or **All columns** separately. Matching rows uses the applied search and rules, not text still being edited. Export includes deferred values in the selected columns and ignores the current sort and page. CSV uses a header row; **JSON Lines** writes one object per line, keeps `null` distinct from `""`, writes non-null scalars as strings, and preserves tagged binary values. The status shows rows and bytes written and has **Cancel**. Exports are limited to 512 MiB and two minutes. They never overwrite an existing file or publish a failed export.

After a click on a cell the grid takes keys. The arrows move the highlight and scroll it into view. **Enter** or **Space** opens or closes the value, **Escape** closes it, and **Cmd+C** copies the original text or Base64 for binary cells. Click a cell again after a menu or dialog has been open.

Zoom the pane from its header. Click **New SQL query** under a connection, or **+** after the pane's tabs, and use a selection or the whole editor. **Cmd+Enter** in the editor does what **Run** does. **Run current statement** runs only the statement the caret is in, so a draft can hold several statements separated by `;` without a selection. The engine's own rules for quotes, comments and bind markers decide where that statement ends; a draft whose boundaries cannot be determined that way (a transaction block, a `DELIMITER` change, an unbalanced parenthesis, a statement the explorer does not support) is refused with a message, and nothing is sent to the database. It never runs more than one statement. As with **Run**, a SELECT asks for its parameter values and a write opens the confirmation, which stays valid only while the caret and text are unchanged. History records the statement that ran, not the draft. SQL results show up to 100 rows. If the values exceed 512 KiB after Base64 encoding, narrow the query with a column list, a row limit or a slice of the large value. Database requests other than export have a 15-second timeout. While one runs, the previous result stays dimmed and a spinner with **Cancel** shows under the editor or the table toolbar. Cancellation is best effort. Check the database before retrying an interrupted write.

**Result** keeps the most recent SQL result and **Plan** keeps the most recent Explain output. Switch between them without running SQL. Each shows which SQL produced it. A failed or cancelled Run or Explain leaves the last successful outputs available. They stay in memory only. A write review's **Preview** is a third output, below.

- **Save displayed rows…** writes just the rows in **Result** as CSV or JSON Lines, even after you edit the SQL or the underlying table changes. A limited result saves only its displayed rows. This works for confirmed `RETURNING` results without rerunning the write. Saving is unavailable in Hide Names. Any temporary data is staged in the chosen folder and normally removed; an interruption can leave staging files there.
- **Run to file…** instead executes the selection or whole editor once and streams the new result, without the grid's 100-row limit. It accepts one supported read-only `SELECT` (including `WITH … SELECT`), rejects writes and batches, and keeps the existing grids. It uses the same export progress and **Cancel** as table export.

Neither export overwrites an existing file. Duplicate result headings get distinct names so columns are not lost in JSON Lines.

### Run a SELECT with parameters

**Run** and **Run to file…** ask for values when the selected SQL, the whole editor or the statement at the caret contains native placeholders:

| Engine | Placeholder | Example |
|---|---|---|
| SQLite, MySQL, MariaDB | Anonymous `?`, in order | `SELECT title FROM books WHERE id = ?` |
| PostgreSQL | `$1`, `$2`, …, numbered consecutively from `$1` | `SELECT title FROM books WHERE id = $1` |
| Oracle | Named `:name` | `SELECT title FROM books WHERE id = :id` |

A repeated PostgreSQL number or Oracle name uses one input. Choose **Text**, **Integer** (signed 64-bit), or **NULL**. Empty Text and NULL are separate choices; Oracle treats empty text as NULL. You can bind up to 16 values, each text value up to 4 KiB. Values go to the driver, not into the SQL text, and are not kept in history or remembered for the next run. A crash or cleanup failure can leave a private temporary request on disk. Parameterized writes and Explain with parameters are not supported. With parameters, **Validate** reports that values are needed rather than claiming the statement compiled.

Click **Complete** at an unquoted name in the SQL editor for suggestions from the current database. Type a table name prefix for tables and views, `table.column_prefix` for columns, or `schema.table.column_prefix` for another schema. It also resolves `b.ti` for an unambiguous table alias like `FROM books AS b` or `JOIN books b`. Choose a suggestion to insert a quoted identifier. Completion does not run SQL, suggest inside literals or comments, or infer the output columns of a CTE or derived table.

## Tabs and history

Each tab of the pane shows whether it is a table or a query, and its close button when it is the shown tab or the pointer is on it. The line under the tabs says where the tab is: the engine, the database and the schema.

The pane keeps its tabs while you switch spaces, and brings them back after Herdr restarts: each table tab with its view, sort and filter, each SQL tab with its text, and the last 20 successful queries under **History**. Closing a tab forgets it. A pane you closed and open again in the same Herdr tab shows its tabs again.

Nothing runs by itself when the tabs come back. A table tab loads its first page when you show it. An SQL tab waits until you edit it or press a button. Results, cell values and a write waiting for confirmation are never saved.

**The SQL text is written to disk**, as plain text in the Herdr home under `data/database-explorer/`, together with each tab's connection (never a password). Do not leave secrets in an SQL tab. Up to 12 tabs come back. SQL longer than 64 KiB, or beyond about 200 KiB in all, is not saved, though its tab is. If Herdr quits within half a second of your last key, that last bit of typing can be missing. The saved tabs of a Herdr tab you closed stay in that folder: delete its files to remove them.

## Validation and writes

**Cmd+Enter** never executes a write. For a write it opens the same confirmation as **Run**, and while the confirmation is open it does nothing. Enter does not confirm either: click **Execute**.

The editor checks the statement after a pause. If you type during Execute, the result stays visible until you edit again or request another check. **Validate** asks the engine to check it without execution and reports errors below the editor. Oracle parses reads and DML on the server. For DROP TABLE and TRUNCATE it checks that the target exists; Oracle checks the DDL itself at execution. **Explain** requests a plan without ANALYZE. For MySQL and MariaDB writes it can only explain a supported preview.

**Run** checks again. Reads use read-only transactions or a read-only SQLite file. The Oracle driver uses an ordinary transaction, rolled back after a read. **Explain** on Oracle shows `DBMS_XPLAN`'s plan of the statement and rolls back its plan-table changes. The grid never edits data. INSERT, UPDATE, DELETE, DROP TABLE and TRUNCATE require separate confirmation for each execution. The confirmation shows the engine's warning, the connection in full (a SQLite file with its whole path) and the exact statement, with the red **Execute** button at the end. Check the connection and SQL. For DROP TABLE and TRUNCATE also type the table name. The engine must support the statement.

On SQLite and PostgreSQL, confirmed `INSERT`, `UPDATE` and `DELETE` with `RETURNING` show the returned columns and the number of affected rows. MariaDB supports this for `INSERT` and `DELETE` on versions with `RETURNING`; Oracle output binds are not supported, and MySQL does not support the clause. The explorer executes the write once and counts the full result, even if it can display only the first 100 rows or hits the grid's 512 KiB limit. The status says how many rows are displayed when the result is limited.

Execute asks for a fresh review if the database identity changes. SQLite checks the file itself, so reopening the same file leaves its identity unchanged. PostgreSQL checks the server start time and database ID. MySQL and MariaDB estimate start time from uptime and allow a three-second difference. Oracle uses the connected database, pluggable database, instance and its actual startup time. Oracle writes require read access to `SYS.V_$INSTANCE`; browsing and SQL validation do not. On MySQL and MariaDB, a quick restart or a replacement with matching details can pass the estimated-start check. Changes to rows alone do not invalidate a review. On SQLite, writes enforce foreign keys: a row that others still point at can't be deleted, and `ON DELETE CASCADE` runs.

For simple single-table updates and deletes with literal values, the confirmation offers **Preview rows** and **Count matching rows**. Both are read-only and neither runs the write. **Preview rows** opens a separate **Preview** output with a sample of up to 100 matching rows; its line says how many are shown and whether more rows matched, so a sample of 100 is never mistaken for the whole set. **Count matching rows** adds the current number of matching rows to that line. Both spend the confirmation: run the original statement again to review and Execute. The preview's line names the statement it belongs to, and editing the SQL or changing the connection clears it. The count is a snapshot, not a promise of how many rows Execute will change: data can change between requests, and a preview cannot predict triggers or cascading changes. The generated read never enters History.

Use trusted databases and SQL. A server connection reaches the host you enter, so keep the database on a trusted network and prefer restricted accounts. Read-only transactions cannot isolate external side effects of server functions. The explorer accepts one supported statement, including ordinary comments and quoted text. It rejects batches, executable comments and ambiguous backslash escapes in MySQL/MariaDB and standard PostgreSQL strings. It cannot guarantee that a validated statement will succeed.

## Keys

| Key | What it does |
|---|---|
| Ctrl+Cmd+D | Show or hide the Databases panel. `ctrl-cmd-d` in `global`, run by the Herdgate tab bar |
| Cmd+Enter in the SQL editor | Run, as the button. `cmd-enter` in the section `mod:database-explorer > Input` |
| Enter in the filter field | Apply the filter |
| Enter in the server form | Connect or Save |
| Arrows on the grid | Move the highlighted cell |
| Enter or Space on the grid | Open or close the cell's value |
| Escape on the grid | Close the value |
| Cmd+C on the grid | Copy the cell's original text or lossless Base64 |

On Windows the panel is Alt+Shift+D and Run is Ctrl+Enter (`keys.windows.json`). Copy on the grid is Ctrl+C on Windows and Linux.
