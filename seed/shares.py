#!/usr/bin/env python3
"""Split the age key of the sealed set into M-of-N word cards (SLIP-39), and put it back together.

  shares.py split --key age.key --need 2 --of 3 --out DIR [--names "bank box,home safe,friend"]
      Writes DIR/card-<n>.txt (0600). Every possible group of --need cards is tried first, and every
      smaller group must fail; nothing is written unless all of that holds.
  shares.py combine --out age.key < cards
      Reads the cards (whole card files or only the words, any order), writes the age key (0600).

No passphrase on purpose: a passphrase only Hector knows would be the one secret that can be forgotten.
A card alone says nothing about the key. Words follow SLIP-0039, so other SLIP-39 software reads them too.
Needs shamir-mnemonic and bech32 (wheels travel in vendor/); restore.py installs them from there.
"""
import argparse, itertools, os, re, sys

import bech32
import shamir_mnemonic as slip39
from shamir_mnemonic.utils import MnemonicError
from shamir_mnemonic.wordlist import WORD_INDEX_MAP

HRP = "age-secret-key-"
WORDS = 33  # a 256-bit secret is always 33 words


def key_bytes(text):
    found = re.findall(rf"^{HRP.upper()}1[0-9A-Z]+$", text, re.M)
    if len(found) != 1:
        raise SystemExit(f"expected one age key, found {len(found)}")
    hrp, data = bech32.bech32_decode(found[0])
    raw = bech32.convertbits(data, 5, 8, False) if data and hrp == HRP else None
    if not raw or len(raw) != 32:
        raise SystemExit("not a valid age key (checksum)")
    return bytes(raw)


def key_text(raw):
    return bech32.bech32_encode(HRP, bech32.convertbits(raw, 8, 5)).upper()


def split(raw, need, of):
    if not 2 <= need <= of <= 16:
        raise SystemExit("need 2 <= --need <= --of <= 16: one card alone must never open anything")
    cards = slip39.generate_mnemonics(1, [(need, of)], raw)[0]
    for group in itertools.combinations(cards, need):
        if slip39.combine_mnemonics(group) != raw:
            raise SystemExit("self-check failed: a full group did not rebuild the key")
    for group in itertools.combinations(cards, need - 1):
        try:
            slip39.combine_mnemonics(group)
        except MnemonicError:
            continue
        raise SystemExit("self-check failed: too few cards rebuilt something")
    return cards


def read_cards(text):
    """Lines made only of SLIP-39 words are card text; headings are not. 33 words make one card."""
    words = []
    for line in text.splitlines():
        ws = re.sub(r"[\d.)]+", " ", line).lower().split()
        if ws and all(w in WORD_INDEX_MAP for w in ws):
            words += ws
    if len(words) % WORDS:
        raise SystemExit(f"{len(words)} readable words; each card has {WORDS}. A word is missing or misspelt")
    return list(dict.fromkeys(" ".join(words[i:i + WORDS]) for i in range(0, len(words), WORDS)))


def combine(cards):
    if not cards:
        raise SystemExit("no cards found in the input")
    try:
        need = slip39.Share.from_mnemonic(cards[0]).member_threshold
        if len(cards) < need:
            raise SystemExit(f"{len(cards)} card(s) given, {need} needed")
        return slip39.combine_mnemonics(cards[:need])
    except MnemonicError as e:
        raise SystemExit(f"cards do not fit together: {e}")


def write_private(path, text):
    fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
    with os.fdopen(fd, "w") as f:
        f.write(text)


def card(words, n, a, name):
    w = words.split()
    rows = [" ".join(w[i:i + 3]) for i in range(0, len(w), 3)]
    return "\n".join([f"DAWN KEY CARD {n} of {a.of} - any {a.need} cards open the sealed set",
                      f"Holder: {name}", "How to use it: dawnstudio.app/seed (or search for: Dawn Studio seed)",
                      "This card alone opens nothing. Do not photograph it or type it into a website.", "",
                      *rows, ""])


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = p.add_subparsers(dest="cmd", required=True)
    s = sub.add_parser("split")
    s.add_argument("--key", required=True)
    s.add_argument("--need", type=int, required=True)
    s.add_argument("--of", type=int, required=True)
    s.add_argument("--out", required=True)
    s.add_argument("--names", default="")
    c = sub.add_parser("combine")
    c.add_argument("--out", required=True)
    a = p.parse_args()
    if a.cmd == "split":
        names = [x.strip() for x in a.names.split(",")] if a.names else ["____________"] * a.of
        if len(names) != a.of:
            raise SystemExit(f"{len(names)} names for {a.of} cards")
        with open(a.key) as f:
            cards = split(key_bytes(f.read()), a.need, a.of)
        os.makedirs(a.out, mode=0o700, exist_ok=True)
        for n, words in enumerate(cards, 1):
            write_private(os.path.join(a.out, f"card-{n}.txt"), card(words, n, a, names[n - 1]))
        print(f"{a.of} cards in {a.out}; any {a.need} rebuild the key, every group checked")
    else:
        write_private(a.out, key_text(combine(read_cards(sys.stdin.read()))) + "\n")
        print(f"key written to {a.out}")


if __name__ == "__main__":
    main()
