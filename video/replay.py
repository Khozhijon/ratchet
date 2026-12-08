#!/usr/bin/env python3
"""Turns the recorded streams of one scripts/live-session.js run into two terminal casts for the
video (build/r1.cast: Claude Code, review, approve; build/r2.cast: Kiro CLI, review). It is a
replay: prompts, tool calls, Meko's answer and the code come from the run's own files, abridged,
with the waiting cut out; the on-screen header says so. Needs build/live/*.jsonl and the app
folder of that run (LIVE_DIR, default /tmp/ratchet-live)."""
import json, os, re, subprocess, textwrap

HERE = os.path.dirname(os.path.abspath(__file__))
B = os.path.join(HERE, "build")
LIVE = os.path.join(B, "live")
APP = os.path.join(os.environ.get("LIVE_DIR", "/tmp/ratchet-live"), "app")
W, H = 100, 28
DIM, BOLD, GREEN, CYAN, PURPLE, OFF = "\x1b[2m", "\x1b[1m", "\x1b[32m", "\x1b[36m", "\x1b[35m", "\x1b[0m"


class Cast:
    def __init__(self):
        self.t, self.ev = 0.2, []

    def out(self, s, wait=0.0):
        self.ev.append([round(self.t, 3), "o", s.replace("\n", "\r\n")])
        self.t += wait

    def line(self, s="", wait=0.35):
        self.out(s + "\n", wait)

    def wrap(self, text, first="", rest="", color="", wait=0.18):
        lines = textwrap.wrap(text, W - len(rest) - 2) or [""]
        for i, l in enumerate(lines):
            self.line((first if i == 0 else rest) + color + l + (OFF if color else ""), wait)

    def typed(self, cmd, wait=0.5):
        self.out(GREEN + BOLD + "$ " + OFF)
        for ch in cmd:
            self.out(ch, 0.018)
        self.line("", wait)

    def save(self, name):
        with open(os.path.join(B, name), "w") as f:
            f.write(json.dumps({"version": 2, "width": W, "height": H}) + "\n")
            for e in self.ev:
                f.write(json.dumps(e) + "\n")
        print(name, round(self.t, 1), "s")


def meta(label):
    return json.load(open(os.path.join(LIVE, label + ".json")))


def log_line_from_stream(label):
    """The D1 line of the decision log exactly as Meko returned it to Kiro."""
    for line in open(os.path.join(LIVE, label + ".jsonl")):
        if "Team decision log" in line and "- D1:" in line:
            m = re.search(r"- D1: .*?(?=\\\\n|\\n)", line)
            if m:
                return m.group(0)
    raise SystemExit("no decision log in " + label)


def claude():
    c = Cast()
    p = meta("claude")["prompt"]
    ask, decision = p.split("\n\n")
    c.line(DIM + "# Replay of a real run, 7 Dec 2026: abridged, waiting cut, output retyped. Claude Code." + OFF, 1.2)
    c.line()
    c.wrap(ask.replace("`", ""), BOLD + "tech lead> " + OFF, "           ", wait=0.5)
    c.wrap(decision.replace("`", ""), BOLD + "tech lead> " + OFF, "           ", PURPLE, wait=0.6)
    c.line()
    c.line(CYAN + "● meko context_search" + OFF + ' "team decision log"', 0.9)
    c.line(CYAN + "● meko context_search" + OFF + ' "routes standards src/routes members docs design note"', 1.2)
    saved = re.search(r'"text": ("(?:[^"\\]|\\.)*")', _tool_input("claude", "memory_add")).group(1)
    text = json.loads(saved)
    body, check = text.split("\n", 1)
    c.line(CYAN + "● meko memory_add" + OFF + DIM + "   (the agent saves the decision itself)" + OFF, 0.6)
    c.wrap(body, "    ", "    ", PURPLE, wait=0.4)
    c.wrap(check, "    ", "      ", DIM, wait=0.5)
    c.line("", 1.6)
    for f in ["docs/members.md", "src/lib/paginate.js", "src/routes/members.js", "test/routes/members.test.js"]:
        c.line("● Write " + f, 0.5)
    c.line("● Bash npm test", 1.0)
    c.wrap(meta("claude")["text"].split("\n")[0], BOLD + "claude> " + OFF, "        ", wait=0.4)
    c.line("", 2.0)
    c.typed("ratchet review --base main --title Members")
    c.line(BOLD + GREEN + "APPROVED" + OFF + " · 5 files · 11 rules from Meko (10 standards, 0 approved decisions, 1 proposals)", 1.2)
    c.typed('git checkout main && git merge feature/members')
    c.typed("ratchet pending")
    c.line("048ee79e-…  claude_code:tiny-ledger-live…  D1: Every endpoint that returns a list takes ?limit …", 1.4)
    c.typed("ratchet approve 048ee79e-a5c0-434c-a593-3732675bd8d5")
    c.line("Approved (promoted to shared knowledge): 048ee79e-a5c0-434c-a593-3732675bd8d5", 0.3)
    c.line("Team decision log rebuilt: 1 decisions.", 3.0)
    c.save("r1.cast")


def _tool_input(label, tool):
    for line in open(os.path.join(LIVE, label + ".jsonl")):
        try:
            content = json.loads(line)["message"]["content"]
            for part in content:
                if part.get("type") == "tool_use" and part["name"].endswith(tool):
                    return json.dumps(part["input"], ensure_ascii=False)
        except Exception:
            continue
    raise SystemExit("no %s call in %s" % (tool, label))


