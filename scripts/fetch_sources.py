#!/usr/bin/env python3
"""Downloads the sources named in docs/sources/list.tsv that are not there yet: python3 scripts/fetch_sources.py

A site that refuses, or answers with an error page in place of the document, is reported and left out."""
import subprocess
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

FOLDER = Path(__file__).resolve().parent.parent / 'docs/sources'


def fetch(line):
    name, url = line.split('\t')
    file, part = FOLDER / name, FOLDER / (name + '.part')
    if file.exists():
        return None
    done = subprocess.run(['curl', '-sSL', '--fail', '-m', '75', '-A', 'Mozilla/5.0', '-o', part, url], capture_output=True, text=True)
    why = done.stderr.strip()
    if not done.returncode:
        head = part.read_bytes()[:4000]
        if name.endswith('.pdf') and not head.lstrip().startswith(b'%PDF'):
            why = 'not a PDF'
        elif b'Just a moment' in head or part.stat().st_size < 2000:
            why = 'a barrier page'
    if why:
        part.unlink(missing_ok=True)
        return f'missing  {name}: {why}'
    part.rename(file)
    return f'got      {name}'


with ThreadPoolExecutor(8) as pool:
    print('\n'.join(filter(None, pool.map(fetch, (FOLDER / 'list.tsv').read_text().splitlines()))))
