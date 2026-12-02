import type { FinderAgent } from "./index";

export const demoTitle = "Launch v2.4";
export const demoSubtitle = "Started today, 08:52 · running for 1 h 48 min";

export const demoAgents: FinderAgent[] = [
  {
    "id": "planner",
    "name": "Planner",
    "status": "running",
    "model": "Claude Opus 5.5",
    "task": "Ship v2.4 – the invoice rounding fix, its changelog and the help article.",
    "tokens": 48522,
    "cost": 1.43,
    "updated": "Now",
    "progress": 0.41000000000000003,
    "children": [
      {
        "id": "researcher",
        "name": "Researcher",
        "status": "done",
        "model": "Claude Sonnet 5.5",
        "task": "Find why invoice totals sometimes differ by a cent.",
        "tokens": 18240,
        "cost": 0.21,
        "updated": "Today, 09:12",
        "files": [
          {
            "id": "search",
            "name": "search_code.json",
            "request": "{\n  \"q\": \"round( path:billing/\",\n  \"repo\": \"acme/app\"\n}",
            "response": "{\n  \"total_count\": 14,\n  \"items\": [\n    \"billing/totals.ts:42\",\n    \"billing/totals.ts:88\",\n    \"billing/tax.ts:17\",\n    \"…11 more\"\n  ]\n}",
            "tool": "github.search_code",
            "detail": "“round(” in billing/ – 14 matches in 6 files.",
            "size": "18 KB",
            "duration": "1.2 s",
            "updated": "Today, 09:04"
          },
          {
            "id": "thread",
            "name": "#billing thread.pdf",
            "request": "{ \"channel\": \"#billing\", \"ts\": \"1764058210.4\" }",
            "response": "3 customers: “Invoice says $48.01, the PDF says $48.00.”\nFirst report: Nov 18, the day 2.3 shipped.",
            "tool": "slack.read_thread",
            "detail": "Three customers reporting a cent off since the 2.3 release.",
            "size": "96 KB",
            "duration": "0.8 s",
            "updated": "Today, 09:06"
          },
          {
            "id": "spec",
            "name": "Billing rules.pdf",
            "request": "{ \"page\": \"Billing rules\" }",
            "response": "Taxes are added per line, then rounded.\nDiscounts are applied before tax.",
            "tool": "notion.fetch_page",
            "detail": "How taxes and discounts round today.",
            "size": "1.4 MB",
            "duration": "1.6 s",
            "updated": "Today, 09:09"
          }
        ]
      },
      {
        "id": "spec",
        "name": "Spec Writer",
        "status": "done",
        "model": "Claude Sonnet 5.5",
        "task": "Write the spec for rounding once per invoice.",
        "tokens": 9120,
        "cost": 0.11,
        "updated": "Today, 09:24",
        "files": [
          {
            "id": "spec",
            "name": "Rounding spec.md",
            "request": "{\n  \"parent\": \"Specs\",\n  \"title\": \"Rounding spec\"\n}",
            "response": "Round once per invoice, after tax,\nhalf to even. Lines keep full precision.",
            "tool": "notion.create_page",
            "detail": "Round once per invoice, half to even, after tax.",
            "size": "8 KB",
            "duration": "1.1 s",
            "updated": "Today, 09:24"
          }
        ]
      }
    ],
    "files": [
      {
        "id": "plan",
        "name": "Release plan.pdf",
        "request": "{\n  \"parent\": \"Launch v2.4\",\n  \"title\": \"Release plan\"\n}",
        "response": "Created page “Release plan”\n1. Fix rounding – Coder\n2. Changelog & help – Writer\n3. Review PR #482 – Reviewer\n4. Backfill 4,812 invoices – Migrator\n5. Staging, then production – Release",
        "tool": "notion.create_page",
        "detail": "Five steps from the fix to production, with who signs off.",
        "size": "212 KB",
        "duration": "2.1 s",
        "updated": "Today, 08:58"
      },
      {
        "id": "issue",
        "name": "BIL-482.json",
        "request": "{ \"id\": \"BIL-482\" }",
        "response": "{\n  \"title\": \"Invoice total off by 1¢\",\n  \"priority\": \"High\",\n  \"reports\": 3,\n  \"label\": \"billing\"\n}",
        "tool": "linear.get_issue",
        "detail": "Invoice totals off by 1¢ when a line has three decimals.",
        "size": "6 KB",
        "duration": "0.4 s",
        "updated": "Today, 08:52"
      }
    ]
  },
  {
    "id": "coder",
    "name": "Coder",
    "status": "running",
    "model": "GPT-5.5 Codex",
    "task": "Round once per invoice instead of per line, with tests.",
    "tokens": 127640,
    "cost": 2.8899999999999997,
    "updated": "Now",
    "progress": 0.527,
    "children": [
      {
        "id": "tests",
        "name": "Test Runner",
        "status": "running",
        "model": "GPT-5.5 mini",
        "task": "Run the billing suite on every change.",
        "tokens": 13100,
        "cost": 0.08,
        "updated": "Now",
        "progress": 0.62,
        "files": [
          {
            "id": "run",
            "name": "billing-suite.log",
            "request": "$ npm test -- billing",
            "response": "PASS billing/totals.test.ts (88)\nPASS billing/tax.test.ts (64)\nPASS billing/invoice.test.ts (160)\nRUNS billing/backfill.test.ts …",
            "tool": "shell.run",
            "detail": "npm test billing – 312 passed, running the last 24.",
            "size": "64 KB",
            "duration": "38 s",
            "updated": "Now"
          }
        ]
      },
      {
        "id": "linter",
        "name": "Linter",
        "status": "done",
        "model": "GPT-5.5 mini",
        "task": "Keep the diff clean.",
        "tokens": 2410,
        "cost": 0.01,
        "updated": "Today, 10:02",
        "files": [
          {
            "id": "lint",
            "name": "lint-report.json",
            "request": "{ \"check\": \"lint\", \"ref\": \"fix/invoice-rounding\" }",
            "response": "{ \"conclusion\": \"success\", \"problems\": 0 }",
            "tool": "github.check_run",
            "detail": "No problems in the changed files.",
            "size": "3 KB",
            "duration": "4.2 s",
            "updated": "Today, 10:02"
          }
        ]
      },
      {
        "id": "migrator",
        "name": "Migrator",
        "status": "waiting",
        "model": "GPT-5.5",
        "task": "Backfill rounded totals for 4,812 open invoices – waiting for your OK.",
        "tokens": 6720,
        "cost": 0.09,
        "updated": "4 min ago",
        "children": [
          {
            "id": "schema",
            "name": "Schema Diff",
            "status": "done",
            "model": "GPT-5.5 mini",
            "task": "Compare the invoices table before and after.",
            "tokens": 1880,
            "cost": 0.01,
            "updated": "Today, 10:11",
            "files": [
              {
                "id": "diff",
                "name": "invoices.diff",
                "request": "{ \"base\": \"main\", \"head\": \"fix/invoice-rounding\", \"path\": \"db/schema\" }",
                "response": "+ rounded_total numeric(12, 2) NULL",
                "tool": "github.compare",
                "detail": "One new column, rounded_total, nullable.",
                "size": "2 KB",
                "duration": "0.6 s",
                "updated": "Today, 10:11"
              }
            ]
          }
        ],
        "files": [
          {
            "id": "plan",
            "name": "Backfill plan.pdf",
            "request": "{\n  \"team\": \"BIL\",\n  \"title\": \"Backfill rounded totals\"\n}",
            "response": "Created BIL-490\n4,812 open invoices, 10 batches of 500.\nNeeds your OK before it writes.",
            "tool": "linear.create_issue",
            "detail": "BIL-490 – 4,812 open invoices, in batches of 500.",
            "size": "148 KB",
            "duration": "0.9 s",
            "updated": "4 min ago"
          }
        ]
      }
    ],
    "files": [
      {
        "id": "pr",
        "name": "PR 482.diff",
        "request": "{\n  \"head\": \"fix/invoice-rounding\",\n  \"base\": \"main\",\n  \"title\": \"Round once per invoice\"\n}",
        "response": "{\n  \"number\": 482,\n  \"files\": 5,\n  \"additions\": 128,\n  \"deletions\": 41\n}",
        "tool": "github.create_pull_request",
        "detail": "billing/totals.ts and 4 tests – +128 −41.",
        "size": "24 KB",
        "duration": "2.8 s",
        "updated": "Today, 10:06"
      }
    ]
  },
  {
    "id": "writer",
    "name": "Writer",
    "status": "waiting",
    "model": "Gemini 3 Pro",
    "task": "The changelog entry and the help article – waiting for the two screenshots the Screenshot Bot couldn't take.",
    "tokens": 22650,
    "cost": 0.34,
    "updated": "Today, 10:47",
    "children": [
      {
        "id": "translator",
        "name": "Translator",
        "status": "done",
        "model": "Gemini 3 Flash",
        "task": "German, French and Japanese.",
        "tokens": 15200,
        "cost": 0.06,
        "updated": "Today, 10:52",
        "files": [
          {
            "id": "de",
            "name": "Hilfeartikel.md",
            "request": "{ \"title\": \"Warum sich Ihre Rechnungssumme geändert hat\" }",
            "response": "Created – 452 words.",
            "tool": "notion.create_page",
            "detail": "German.",
            "size": "13 KB",
            "duration": "1.2 s",
            "updated": "Today, 10:49"
          },
          {
            "id": "ja",
            "name": "ヘルプ記事.md",
            "request": "{ \"title\": \"請求書の合計が変わった理由\" }",
            "response": "Created – 1,210 characters.",
            "tool": "notion.create_page",
            "detail": "Japanese.",
            "size": "15 KB",
            "duration": "1.4 s",
            "updated": "Today, 10:52"
          }
        ]
      },
      {
        "id": "screens",
        "name": "Screenshot Bot",
        "status": "failed",
        "model": "Gemini 3 Flash",
        "task": "Capture the new invoice view – the staging login expired.",
        "tokens": 3110,
        "cost": 0.02,
        "updated": "Today, 10:47",
        "files": [
          {
            "id": "shot",
            "name": "staging-login.log",
            "request": "GET https://staging.example.com/invoices/INV-2041",
            "response": "401 Unauthorized\nThe session expired at 10:41.\nScreenshot not taken – sign in again and retry.",
            "tool": "browser.open",
            "detail": "staging.example.com/login – the session expired, 401.",
            "size": "4 KB",
            "duration": "12 s",
            "updated": "Today, 10:47",
            "failed": true
          }
        ]
      }
    ],
    "files": [
      {
        "id": "article",
        "name": "Help article.md",
        "request": "{ \"page\": \"Why your invoice total changed\" }",
        "response": "Updated – 420 words, 2 screenshots missing.",
        "tool": "notion.update_page",
        "detail": "“Why your invoice total changed” – 420 words.",
        "size": "12 KB",
        "duration": "1.3 s",
        "updated": "Today, 10:40"
      }
    ]
  },
  {
    "id": "reviewer",
    "name": "Reviewer",
    "status": "waiting",
    "model": "Claude Opus 5.5",
    "task": "Review PR #482 once the tests pass.",
    "tokens": 0,
    "cost": 0,
    "updated": "Queued"
  },
  {
    "id": "release",
    "name": "Release",
    "status": "idle",
    "model": "Claude Sonnet 5.5",
    "task": "Deploy to staging, then production after sign-off.",
    "tokens": 0,
    "cost": 0,
    "updated": "Not started",
    "children": [
      {
        "id": "deploy",
        "name": "Deploy Bot",
        "status": "idle",
        "model": "Claude Sonnet 5.5",
        "task": "Vercel – staging and production.",
        "tokens": 0,
        "cost": 0,
        "updated": "Not started"
      }
    ]
  },
  {
    "id": "support",
    "name": "Support Agent",
    "status": "idle",
    "model": "Gemini 3 Flash",
    "task": "Answer billing questions after the release.",
    "tokens": 0,
    "cost": 0,
    "updated": "Not started"
  }
];