def kiro():
    c = Cast()
    m = meta("kiro-parallel")
    c.line(DIM + "# Replay of a real run, 7 Dec 2026: abridged, waiting cut, output retyped. Kiro CLI." + OFF, 0.6)
    c.line(DIM + "# This branch was cut before the members merge: no file here mentions D1." + OFF, 1.5)
    c.line()
    c.wrap(m["prompt"].replace("`", ""), BOLD + "you> " + OFF, "     ", wait=0.5)
    c.line("", 0.8)
    c.line(CYAN + "● meko context_search" + OFF + ' "team decision log"', 1.0)
    c.line(DIM + "    team-decision-log.md" + OFF, 0.4)
    c.wrap(log_line_from_stream("kiro-parallel"), "    ", "      ", PURPLE, wait=0.3)
    c.line("", 2.2)
    for f in ["src/routes/expenses.js", "src/routes/index.js", "test/routes/expenses.test.js"]:
        c.line("● Write " + f, 0.5)
    c.line("● Run all tests", 1.0)
    said = [l for l in m["text"].split("\n") if "GET /expenses" in l and "nextCursor" in l][-1]
    c.wrap(re.sub(r"[*`]|^- ", "", said), BOLD + "kiro> " + OFF, "      ", wait=0.4)
    c.line("", 1.8)
    code = subprocess.run(["git", "-C", APP, "show", "feature/expenses-parallel:src/routes/expenses.js"],
                          capture_output=True, text=True, check=True).stdout.split("\n")
    start = next(i for i, l in enumerate(code) if l.startswith("async function getExpenses"))
    c.typed("sed -n '/function getExpenses/,$p' src/routes/expenses.js")
    for l in code[start:]:
        if l.strip():
            c.line((PURPLE + l + OFF if "nextCursor" in l else l)[:W + 20], 0.12)
    c.line("", 2.5)
    c.typed("ratchet review --base 32695a5 --title 'Expenses, parallel branch'")
    c.line(BOLD + GREEN + "APPROVED" + OFF + " · 3 files · 11 rules from Meko (10 standards, 1 approved decisions, 0 proposals)", 3.0)
    c.save("r2.cast")


def fix():
    """The blocked review and Kiro's fix: review lines are the saved output of those runs."""
    c = Cast()
    saved = lambda n: open(os.path.join(B, "loop", n)).read()
    c.line(DIM + "# A change written with mistakes on purpose; real reviews and a real Kiro CLI fix, abridged." + OFF, 1.2)
    bad = subprocess.run(["git", "-C", APP, "show", "feature/recent-expenses:src/routes/recent-expenses.js"],
                         capture_output=True, text=True, check=True).stdout.split("\n")
    c.typed("cat src/routes/recent-expenses.js")
    for l in bad:
        if l.strip():
            c.line((PURPLE + l + OFF if "console" in l or "items })" in l else l), 0.12)
    c.line("", 2.0)
    c.typed("ratchet review --base feature/expenses-parallel --title 'recent expenses'")
    rep = saved("blocked.report.txt").split("\n")
    c.line(BOLD + "\x1b[31mCHANGES REQUESTED" + OFF + " · 2 files · 11 rules from Meko · no model tokens", 0.6)
    for l in [x for x in rep if x.startswith("- **")]:
        c.wrap(re.sub(r"[*`]", "", l[2:]), "  ", "      ", wait=0.5)
    c.line("", 3.0)
    h = re.search(r"Report artifact: ([0-9a-f]{12})", saved("blocked.trace.txt")).group(1)
    c.wrap("The review of your branch requested changes. Read its report from Meko with artifact_get (%s...) and fix it." % h,
           BOLD + "you> " + OFF, "     ", wait=0.5)
    c.line(CYAN + "● meko artifact_get" + OFF + " " + h + "...  " + DIM + "(the report above)" + OFF, 1.2)
    c.line(CYAN + "● meko context_search" + OFF + ' "team decision log"', 1.0)
    c.line("● Replace in File src/routes/recent-expenses.js", 0.7)
    c.line("● Write File test/routes/recent-expenses.test.js", 0.7)
    c.line("● Run Command npm test   " + DIM + "17 of 17 pass" + OFF, 0.9)
    c.line(CYAN + "● meko conversation_add_message" + OFF + DIM + "  (its own turn: reasoning and plan)" + OFF, 2.0)
    c.line("", 0.5)
    c.typed("ratchet review --base feature/expenses-parallel --title 'recent expenses, after the fix'")
    c.line(BOLD + GREEN + "APPROVED" + OFF + " · 3 files · 11 rules from Meko · no model tokens", 2.0)
    c.line("", 0.5)
    c.line(DIM + "# What the pattern check cannot see: D1 says the cursor is the last item seen." + OFF, 1.0)
    c.typed("grep -A3 'Determine nextCursor' src/routes/recent-expenses.js")
    fixed = saved("fixed.route.js").split("\n")
    at = next(i for i, l in enumerate(fixed) if "Determine nextCursor" in l)
    for l in fixed[at:at + 4]:
        c.line(PURPLE + l + OFF if "endIndex - 1].id" in l else l, 0.2)
    c.line("", 3.5)
    c.save("r3.cast")


claude()
kiro()
fix()
