"""Step 1 of the pipeline: what did the user really say, and how sure are we?

A medicine is shown only when BOTH are true for the crop and for the problem:
  * somebody understood it (the rules here, or Gemini), and
  * the user's own words clearly say it, or the user tapped "yes" when asked.
Everything else becomes a question. This file never decides alone; see Shop.treat.
"""
from __future__ import annotations

from dataclasses import dataclass, field

from agronomy_kb import problem_group
from briefs import TWO_TELA
from language import CROPS, KINDS, PROBLEMS, clean, find_all, find_kind, is_common_word, similar

SURE = 90  # exact, or the same sound (sfed mkhi / safed makhi). Below this we ask.
# "pink sundi jesi cheez": the user is describing, not naming, so we say back what we think and ask
_UNSURE = {"jaisa", "jaisi", "jaise", "jesa", "jesi", "jese", "jaysi", "jaysa", "shayad", "shaid", "shyd", "maybe", "perhaps", "probably", "like", "جیسا", "جیسی", "جیسے", "شاید"}
_WORMS = {"chewing", "borer"}
_NOT = {"nahi", "nahin", "nai", "nhi", "nahe", "not", "no", "bina", "without", "نہیں", "نہ", "بغیر"}


@dataclass
class Heard:
    crop: str | None = None
    crop_sure: bool = False
    crops: list[str] = field(default_factory=list)       # more than one crop named
    problem: str | None = None
    problem_sure: bool = False
    problems: list[str] = field(default_factory=list)    # more than one kind of problem named
    kind: str | None = None                              # only "fungus" or "insect" was said
    unsure: bool = False                                 # "looks like", "shayad"
    unknown: str = ""                                    # words nobody has taught us yet


def _negated(words: list[str], start: int, n: int) -> bool:
    return any(w in _NOT for w in words[start + n:start + n + 2]) or (start > 0 and words[start - 1] in _NOT)


def hear(message: str, learned: list[dict[str, str]] | None = None) -> Heard:
    words = clean(message).split()
    kind_words = {clean(k) for names in KINDS.values() for k in names}
    out, used = Heard(kind=find_kind(message)), set()

    crops = find_all(" ".join("-" if w in kind_words else w for w in words), CROPS)
    out.crops = list(dict.fromkeys(m.name for m in crops))
    if len(out.crops) == 1:
        out.crop = out.crops[0]
        out.crop_sure = max(m.score for m in crops) >= SURE
    for m in crops:
        used.update(range(m.start, m.start + m.n))

    found = find_all(" ".join(words), PROBLEMS)
    taught = []
    for row in learned or []:
        phrase = clean(row.get("phrase", "")).split()
        for i in range(len(words) - len(phrase) + 1):
            if phrase and row.get("problem") and all(similar(a, b) >= SURE for a, b in zip(words[i:i + len(phrase)], phrase)):
                taught.append((row["problem"], i, len(phrase)))
    for name, i, n in taught:
        used.update(range(i, i + n))
    for m in found:
        used.update(range(m.start, m.start + m.n))

    # (name, sure): a word the owner approved is as good as a built-in one
    # What the user says it is NOT, is left out
    said = [(name, True) for name, i, n in taught if not _negated(words, i, n)]
    said += [(m.name, m.score >= SURE) for m in found if not _negated(words, m.start, m.n)]
    # Yellow leaves are usually a sign of the other problem named beside them
    if any(problem_group(p) != "nutrition" for p, _ in said):
        said = [s for s in said if problem_group(s[0]) != "nutrition"]
    # "sundi aur safed makhi": a worm was named beside another problem
    worms = {clean(w) for w in KINDS["worm"]}
    if said and not any(problem_group(p) in _WORMS for p, _ in said) and any(
            w in worms and i not in used and not _negated(words, i, 1) for i, w in enumerate(words)):
        said.append(("Bollworm", False))
    out.unsure = any(w in _UNSURE for i, w in enumerate(words) if i not in used)
    if len({problem_group(p) for p, _ in said}) > 1:
        out.problems = list(dict.fromkeys(p for p, _ in said))
    elif said:
        out.problem, out.problem_sure = said[0]
        out.kind = None
    elif out.kind == "tela" and out.crop and out.crop not in TWO_TELA:
        out.problem, out.problem_sure, out.kind = "Aphid", True, None

    unknown = [i for i, w in enumerate(words) if i not in used and w not in kind_words and not is_common_word(w)]
    if unknown:
        end = unknown[0]
        while end + 1 in unknown and end - unknown[0] < 2:
            end += 1
        out.unknown = " ".join(words[unknown[0]:end + 1])
    return out
